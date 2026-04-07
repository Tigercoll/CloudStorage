from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import Settings, get_settings


class Base(DeclarativeBase):
    pass


engine = None
SessionLocal = None


def _engine_kwargs(database_url: str) -> dict:
    if database_url.startswith("sqlite"):
        return {"connect_args": {"check_same_thread": False}, "future": True}
    return {"future": True}


def configure_database(settings: Settings | None = None):
    global engine, SessionLocal
    settings = settings or get_settings()
    engine = create_engine(settings.database_url, **_engine_kwargs(settings.database_url))
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    return engine


def get_engine():
    if engine is None:
        configure_database()
    return engine


def get_db_session() -> Generator:
    if SessionLocal is None:
        configure_database()
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
