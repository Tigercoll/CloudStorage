from fastapi.testclient import TestClient

from app.main import create_app


def test_app_starts_successfully(settings):
    app = create_app(settings)

    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["data"]["status"] == "ok"
