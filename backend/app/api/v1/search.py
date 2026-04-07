from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.database import get_db_session
from app.core.responses import ok
from app.models import Directory, File, FileTag, Tag, User
from app.services.permissions import resolve_directory_permissions

router = APIRouter(tags=["search"])


@router.get("/search")
def search(
    q: str,
    type: str = "all",
    directory_id: str | None = None,
    tag: list[str] | None = Query(default=None),
    page: int = 1,
    page_size: int = 50,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    results: list[dict] = []
    if type in {"all", "directory"}:
        query = (
            select(Directory)
            .where(Directory.status == "active", Directory.name.like(f"%{q}%"))
            .order_by(Directory.updated_at.desc())
        )
        directories = session.scalars(query).all()
        for directory in directories:
            permissions = resolve_directory_permissions(session, user, directory)
            if any(role.code == "system_admin" for role in user.roles) or permissions.get("can_list"):
                results.append(
                    {
                        "id": directory.id,
                        "type": "directory",
                        "name": directory.name,
                        "full_path_cache": directory.full_path_cache,
                    }
                )
    if type in {"all", "file"}:
        query = select(File).where(File.status == "active", File.original_name.like(f"%{q}%"))
        if directory_id:
            query = query.where(File.directory_id == directory_id)
        if tag:
            query = (
                query.join(FileTag, FileTag.file_id == File.id)
                .join(Tag, Tag.id == FileTag.tag_id)
                .where(Tag.name.in_(tag))
                .distinct()
            )
        query = query.order_by(File.updated_at.desc())
        files = session.scalars(query).all()
        for file in files:
            directory = session.get(Directory, file.directory_id)
            permissions = resolve_directory_permissions(session, user, directory)
            if any(role.code == "system_admin" for role in user.roles) or permissions.get("can_list"):
                results.append(
                    {
                        "id": file.id,
                        "type": "file",
                        "name": file.original_name,
                        "directory_id": file.directory_id,
                        "preview_status": file.preview_status,
                    }
                )
    start = (page - 1) * page_size
    return ok(results[start : start + page_size], meta={"page": page, "page_size": page_size, "total": len(results)})
