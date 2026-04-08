from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings
from app.core.database import Base, get_db_session
from app.main import create_app
from app.models import Role, User
from app.services.security import get_password_hash


@pytest.fixture()
def settings(tmp_path: Path) -> Settings:
    storage_root = tmp_path / "storage"
    return Settings(
        app_name="CloudStorage Test",
        secret_key="test-secret-key-which-is-long-enough-123456",
        access_token_expire_minutes=60,
        database_url=f"sqlite+pysqlite:///{tmp_path / 'test.db'}",
        redis_url="redis://localhost:6379/9",
        initial_admin_username="admin",
        initial_admin_password="Admin123!",
        storage_root=str(storage_root),
        max_upload_size_mb=2048,
        preview_max_size_mb=200,
        upload_session_ttl_hours=24,
    )


@pytest.fixture()
def managed_settings(settings: Settings) -> Settings:
    managed = settings.model_copy(deep=True)
    managed.storage_backend_mode = "managed_local"
    return managed


@pytest.fixture()
def db_session(settings: Settings):
    engine = create_engine(settings.database_url, future=True)
    if settings.database_url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def set_sqlite_pragma(dbapi_connection, _):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as session:
        yield session
    engine.dispose()


def _build_test_client(settings: Settings, db_session):
    app = create_app(settings)

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db_session] = override_get_db
    return TestClient(app)


@pytest.fixture()
def client(settings: Settings, db_session):
    return _build_test_client(settings, db_session)


@pytest.fixture()
def managed_client(managed_settings: Settings, db_session):
    return _build_test_client(managed_settings, db_session)


@pytest.fixture()
def seeded_roles(db_session):
    admin_role = Role(code="system_admin", name="System Admin", is_system=True)
    member_role = Role(code="member", name="Member", is_system=True)
    db_session.add_all([admin_role, member_role])
    db_session.commit()
    return {"admin": admin_role, "member": member_role}


@pytest.fixture()
def admin_user(db_session, seeded_roles):
    user = User(
        username="admin",
        display_name="Administrator",
        password_hash=get_password_hash("Admin123!"),
        status="active",
    )
    user.roles.append(seeded_roles["admin"])
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture()
def auth_headers(client: TestClient, admin_user):
    response = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": "Admin123!"},
    )
    assert response.status_code == 200, response.text
    token = response.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def managed_auth_headers(managed_client: TestClient, admin_user):
    response = managed_client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": "Admin123!"},
    )
    assert response.status_code == 200, response.text
    token = response.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def unique_name(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:8]}"
