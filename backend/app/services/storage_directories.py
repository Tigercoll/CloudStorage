from __future__ import annotations

from pathlib import Path

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import File, StorageDirectory
from app.storage.local import LocalStorageProvider


def validate_absolute_path(path: str | Path) -> Path:
    resolved = Path(path).expanduser()
    if not resolved.is_absolute():
        raise ValueError("Storage path must be absolute.")
    return resolved


def ensure_storage_subdirs(path: str | Path) -> LocalStorageProvider:
    provider = LocalStorageProvider(str(validate_absolute_path(path)))
    provider.ensure_dirs()
    return provider


def check_storage_directory(path: str | Path) -> dict[str, str | bool | None]:
    resolved = validate_absolute_path(path)
    try:
        provider = ensure_storage_subdirs(resolved)
        probe = provider.uploads_root / ".write_probe"
        probe.write_bytes(b"ok")
        probe.unlink(missing_ok=True)
        return {
            "absolute_path": str(resolved),
            "is_writable": True,
            "last_error": None,
        }
    except Exception as exc:  # pragma: no cover - defensive branch
        return {
            "absolute_path": str(resolved),
            "is_writable": False,
            "last_error": str(exc),
        }


def get_current_storage_directory(session: Session) -> StorageDirectory | None:
    return session.scalar(
        select(StorageDirectory)
        .where(
            StorageDirectory.status == "active",
            StorageDirectory.is_current.is_(True),
        )
        .order_by(StorageDirectory.updated_at.desc())
    )


def get_storage_provider_for_directory(storage_directory: StorageDirectory) -> LocalStorageProvider:
    return ensure_storage_subdirs(storage_directory.absolute_path)


def get_storage_provider_by_id(
    session: Session,
    storage_directory_id: str | None,
) -> LocalStorageProvider | None:
    if not storage_directory_id:
        return None
    storage_directory = session.get(StorageDirectory, storage_directory_id)
    if not storage_directory:
        return None
    return get_storage_provider_for_directory(storage_directory)


def get_storage_provider_for_file(session: Session, file: File) -> LocalStorageProvider | None:
    provider = get_storage_provider_by_id(session, file.storage_directory_id)
    if provider is not None:
        return provider
    current_storage_directory = get_current_storage_directory(session)
    if current_storage_directory is None:
        return None
    return get_storage_provider_for_directory(current_storage_directory)


def storage_directory_has_persisted_files(
    session: Session,
    storage_directory: StorageDirectory,
) -> bool:
    filters = [File.storage_directory_id == storage_directory.id]
    if storage_directory.is_current:
        filters.append(File.storage_directory_id.is_(None))
    return (
        session.scalar(
            select(File.id).where(or_(*filters)).limit(1)
        )
        is not None
    )
