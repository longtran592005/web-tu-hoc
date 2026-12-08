"""Kiểm thử tích hợp Module Học Liệu, Tệp, YouTube, An Toàn & Hàng Đợi (B2a).

13 ca kiểm thử bắt buộc:
1. test_upload_pdf_processes_to_text_chunks
2. test_exe_renamed_pdf_rejected
3. test_oversized_file_rejected
4. test_path_traversal_contained
5. test_student_a_cannot_access_student_b_private_doc
6. test_student_cannot_edit_official_doc
7. test_teacher_restricted_to_own_course
8. test_document_versions_preserve_history
9. test_range_request_returns_206
10. test_failed_job_retryable
11. test_cancel_job
12. test_worker_survives_corrupt_file
13. test_duration_seconds_from_server_not_client
"""

import json
from unittest.mock import patch

import pytest
from httpx import AsyncClient
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.models import (
    Document,
    DocumentVersion,
    ProcessingJob,
    TeacherProfile,
    TextChunk,
    User,
)
from app.services.storage import LocalStorageBackend, storage
from app.worker.tasks import execute_processing_job
from tests.integration.helpers import CSRF_HEADERS, create_user, flush_lockout, login


def generate_valid_pdf_bytes(
    content: str = "Tai lieu hoc phan Cau truc du lieu va giai thuat",
) -> bytes:
    """Tạo một tệp PDF hợp lệ chuẩn có text layer bằng cấu trúc chuẩn."""
    stream_content = f"BT /F1 12 Tf 72 712 Td ({content}) Tj ET\n".encode("latin1")
    stream_len = len(stream_content)
    obj1 = b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
    obj2 = b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
    obj3 = (
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
    )
    obj4 = b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
    obj5 = (
        f"5 0 obj\n<< /Length {stream_len} >>\nstream\n".encode("ascii")
        + stream_content
        + b"endstream\nendobj\n"
    )
    header = b"%PDF-1.4\n"
    offsets = [0]
    curr = len(header)
    for obj in [obj1, obj2, obj3, obj4, obj5]:
        offsets.append(curr)
        curr += len(obj)
    xref_offset = curr
    xref = b"xref\n0 6\n0000000000 65535 f \n" + b"".join(
        f"{off:010d} 00000 n \n".encode("ascii") for off in offsets[1:]
    )
    trailer_payload = f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n"
    trailer = trailer_payload.encode("ascii")
    return header + obj1 + obj2 + obj3 + obj4 + obj5 + xref + trailer


@pytest.mark.asyncio
async def test_upload_pdf_processes_to_text_chunks(client: AsyncClient) -> None:
    """1. Upload file PDF hợp lệ -> job hoàn tất -> text_chunks có page_number và content."""
    await create_user("2301001", "student")
    await login(client, "2301001")

    pdf_bytes = generate_valid_pdf_bytes("Cay Nhi Phan va Giai Thuat")
    files = {"file": ("dsa_lecture.pdf", pdf_bytes, "application/pdf")}
    data = {"meta": json.dumps({"title": "DSA Lecture 1"})}

    res = await client.post(
        "/api/v1/documents/upload",
        files=files,
        data=data,
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 202
    res_data = res.json()["data"]
    doc_id = res_data["id"]

    async with SessionLocal() as db:
        job = (
            await db.execute(select(ProcessingJob).where(ProcessingJob.document_id == doc_id))
        ).scalar_one()
        ok = await execute_processing_job(job.id)
        assert ok is True

        chunks = (
            (await db.execute(select(TextChunk).where(TextChunk.document_id == doc_id)))
            .scalars()
            .all()
        )
        assert len(chunks) >= 1
        assert chunks[0].page_number == 1
        assert "Cay Nhi Phan" in chunks[0].content


@pytest.mark.asyncio
async def test_exe_renamed_pdf_rejected(client: AsyncClient) -> None:
    """2. Tệp thực thi .exe đổi đuôi thành .pdf bị phát hiện và từ chối (415)."""
    await create_user("2301002", "student")
    await login(client, "2301002")

    fake_pdf = b"MZ\x90\x00\x03\x00\x00\x00" + b"\x00" * 100
    files = {"file": ("malware.pdf", fake_pdf, "application/pdf")}

    res = await client.post("/api/v1/documents/upload", files=files, headers=CSRF_HEADERS)
    assert res.status_code == 415
    assert res.json()["error"]["code"] == "MALICIOUS_FILE_DETECTED"


@pytest.mark.asyncio
async def test_oversized_file_rejected(client: AsyncClient) -> None:
    """3. Tệp vượt quá giới hạn cấu hình bị từ chối với status 413."""
    await create_user("2301003", "student")
    await login(client, "2301003")

    original_max = settings.max_upload_size_bytes
    try:
        settings.max_upload_size_bytes = 1000
        oversized_data = b"%PDF-1.4\n" + b"X" * 1500
        files = {"file": ("large.pdf", oversized_data, "application/pdf")}

        res = await client.post("/api/v1/documents/upload", files=files, headers=CSRF_HEADERS)
        assert res.status_code == 413
        assert res.json()["error"]["code"] == "FILE_TOO_LARGE"
    finally:
        settings.max_upload_size_bytes = original_max


@pytest.mark.asyncio
async def test_path_traversal_contained(client: AsyncClient) -> None:
    """4. Tên tệp chứa ../../etc/passwd được xử lý an toàn, không thoát ra ngoài thư mục storage."""
    await create_user("2301004", "student")
    await login(client, "2301004")

    pdf_bytes = generate_valid_pdf_bytes("An toan bao mat")
    traversal_filename = "../../../../etc/passwd.pdf"
    files = {"file": (traversal_filename, pdf_bytes, "application/pdf")}

    res = await client.post("/api/v1/documents/upload", files=files, headers=CSRF_HEADERS)
    assert res.status_code == 202
    doc_id = res.json()["data"]["id"]

    async with SessionLocal() as db:
        doc = (await db.execute(select(Document).where(Document.id == doc_id))).scalar_one()
        assert doc.storage_path is not None
        assert "etc" not in doc.storage_path
        assert isinstance(storage, LocalStorageBackend)
        assert storage.exists(doc.storage_path)
        assert storage.load(doc.storage_path) == pdf_bytes


@pytest.mark.asyncio
async def test_student_a_cannot_access_student_b_private_doc(client: AsyncClient) -> None:
    """5. Sinh viên A không thể xem metadata hoặc tải file tài liệu cá nhân của sinh viên B."""
    await create_user("2301005", "student")
    await create_user("2301006", "student")

    await login(client, "2301005")
    pdf_bytes = generate_valid_pdf_bytes("Tai lieu ca nhan cua Sinh Vien A")
    files = {"file": ("private_a.pdf", pdf_bytes, "application/pdf")}
    data = {"meta": json.dumps({"title": "Private Doc A", "scope": "personal"})}
    res = await client.post(
        "/api/v1/documents/upload",
        files=files,
        data=data,
        headers=CSRF_HEADERS,
    )
    doc_id = res.json()["data"]["id"]

    await login(client, "2301006")

    res_get = await client.get(f"/api/v1/documents/{doc_id}", headers=CSRF_HEADERS)
    assert res_get.status_code == 403
    assert res_get.json()["error"]["code"] == "PERMISSION_DENIED"

    res_file = await client.get(f"/api/v1/documents/{doc_id}/file", headers=CSRF_HEADERS)
    assert res_file.status_code == 403

    res_list = await client.get("/api/v1/documents", headers=CSRF_HEADERS)
    items = res_list.json()["data"]["items"]
    assert all(item["id"] != doc_id for item in items)


@pytest.mark.asyncio
async def test_student_cannot_edit_official_doc(client: AsyncClient) -> None:
    """6. Sinh viên không được phép xoá hay chỉnh sửa tài liệu trường (scope=school)."""
    await create_user("ADM0001", "admin", email="adm0001@alh.edu.vn")
    await login(client, "ADM0001")

    pdf_bytes = generate_valid_pdf_bytes("Giao trinh chinh thuc")
    files = {"file": ("school_book.pdf", pdf_bytes, "application/pdf")}
    data = {"meta": json.dumps({"title": "Official Textbook", "scope": "school"})}
    res = await client.post(
        "/api/v1/documents/upload",
        files=files,
        data=data,
        headers=CSRF_HEADERS,
    )
    doc_id = res.json()["data"]["id"]

    await create_user("2301007", "student")
    await flush_lockout("2301007")
    await login(client, "2301007")

    res_del = await client.delete(f"/api/v1/documents/{doc_id}", headers=CSRF_HEADERS)
    assert res_del.status_code == 403
    assert res_del.json()["error"]["code"] == "PERMISSION_DENIED"


@pytest.mark.asyncio
async def test_teacher_restricted_to_own_course(client: AsyncClient) -> None:
    """7. Giảng viên bị giới hạn phạm vi tài liệu theo môn học được phân công."""
    await create_user("GV0219", "teacher", email="gv0219@alh.edu.vn")
    await create_user("GV0345", "teacher", email="gv0345@alh.edu.vn")

    async with SessionLocal() as db:
        tp1 = (
            await db.execute(select(TeacherProfile).join(User).where(User.student_code == "GV0219"))
        ).scalar_one()
        tp1.assigned_class_names = ["crs_dsa"]
        tp2 = (
            await db.execute(select(TeacherProfile).join(User).where(User.student_code == "GV0345"))
        ).scalar_one()
        tp2.assigned_class_names = ["crs_db"]
        await db.commit()

    await login(client, "GV0219")
    pdf_bytes = generate_valid_pdf_bytes("DSA bai giang")
    files = {"file": ("dsa.pdf", pdf_bytes, "application/pdf")}
    data = {"meta": json.dumps({"title": "DSA Topic", "scope": "personal"})}
    res = await client.post(
        "/api/v1/documents/upload",
        files=files,
        data=data,
        headers=CSRF_HEADERS,
    )
    dsa_doc_id = res.json()["data"]["id"]

    await login(client, "GV0345")
    res_list = await client.get("/api/v1/documents", headers=CSRF_HEADERS)
    items = res_list.json()["data"]["items"]
    assert all(item["id"] != dsa_doc_id for item in items)


@pytest.mark.asyncio
async def test_document_versions_preserve_history(client: AsyncClient) -> None:
    """8. Tải phiên bản mới bảo lưu đầy đủ lịch sử phiên bản cũ trong document_versions."""
    await create_user("ADM0002", "admin", email="adm0002@alh.edu.vn")
    await login(client, "ADM0002")

    v1_bytes = generate_valid_pdf_bytes("Version 1 Content")
    files1 = {"file": ("doc_v1.pdf", v1_bytes, "application/pdf")}
    res1 = await client.post("/api/v1/documents/upload", files=files1, headers=CSRF_HEADERS)
    doc_id = res1.json()["data"]["id"]

    v2_bytes = generate_valid_pdf_bytes("Version 2 Content Updated")
    files2 = {"file": ("doc_v2.pdf", v2_bytes, "application/pdf")}
    res2 = await client.post(
        f"/api/v1/documents/{doc_id}/versions",
        files=files2,
        data={"change_summary": "Sửa lỗi chương 1"},
        headers=CSRF_HEADERS,
    )
    assert res2.status_code == 202
    assert res2.json()["data"]["version"] == 2

    async with SessionLocal() as db:
        versions = (
            (
                await db.execute(
                    select(DocumentVersion)
                    .where(DocumentVersion.document_id == doc_id)
                    .order_by(DocumentVersion.version_number.asc())
                )
            )
            .scalars()
            .all()
        )
        assert len(versions) == 2
        assert versions[0].version_number == 1
        assert versions[1].version_number == 2
        assert versions[1].change_summary == "Sửa lỗi chương 1"


@pytest.mark.asyncio
async def test_range_request_returns_206(client: AsyncClient) -> None:
    """9. Yêu cầu HTTP Range trả về mã 206 Partial Content và đúng byte slice."""
    await create_user("2301008", "student")
    await login(client, "2301008")

    pdf_bytes = generate_valid_pdf_bytes("Stream Range Test Bytes")
    files = {"file": ("range_test.pdf", pdf_bytes, "application/pdf")}
    res_up = await client.post("/api/v1/documents/upload", files=files, headers=CSRF_HEADERS)
    doc_id = res_up.json()["data"]["id"]

    headers = {**CSRF_HEADERS, "Range": "bytes=0-50"}
    res_range = await client.get(f"/api/v1/documents/{doc_id}/file", headers=headers)
    assert res_range.status_code == 206
    assert res_range.headers["accept-ranges"] == "bytes"
    assert "bytes 0-50/" in res_range.headers["content-range"]
    assert len(res_range.content) == 51
    assert res_range.content == pdf_bytes[:51]


@pytest.mark.asyncio
async def test_failed_job_retryable(client: AsyncClient) -> None:
    """10. Tác vụ xử lý tài liệu bị thất bại có thể được retry qua endpoint retry."""
    await create_user("ADM0003", "admin", email="adm0003@alh.edu.vn")
    await login(client, "ADM0003")

    pdf_bytes = generate_valid_pdf_bytes("Retryable Task")
    files = {"file": ("retry.pdf", pdf_bytes, "application/pdf")}
    res_up = await client.post("/api/v1/documents/upload", files=files, headers=CSRF_HEADERS)
    doc_id = res_up.json()["data"]["id"]

    async with SessionLocal() as db:
        job = (
            await db.execute(select(ProcessingJob).where(ProcessingJob.document_id == doc_id))
        ).scalar_one()
        job.stage = "failed"
        job.error_message = "Mô phỏng lỗi"
        await db.commit()

    res_retry = await client.post(f"/api/v1/admin/jobs/{job.id}/retry", headers=CSRF_HEADERS)
    assert res_retry.status_code == 200

    async with SessionLocal() as db:
        job_updated = (
            await db.execute(select(ProcessingJob).where(ProcessingJob.id == job.id))
        ).scalar_one()
        assert job_updated.stage in ("queued", "ready")
        assert job_updated.error_message is None


@pytest.mark.asyncio
async def test_cancel_job(client: AsyncClient) -> None:
    """11. Admin có thể huỷ tác vụ xử lý đang trong hàng đợi."""
    await create_user("ADM0004", "admin", email="adm0004@alh.edu.vn")
    await login(client, "ADM0004")

    pdf_bytes = generate_valid_pdf_bytes("Cancel Task")
    files = {"file": ("cancel.pdf", pdf_bytes, "application/pdf")}
    res_up = await client.post("/api/v1/documents/upload", files=files, headers=CSRF_HEADERS)
    doc_id = res_up.json()["data"]["id"]

    async with SessionLocal() as db:
        job = (
            await db.execute(select(ProcessingJob).where(ProcessingJob.document_id == doc_id))
        ).scalar_one()

    res_del = await client.delete(f"/api/v1/admin/jobs/{job.id}", headers=CSRF_HEADERS)
    assert res_del.status_code == 200

    async with SessionLocal() as db:
        job_updated = (
            await db.execute(select(ProcessingJob).where(ProcessingJob.id == job.id))
        ).scalar_one()
        assert job_updated.stage == "cancelled"


@pytest.mark.asyncio
async def test_worker_survives_corrupt_file(client: AsyncClient) -> None:
    """12. Worker xử lý an toàn khi gặp tệp hỏng, ghi stage=failed mà không làm sập tiến trình."""
    await create_user("ADM0005", "admin", email="adm0005@alh.edu.vn")
    await login(client, "ADM0005")

    corrupt_pdf = b"%PDF-1.4\n" + b"\xff\xfe\xfdCorruptCorruptStreamDataNotValidPDF\x00\x00"
    files = {"file": ("corrupt.pdf", corrupt_pdf, "application/pdf")}
    res_up = await client.post("/api/v1/documents/upload", files=files, headers=CSRF_HEADERS)
    assert res_up.status_code == 202
    doc_id = res_up.json()["data"]["id"]

    async with SessionLocal() as db:
        job = (
            await db.execute(select(ProcessingJob).where(ProcessingJob.document_id == doc_id))
        ).scalar_one()
        result = await execute_processing_job(job.id)
        assert result is False

        await db.refresh(job)
        assert job.stage == "failed"
        assert job.error_message is not None

        doc = (await db.execute(select(Document).where(Document.id == doc_id))).scalar_one()
        assert doc.processing_status == "failed"


@pytest.mark.asyncio
async def test_duration_seconds_from_server_not_client(client: AsyncClient) -> None:
    """13. Thời lượng video YouTube luôn do server quyết định, bỏ qua giá trị client gửi lên."""
    await create_user("2301009", "student")
    await login(client, "2301009")

    fake_client_duration = 999999
    payload = {
        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "title": "Rick Astley - Never Gonna Give You Up",
        "type": "youtube",
        "durationSeconds": fake_client_duration,
    }

    res = await client.post("/api/v1/documents/link", json=payload, headers=CSRF_HEADERS)
    assert res.status_code == 201
    doc_data = res.json()["data"]

    assert doc_data["durationSeconds"] != fake_client_duration
    assert doc_data["durationSeconds"] > 0


@pytest.mark.asyncio
async def test_worker_job_reaches_ready_after_embedding_placeholder(
    client: AsyncClient,
) -> None:
    """Worker đi qua pipeline xử lý, embedding hiện là bước giữ chỗ B4."""
    await create_user("ADM0008", "admin", email="adm0008@alh.edu.vn")
    await login(client, "ADM0008")
    response = await client.post(
        "/api/v1/documents/upload",
        files={"file": ("pipeline.pdf", generate_valid_pdf_bytes(), "application/pdf")},
        data={"meta": json.dumps({"title": "Pipeline B2a"})},
        headers=CSRF_HEADERS,
    )
    assert response.status_code == 202
    document_id = response.json()["data"]["id"]
    async with SessionLocal() as db:
        job = await db.scalar(select(ProcessingJob).where(ProcessingJob.document_id == document_id))
        assert job is not None
        assert job.stage == "ready"
        stages: list[str] = []

        def capture_stage(session: object) -> None:
            for item in getattr(session, "identity_map", {}).values():
                if isinstance(item, ProcessingJob):
                    stages.append(item.stage)

        event.listen(AsyncSession.sync_session_class, "after_commit", capture_stage)
        try:
            assert await execute_processing_job(job.id)
        finally:
            event.remove(AsyncSession.sync_session_class, "after_commit", capture_stage)
        await db.refresh(job)
        assert job.stage == "ready"
        assert stages[-3:] == ["extracting", "embedding", "ready"]


@pytest.mark.asyncio
async def test_documents_library_videos_tags_and_youtube_playlist(client: AsyncClient) -> None:
    """B2a: thư viện video/tag và preview playlist YouTube là endpoint thật."""
    await create_user("ADM0006", "admin", email="adm0006@alh.edu.vn")
    await login(client, "ADM0006")

    video = await client.post(
        "/api/v1/documents/upload",
        files={"file": ("sample.mp4", b"sample video", "video/mp4")},
        data={"meta": json.dumps({"title": "Video B2a", "tags": ["Cấu trúc dữ liệu"]})},
        headers=CSRF_HEADERS,
    )
    assert video.status_code == 202
    videos = await client.get("/api/v1/documents/videos", headers=CSRF_HEADERS)
    assert videos.status_code == 200
    assert any(item["id"] == video.json()["data"]["id"] for item in videos.json()["data"])

    tags = await client.get("/api/v1/documents/tags", headers=CSRF_HEADERS)
    assert tags.status_code == 200
    assert any(item["name"] == "Cấu trúc dữ liệu" for item in tags.json()["data"])

    mock_fixture_playlist = {
        "videoId": "dQw4w9WgXcQ",
        "title": "Rick Astley Playlist",
        "channelTitle": "Rick Astley",
        "isPlaylist": True,
        "playlistId": "PL1234567890",
        "playlistTitle": "Rick Astley Playlist",
        "items": [
            {"videoId": f"item{i}", "title": f"Video {i}", "durationSeconds": 200, "thumbnailUrl": ""}
            for i in range(3)
        ],
    }
    with patch("app.api.v1.documents.fetch_youtube_preview", return_value=mock_fixture_playlist):
        preview = await client.post(
            "/api/v1/documents/preview/youtube",
            json={"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1234567890"},
            headers=CSRF_HEADERS,
        )
        assert preview.status_code == 200
        assert preview.json()["data"]["playlistId"] == "PL1234567890"
        assert len(preview.json()["data"]["items"]) == 3


@pytest.mark.asyncio
async def test_official_metadata_visibility_and_versions_are_real(client: AsyncClient) -> None:
    """B2a: admin gán metadata chính thống, ẩn/hiện và tạo/liệt kê phiên bản."""
    await create_user("ADM0007", "admin", email="adm0007@alh.edu.vn")
    await login(client, "ADM0007")
    upload = await client.post(
        "/api/v1/documents/upload",
        files={"file": ("official.pdf", generate_valid_pdf_bytes(), "application/pdf")},
        data={"meta": json.dumps({"title": "Official B2a"})},
        headers=CSRF_HEADERS,
    )
    doc_id = upload.json()["data"]["id"]

    metadata = await client.post(
        "/api/v1/documents/official-metadata",
        json={"documentId": doc_id, "officialLevel": "required", "isOfficial": True},
        headers=CSRF_HEADERS,
    )
    assert metadata.status_code == 200
    assert metadata.json()["data"]["officialLevel"] == "required"

    toggled = await client.post(
        f"/api/v1/documents/{doc_id}/toggle-visibility", headers=CSRF_HEADERS
    )
    assert toggled.status_code == 200
    assert toggled.json()["data"]["status"] == "archived"

    published = await client.post(
        "/api/v1/documents/versions",
        json={"documentId": doc_id, "note": "Cập nhật metadata"},
        headers=CSRF_HEADERS,
    )
    assert published.status_code == 200
    assert published.json()["data"]["version"] == 2
    versions = await client.get(
        "/api/v1/documents/versions",
        params={"documentId": doc_id},
        headers=CSRF_HEADERS,
    )
    assert versions.status_code == 200
    assert [item["version"] for item in versions.json()["data"]] == [2, 1]
