def test_pdf_upload_is_immediately_previewable(client, auth_headers):
    directory_response = client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "documents"},
        headers=auth_headers,
    )
    directory_id = directory_response.json()["data"]["id"]

    session_response = client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "spec.pdf",
            "mime_type": "application/pdf",
            "total_size_bytes": 15,
            "part_size_bytes": 15,
            "total_parts": 1,
            "sha256": None,
        },
        headers=auth_headers,
    )
    assert session_response.status_code == 201
    session_id = session_response.json()["data"]["upload_session_id"]

    part_response = client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"%PDF-1.4 test\n",
        headers={**auth_headers, "Content-Type": "application/octet-stream"},
    )
    assert part_response.status_code == 204

    complete_response = client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=auth_headers,
    )
    assert complete_response.status_code == 201
    file_payload = complete_response.json()["data"]
    assert file_payload["preview_status"] == "ready"

    preview_response = client.get(
        f"/api/v1/files/{file_payload['id']}/preview",
        headers=auth_headers,
    )
    assert preview_response.status_code == 200
    assert preview_response.json()["data"]["preview_status"] == "ready"


def test_docx_upload_creates_pending_preview_job(client, auth_headers):
    directory_response = client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "proposals"},
        headers=auth_headers,
    )
    directory_id = directory_response.json()["data"]["id"]

    session_response = client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "proposal.docx",
            "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "total_size_bytes": 15,
            "part_size_bytes": 15,
            "total_parts": 1,
            "sha256": None,
        },
        headers=auth_headers,
    )
    session_id = session_response.json()["data"]["upload_session_id"]

    client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"fake-docx-bytes",
        headers={**auth_headers, "Content-Type": "application/octet-stream"},
    )
    complete_response = client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=auth_headers,
    )

    assert complete_response.status_code == 201
    assert complete_response.json()["data"]["preview_status"] == "pending"
