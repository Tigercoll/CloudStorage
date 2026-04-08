def test_admin_can_manage_users_search_and_recycle_bin(client, auth_headers):
    user_response = client.post(
        "/api/v1/admin/users",
        json={
            "username": "member2",
            "display_name": "Member Two",
            "password": "Member123!",
            "role_codes": ["member"],
        },
        headers=auth_headers,
    )
    assert user_response.status_code == 201
    user_id = user_response.json()["data"]["id"]

    reset_response = client.post(
        f"/api/v1/admin/users/{user_id}/reset-password",
        json={"new_password": "Member1234!"},
        headers=auth_headers,
    )
    assert reset_response.status_code == 204

    directory_response = client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "search-folder"},
        headers=auth_headers,
    )
    directory_id = directory_response.json()["data"]["id"]

    upload_session = client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "budget.pdf",
            "mime_type": "application/pdf",
            "total_size_bytes": 8,
            "part_size_bytes": 8,
            "total_parts": 1,
            "sha256": None,
        },
        headers=auth_headers,
    )
    session_id = upload_session.json()["data"]["upload_session_id"]
    client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"pdf-data",
        headers={**auth_headers, "Content-Type": "application/octet-stream"},
    )
    complete_response = client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=auth_headers,
    )
    file_id = complete_response.json()["data"]["id"]

    search_response = client.get(
        "/api/v1/search",
        params={"q": "budget", "type": "file"},
        headers=auth_headers,
    )
    assert search_response.status_code == 200
    assert search_response.json()["data"][0]["id"] == file_id

    delete_response = client.delete(f"/api/v1/files/{file_id}", headers=auth_headers)
    assert delete_response.status_code == 204

    recycle_response = client.get("/api/v1/admin/recycle-bin", headers=auth_headers)
    assert recycle_response.status_code == 200
    assert recycle_response.json()["data"][0]["id"] == file_id


def test_admin_can_list_roles_for_grant_ui(client, auth_headers):
    response = client.get("/api/v1/admin/roles", headers=auth_headers)
    assert response.status_code == 200
    role_codes = {item["code"] for item in response.json()["data"]}
    assert {"system_admin", "member"}.issubset(role_codes)


def test_purge_deleted_file_removes_objects_from_bound_storage_directory(
    managed_client,
    managed_auth_headers,
    tmp_path,
):
    create_storage_a = managed_client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "目录A", "absolute_path": str(tmp_path / "disk-a")},
        headers=managed_auth_headers,
    )
    assert create_storage_a.status_code == 201

    directory_response = managed_client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "recycle-storage"},
        headers=managed_auth_headers,
    )
    directory_id = directory_response.json()["data"]["id"]

    upload_session = managed_client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "purge.pdf",
            "mime_type": "application/pdf",
            "total_size_bytes": 10,
            "part_size_bytes": 10,
            "total_parts": 1,
            "sha256": None,
        },
        headers=managed_auth_headers,
    )
    session_id = upload_session.json()["data"]["upload_session_id"]
    managed_client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"purge-data",
        headers={**managed_auth_headers, "Content-Type": "application/octet-stream"},
    )
    complete_response = managed_client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=managed_auth_headers,
    )
    file_id = complete_response.json()["data"]["id"]

    original_path = tmp_path / "disk-a" / "originals" / file_id[:2] / file_id[2:4] / f"{file_id}.pdf"
    preview_path = tmp_path / "disk-a" / "previews" / file_id[:2] / file_id[2:4] / f"{file_id}.pdf"
    assert original_path.exists()
    assert preview_path.exists()

    create_storage_b = managed_client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "目录B", "absolute_path": str(tmp_path / "disk-b")},
        headers=managed_auth_headers,
    )
    storage_b_id = create_storage_b.json()["data"]["id"]
    managed_client.post(
        f"/api/v1/admin/storage-directories/{storage_b_id}/activate",
        headers=managed_auth_headers,
    )

    delete_response = managed_client.delete(
        f"/api/v1/files/{file_id}",
        headers=managed_auth_headers,
    )
    assert delete_response.status_code == 204

    purge_response = managed_client.delete(
        f"/api/v1/admin/recycle-bin/file/{file_id}",
        headers=managed_auth_headers,
    )
    assert purge_response.status_code == 204
    assert not original_path.exists()
    assert not preview_path.exists()
