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
