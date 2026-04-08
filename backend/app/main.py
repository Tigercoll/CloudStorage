from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core import database as db
from app.api.v1.router import api_router
from app.core.config import Settings, get_settings, set_settings
from app.core.database import Base, SessionLocal, configure_database, get_engine
from app.core.errors import ApiError
from app.core.responses import error_response, ok
from app.models import Role, User
from app.services.security import get_password_hash
from app.storage.local import LocalStorageProvider


def seed_initial_data(settings: Settings):
    with db.SessionLocal() as session:
        existing_roles = {role.code: role for role in session.scalars(select(Role)).all()}
        changed = False
        for code, name in [("system_admin", "System Admin"), ("member", "Member")]:
            if code not in existing_roles:
                session.add(Role(code=code, name=name, is_system=True))
                changed = True
        session.commit()
        admin = session.scalar(
            select(User)
            .options(selectinload(User.roles))
            .where(User.username == settings.initial_admin_username)
        )
        if admin is None:
            admin_role = session.scalar(select(Role).where(Role.code == "system_admin"))
            admin = User(
                username=settings.initial_admin_username,
                display_name="Administrator",
                password_hash=get_password_hash(settings.initial_admin_password),
                status="active",
            )
            admin.roles = [admin_role]
            session.add(admin)
            changed = True
        if changed:
            session.commit()


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    set_settings(settings)
    configure_database(settings)
    storage = (
        LocalStorageProvider(settings.storage_root)
        if settings.storage_backend_mode == "fixed_local"
        else None
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if settings.database_url.startswith("sqlite"):
            Base.metadata.create_all(bind=get_engine())
        if storage is not None:
            storage.ensure_dirs()
        seed_initial_data(settings)
        yield

    app = FastAPI(title=settings.app_name, lifespan=lifespan)
    app.state.settings = settings
    app.state.storage_mode = settings.storage_backend_mode
    app.state.storage = storage

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(ApiError)
    async def api_error_handler(_, exc: ApiError):
        return error_response(exc.status_code, exc.code, exc.message, exc.details)

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_, exc: HTTPException):
        return error_response(exc.status_code, "HTTP_ERROR", str(exc.detail), {})

    @app.get("/health")
    def health():
        return ok({"status": "ok"})

    app.include_router(api_router)
    return app


app = create_app()
