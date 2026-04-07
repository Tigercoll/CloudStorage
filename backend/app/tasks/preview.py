from pathlib import Path
import shutil
import subprocess

from sqlalchemy import select

from app.core.database import SessionLocal
from app.models import File, PreviewJob
from app.storage.local import LocalStorageProvider
from app.tasks.celery_app import celery_app


def enqueue_preview(file_id: str, storage_root: str) -> None:
    try:
        convert_office_to_pdf.delay(file_id=file_id, storage_root=storage_root)
    except Exception:
        # Keep upload/retry APIs responsive even if the broker is temporarily unavailable.
        return


@celery_app.task(name="preview.convert")
def convert_office_to_pdf(file_id: str, storage_root: str):
    if SessionLocal is None:
        return
    storage = LocalStorageProvider(storage_root)
    with SessionLocal() as session:
        file = session.scalar(select(File).where(File.id == file_id))
        if not file:
            return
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
