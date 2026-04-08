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


def test_upload_session_requires_current_storage_directory_in_managed_mode(
    managed_client,
    managed_auth_headers,
):
    directory_response = managed_client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "managed-folder"},
        headers=managed_auth_headers,
    )
    assert directory_response.status_code == 201
    directory_id = directory_response.json()["data"]["id"]

    response = managed_client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "missing-storage.pdf",
            "mime_type": "application/pdf",
            "total_size_bytes": 16,
            "part_size_bytes": 16,
            "total_parts": 1,
            "sha256": None,
        },
        headers=managed_auth_headers,
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "STORAGE_DIRECTORY_NOT_CONFIGURED"


def test_file_download_reads_from_bound_storage_directory(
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
        json={"parent_id": None, "name": "downloads"},
        headers=managed_auth_headers,
    )
    directory_id = directory_response.json()["data"]["id"]

    session_response = managed_client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "bound.pdf",
            "mime_type": "application/pdf",
            "total_size_bytes": 15,
            "part_size_bytes": 15,
            "total_parts": 1,
            "sha256": None,
        },
        headers=managed_auth_headers,
    )
    session_id = session_response.json()["data"]["upload_session_id"]

    managed_client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"%PDF-bound-test\n",
        headers={**managed_auth_headers, "Content-Type": "application/octet-stream"},
    )
    complete_response = managed_client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=managed_auth_headers,
    )
    file_id = complete_response.json()["data"]["id"]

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

    download_response = managed_client.get(
        f"/api/v1/files/{file_id}/download",
        headers=managed_auth_headers,
    )
    assert download_response.status_code == 200
    assert download_response.content == b"%PDF-bound-test\n"


def test_preview_content_reads_from_bound_storage_directory(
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
        json={"parent_id": None, "name": "previews"},
        headers=managed_auth_headers,
    )
    directory_id = directory_response.json()["data"]["id"]

    session_response = managed_client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "preview.pdf",
            "mime_type": "application/pdf",
            "total_size_bytes": 16,
            "part_size_bytes": 16,
            "total_parts": 1,
            "sha256": None,
        },
        headers=managed_auth_headers,
    )
    session_id = session_response.json()["data"]["upload_session_id"]

    managed_client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"%PDF-preview-ok\n",
        headers={**managed_auth_headers, "Content-Type": "application/octet-stream"},
    )
    complete_response = managed_client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=managed_auth_headers,
    )
    file_id = complete_response.json()["data"]["id"]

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

    preview_response = managed_client.get(
        f"/api/v1/files/{file_id}/preview/content",
        headers=managed_auth_headers,
    )
    assert preview_response.status_code == 200
    assert preview_response.content == b"%PDF-preview-ok\n"


def test_upload_complete_succeeds_with_audit_foreign_keys_enabled(client, auth_headers):
    directory_response = client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "fk-audit-upload"},
        headers=auth_headers,
    )
    assert directory_response.status_code == 201
    directory_id = directory_response.json()["data"]["id"]

    session_response = client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "fk-audit.pdf",
            "mime_type": "application/pdf",
            "total_size_bytes": 18,
            "part_size_bytes": 18,
            "total_parts": 1,
            "sha256": None,
        },
        headers=auth_headers,
    )
    assert session_response.status_code == 201
    session_id = session_response.json()["data"]["upload_session_id"]

    part_response = client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"%PDF-fk-audit-ok\n",
        headers={**auth_headers, "Content-Type": "application/octet-stream"},
    )
    assert part_response.status_code == 204

    complete_response = client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=auth_headers,
    )
    assert complete_response.status_code == 201
    assert complete_response.json()["data"]["preview_status"] == "ready"


def test_docx_enqueue_happens_after_commit(client, auth_headers, monkeypatch):
    observed = {"called": False, "file_visible": False, "job_visible": False}

    def inspect_enqueue(file_id, storage_root, storage_directory_id=None):
        from sqlalchemy import select

        from app.core.database import SessionLocal
        from app.models import File, PreviewJob

        observed["called"] = True
        with SessionLocal() as isolated_session:
            observed["file_visible"] = isolated_session.get(File, file_id) is not None
            observed["job_visible"] = (
                isolated_session.scalar(select(PreviewJob).where(PreviewJob.file_id == file_id)) is not None
            )

    monkeypatch.setattr("app.api.v1.files.enqueue_preview", inspect_enqueue)

    directory_response = client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "enqueue-after-commit"},
        headers=auth_headers,
    )
    directory_id = directory_response.json()["data"]["id"]

    session_response = client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "commit-order.docx",
            "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "total_size_bytes": 16,
            "part_size_bytes": 16,
            "total_parts": 1,
            "sha256": None,
        },
        headers=auth_headers,
    )
    session_id = session_response.json()["data"]["upload_session_id"]

    client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"docx-test-content",
        headers={**auth_headers, "Content-Type": "application/octet-stream"},
    )
    complete_response = client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=auth_headers,
    )
    assert complete_response.status_code == 201
    assert observed == {"called": True, "file_visible": True, "job_visible": True}


def test_manual_preview_task_uses_bound_storage_directory_in_managed_mode(
    managed_client,
    managed_auth_headers,
    tmp_path,
    monkeypatch,
):
    from pathlib import Path

    from app.tasks.preview import convert_office_to_pdf

    monkeypatch.setattr("app.api.v1.files.enqueue_preview", lambda *args, **kwargs: None)

    create_storage_a = managed_client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "目录A", "absolute_path": str(tmp_path / "disk-a")},
        headers=managed_auth_headers,
    )
    assert create_storage_a.status_code == 201

    directory_response = managed_client.post(
        "/api/v1/directories",
        json={"parent_id": None, "name": "office-preview-managed"},
        headers=managed_auth_headers,
    )
    directory_id = directory_response.json()["data"]["id"]

    session_response = managed_client.post(
        "/api/v1/upload-sessions",
        json={
            "directory_id": directory_id,
            "original_name": "managed-preview.docx",
            "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "total_size_bytes": 17,
            "part_size_bytes": 17,
            "total_parts": 1,
            "sha256": None,
        },
        headers=managed_auth_headers,
    )
    session_id = session_response.json()["data"]["upload_session_id"]

    managed_client.put(
        f"/api/v1/upload-sessions/{session_id}/parts/1",
        content=b"managed-docx-bytes",
        headers={**managed_auth_headers, "Content-Type": "application/octet-stream"},
    )
    complete_response = managed_client.post(
        f"/api/v1/upload-sessions/{session_id}/complete",
        json={"sha256": None},
        headers=managed_auth_headers,
    )
    assert complete_response.status_code == 201
    file_id = complete_response.json()["data"]["id"]
    assert complete_response.json()["data"]["preview_status"] == "pending"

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

    def fake_libreoffice(cmd, check, capture_output):
        source = Path(cmd[-1])
        outdir = Path(cmd[cmd.index("--outdir") + 1])
        if not source.exists():
            raise FileNotFoundError(str(source))
        outdir.mkdir(parents=True, exist_ok=True)
        generated = outdir / f"{source.stem}.pdf"
        generated.write_bytes(b"%PDF-1.4\\nmanaged-preview\\n%%EOF\\n")

        class Completed:
            returncode = 0
            stdout = b""
            stderr = b""

        return Completed()

    monkeypatch.setattr("app.tasks.preview.subprocess.run", fake_libreoffice)
    convert_office_to_pdf(file_id=file_id, storage_root=str(tmp_path / "unused-root"))

    preview_meta = managed_client.get(
        f"/api/v1/files/{file_id}/preview",
        headers=managed_auth_headers,
    )
    assert preview_meta.status_code == 200
    assert preview_meta.json()["data"]["preview_status"] == "ready"

    preview_content = managed_client.get(
        f"/api/v1/files/{file_id}/preview/content",
        headers=managed_auth_headers,
    )
    assert preview_content.status_code == 200
    assert preview_content.content.startswith(b"%PDF-1.4")
