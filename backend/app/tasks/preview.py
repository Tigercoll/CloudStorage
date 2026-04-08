from pathlib import Path
import shutil
import subprocess

from sqlalchemy import select

from app.core import database as db
from app.core.config import get_settings
from app.models import File, PreviewJob
from app.services.storage_directories import get_storage_provider_for_file
from app.storage.local import LocalStorageProvider
from app.tasks.celery_app import celery_app


def enqueue_preview(file_id: str, storage_root: str, storage_directory_id: str | None = None) -> None:
    try:
        convert_office_to_pdf.apply_async(
            kwargs={
                "file_id": file_id,
                "storage_root": storage_root,
                "storage_directory_id": storage_directory_id,
            },
            retry=False,
            ignore_result=True,
        )
    except Exception:
        # Keep upload/retry APIs responsive even if the broker is temporarily unavailable.
        return


@celery_app.task(name="preview.convert")
def convert_office_to_pdf(file_id: str, storage_root: str, storage_directory_id: str | None = None):
    if db.SessionLocal is None:
        db.configure_database(get_settings())
    if db.SessionLocal is None:
        return
    with db.SessionLocal() as session:
        file = session.scalar(select(File).where(File.id == file_id))
        if not file:
            return
        storage = get_storage_provider_for_file(session, file) or LocalStorageProvider(storage_root)
        job = session.scalar(
            select(PreviewJob).where(PreviewJob.file_id == file_id).order_by(PreviewJob.created_at.desc())
        )
        if not job:
            return
        job.status = "processing"
        session.commit()
        source = storage.open_stream(file.storage_key)
        target = storage.absolute_path(storage.build_path("previews", file.id, "pdf"))
        target.parent.mkdir(parents=True, exist_ok=True)
        if file.extension == "pdf":
            shutil.copy2(source, target)
            file.preview_storage_key = str(target.relative_to(storage.root)).replace("\\", "/")
            file.preview_status = "ready"
            job.status = "ready"
            session.commit()
            return
        try:
            subprocess.run(
                ["libreoffice", "--headless", "--convert-to", "pdf", "--outdir", str(target.parent), str(source)],
                check=True,
                capture_output=True,
            )
            converted = target.parent / f"{Path(file.original_name).stem}.pdf"
            if converted.exists() and converted != target:
                converted.replace(target)
            file.preview_storage_key = str(target.relative_to(storage.root)).replace("\\", "/")
            file.preview_status = "ready"
            file.preview_error = None
            job.status = "ready"
        except Exception as exc:
            file.preview_status = "failed"
            file.preview_error = str(exc)
            job.status = "failed"
            job.error_message = str(exc)
        session.commit()
