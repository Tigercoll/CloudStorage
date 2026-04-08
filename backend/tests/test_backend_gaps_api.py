from app.models import Directory, File


def _create_directory(client, auth_headers, name: str, parent_id: str | None = None) -> str:
    response = client.post(
        "/api/v1/directories",
        json={"parent_id": parent_id, "name": name},
        headers=auth_headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]["id"]


def _upload_file(
    client,
    auth_headers,
    directory_id: str,
    *,
    original_name: str,
    mime_type: str,
    content: bytes,
) -> str:
    session_response = client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": original_name,
            "mime_type": mime_type,
            "total_size_bytes": len(content),
            "part_size_bytes": len(content),
            "total_parts": 1,
            "sha256": None,
        },
        headers=auth_headers,
    )
    assert session_response.status_code == 201, session_response.text
    session_id = session_response.json()["data"]["upload_session_id"]

    part_response = client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=content,
        headers={**auth_headers, "Content-Type": "application/octet-stream"},
    )
    assert part_response.status_code == 204, part_response.text

    complete_response = client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=auth_headers,
    )
    assert complete_response.status_code == 201, complete_response.text
    return complete_response.json()["data"]["id"]


def test_docx_upload_enqueues_preview_conversion(monkeypatch, client, auth_headers):
    directory_id = _create_directory(client, auth_headers, "preview-queue")
    captured: list[tuple[str, str]] = []

    def fake_enqueue(file_id: str, storage_root: str, storage_directory_id: str | None = None):
        captured.append((file_id, storage_root))

    monkeypatch.setattr("app.api.v1.files.enqueue_preview", fake_enqueue, raising=False)
    file_id = _upload_file(
        client,
        auth_headers,
        directory_id,
        original_name="proposal.docx",
        mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        content=b"fake-docx-content",
    )

    assert len(captured) == 1
    assert captured[0][0] == file_id


def test_preview_retry_enqueues_preview_conversion(monkeypatch, client, auth_headers, db_session):
    directory_id = _create_directory(client, auth_headers, "retry-queue")
    file_id = _upload_file(
        client,
        auth_headers,
        directory_id,
        original_name="retry.docx",
        mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        content=b"fake-docx-content",
    )

    file = db_session.get(File, file_id)
    file.preview_status = "failed"
    file.preview_error = "initial convert failed"
    db_session.commit()

    captured: list[tuple[str, str]] = []

    def fake_enqueue(file_id_value: str, storage_root: str, storage_directory_id: str | None = None):
        captured.append((file_id_value, storage_root))

    monkeypatch.setattr("app.api.v1.files.enqueue_preview", fake_enqueue, raising=False)
    retry_response = client.post(f"/api/v1/files/{file_id}/preview/retry", headers=auth_headers)

    assert retry_response.status_code == 200, retry_response.text
    assert captured == [(file_id, str(client.app.state.settings.storage_root))]


def test_recycle_purge_file_removes_stored_artifacts(client, auth_headers):
    directory_id = _create_directory(client, auth_headers, "purge-files")
    file_id = _upload_file(
        client,
        auth_headers,
        directory_id,
        original_name="artifact.pdf",
        mime_type="application/pdf",
        content=b"%PDF-1.4 file artifact",
    )

    delete_response = client.delete(f"/api/v1/files/{file_id}", headers=auth_headers)
    assert delete_response.status_code == 204

    file_storage_key = f"originals/{file_id[:2]}/{file_id[2:4]}/{file_id}.pdf"
    preview_storage_key = f"previews/{file_id[:2]}/{file_id[2:4]}/{file_id}.pdf"
    assert client.app.state.storage.exists(file_storage_key)
    assert client.app.state.storage.exists(preview_storage_key)

    purge_response = client.delete(f"/api/v1/admin/recycle-bin/file/{file_id}", headers=auth_headers)

    assert purge_response.status_code == 204, purge_response.text
    assert not client.app.state.storage.exists(file_storage_key)
    assert not client.app.state.storage.exists(preview_storage_key)


def test_search_supports_tag_filter(client, auth_headers):
    directory_id = _create_directory(client, auth_headers, "search-tags")
    tagged_file_id = _upload_file(
        client,
        auth_headers,
        directory_id,
        original_name="contract.pdf",
        mime_type="application/pdf",
        content=b"%PDF-1.4 contract",
    )
    _upload_file(
        client,
        auth_headers,
        directory_id,
        original_name="readme.pdf",
        mime_type="application/pdf",
        content=b"%PDF-1.4 readme",
    )

    patch_response = client.patch(
        f"/api/v1/files/{tagged_file_id}",
        json={"tag_names": ["legal", "2026"]},
        headers=auth_headers,
    )
    assert patch_response.status_code == 200, patch_response.text

    search_response = client.get(
        "/api/v1/search",
        params=[("q", ".pdf"), ("type", "file"), ("tag", "legal")],
        headers=auth_headers,
    )
    assert search_response.status_code == 200, search_response.text
    items = search_response.json()["data"]
    assert [item["id"] for item in items] == [tagged_file_id]


def test_rename_directory_updates_descendant_paths(client, auth_headers, db_session):
    root_id = _create_directory(client, auth_headers, "dept")
    child_id = _create_directory(client, auth_headers, "project", parent_id=root_id)
    grandchild_id = _create_directory(client, auth_headers, "docs", parent_id=child_id)

    rename_response = client.patch(
        f"/api/v1/directories/{root_id}",
        json={"name": "department"},
        headers=auth_headers,
    )
    assert rename_response.status_code == 200, rename_response.text

    child = db_session.get(Directory, child_id)
    grandchild = db_session.get(Directory, grandchild_id)
    assert child.full_path_cache == "/department/project"
    assert grandchild.full_path_cache == "/department/project/docs"


def test_move_directory_updates_descendant_paths(client, auth_headers, db_session):
    root_a = _create_directory(client, auth_headers, "a")
    root_b = _create_directory(client, auth_headers, "b")
    child_id = _create_directory(client, auth_headers, "child", parent_id=root_a)
    grandchild_id = _create_directory(client, auth_headers, "deep", parent_id=child_id)

    move_response = client.post(
        f"/api/v1/directories/{child_id}/move",
        json={"target_parent_id": root_b},
        headers=auth_headers,
    )
    assert move_response.status_code == 200, move_response.text

    child = db_session.get(Directory, child_id)
    grandchild = db_session.get(Directory, grandchild_id)
    assert child.full_path_cache == "/b/child"
    assert child.depth == 1
    assert grandchild.full_path_cache == "/b/child/deep"
    assert grandchild.depth == 2
