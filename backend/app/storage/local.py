from __future__ import annotations

import hashlib
import shutil
from pathlib import Path


class LocalStorageProvider:
    def __init__(self, root: str):
        self.root = Path(root)
        self.originals_root = self.root / "originals"
        self.previews_root = self.root / "previews"
        self.uploads_root = self.root / "uploads"
        self.ensure_dirs()

    def ensure_dirs(self):
        self.originals_root.mkdir(parents=True, exist_ok=True)
        self.previews_root.mkdir(parents=True, exist_ok=True)
        self.uploads_root.mkdir(parents=True, exist_ok=True)

    def build_path(self, base: str, object_id: str, extension: str) -> str:
        extension = extension.lstrip(".")
        suffix = f".{extension}" if extension else ""
        return f"{base}/{object_id[:2]}/{object_id[2:4]}/{object_id}{suffix}"

    def absolute_path(self, relative_path: str) -> Path:
        return self.root / relative_path

    def save_part(self, upload_session_id: str, part_number: int, content: bytes) -> str:
        session_dir = self.uploads_root / upload_session_id
        session_dir.mkdir(parents=True, exist_ok=True)
        part_path = session_dir / f"part_{part_number}"
        part_path.write_bytes(content)
        return str(part_path.relative_to(self.root)).replace("\\", "/")

    def merge_parts(self, upload_session_id: str, total_parts: int, destination_relative_path: str):
        destination = self.absolute_path(destination_relative_path)
        destination.parent.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256()
        total_size = 0
        with destination.open("wb") as outfile:
            for part_number in range(1, total_parts + 1):
                part_path = self.uploads_root / upload_session_id / f"part_{part_number}"
                data = part_path.read_bytes()
                outfile.write(data)
                digest.update(data)
                total_size += len(data)
        return destination_relative_path, digest.hexdigest(), total_size

    def copy_object(self, source_relative_path: str, destination_relative_path: str) -> str:
        source = self.absolute_path(source_relative_path)
        destination = self.absolute_path(destination_relative_path)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
        return destination_relative_path

    def open_stream(self, relative_path: str) -> Path:
        return self.absolute_path(relative_path)

    def delete_object(self, relative_path: str | None):
        if not relative_path:
            return
        path = self.absolute_path(relative_path)
        if path.exists():
            path.unlink()

    def exists(self, relative_path: str | None) -> bool:
        return bool(relative_path) and self.absolute_path(relative_path).exists()
