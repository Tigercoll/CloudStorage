from app.models import StorageDirectory
from app.services.storage_directories import (
    check_storage_directory,
    get_current_storage_directory,
    get_storage_provider_for_directory,
)


def test_admin_can_create_storage_directory(managed_client, managed_auth_headers, tmp_path):
    response = managed_client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "本地盘A", "absolute_path": str(tmp_path / "disk-a")},
        headers=managed_auth_headers,
    )
    assert response.status_code == 201
    payload = response.json()["data"]
    assert payload["name"] == "本地盘A"
    assert payload["is_current"] is True


def test_relative_path_is_rejected(managed_client, managed_auth_headers):
    response = managed_client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "bad", "absolute_path": "relative/path"},
        headers=managed_auth_headers,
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


def test_admin_can_list_activate_check_and_disable_storage_directories(
    managed_client,
    managed_auth_headers,
    tmp_path,
):
    disk_a = tmp_path / "disk-a"
    disk_b = tmp_path / "disk-b"

    create_a_response = managed_client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "目录A", "absolute_path": str(disk_a)},
        headers=managed_auth_headers,
    )
    assert create_a_response.status_code == 201
    directory_a_id = create_a_response.json()["data"]["id"]

    create_b_response = managed_client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "目录B", "absolute_path": str(disk_b)},
        headers=managed_auth_headers,
    )
    assert create_b_response.status_code == 201
    directory_b_id = create_b_response.json()["data"]["id"]

    list_response = managed_client.get(
        "/api/v1/admin/storage-directories",
        headers=managed_auth_headers,
    )
    assert list_response.status_code == 200
    assert len(list_response.json()["data"]) == 2

    activate_response = managed_client.post(
        f"/api/v1/admin/storage-directories/{directory_b_id}/activate",
        headers=managed_auth_headers,
    )
    assert activate_response.status_code == 200
    assert activate_response.json()["data"]["is_current"] is True

    check_response = managed_client.post(
        f"/api/v1/admin/storage-directories/{directory_b_id}/check",
        headers=managed_auth_headers,
    )
    assert check_response.status_code == 200
    assert check_response.json()["data"]["is_writable"] is True

    disable_response = managed_client.post(
        f"/api/v1/admin/storage-directories/{directory_a_id}/disable",
        headers=managed_auth_headers,
    )
    assert disable_response.status_code == 200
    assert disable_response.json()["data"]["status"] == "disabled"


def test_used_storage_directory_patch_creates_replacement_record(
    managed_client,
    managed_auth_headers,
    tmp_path,
):
    create_storage_response = managed_client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "旧目录", "absolute_path": str(tmp_path / "disk-a")},
        headers=managed_auth_headers,
    )
    assert create_storage_response.status_code == 201
    storage_directory_id = create_storage_response.json()["data"]["id"]

    create_directory_response = managed_client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "managed-storage"},
        headers=managed_auth_headers,
    )
    assert create_directory_response.status_code == 201
    directory_id = create_directory_response.json()["data"]["id"]

    create_upload_session_response = managed_client.post(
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
        headers=managed_auth_headers,
    )
    assert create_upload_session_response.status_code == 201
    upload_session_id = create_upload_session_response.json()["data"]["upload_session_id"]

    upload_part_response = managed_client.put(
        f"/api/v1/upload-sessions/{upload_session_id}/parts/1",
        content=b"pdf-data",
        headers={**managed_auth_headers, "Content-Type": "application/octet-stream"},
    )
    assert upload_part_response.status_code == 204

    complete_upload_response = managed_client.post(
        f"/api/v1/upload-sessions/{upload_session_id}/complete",
        json={"sha256": None},
        headers=managed_auth_headers,
    )
    assert complete_upload_response.status_code == 201

    patch_response = managed_client.patch(
        f"/api/v1/admin/storage-directories/{storage_directory_id}",
        json={"name": "新目录", "absolute_path": str(tmp_path / "disk-b")},
        headers=managed_auth_headers,
    )
    assert patch_response.status_code == 200
    assert patch_response.json()["data"]["switched"] is True
