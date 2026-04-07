def test_login_returns_access_token_and_me(client, admin_user):
    login_response = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": "Admin123!"},
    )

    assert login_response.status_code == 200
    payload = login_response.json()["data"]
    assert payload["token_type"] == "bearer"
    assert payload["user"]["username"] == "admin"

    me_response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {payload['access_token']}"},
    )
    assert me_response.status_code == 200
    assert me_response.json()["data"]["username"] == "admin"


def test_disabled_user_cannot_login(client, db_session, admin_user):
    admin_user.status = "disabled"
    db_session.add(admin_user)
    db_session.commit()

    response = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": "Admin123!"},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "ACCOUNT_DISABLED"
