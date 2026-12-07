"""Integration tests for B-FAST Slice A & A.1:
- Documents player data (saved position, coverage)
- Outline & search
- Notes privacy & isolation
- Favorites toggle
- Bookmarks bounds [0, duration] & privacy
- Lecture notes draft/publish/history/restore and access control
- Without lecture notes (teacher/admin only)
- Strict Markdown sanitization with nh3 (XSS prevention, image source restriction)
- SSRF prevention on link preview & YouTube preview
"""

from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import (
    Chapter,
    Course,
    Document,
    TeacherAssignment,
    TextChunk,
    Transcript,
    User,
)
from app.services.markdown import render_markdown, sanitize_html
from app.services.ssrf import SSRFValidationError, validate_url_and_resolve_ips
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.fixture
async def setup_course_and_doc(client: AsyncClient) -> str:
    async with SessionLocal() as db:
        course = await db.scalar(select(Course).where(Course.id == "crs_a_test"))
        if not course:
            course = Course(id="crs_a_test", code="CS101_A", name="Lát A Test Course")
            db.add(course)
            await db.commit()

        doc = await db.scalar(select(Document).where(Document.id == "doc_a_video"))
        if not doc:
            teacher_user = await db.scalar(select(User).where(User.student_code == "GV0219"))
            if not teacher_user:
                await create_user("GV0219", "teacher", full_name="TS. Nguyễn Thị Hồng Nhung")
                teacher_user = await db.scalar(select(User).where(User.student_code == "GV0219"))
                assert teacher_user is not None

            # Phân công giảng viên vào môn
            assignment = await db.scalar(
                select(TeacherAssignment).where(
                    TeacherAssignment.teacher_id == teacher_user.id,
                    TeacherAssignment.course_id == "crs_a_test",
                )
            )
            if not assignment:
                db.add(
                    TeacherAssignment(
                        teacher_id=teacher_user.id,
                        course_id="crs_a_test",
                        class_code="DH12-CNTT",
                    )
                )
                await db.commit()

            doc = Document(
                id="doc_a_video",
                title="Video Lát A Cơ Bản",
                resource_type="video",
                scope="school",
                status="published",
                course_id="crs_a_test",
                uploaded_by=teacher_user.id,
                duration_seconds=300,
            )
            db.add(doc)
            await db.commit()

            # Thêm chapter, transcript, text_chunk
            db.add_all(
                [
                    Chapter(
                        document_id="doc_a_video",
                        title="Mở đầu",
                        start_seconds=0,
                        end_seconds=60,
                        order_index=1,
                    ),
                    Transcript(
                        document_id="doc_a_video",
                        start_seconds=0,
                        end_seconds=10,
                        text="Xin chào các bạn",
                    ),
                    TextChunk(
                        document_id="doc_a_video",
                        chunk_index=0,
                        content="Xin chào các bạn đến với môn học",
                    ),
                ]
            )
            await db.commit()
    return "doc_a_video"


@pytest.mark.asyncio
async def test_player_data_and_outline_and_search(
    client: AsyncClient, setup_course_and_doc: str
) -> None:
    doc_id = setup_course_and_doc
    await create_user("2300901", "student")
    await login(client, "2300901")

    # 1. Player Data
    player_res = await client.get(f"/api/v1/documents/{doc_id}/player", headers=CSRF_HEADERS)
    assert player_res.status_code == 200
    p_data = player_res.json()["data"]
    assert p_data["document"]["id"] == doc_id
    assert len(p_data["chapters"]) >= 1
    assert len(p_data["transcript"]) >= 1

    # 2. Outline
    outline_res = await client.get(f"/api/v1/documents/{doc_id}/outline", headers=CSRF_HEADERS)
    assert outline_res.status_code == 200
    assert len(outline_res.json()["data"]) >= 1

    # 3. Search in document
    search_res = await client.get(f"/api/v1/documents/{doc_id}/search?q=chào", headers=CSRF_HEADERS)
    assert search_res.status_code == 200
    assert len(search_res.json()["data"]) >= 1


@pytest.mark.asyncio
async def test_player_data_saved_position_and_coverage(
    client: AsyncClient, setup_course_and_doc: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    doc_id = setup_course_and_doc
    await create_user("2300910", "student")
    await login(client, "2300910")

    # Tạo phiên học với duration 300s
    start_res = await client.post(
        "/api/v1/study/sessions",
        json={"resourceId": doc_id, "durationSeconds": 300},
        headers=CSRF_HEADERS,
    )
    assert start_res.status_code == 200
    session_id = start_res.json()["data"]["id"]

    t0 = datetime(2026, 11, 5, 10, 0, 0, tzinfo=UTC)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t0)
    await client.post(
        "/api/v1/study/heartbeat",
        json={"sessionId": session_id, "eventId": "init-1", "activeSeconds": 0},
        headers=CSRF_HEADERS,
    )

    # Sau 15s thật, gửi heartbeat hợp lệ
    t1 = t0 + timedelta(seconds=15)
    monkeypatch.setattr("app.api.v1.study.server_now", lambda: t1)
    hb = await client.post(
        "/api/v1/study/heartbeat",
        json={
            "sessionId": session_id,
            "eventId": "pos-check-1",
            "activeSeconds": 15,
            "position": 120,
            "segments": [[0, 15]],
        },
        headers=CSRF_HEADERS,
    )
    assert hb.status_code == 200
    assert hb.json()["data"]["countedSeconds"] == 15

    # Lấy player data: phải trả về đúng savedPosition=120 và progressPercent khớp
    player_res = await client.get(f"/api/v1/documents/{doc_id}/player", headers=CSRF_HEADERS)
    assert player_res.status_code == 200
    p_data = player_res.json()["data"]
    assert p_data["savedPosition"] == 120
    assert p_data["progressPercent"] > 0


@pytest.mark.asyncio
async def test_notes_privacy_and_isolation(client: AsyncClient, setup_course_and_doc: str) -> None:
    doc_id = setup_course_and_doc
    await create_user("2300902", "student")
    await create_user("2300903", "student")

    # User 1 tạo note
    await login(client, "2300902")
    created = await client.post(
        f"/api/v1/documents/{doc_id}/notes",
        json={"content": "Ghi chú bí mật của SV1", "timeSeconds": 15.5, "color": "yellow"},
        headers=CSRF_HEADERS,
    )
    assert created.status_code == 200
    note_id = created.json()["data"]["id"]

    # User 1 thấy note
    my_notes = await client.get(f"/api/v1/documents/{doc_id}/notes", headers=CSRF_HEADERS)
    assert any(n["id"] == note_id for n in my_notes.json()["data"])

    # User 2 không thấy note của User 1
    await login(client, "2300903")
    other_notes = await client.get(f"/api/v1/documents/{doc_id}/notes", headers=CSRF_HEADERS)
    assert not any(n["id"] == note_id for n in other_notes.json()["data"])

    # User 2 sửa hoặc xoá note của User 1 -> 404
    patch_res = await client.patch(
        f"/api/v1/documents/notes/{note_id}",
        json={"content": "Hacker sửa"},
        headers=CSRF_HEADERS,
    )
    assert patch_res.status_code == 404
    del_res = await client.delete(f"/api/v1/documents/notes/{note_id}", headers=CSRF_HEADERS)
    assert del_res.status_code == 404


@pytest.mark.asyncio
async def test_favorite_toggle(client: AsyncClient, setup_course_and_doc: str) -> None:
    doc_id = setup_course_and_doc
    await create_user("2300904", "student")
    await login(client, "2300904")

    # Bật favorite
    fav1 = await client.post(f"/api/v1/documents/{doc_id}/favorite", headers=CSRF_HEADERS)
    assert fav1.status_code == 200
    assert fav1.json()["data"]["isFavorite"] is True

    # Tắt favorite
    fav2 = await client.post(f"/api/v1/documents/{doc_id}/favorite", headers=CSRF_HEADERS)
    assert fav2.status_code == 200
    assert fav2.json()["data"]["isFavorite"] is False


@pytest.mark.asyncio
async def test_bookmark_bounds_and_privacy(client: AsyncClient, setup_course_and_doc: str) -> None:
    """Bookmark ngoài [0, duration] bị từ chối; bookmark của người khác không truy cập được."""
    doc_id = setup_course_and_doc
    await create_user("2300911", "student")
    await create_user("2300912", "student")

    await login(client, "2300911")

    # 1. Position âm -> 422
    bm_neg = await client.post(
        "/api/v1/study/bookmarks",
        json={"resourceId": doc_id, "positionSeconds": -5, "note": "Âm"},
        headers=CSRF_HEADERS,
    )
    assert bm_neg.status_code == 422
    assert bm_neg.json()["error"]["code"] == "INVALID_POSITION"

    # 2. Position vượt quá duration tài liệu (duration=300s) -> 422
    bm_over = await client.post(
        "/api/v1/study/bookmarks",
        json={"resourceId": doc_id, "positionSeconds": 350, "note": "Quá đà"},
        headers=CSRF_HEADERS,
    )
    assert bm_over.status_code == 422
    assert bm_over.json()["error"]["code"] == "INVALID_POSITION"

    # 3. Position hợp lệ -> 200
    bm_ok = await client.post(
        "/api/v1/study/bookmarks",
        json={"resourceId": doc_id, "positionSeconds": 150, "note": "Điểm nhớ quan trọng"},
        headers=CSRF_HEADERS,
    )
    assert bm_ok.status_code == 200
    bm_id = bm_ok.json()["data"]["id"]

    # 4. Người dùng khác (2300912) không đọc/sửa/xoá được bookmark của 2300911
    await login(client, "2300912")
    list_res = await client.get("/api/v1/study/bookmarks", headers=CSRF_HEADERS)
    assert not any(b["id"] == bm_id for b in list_res.json()["data"])

    patch_res = await client.patch(
        f"/api/v1/study/bookmarks/{bm_id}",
        json={"note": "Hacker cố sửa bookmark"},
        headers=CSRF_HEADERS,
    )
    assert patch_res.status_code == 404

    del_res = await client.delete(f"/api/v1/study/bookmarks/{bm_id}", headers=CSRF_HEADERS)
    assert del_res.status_code == 404


@pytest.mark.asyncio
async def test_lecture_notes_access_control_and_workflow(
    client: AsyncClient, setup_course_and_doc: str
) -> None:
    """Giảng viên môn khác/SV không sửa được, luồng nháp -> xuất bản -> lịch sử -> khôi phục."""
    doc_id = setup_course_and_doc
    await create_user("2300913", "student")
    await create_user("GV9999", "teacher", full_name="TS. Giảng Viên Khác")

    # 1. Sinh viên soạn bài giảng -> 403
    await login(client, "2300913")
    sv_put = await client.put(
        f"/api/v1/documents/{doc_id}/lecture-notes",
        json={"content": "SV tự viết bài giảng"},
        headers=CSRF_HEADERS,
    )
    assert sv_put.status_code == 403

    # 2. Giảng viên môn khác (không được phân công crs_a_test) -> 403
    await login(client, "GV9999")
    other_gv_put = await client.put(
        f"/api/v1/documents/{doc_id}/lecture-notes",
        json={"content": "GV khác cố tình sửa"},
        headers=CSRF_HEADERS,
    )
    assert other_gv_put.status_code == 403

    # 3. Giảng viên phụ trách (GV0219) soạn nháp phiên bản 1
    await login(client, "GV0219")
    v1_save = await client.put(
        f"/api/v1/documents/{doc_id}/lecture-notes",
        json={"title": "Bài giảng Nháp v1", "contentMarkdown": "Nội dung v1"},
        headers=CSRF_HEADERS,
    )
    assert v1_save.status_code == 200

    # 4. Khi còn nháp, sinh viên không xem được -> 404
    await login(client, "2300913")
    sv_get = await client.get(f"/api/v1/documents/{doc_id}/lecture-notes", headers=CSRF_HEADERS)
    assert sv_get.status_code == 404

    # 4b. Chi tiết tài liệu báo đúng cờ hasLectureNotes (frontend dựa vào cờ
    #     này để không gọi /lecture-notes khi chắc chắn 404):
    #     SV chỉ tính bản đã xuất bản, GV thấy cả bản nháp.
    sv_detail = await client.get(f"/api/v1/documents/{doc_id}", headers=CSRF_HEADERS)
    assert sv_detail.status_code == 200
    assert sv_detail.json()["data"]["hasLectureNotes"] is False
    await login(client, "GV0219")
    gv_detail = await client.get(f"/api/v1/documents/{doc_id}", headers=CSRF_HEADERS)
    assert gv_detail.json()["data"]["hasLectureNotes"] is True

    # 5. Giảng viên xuất bản v1
    await login(client, "GV0219")
    pub1 = await client.post(
        f"/api/v1/documents/{doc_id}/lecture-notes/publish",
        json={"changeSummary": "Xuất bản v1"},
        headers=CSRF_HEADERS,
    )
    assert pub1.status_code == 200

    # Sinh viên xem được bản đã xuất bản
    await login(client, "2300913")
    sv_get2 = await client.get(f"/api/v1/documents/{doc_id}/lecture-notes", headers=CSRF_HEADERS)
    assert sv_get2.status_code == 200
    assert sv_get2.json()["data"]["title"] == "Bài giảng Nháp v1"
    sv_detail2 = await client.get(f"/api/v1/documents/{doc_id}", headers=CSRF_HEADERS)
    assert sv_detail2.json()["data"]["hasLectureNotes"] is True

    # 6. Giảng viên sửa và xuất bản v2
    await login(client, "GV0219")
    await client.put(
        f"/api/v1/documents/{doc_id}/lecture-notes",
        json={"title": "Bài giảng Đã Sửa v2", "contentMarkdown": "Nội dung v2"},
        headers=CSRF_HEADERS,
    )
    pub2 = await client.post(
        f"/api/v1/documents/{doc_id}/lecture-notes/publish",
        json={"changeSummary": "Xuất bản v2"},
        headers=CSRF_HEADERS,
    )
    assert pub2.status_code == 200

    # 7. Xem lịch sử phiên bản
    versions = await client.get(
        f"/api/v1/documents/{doc_id}/lecture-notes/versions", headers=CSRF_HEADERS
    )
    assert versions.status_code == 200
    v_list = versions.json()["data"]
    assert len(v_list) >= 2
    v1_id = next(v["id"] for v in v_list if v["versionNumber"] == 1)

    # 8. Khôi phục lại phiên bản 1
    restored = await client.post(
        f"/api/v1/documents/{doc_id}/lecture-notes/versions/{v1_id}/restore",
        headers=CSRF_HEADERS,
    )
    assert restored.status_code == 200
    assert restored.json()["data"]["contentMarkdown"] == "Nội dung v1"


@pytest.mark.asyncio
async def test_without_lecture_notes_teacher_admin_only(client: AsyncClient) -> None:
    """without-lecture-notes chỉ thấy cho giảng viên/admin; sinh viên bị 403."""
    await create_user("2300914", "student")
    await create_user("GV0220", "teacher", full_name="TS. Giảng Viên Test")

    # Sinh viên truy cập -> 403
    await login(client, "2300914")
    sv_res = await client.get("/api/v1/documents/without-lecture-notes", headers=CSRF_HEADERS)
    assert sv_res.status_code == 403

    # Giảng viên truy cập -> 200
    await login(client, "GV0220")
    gv_res = await client.get("/api/v1/documents/without-lecture-notes", headers=CSRF_HEADERS)
    assert gv_res.status_code == 200
    assert isinstance(gv_res.json()["data"], list)


def test_markdown_sanitizer_nh3_strict_xss_and_images() -> None:
    """Kiểm thử sanitize Markdown bằng nh3: loại bỏ toàn bộ XSS, ảnh chỉ từ kho hệ thống."""
    # 1. Các vector XSS nguy hiểm
    xss_payloads = [
        "<script>alert(1)</script>",
        '<img src="x" onerror="alert(\'XSS\')" />',
        "<a href=\"javascript:alert('XSS')\">Click me</a>",
        '<iframe src="https://evil.com"></iframe>',
        "<svg><script>alert(1)</script></svg>",
        "<style>body { display: none; }</style>",
        '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">Data URL</a>',
    ]
    for payload in xss_payloads:
        clean = sanitize_html(payload)
        assert "<script>" not in clean
        assert "onerror=" not in clean
        assert "javascript:" not in clean
        assert "<iframe" not in clean
        assert "<svg" not in clean
        assert "<style" not in clean
        assert "data:" not in clean

    # 2. Ảnh từ domain bên ngoài hoặc không phải kho lưu trữ hệ thống -> bị loại src
    ext_img = '<img src="https://evil.com/tracker.png" alt="tracker" />'
    clean_ext = sanitize_html(ext_img)
    assert "https://evil.com" not in clean_ext

    # 3. Ảnh từ kho lưu trữ hệ thống -> được giữ nguyên an toàn
    storage_imgs = [
        '<img src="/api/v1/storage/documents/chart.png" alt="Chart" />',
        '<img src="/storage/uploads/diagram.png" alt="Diagram" />',
        '<img src="https://cdn.alh.edu.vn/storage/doc.png" alt="CDN Doc" />',
    ]
    for img_html in storage_imgs:
        clean_storage = sanitize_html(img_html)
        assert "src=" in clean_storage

    # 4. Render markdown kết hợp
    md_text = (
        "# Tiêu đề\n\n"
        "Đoạn văn có **in đậm** và [link](https://edu.vn).\n\n"
        "<script>alert(2)</script>\n\n"
        "![Ảnh kho](/api/v1/storage/documents/pic.png)\n\n"
        "![Ảnh ngoài](https://hacker.com/pic.png)"
    )
    rendered = render_markdown(md_text)
    assert "<h1>Tiêu đề</h1>" in rendered
    assert "<strong>in đậm</strong>" in rendered
    assert "<script>" not in rendered
    assert "/api/v1/storage/documents/pic.png" in rendered
    assert "https://hacker.com" not in rendered


@pytest.mark.asyncio
async def test_ssrf_protection_preview_link_and_youtube(client: AsyncClient) -> None:
    """Kiểm tra toàn diện phòng chống SSRF trên preview-link và youtube preview."""
    await create_user("2300915", "student")
    await login(client, "2300915")

    attack_urls = [
        "http://localhost:8080/api/v1/admin/users",
        "http://127.0.0.1:8080/metrics",
        "http://10.0.0.1/internal",
        "http://192.168.1.1/router",
        "http://169.254.169.254/latest/meta-data/",
        "file:///etc/passwd",
        "gopher://127.0.0.1:6379/_",
        "ftp://example.com/file",
    ]

    # Kiểm tra preview/link chặn toàn bộ URL tấn công
    for attack_url in attack_urls:
        res = await client.post(
            "/api/v1/documents/preview/link",
            json={"url": attack_url},
            headers=CSRF_HEADERS,
        )
        assert res.status_code == 400
        assert res.json()["error"]["code"] in (
            "SSRF_DISALLOWED_URL",
            "SSRF_IP_BLOCKED",
            "SSRF_HOST_FORBIDDEN",
            "INVALID_SCHEME",
            "PREVIEW_FAILED",
        )

    # Kiểm tra preview/youtube chặn URL nội bộ / giả mạo
    yt_attack_urls = [
        "http://127.0.0.1:8080/watch?v=12345678901",
        "http://169.254.169.254/watch?v=12345678901",
        "file:///etc/passwd",
        "gopher://127.0.0.1:6379/_",
    ]
    for yt_url in yt_attack_urls:
        yt_res = await client.post(
            "/api/v1/documents/preview/youtube",
            json={"url": yt_url},
            headers=CSRF_HEADERS,
        )
        assert yt_res.status_code == 400
        assert yt_res.json()["error"]["code"] == "INVALID_YOUTUBE_URL"


@pytest.mark.asyncio
async def test_ssrf_protection_dns_rebinding_and_internal_redirect() -> None:
    """Mô phỏng DNS rebinding và chuyển hướng (redirect) về mạng nội bộ."""

    # 1. DNS Rebinding: Hostname công khai nhưng DNS phân giải về IP 127.0.0.1
    def fake_rebinding_dns(_hostname: str, _port: int) -> list[str]:
        return ["127.0.0.1"]

    with pytest.raises(SSRFValidationError) as exc_info:
        validate_url_and_resolve_ips(
            "http://rebound.example.com/test", dns_resolver=fake_rebinding_dns
        )
    assert "nội bộ" in str(exc_info.value) or "SSRF" in str(exc_info.value)

    # 2. Redirect về IP 169.254.169.254
    # Khi safe_fetch_link_preview gặp redirect về địa chỉ metadata đám mây
    def fake_metadata_dns(_hostname: str, _port: int) -> list[str]:
        return ["169.254.169.254"]

    with pytest.raises(SSRFValidationError):
        validate_url_and_resolve_ips(
            "http://metadata-proxy.example.com", dns_resolver=fake_metadata_dns
        )
