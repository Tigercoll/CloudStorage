from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_admin, get_current_user
from app.core.database import get_db_session
from app.core.errors import ApiError
from app.core.responses import ok
from app.models import Directory, DirectoryGrant, File, User
from app.schemas.dto import (
    DirectoryCreateRequest,
    DirectoryGrantRequest,
    DirectoryMoveRequest,
    DirectoryUpdateRequest,
)
from app.services.audit import write_audit_log
from app.services.permissions import (
    build_path,
    ensure_unique_directory_name,
    get_directory_or_404,
    require_directory_permission,
    resolve_directory_permissions,
    serialize_permissions,
    visible_directories,
)

router = APIRouter(prefix="/directories", tags=["directories"])


def serialize_directory(directory: Directory, permissions: dict[str, bool] | None = None) -> dict:
    return {
        "id": directory.id,
        "parent_id": directory.parent_id,
        "name": directory.name,
        "full_path_cache": directory.full_path_cache,
        "depth": directory.depth,
        "permissions": serialize_permissions(permissions or {}),
    }


def recalculate_descendant_paths(
    session: Session, old_prefix: str, new_prefix: str, *, updated_by: str
) -> None:
    descendants = session.scalars(
        select(Directory).where(Directory.full_path_cache.like(f"{old_prefix}/%"))
    ).all()
    for item in descendants:
        suffix = item.full_path_cache.removeprefix(old_prefix)
        item.full_path_cache = f"{new_prefix}{suffix}"
        item.depth = max(item.full_path_cache.count("/") - 1, 0)
        item.updated_by = updated_by


def build_tree_items(directories: list[Directory], session: Session, user: User):
    items = {
        directory.id: serialize_directory(
            directory,
            resolve_directory_permissions(session, user, directory),
        )
        | {"children": []}
        for directory in directories
    }
    roots = []
    for directory in directories:
        node = items[directory.id]
        if directory.parent_id and directory.parent_id in items:
            items[directory.parent_id]["children"].append(node)
        else:
            roots.append(node)
    for node in items.values():
        node["children"].sort(key=lambda child: child["name"])
    roots.sort(key=lambda child: child["name"])
    return roots


@router.get("/tree")
def tree(
    root_id: str | None = None,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    directories = visible_directories(session, user)
    if root_id:
        root = session.get(Directory, root_id)
        if not root:
            raise ApiError(404, "DIRECTORY_NOT_FOUND", "目录不存在")
        directories = [
            directory
            for directory in directories
            if directory.id == root_id or directory.full_path_cache.startswith(root.full_path_cache + "/")
        ]
    return ok(build_tree_items(directories, session, user))


@router.get("/{directory_id}/children")
def children(
    directory_id: str,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    directory = get_directory_or_404(session, directory_id)
    permissions = require_directory_permission(session, user, directory, "can_list")
    child_dirs = session.scalars(
        select(Directory)
        .where(Directory.parent_id == directory.id, Directory.status == "active")
        .order_by(Directory.name)
    ).all()
    if not any(role.code == "system_admin" for role in user.roles):
        child_dirs = [
            item
            for item in child_dirs
            if resolve_directory_permissions(session, user, item).get("can_list")
        ]
    files = session.scalars(
        select(File)
        .where(File.directory_id == directory.id, File.status == "active")
        .order_by(File.original_name)
    ).all()
    breadcrumb_chain = []
    current = directory
    while current:
        breadcrumb_chain.append({"id": current.id, "name": current.name})
        current = session.get(Directory, current.parent_id) if current.parent_id else None
    breadcrumb_chain.reverse()
    return ok(
        {
            "breadcrumb": breadcrumb_chain,
            "permissions": serialize_permissions(permissions),
            "directories": [
                serialize_directory(item, resolve_directory_permissions(session, user, item))
                for item in child_dirs
            ],
            "files": [
                {
                    "id": item.id,
                    "name": item.original_name,
                    "extension": item.extension,
                    "size_bytes": item.size_bytes,
                    "preview_status": item.preview_status,
                    "updated_at": item.updated_at.isoformat(),
                }
                for item in files
            ],
        },
        meta={"page": 1, "page_size": len(files) + len(child_dirs), "total": len(files) + len(child_dirs)},
    )


@router.post("", status_code=201)
def create_directory(
    payload: DirectoryCreateRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    parent = None
    if payload.parent_id:
        parent = get_directory_or_404(session, payload.parent_id)
        require_directory_permission(session, user, parent, "can_upload")
    elif not any(role.code == "system_admin" for role in user.roles):
        raise ApiError(403, "FORBIDDEN", "仅管理员可创建顶级目录")
    ensure_unique_directory_name(session, payload.parent_id, payload.name)
    full_path, depth = build_path(parent, payload.name)
    directory = Directory(
        parent_id=payload.parent_id,
        name=payload.name,
        full_path_cache=full_path,
        depth=depth,
        created_by=user.id,
        updated_by=user.id,
    )
    session.add(directory)
    session.flush()
    write_audit_log(
        session,
        actor_id=user.id,
        action="directory_create",
        target_type="directory",
        target_id=directory.id,
        directory_id=directory.id,
        request=request,
    )
    session.commit()
    session.refresh(directory)
    return ok(
        serialize_directory(directory, resolve_directory_permissions(session, user, directory)),
        status_code=201,
    )


@router.patch("/{directory_id}")
def rename_directory(
    directory_id: str,
    payload: DirectoryUpdateRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    directory = get_directory_or_404(session, directory_id)
    require_directory_permission(session, user, directory, "can_manage")
    old_path = directory.full_path_cache
    ensure_unique_directory_name(session, directory.parent_id, payload.name, exclude_id=directory.id)
    directory.name = payload.name
    parent = session.get(Directory, directory.parent_id) if directory.parent_id else None
    directory.full_path_cache, directory.depth = build_path(parent, payload.name)
    directory.updated_by = user.id
    recalculate_descendant_paths(
        session, old_path, directory.full_path_cache, updated_by=user.id
    )
    write_audit_log(
        session,
        actor_id=user.id,
        action="directory_rename",
        target_type="directory",
        target_id=directory.id,
        directory_id=directory.id,
        request=request,
    )
    session.commit()
    return ok(serialize_directory(directory, resolve_directory_permissions(session, user, directory)))


@router.post("/{directory_id}/move")
def move_directory(
    directory_id: str,
    payload: DirectoryMoveRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    directory = get_directory_or_404(session, directory_id)
    require_directory_permission(session, user, directory, "can_manage")
    target_parent = get_directory_or_404(session, payload.target_parent_id) if payload.target_parent_id else None
    old_path = directory.full_path_cache
    if target_parent is not None:
        require_directory_permission(session, user, target_parent, "can_upload")
        if target_parent.id == directory.id or target_parent.full_path_cache.startswith(
            f"{old_path}/"
        ):
            raise ApiError(
                409,
                "INVALID_MOVE_TARGET",
                "Cannot move a directory into itself or one of its descendants.",
            )
    ensure_unique_directory_name(session, payload.target_parent_id, directory.name, exclude_id=directory.id)
    directory.parent_id = payload.target_parent_id
    directory.full_path_cache, directory.depth = build_path(target_parent, directory.name)
    directory.updated_by = user.id
    recalculate_descendant_paths(
        session, old_path, directory.full_path_cache, updated_by=user.id
    )
    write_audit_log(
        session,
        actor_id=user.id,
        action="directory_move",
        target_type="directory",
        target_id=directory.id,
        directory_id=directory.id,
        request=request,
    )
    session.commit()
    return ok(serialize_directory(directory, resolve_directory_permissions(session, user, directory)))


@router.delete("/{directory_id}", status_code=204)
def delete_directory(
    directory_id: str,
    request: Request,
    session: Session = Depends(get_db_session),
    user: User = Depends(get_current_user),
):
    directory = get_directory_or_404(session, directory_id)
    require_directory_permission(session, user, directory, "can_manage")
    now = datetime.now(UTC)
    descendants = session.scalars(
        select(Directory).where(
            Directory.full_path_cache.like(f"{directory.full_path_cache}%"),
            Directory.status == "active",
        )
    ).all()
    for item in descendants:
        item.status = "deleted"
        item.deleted_at = now
        item.deleted_by = user.id
    descendant_ids = [item.id for item in descendants]
    files = session.scalars(
        select(File).where(File.directory_id.in_(descendant_ids), File.status == "active")
    ).all()
    for file in files:
        file.status = "deleted"
        file.deleted_at = now
        file.deleted_by = user.id
    write_audit_log(
        session,
        actor_id=user.id,
        action="directory_delete",
        target_type="directory",
        target_id=directory.id,
        directory_id=directory.id,
        request=request,
    )
    session.commit()
    return None


@router.get("/{directory_id}/grants")
def list_grants(
    directory_id: str,
    session: Session = Depends(get_db_session),
    _: User = Depends(get_current_admin),
):
    get_directory_or_404(session, directory_id)
    grants = session.scalars(select(DirectoryGrant).where(DirectoryGrant.directory_id == directory_id)).all()
    return ok(
        [
            {
                "id": grant.id,
                "directory_id": grant.directory_id,
                "role_id": grant.role_id,
                "user_id": grant.user_id,
                "permissions": serialize_permissions(
                    {
                        "can_list": grant.can_list,
                        "can_read": grant.can_read,
                        "can_upload": grant.can_upload,
                        "can_download": grant.can_download,
                        "can_manage": grant.can_manage,
                    }
                ),
            }
            for grant in grants
        ]
    )


@router.post("/{directory_id}/grants", status_code=201)
def create_grant(
    directory_id: str,
    payload: DirectoryGrantRequest,
    request: Request,
    session: Session = Depends(get_db_session),
    admin: User = Depends(get_current_admin),
):
    get_directory_or_404(session, directory_id)
    existing = session.scalar(
        select(DirectoryGrant).where(
            DirectoryGrant.directory_id == directory_id,
            DirectoryGrant.user_id == payload.user_id,
            DirectoryGrant.role_id == payload.role_id,
        )
    )
    if existing:
        raise ApiError(409, "GRANT_EXISTS", "授权已存在")
    grant = DirectoryGrant(
        directory_id=directory_id,
        role_id=payload.role_id,
        user_id=payload.user_id,
        created_by=admin.id,
        **payload.permissions.model_dump(),
    )
    session.add(grant)
    session.flush()
    write_audit_log(
        session,
        actor_id=admin.id,
        action="grant_create",
        target_type="grant",
        target_id=grant.id,
        directory_id=directory_id,
        request=request,
    )
    session.commit()
    return ok(
        {
            "id": grant.id,
            "directory_id": grant.directory_id,
            "role_id": grant.role_id,
            "user_id": grant.user_id,
            "permissions": payload.permissions.model_dump(),
        },
        status_code=201,
    )


@router.delete("/{directory_id}/grants/{grant_id}", status_code=204)
def delete_grant(
    directory_id: str,
    grant_id: str,
    request: Request,
    session: Session = Depends(get_db_session),
    admin: User = Depends(get_current_admin),
):
    grant = session.scalar(
        select(DirectoryGrant).where(
            DirectoryGrant.id == grant_id,
            DirectoryGrant.directory_id == directory_id,
        )
    )
    if not grant:
        raise ApiError(404, "GRANT_NOT_FOUND", "授权不存在")
    session.delete(grant)
    write_audit_log(
        session,
        actor_id=admin.id,
        action="grant_delete",
        target_type="grant",
        target_id=grant_id,
        directory_id=directory_id,
        request=request,
    )
    session.commit()
    return None
