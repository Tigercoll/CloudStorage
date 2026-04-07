def test_directory_grant_controls_visibility(client, auth_headers):
    root_response = client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "engineering"},
        headers=auth_headers,
    )
    assert root_response.status_code == 201
    directory_id = root_response.json()["data"]["id"]

    user_response = client.post(
        "/api/v1/admin/users",
        json={
            "username": "member1",
            "display_name": "Member One",
            "password": "Member123!",
            "role_codes": ["member"],
        },
        headers=auth_headers,
    )
    assert user_response.status_code == 201
    member_id = user_response.json()["data"]["id"]

    member_login = client.post(
        "/api/v1/auth/login",
        json={"username": "member1", "password": "Member123!"},
    )
    member_token = member_login.json()["data"]["access_token"]
    member_headers = {"Authorization": f"Bearer {member_token}"}

    tree_response = client.get("/api/v1/directories/tree", headers=member_headers)
    assert tree_response.status_code == 200
    assert tree_response.json()["data"] == []

    grant_response = client.post(
        f"/api/v1/directories/{directory_id}/grants",
        json={
            "user_id": member_id,
            "role_id": None,
            "permissions": {
                "can_list": True,
                "can_read": True,
                "can_upload": True,
                "can_download": True,
                "can_manage": False,
            },
        },
        headers=auth_headers,
    )
    assert grant_response.status_code == 201

    tree_response = client.get("/api/v1/directories/tree", headers=member_headers)
    assert tree_response.status_code == 200
    assert tree_response.json()["data"][0]["name"] == "engineering"

    children_response = client.get(
        f"/api/v1/directories/{directory_id}/children",
        headers=member_headers,
    )
    assert children_response.status_code == 200
    assert children_response.json()["data"]["permissions"]["can_upload"] is True
