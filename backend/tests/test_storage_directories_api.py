from app.models import StorageDirectory
from app.services.storage_directories import (
    check_storage_directory,
    get_current_storage_directory,
    get_storage_provider_for_directory,
)


def test_admin_can_create_storage_directory(client, auth_headers, tmp_path):
    response = client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "本地盘A", "absolute_path": str(tmp_path / "disk-a")},
        headers=auth_headers,
    )
    assert response.status_code == 201
    payload = response.json()["data"]
    assert payload["name"] == "本地盘A"
    assert payload["is_current"] is True


def test_relative_path_is_rejected(client, auth_headers):
    response = client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "bad", "absolute_path": "relative/path"},
        headers=auth_headers,
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_ABSOLUTE_PATH"


def test_check_storage_directory_creates_subdirectories_and_reports_writable(tmp_path):
    root = tmp_path / "managed-storage"

    status = check_storage_directory(root)

    assert status["is_writable"] is True
    assert status["last_error"] is None
    assert (root / "originals").exists()
    assert (root / "previews").exists()
    assert (root / "uploads").exists()


def test_get_current_storage_directory_returns_active_current_record(db_session, tmp_path):
    storage_directory = StorageDirectory(
        name="当前目录",
        absolute_path=str(tmp_path / "current-storage"),
        status="active",
        is_current=True,
        is_writable=True,
    )
    db_session.add(storage_directory)
    db_session.commit()

    current = get_current_storage_directory(db_session)

    assert current is not None
    assert current.id == storage_directory.id


def test_get_storage_provider_for_directory_uses_directory_absolute_path(tmp_path):
    storage_directory = StorageDirectory(
        name="盘A",
        absolute_path=str(tmp_path / "disk-a"),
        status="active",
        is_current=True,
        is_writable=True,
    )

    provider = get_storage_provider_for_directory(storage_directory)

    assert provider.root == tmp_path / "disk-a"
    assert (tmp_path / "disk-a" / "originals").exists()
    assert (tmp_path / "disk-a" / "previews").exists()
    assert (tmp_path / "disk-a" / "uploads").exists()


def test_used_storage_directory_patch_creates_replacement_record(client, auth_headers, tmp_path):
    create_storage_response = client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "旧目录", "absolute_path": str(tmp_path / "disk-a")},
        headers=auth_headers,
    )
    assert create_storage_response.status_code == 201
    storage_directory_id = create_storage_response.json()["data"]["id"]

    create_directory_response = client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "managed-storage"},
        headers=auth_headers,
    )
    assert create_directory_response.status_code == 201
    directory_id = create_directory_response.json()["data"]["id"]

    create_upload_session_response = client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "managed.pdf",
            "mime_type": "application/pdf",
            "total_size_bytes": 8,
            "part_size_bytes": 8,
            "total_parts": 1,
            "sha256": None,
        },
        headers=auth_headers,
    )
    assert create_upload_session_response.status_code == 201
    upload_session_id = create_upload_session_response.json()["data"]["upload_session_id"]

    upload_part_response = client.put(
        f"/api/v1/upload-sessions/{upload_session_id}/parts/1",
        content=b"pdf-data",
        headers={**auth_headers, "Content-Type": "application/octet-stream"},
    )
    assert upload_part_response.status_code == 204

    complete_upload_response = client.post(
        f"/api/v1/upload-sessions/{upload_session_id}/complete",
        json={"sha256": None},
        headers=auth_headers,
    )
    assert complete_upload_response.status_code == 201

    patch_response = client.patch(
        f"/api/v1/admin/storage-directories/{storage_directory_id}",
        json={"name": "新目录", "absolute_path": str(tmp_path / "disk-b")},
        headers=auth_headers,
    )
    assert patch_response.status_code == 200
    assert patch_response.json()["data"]["switched"] is True
