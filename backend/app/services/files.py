from pathlib import Path

from app.models import File, PreviewJob, UploadSession
from app.storage.local import LocalStorageProvider

PREVIEWABLE_PDF_EXTENSIONS = {"pdf"}
PREVIEWABLE_OFFICE_EXTENSIONS = {"doc", "docx", "xls", "xlsx", "ppt", "pptx"}


def split_extension(filename: str) -> str:
    return Path(filename).suffix.lower().lstrip(".")


def determine_preview_status(extension: str, size_bytes: int, preview_max_size_mb: int) -> str:
    if extension in PREVIEWABLE_PDF_EXTENSIONS:
        return "ready"
    if extension in PREVIEWABLE_OFFICE_EXTENSIONS and size_bytes <= preview_max_size_mb * 1024 * 1024:
        return "pending"
    return "none"


def finalize_upload(
    *,
    upload_session: UploadSession,
    storage: LocalStorageProvider,
    actor_id: str,
    preview_max_size_mb: int,
) -> tuple[File, PreviewJob | None]:
    extension = upload_session.extension.lower()
    file_id = upload_session.id
    storage_key = storage.build_path("originals", file_id, extension)
    storage_key, sha256, size_bytes = storage.merge_parts(
        upload_session.id,
        upload_session.total_parts,
        storage_key,
    )
    preview_status = determine_preview_status(extension, size_bytes, preview_max_size_mb)
    preview_storage_key = None
    preview_job = None
    if preview_status == "ready":
        preview_storage_key = storage.build_path("previews", file_id, "pdf")
        storage.copy_object(storage_key, preview_storage_key)
    elif preview_status == "pending":
        preview_job = PreviewJob(file_id=file_id, status="pending", created_by=actor_id)

    file = File(
        id=file_id,
        directory_id=upload_session.directory_id,
        storage_directory_id=upload_session.storage_directory_id,
        original_name=upload_session.original_name,
        extension=extension,
        mime_type=upload_session.mime_type,
        size_bytes=size_bytes,
        sha256=sha256,
        storage_key=storage_key,
        preview_status=preview_status,
        preview_storage_key=preview_storage_key,
        uploaded_by=actor_id,
        updated_by=actor_id,
    )
    upload_session.status = "completed"
    upload_session.uploaded_parts_count = upload_session.total_parts
    upload_session.sha256 = sha256
    return file, preview_job
