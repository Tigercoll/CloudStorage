from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CloudStorage"
    app_env: str = "development"
    secret_key: str = "change-me"
    access_token_expire_minutes: int = 480
    database_url: str = "sqlite+pysqlite:///./cloudstorage.db"
    redis_url: str = "redis://localhost:6379/0"
    initial_admin_username: str = "admin"
    initial_admin_password: str = "Admin123!"
    storage_backend_mode: str = "fixed_local"
    storage_root: str = "./data/storage"
    max_upload_size_mb: int = 2048
    preview_max_size_mb: int = 200
    upload_session_ttl_hours: int = 24

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


_current_settings: Settings | None = None


def get_settings() -> Settings:
    global _current_settings
    if _current_settings is None:
        _current_settings = Settings()
    return _current_settings


def set_settings(settings: Settings) -> None:
    global _current_settings
    _current_settings = settings
