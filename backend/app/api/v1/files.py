from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.database import get_db_session
from app.core.errors import ApiError
from app.core.responses import ok
from app.models import File, FileTag, PreviewJob, Tag, UploadPart, UploadSession, User
from app.schemas.dto import (
    FileMoveRequest,
    FilePatchRequest,
    UploadSessionCompleteRequest,
    UploadSessionCreateRequest,
)
from app.services.audit import write_audit_log
from app.services.files import PREVIEWABLE_OFFICE_EXTENSIONS, finalize_upload, split_extension
from app.services.permissions import (
    ensure_unique_file_name,
    get_directory_or_404,
    get_file_or_404,
    require_directory_permission,
    resolve_directory_permissions,
)
from app.services.storage_directories import (
    get_current_storage_directory,
    get_storage_provider_by_id,
    get_storage_provider_for_directory,
    get_storage_provider_for_file,
)
from app.tasks.preview import enqueue_preview

router = APIRouter(tags=["files"])


def get_runtime_settings(request: Request):
    return request.app.state.settings


def get_storage(request: Request):
    return request.app.state.storage


def get_current_managed_storage_directory(session: Session):
    current_storage_directory = get_current_storage_directory(session)
    if current_storage_directory is None:
        raise ApiError(
            409,
            "STORAGE_DIRECTORY_NOT_CONFIGURED",
            "????????????????",
        )
    return current_storage_directory


def resolve_upload_storage(request: Request, session: Session, storage_directory_id: str | None = None):
    fixed_storage = get_storage(request)
    if fixed_storage is not None:
        return fixed_storage

    provider = get_storage_provider_by_id(session, storage_directory_id)
    if provider is not None:
        return provider

    current_storage_directory = get_current_managed_storage_directory(session)
    return get_storage_provider_for_directory(current_storage_directory)


def resolve_file_storage(request: Request, session: Session, file: File):
    fixed_storage = get_storage(request)
    if fixed_storage is not None:
        return fixed_storage
    provider = get_storage_provider_for_file(session, file)
    if provider is None:
        raise ApiError(
            409,
            "STORAGE_DIRECTORY_NOT_CONFIGURED",
            "请先在管理后台配置本地存储目录。",
        )
    return provider


def serialize_file(file: File, permissions: dict[str, bool] | None = None) -> dict:
    return {
        "id": file.id,
        "directory_id": file.directory_id,
        "original_name": file.original_name,
        "extension": file.extension,
        "mime_type": file.mime_type,
        "size_bytes": file.size_bytes,
        "preview_status": file.preview_status,
        "preview_error": file.preview_error,
        "permissions": permissions or {},
        "updated_at": file.updated_at.isoformat(),
    }


@router.post("/upload-sessions", status_code=201)
def create_upload_session(
    payload: UploadSessionCreateRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    settings = get_runtime_settings(request)
    directory = get_directory_or_404(session, payload.directory_id)
    require_directory_permission(session, user, directory, "can_upload")
    ensure_unique_file_name(session, payload.directory_id, payload.original_name)
    current_storage_directory = None
    if request.app.state.storage_mode == "managed_local":
        current_storage_directory = get_current_managed_storage_directory(session)
    upload_session = UploadSession(
        directory_id=payload.directory_id,
        storage_directory_id=current_storage_directory.id if current_storage_directory else None,
        original_name=payload.original_name,
        extension=split_extension(payload.original_name),
        mime_type=payload.mime_type,
        total_size_bytes=payload.total_size_bytes,
        part_size_bytes=payload.part_size_bytes,
        total_parts=payload.total_parts,
        sha256=payload.sha256,
        expires_at=datetime.now(UTC) + timedelta(hours=settings.upload_session_ttl_hours),
        initiated_by=user.id,
        status="initiated",
    )
    session.add(upload_session)
    session.flush()
    write_audit_log(
        session,
        actor_id=user.id,
        action="upload_session_create",
        target_type="file",
        target_id=upload_session.id,
        directory_id=directory.id,
        request=request,
    )
    session.commit()
    return ok(
        {
            "upload_session_id": upload_session.id,
            "expires_at": upload_session.expires_at.isoformat(),
            "uploaded_parts": [],
        },
        status_code=201,
    )


@router.put("/upload-sessions/{session_id}/parts/{part_number}", status_code=204)
async def upload_part(
    session_id: str,
    part_number: int,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    upload_session = session.get(UploadSession, session_id)
    if not upload_session or upload_session.status in {"completed", "aborted", "expired"}:
        raise ApiError(404, "UPLOAD_SESSION_NOT_FOUND", "上传会话不存在或不可用")
    directory = get_directory_or_404(session, upload_session.directory_id)
    require_directory_permission(session, user, directory, "can_upload")
    storage = resolve_upload_storage(request, session, upload_session.storage_directory_id)
    content = await request.body()
    temp_storage_key = storage.save_part(upload_session.id, part_number, content)
    existing = session.scalar(
        select(UploadPart).where(
            UploadPart.upload_session_id == upload_session.id,
            UploadPart.part_number == part_number,
        )
    )
    if existing:
        existing.temp_storage_key = temp_storage_key
        existing.size_bytes = len(content)
    else:
        session.add(
            UploadPart(
                upload_session_id=upload_session.id,
                part_number=part_number,
                size_bytes=len(content),
                temp_storage_key=temp_storage_key,
            )
        )
    upload_session.uploaded_parts_count = len(
        session.scalars(
            select(UploadPart).where(UploadPart.upload_session_id == upload_session.id)
        ).all()
    )
    upload_session.status = "uploading"
    session.commit()
    return Response(status_code=204)


@router.get("/upload-sessions/{session_id}")
def get_upload_session(
    session_id: str,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    upload_session = session.get(UploadSession, session_id)
    if not upload_session:
        raise ApiError(404, "UPLOAD_SESSION_NOT_FOUND", "上传会话不存在")
    directory = get_directory_or_404(session, upload_session.directory_id)
    require_directory_permission(session, user, directory, "can_upload")
    parts = session.scalars(
        select(UploadPart)
        .where(UploadPart.upload_session_id == upload_session.id)
        .order_by(UploadPart.part_number)
    ).all()
    return ok(
        {
            "id": upload_session.id,
            "status": upload_session.status,
            "uploaded_parts": [part.part_number for part in parts],
            "expires_at": upload_session.expires_at.isoformat(),
        }
    )


@router.post("/upload-sessions/{session_id}/complete", status_code=201)
def complete_upload_session(
    session_id: str,
    payload: UploadSessionCompleteRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    settings = get_runtime_settings(request)
    upload_session = session.get(UploadSession, session_id)
    if not upload_session:
        raise ApiError(404, "UPLOAD_SESSION_NOT_FOUND", "上传会话不存在")
    directory = get_directory_or_404(session, upload_session.directory_id)
    require_directory_permission(session, user, directory, "can_upload")
    storage = resolve_upload_storage(request, session, upload_session.storage_directory_id)
    parts = session.scalars(
        select(UploadPart).where(UploadPart.upload_session_id == upload_session.id)
    ).all()
    if len(parts) != upload_session.total_parts:
        raise ApiError(400, "UPLOAD_INCOMPLETE", "上传分片尚未全部完成")
    file, preview_job = finalize_upload(
        upload_session=upload_session,
        storage=storage,
        actor_id=user.id,
        preview_max_size_mb=settings.preview_max_size_mb,
    )
    session.add(file)
    should_enqueue_preview = preview_job is not None
    if preview_job:
        session.add(preview_job)
    session.flush()
    write_audit_log(
        session,
        actor_id=user.id,
        action="upload_complete",
        target_type="file",
        target_id=file.id,
        directory_id=file.directory_id,
        file_id=file.id,
        request=request,
    )
    session.commit()
    if should_enqueue_preview:
        enqueue_preview(file.id, settings.storage_root, file.storage_directory_id)
    return ok(
        serialize_file(file, resolve_directory_permissions(session, user, directory)),
        status_code=201,
    )


@router.get("/files/{file_id}")
def get_file(file_id: str, session: Session = Depends(get_db_session), user: User = Depends(get_current_user)):
    file = get_file_or_404(session, file_id)
    directory = get_directory_or_404(session, file.directory_id)
    permissions = require_directory_permission(session, user, directory, "can_read")
    return ok(serialize_file(file, permissions))


@router.patch("/files/{file_id}")
def patch_file(
    file_id: str,
    payload: FilePatchRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    file = get_file_or_404(session, file_id)
    directory = get_directory_or_404(session, file.directory_id)
    require_directory_permission(session, user, directory, "can_manage")
    if payload.original_name:
        ensure_unique_file_name(session, file.directory_id, payload.original_name, exclude_id=file.id)
        file.original_name = payload.original_name
    if payload.tag_names is not None:
        session.execute(delete(FileTag).where(FileTag.file_id == file.id))
        tags = []
        for tag_name in payload.tag_names:
            tag = session.scalar(select(Tag).where(Tag.name == tag_name))
            if not tag:
                tag = Tag(name=tag_name, created_by=user.id)
                session.add(tag)
                session.flush()
            tags.append(tag)
        session.add_all([FileTag(file_id=file.id, tag_id=tag.id) for tag in tags])
    file.updated_by = user.id
    write_audit_log(
        session,
        actor_id=user.id,
        action="file_update",
        target_type="file",
        target_id=file.id,
        directory_id=file.directory_id,
        file_id=file.id,
        request=request,
    )
    session.commit()
    return ok(serialize_file(file, resolve_directory_permissions(session, user, directory)))


@router.post("/files/{file_id}/move")
def move_file(
    file_id: str,
    payload: FileMoveRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    file = get_file_or_404(session, file_id)
    source_directory = get_directory_or_404(session, file.directory_id)
    target_directory = get_directory_or_404(session, payload.target_directory_id)
    require_directory_permission(session, user, source_directory, "can_manage")
    require_directory_permission(session, user, target_directory, "can_upload")
    ensure_unique_file_name(session, target_directory.id, file.original_name, exclude_id=file.id)
    file.directory_id = target_directory.id
    file.updated_by = user.id
    write_audit_log(
        session,
        actor_id=user.id,
        action="file_move",
        target_type="file",
        target_id=file.id,
        directory_id=target_directory.id,
        file_id=file.id,
        request=request,
    )
    session.commit()
    return ok(serialize_file(file, resolve_directory_permissions(session, user, target_directory)))


@router.delete("/files/{file_id}", status_code=204)
def delete_file(
    file_id: str,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    file = get_file_or_404(session, file_id)
    directory = get_directory_or_404(session, file.directory_id)
    require_directory_permission(session, user, directory, "can_manage")
    file.status = "deleted"
    file.deleted_at = datetime.now(UTC)
    file.deleted_by = user.id
    write_audit_log(
        session,
        actor_id=user.id,
        action="file_delete",
        target_type="file",
        target_id=file.id,
        directory_id=file.directory_id,
        file_id=file.id,
        request=request,
    )
    session.commit()
    return None


@router.get("/files/{file_id}/download")
def download_file(
    file_id: str,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    file = get_file_or_404(session, file_id)
    storage = resolve_file_storage(request, session, file)
    directory = get_directory_or_404(session, file.directory_id)
    require_directory_permission(session, user, directory, "can_download")
    write_audit_log(
        session,
        actor_id=user.id,
        action="file_download",
        target_type="file",
        target_id=file.id,
        directory_id=file.directory_id,
        file_id=file.id,
        request=request,
    )
    session.commit()
    return FileResponse(storage.open_stream(file.storage_key), filename=file.original_name)


@router.get("/files/{file_id}/preview")
def preview_file(
    file_id: str,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    file = get_file_or_404(session, file_id)
    directory = get_directory_or_404(session, file.directory_id)
    require_directory_permission(session, user, directory, "can_read")
    return ok(
        {
            "preview_status": file.preview_status,
            "preview_stream_url": f"/api/v1/files/{file.id}/preview/content"
            if file.preview_status == "ready"
            else None,
            "preview_error": file.preview_error,
        }
    )


@router.get("/files/{file_id}/preview/content")
def preview_content(
    file_id: str,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    file = get_file_or_404(session, file_id)
    storage = resolve_file_storage(request, session, file)
    directory = get_directory_or_404(session, file.directory_id)
    require_directory_permission(session, user, directory, "can_read")
    if file.preview_status != "ready" or not file.preview_storage_key:
        raise ApiError(409, "PREVIEW_NOT_READY", "预览文件尚未就绪")
    return FileResponse(
        storage.open_stream(file.preview_storage_key),
        filename=f"{Path(file.original_name).stem}.pdf",
    )


@router.post("/files/{file_id}/preview/retry")
def retry_preview(
    file_id: str,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    settings = get_runtime_settings(request)
    file = get_file_or_404(session, file_id)
    directory = get_directory_or_404(session, file.directory_id)
    permissions = require_directory_permission(session, user, directory, "can_manage")
    if file.preview_status != "failed":
        raise ApiError(409, "PREVIEW_NOT_FAILED", "只有失败的预览任务可以重试")
    if file.extension not in PREVIEWABLE_OFFICE_EXTENSIONS:
        raise ApiError(400, "PREVIEW_NOT_SUPPORTED", "该文件类型不支持预览重试")
    file.preview_status = "pending"
    file.preview_error = None
    session.add(PreviewJob(file_id=file.id, status="pending", created_by=user.id))
    write_audit_log(
        session,
        actor_id=user.id,
        action="preview_retry",
        target_type="file",
        target_id=file.id,
        directory_id=file.directory_id,
        file_id=file.id,
        request=request,
    )
    session.commit()
    enqueue_preview(file.id, settings.storage_root, file.storage_directory_id)
    return ok(serialize_file(file, permissions))
