from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.v1.deps import get_current_user
from app.core.database import get_db_session
from app.core.errors import ApiError
from app.core.responses import ok
from app.models import User
from app.schemas.dto import LoginRequest
from app.services.audit import write_audit_log
from app.services.security import create_access_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "roles": [role.code for role in user.roles],
        "status": user.status,
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, session: Session = Depends(get_db_session)):
    user = session.scalar(select(User).options(selectinload(User.roles)).where(User.username == payload.username))
    if not user or not verify_password(payload.password, user.password_hash):
        raise ApiError(401, "INVALID_CREDENTIALS", "用户名或密码错误")
    if user.status != "active":
        raise ApiError(403, "ACCOUNT_DISABLED", "账号已被禁用")
    user.last_login_at = datetime.now(UTC)
    write_audit_log(
        session,
        actor_id=user.id,
        action="login",
        target_type="auth",
        target_id=user.id,
        request=request,
    )
    session.commit()
    token = create_access_token(user.id, request.app.state.settings)
    return ok(
        {
            "access_token": token,
            "token_type": "bearer",
            "expires_in": 60 * 60 * 8,
            "user": serialize_user(user),
        }
    )


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return ok(serialize_user(user))


@router.post("/logout", status_code=204)
def logout():
    return None
