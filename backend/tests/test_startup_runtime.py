from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app


def test_app_starts_successfully(settings):
    app = create_app(settings)

    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["data"]["status"] == "ok"


def test_fixed_local_mode_still_initializes_storage(settings):
    storage_root = Path(settings.storage_root)
    app = create_app(settings)

    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert app.state.storage_mode == "fixed_local"
    assert app.state.storage is not None
    assert (storage_root / "originals").exists()
    assert (storage_root / "previews").exists()
    assert (storage_root / "uploads").exists()


def test_managed_local_mode_does_not_require_fixed_storage_root(managed_settings):
    managed_root = Path(managed_settings.storage_root)
    if managed_root.exists():
        raise AssertionError("managed test storage root should start absent")

    app = create_app(managed_settings)

    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert app.state.storage_mode == "managed_local"
    assert app.state.storage is None
    assert not managed_root.exists()
