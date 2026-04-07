from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db_session
from app.core.errors import ApiError
from app.models import User
from app.services.permissions import is_admin
from app.services.security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    session: Session = Depends(get_db_session),
) -> User:
    if credentials is None:
        raise ApiError(401, "AUTH_REQUIRED", "请先登录")
    user_id = decode_access_token(credentials.credentials, request.app.state.settings)
    user = session.scalar(select(User).options(selectinload(User.roles)).where(User.id == user_id))
    if not user:
        raise ApiError(401, "INVALID_TOKEN", "无效或过期的登录凭证")
    if user.status != "active":
        raise ApiError(403, "ACCOUNT_DISABLED", "账号已被禁用")
    return user


def get_current_admin(user: User = Depends(get_current_user)) -> User:
    if not is_admin(user):
        raise ApiError(403, "FORBIDDEN", "仅系统管理员可访问")
    return user
