from __future__ import annotations

import json

from fastapi import APIRouter, Depends, Request
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.v1.deps import get_current_admin
from app.core.database import get_db_session
from app.core.errors import ApiError
from app.core.responses import ok
from app.models import AuditLog, Directory, File, Role, User
from app.schemas.dto import CreateUserRequest, ResetPasswordRequest, UpdateUserRequest
from app.services.audit import write_audit_log
from app.services.security import get_password_hash

router = APIRouter(prefix="/admin", tags=["admin"])


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "status": user.status,
        "roles": [role.code for role in user.roles],
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
        "created_at": user.created_at.isoformat(),
    }


@router.get("/roles")
def list_roles(session: Session = Depends(get_db_session), _: User = Depends(get_current_admin)):
    roles = session.scalars(select(Role).order_by(Role.code.asc())).all()
    return ok([{"id": role.id, "code": role.code, "name": role.name} for role in roles])


@router.get("/users")
def list_users(
    keyword: str | None = None,
    status: str | None = None,
    role_code: str | None = None,
    session: Session = Depends(get_db_session),
    _: User = Depends(get_current_admin),
):
    query = select(User).options(selectinload(User.roles)).order_by(User.created_at.desc())
    if keyword:
        like = f"%{keyword}%"
        query = query.where(or_(User.username.like(like), User.display_name.like(like)))
    if status:
        query = query.where(User.status == status)
    users = session.scalars(query).all()
    if role_code:
        users = [user for user in users if role_code in {role.code for role in user.roles}]
    return ok([serialize_user(user) for user in users])


@router.post("/users", status_code=201)
def create_user(
    payload: CreateUserRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    admin: User = Depends(get_current_admin),
):
    if session.scalar(select(User).where(User.username == payload.username)):
        raise ApiError(409, "USERNAME_EXISTS", "Username already exists.")
    roles = session.scalars(select(Role).where(Role.code.in_(payload.role_codes))).all()
    if len(roles) != len(set(payload.role_codes)):
        raise ApiError(400, "INVALID_ROLE", "One or more role codes are invalid.")
    user = User(
        username=payload.username,
        display_name=payload.display_name,
        password_hash=get_password_hash(payload.password),
        status="active",
        created_by=admin.id,
        updated_by=admin.id,
    )
    user.roles = roles
    session.add(user)
    session.flush()
    write_audit_log(
        session,
        actor_id=admin.id,
        action="user_create",
        target_type="user",
        target_id=user.id,
        request=request,
    )
    session.commit()
    session.refresh(user)
    return ok(serialize_user(user), status_code=201)


@router.patch("/users/{user_id}")
def update_user(
    user_id: str,
    payload: UpdateUserRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    admin: User = Depends(get_current_admin),
):
    user = session.scalar(select(User).options(selectinload(User.roles)).where(User.id == user_id))
    if not user:
        raise ApiError(404, "USER_NOT_FOUND", "User not found.")
    if payload.display_name is not None:
        user.display_name = payload.display_name
    if payload.status is not None:
        user.status = payload.status
    if payload.role_codes is not None:
        roles = session.scalars(select(Role).where(Role.code.in_(payload.role_codes))).all()
        if len(roles) != len(set(payload.role_codes)):
            raise ApiError(400, "INVALID_ROLE", "One or more role codes are invalid.")
        user.roles = roles
    user.updated_by = admin.id
    write_audit_log(
        session,
        actor_id=admin.id,
        action="user_update",
        target_type="user",
        target_id=user.id,
        request=request,
    )
    session.commit()
    return ok(serialize_user(user))


@router.post("/users/{user_id}/reset-password", status_code=204)
def reset_password(
    user_id: str,
    payload: ResetPasswordRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    admin: User = Depends(get_current_admin),
):
    user = session.get(User, user_id)
    if not user:
        raise ApiError(404, "USER_NOT_FOUND", "User not found.")
    user.password_hash = get_password_hash(payload.new_password)
    user.updated_by = admin.id
    write_audit_log(
        session,
        actor_id=admin.id,
        action="password_reset",
        target_type="user",
        target_id=user.id,
        request=request,
    )
    session.commit()
    return None


@router.get("/logs")
def list_logs(
    actor_id: str | None = None,
    action: str | None = None,
    target_type: str | None = None,
    result: str | None = None,
    page: int = 1,
    page_size: int = 50,
    session: Session = Depends(get_db_session),
    _: User = Depends(get_current_admin),
):
    query = select(AuditLog).order_by(AuditLog.created_at.desc())
    if actor_id:
        query = query.where(AuditLog.actor_id == actor_id)
    if action:
        query = query.where(AuditLog.action == action)
    if target_type:
        query = query.where(AuditLog.target_type == target_type)
    if result:
        query = query.where(AuditLog.result == result)
    logs = session.scalars(query.offset((page - 1) * page_size).limit(page_size)).all()
    return ok(
        [
            {
                "id": log.id,
                "actor_id": log.actor_id,
                "action": log.action,
                "target_type": log.target_type,
                "target_id": log.target_id,
                "result": log.result,
                "ip_address": log.ip_address,
                "extra": json.loads(log.extra_json or "{}"),
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
    )


@router.get("/recycle-bin")
def recycle_bin(
    target_type: str | None = None,
    keyword: str | None = None,
    page: int = 1,
    page_size: int = 50,
    session: Session = Depends(get_db_session),
    _: User = Depends(get_current_admin),
):
    items: list[dict] = []
    if target_type in (None, "file"):
        file_query = select(File).where(File.status == "deleted")
        if keyword:
            file_query = file_query.where(File.original_name.like(f"%{keyword}%"))
        files = session.scalars(file_query).all()
        items.extend(
            {
                "id": file.id,
                "target_type": "file",
                "name": file.original_name,
                "original_path": file.storage_key,
                "deleted_by": file.deleted_by,
                "deleted_at": file.deleted_at.isoformat() if file.deleted_at else None,
                "size_bytes": file.size_bytes,
            }
            for file in files
        )
    if target_type in (None, "directory"):
        directory_query = select(Directory).where(Directory.status == "deleted")
        if keyword:
            directory_query = directory_query.where(Directory.name.like(f"%{keyword}%"))
        directories = session.scalars(directory_query).all()
        items.extend(
            {
                "id": directory.id,
                "target_type": "directory",
                "name": directory.name,
                "original_path": directory.full_path_cache,
                "deleted_by": directory.deleted_by,
                "deleted_at": directory.deleted_at.isoformat() if directory.deleted_at else None,
            }
            for directory in directories
        )
    items.sort(key=lambda item: item.get("deleted_at") or "", reverse=True)
    start = (page - 1) * page_size
    return ok(items[start : start + page_size])


@router.post("/recycle-bin/{target_type}/{target_id}/restore")
def restore_item(
    target_type: str,
    target_id: str,
    request: Request,
    session: Session = Depends(get_db_session),
    admin: User = Depends(get_current_admin),
):
    if target_type == "file":
        item = session.scalar(select(File).where(File.id == target_id, File.status == "deleted"))
        if not item:
            raise ApiError(404, "FILE_NOT_FOUND", "File not found.")
        parent = session.get(Directory, item.directory_id)
        if not parent or parent.status != "active":
            raise ApiError(409, "PARENT_NOT_FOUND", "Parent directory not found.")
        item.status = "active"
        item.deleted_at = None
        item.deleted_by = None
    elif target_type == "directory":
        item = session.scalar(
            select(Directory).where(Directory.id == target_id, Directory.status == "deleted")
        )
        if not item:
            raise ApiError(404, "DIRECTORY_NOT_FOUND", "Directory not found.")
        if item.parent_id:
            parent = session.get(Directory, item.parent_id)
            if not parent or parent.status != "active":
                raise ApiError(409, "PARENT_NOT_FOUND", "Parent directory not found.")
        item.status = "active"
        item.deleted_at = None
        item.deleted_by = None
    else:
        raise ApiError(400, "INVALID_TARGET_TYPE", "Unsupported recycle-bin target type.")
    write_audit_log(
        session,
        actor_id=admin.id,
        action="restore",
        target_type=target_type,
        target_id=target_id,
        request=request,
    )
    session.commit()
    return ok({"id": target_id, "target_type": target_type})


@router.delete("/recycle-bin/{target_type}/{target_id}", status_code=204)
def purge_item(
    target_type: str,
    target_id: str,
    request: Request,
    session: Session = Depends(get_db_session),
    admin: User = Depends(get_current_admin),
):
    storage = request.app.state.storage
    if target_type == "file":
        item = session.scalar(select(File).where(File.id == target_id, File.status == "deleted"))
        if not item:
            raise ApiError(404, "FILE_NOT_FOUND", "File not found.")
        original_key = item.storage_key
        preview_key = item.preview_storage_key
        session.delete(item)
        storage.delete_object(original_key)
        storage.delete_object(preview_key)
    elif target_type == "directory":
        item = session.scalar(
            select(Directory).where(Directory.id == target_id, Directory.status == "deleted")
        )
        if not item:
            raise ApiError(404, "DIRECTORY_NOT_FOUND", "Directory not found.")
        deleted_directories = session.scalars(
            select(Directory)
            .where(
                or_(
                    Directory.id == item.id,
                    Directory.full_path_cache.like(f"{item.full_path_cache}/%"),
                ),
                Directory.status == "deleted",
            )
            .order_by(Directory.depth.desc())
        ).all()
        directory_ids = [directory.id for directory in deleted_directories]
        deleted_files = []
        if directory_ids:
            deleted_files = session.scalars(
                select(File).where(
                    File.directory_id.in_(directory_ids),
                    File.status == "deleted",
                )
            ).all()
        for deleted_file in deleted_files:
            storage.delete_object(deleted_file.storage_key)
            storage.delete_object(deleted_file.preview_storage_key)
            session.delete(deleted_file)
        for deleted_directory in deleted_directories:
            session.delete(deleted_directory)
    else:
        raise ApiError(400, "INVALID_TARGET_TYPE", "Unsupported recycle-bin target type.")
    write_audit_log(
        session,
        actor_id=admin.id,
        action="purge",
        target_type=target_type,
        target_id=target_id,
        request=request,
    )
    session.commit()
    return None
