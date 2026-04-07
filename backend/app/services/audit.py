from __future__ import annotations

import json

from fastapi import Request
from sqlalchemy.orm import Session

from app.models import AuditLog


def write_audit_log(
    session: Session,
    *,
    actor_id: str | None,
    action: str,
    target_type: str,
    target_id: str | None,
    result: str = "success",
    directory_id: str | None = None,
    file_id: str | None = None,
    extra: dict | None = None,
    request: Request | None = None,
) -> None:
    session.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            directory_id=directory_id,
            file_id=file_id,
            result=result,
            ip_address=request.client.host if request and request.client else None,
            user_agent=request.headers.get("user-agent") if request else None,
            extra_json=json.dumps(extra or {}, ensure_ascii=False),
        )
    )
