from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models import Directory, DirectoryGrant, File, User

PERMISSION_FIELDS = ("can_list", "can_read", "can_upload", "can_download", "can_manage")


def is_admin(user: User) -> bool:
    return any(role.code == "system_admin" for role in user.roles)


def build_path(parent: Directory | None, name: str) -> tuple[str, int]:
    if parent is None:
        return f"/{name}", 0
    return f"{parent.full_path_cache.rstrip('/')}/{name}", parent.depth + 1


def ensure_unique_directory_name(
    session: Session,
    parent_id: str | None,
    name: str,
    exclude_id: str | None = None,
):
    query = select(Directory).where(
        Directory.parent_id == parent_id,
        Directory.name == name,
        Directory.status == "active",
    )
    if exclude_id:
        query = query.where(Directory.id != exclude_id)
    if session.scalar(query):
        raise ApiError(409, "NAME_CONFLICT", "同目录下名称重复")


def ensure_unique_file_name(
    session: Session,
    directory_id: str,
    name: str,
    exclude_id: str | None = None,
):
    query = select(File).where(
        File.directory_id == directory_id,
        File.original_name == name,
        File.status == "active",
    )
    if exclude_id:
        query = query.where(File.id != exclude_id)
    if session.scalar(query):
        raise ApiError(409, "NAME_CONFLICT", "同目录下名称重复")


def get_directory_or_404(session: Session, directory_id: str, include_deleted: bool = False) -> Directory:
    query = select(Directory).where(Directory.id == directory_id)
    if not include_deleted:
        query = query.where(Directory.status == "active")
    directory = session.scalar(query)
    if not directory:
        raise ApiError(404, "DIRECTORY_NOT_FOUND", "目录不存在")
    return directory


def get_file_or_404(session: Session, file_id: str, include_deleted: bool = False) -> File:
    query = select(File).where(File.id == file_id)
    if not include_deleted:
        query = query.where(File.status == "active")
    file = session.scalar(query)
    if not file:
        raise ApiError(404, "FILE_NOT_FOUND", "文件不存在")
    return file


def collect_directory_chain(session: Session, directory: Directory) -> list[Directory]:
    chain: list[Directory] = []
    current = directory
    while current is not None:
        chain.append(current)
        current = session.get(Directory, current.parent_id) if current.parent_id else None
    return chain


def resolve_directory_permissions(session: Session, user: User, directory: Directory | None) -> dict[str, bool]:
    if is_admin(user):
        return {field: True for field in PERMISSION_FIELDS}
    if directory is None:
        return {field: False for field in PERMISSION_FIELDS}

    role_ids = [role.id for role in user.roles]
    resolved: dict[str, bool | None] = {field: None for field in PERMISSION_FIELDS}
    for current in collect_directory_chain(session, directory):
        grants = session.scalars(
            select(DirectoryGrant).where(DirectoryGrant.directory_id == current.id)
        ).all()
        user_grant = next((grant for grant in grants if grant.user_id == user.id), None)
        role_grants = [grant for grant in grants if grant.role_id in role_ids]

        for field in PERMISSION_FIELDS:
            if resolved[field] is not None:
                continue
            if user_grant is not None:
                resolved[field] = bool(getattr(user_grant, field))
                continue
            if role_grants:
                resolved[field] = any(bool(getattr(grant, field)) for grant in role_grants)

    return {field: bool(value) for field, value in resolved.items()}


def require_directory_permission(
    session: Session,
    user: User,
    directory: Directory,
    permission: str,
) -> dict[str, bool]:
    permissions = resolve_directory_permissions(session, user, directory)
    if not permissions.get(permission):
        raise ApiError(403, "FORBIDDEN", "没有足够权限访问该目录")
    return permissions


def serialize_permissions(permissions: dict[str, bool]) -> dict[str, bool]:
    return {field: bool(permissions.get(field, False)) for field in PERMISSION_FIELDS}


def visible_directories(session: Session, user: User) -> list[Directory]:
    directories = session.scalars(
        select(Directory).where(Directory.status == "active").order_by(Directory.full_path_cache)
    ).all()
    if is_admin(user):
        return directories
    return [
        directory
        for directory in directories
        if resolve_directory_permissions(session, user, directory).get("can_list")
    ]
