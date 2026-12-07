"""Flow tích hợp mở rộng B1c.2: AI config, reset/đổi mật khẩu, phân công lớp,
filters courses, phân trang notifications, hồ sơ cá nhân, CSV trùng lặp."""

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models import Course, Enrollment, Major, Notification, PasswordResetToken, Semester
from tests.integration.helpers import (
    CSRF_HEADERS,
    create_user,
    flush_lockout,
    login,
)

# ------------------------------- AI CONFIG (thật) -------------------------------


@pytest.mark.integration
async def test_ai_config_roundtrip_and_restore(client: AsyncClient) -> None:
    """GET mặc định → PUT bật/tắt → báo nhận mặc định; dữ liệu thật trong app_settings."""
    await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    assert (await login(client, "AD0001")).status_code == 200

    before = (await client.get("/api/v1/admin/ai/config")).json()["data"]
    assert before["enabled"] is True
    assert "models" in before and "features" in before

    saved = await client.put(
        "/api/v1/admin/ai/config",
        json={"enabled": False, "features": {"summary": False}},
        headers=CSRF_HEADERS,
    )
    assert saved.status_code == 200, saved.text[:200]
    assert saved.json()["data"]["enabled"] is False

    after = (await client.get("/api/v1/admin/ai/config")).json()["data"]
    assert after["enabled"] is False  # đã ghi DB thật
    assert after["features"]["summary"] is False

    restored = await client.post("/api/v1/admin/ai/config/restore-defaults", headers=CSRF_HEADERS)
    assert restored.status_code == 200
    assert restored.json()["data"]["enabled"] is True
    assert restored.json()["data"]["features"]["summary"] is True


# ------------------------------- AUTH mở rộng -------------------------------


@pytest.mark.integration
async def test_change_password_wrong_current(client: AsyncClient) -> None:
    """Đổi mật khẩu với mật khẩu hiện tại sai → 400 INVALID_PASSWORD."""
    await create_user("2300273", "student", email="2300273@student.alh.edu.vn")
    assert (await login(client, "2300273")).status_code == 200

    resp = await client.post(
        "/api/v1/auth/change-password",
        json={
            "currentPassword": "sai-roi-x",
            "newPassword": "NewPass123",
            "confirmPassword": "NewPass123",
        },
        headers=CSRF_HEADERS,
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_PASSWORD"


@pytest.mark.integration
async def test_change_password_success_then_relogin(client: AsyncClient) -> None:
    """Đổi mật khẩu đúng mật khẩu cũ → 200; đăng nhập lại bằng mật khẩu mới được."""
    await create_user(
        "2300273", "student", email="2300273@student.alh.edu.vn", password="OldPassword123!"
    )
    assert (await login(client, "2300273", "OldPassword123!")).status_code == 200

    resp = await client.post(
        "/api/v1/auth/change-password",
        json={
            "currentPassword": "OldPassword123!",
            "newPassword": "NewPass123",
            "confirmPassword": "NewPass123",
        },
        headers=CSRF_HEADERS,
    )
    assert resp.status_code == 200, resp.text[:200]

    again = await client.post(
        "/api/v1/auth/refresh", headers=CSRF_HEADERS
    )  # phiên cũ vẫn dùng được (không bắt buộc đăng nhập lại ngay)
    assert again.status_code == 200

    await flush_lockout("2300273")
    relogin = await login(client, "2300273", "NewPass123")
    assert relogin.status_code == 200, relogin.text[:200]


@pytest.mark.integration
async def test_reset_password_invalid_token(client: AsyncClient) -> None:
    """Token/reset-password không tồn tại → 400 BAD_REQUEST."""
    resp = await client.post(
        "/api/v1/auth/reset-password",
        json={
            "token": "ALH-DOESNOTEXIST",
            "password": "NewPass123",
            "confirmPassword": "NewPass123",
        },
        headers=CSRF_HEADERS,
    )
    assert resp.status_code == 400
    assert "hợp lệ" in resp.json()["error"]["message"]


@pytest.mark.integration
async def test_reset_password_token_single_use(client: AsyncClient) -> None:
    """Token dùng 1 lần: lần 2 phải 400; row bị đánh dấu used_at."""
    uid = await create_user("2300273", "student", email="2300273@student.alh.edu.vn")
    forgot = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "2300273@student.alh.edu.vn"},
        headers=CSRF_HEADERS,
    )
    assert forgot.status_code == 200

    async with SessionLocal() as db:
        row = (
            await db.execute(select(PasswordResetToken).where(PasswordResetToken.user_id == uid))
        ).scalar_one()
        token = row.token

    first = await client.post(
        "/api/v1/auth/reset-password",
        json={
            "token": token,
            "password": "NewPass123",
            "confirmPassword": "NewPass123",
        },
        headers=CSRF_HEADERS,
    )
    assert first.status_code == 200, first.text[:200]

    replay = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": token, "password": "Else123456", "confirmPassword": "Else123456"},
        headers=CSRF_HEADERS,
    )
    assert replay.status_code == 400

    async with SessionLocal() as db:
        reused = (
            await db.execute(select(PasswordResetToken).where(PasswordResetToken.user_id == uid))
        ).scalar_one()
        assert reused.used_at is not None


@pytest.mark.integration
async def test_forgot_password_uniform_unknown_email(client: AsyncClient) -> None:
    """Email lạ: vẫn 200 + thông báo giống hệt email có thật; KHÔNG tạo token."""
    await create_user("2300273", "student", email="2300273@student.alh.edu.vn")

    unknown = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "laletra@email.com"},
        headers=CSRF_HEADERS,
    )

    async with SessionLocal() as db:
        rows = (await db.execute(select(PasswordResetToken))).scalars().all()
        assert len(rows) == 0  # email lạ không sinh token

    known = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "2300273@student.alh.edu.vn"},
        headers=CSRF_HEADERS,
    )

    async with SessionLocal() as db:
        rows = (await db.execute(select(PasswordResetToken))).scalars().all()
        assert len(rows) == 1  # email có thật → đúng 1 token sống

    unknown_again = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "laletra@email.com"},
        headers=CSRF_HEADERS,
    )

    async with SessionLocal() as db:
        rows = (await db.execute(select(PasswordResetToken))).scalars().all()
        assert len(rows) == 1  # email lạ lần nữa không đụng token của người khác

    # Phản hồi ĐỒNG NHẤT cho cả 2 nhánh (chống dò email)
    assert unknown.status_code == known.status_code == unknown_again.status_code == 200
    message = unknown.json()["data"]["message"]
    assert message == known.json()["data"]["message"] == unknown_again.json()["data"]["message"]


# ------------------------------- COURSES / filters -------------------------------


async def seed_two_courses(student_id: str) -> tuple[str, str]:
    async with SessionLocal() as db:
        major = Major(id="maj_cntt", code="CNTT", name="Công nghệ thông tin")
        semester = Semester(code="2026.1", name="Học kỳ 1 năm 2026", is_current=True)
        db.add_all([major, semester])
        await db.flush()
        c1 = Course(
            id="crs_dsa",
            code="IT2001",
            name="DSA",
            credits=3,
            major_id="maj_cntt",
            semester_id=str(semester.id),
        )
        c2 = Course(
            id="crs_os",
            code="IT2002",
            name="Hệ điều hành",
            credits=3,
            major_id="maj_cntt",
            semester_id=str(semester.id),
        )
        db.add_all([c1, c2])
        db.add(Enrollment(user_id=student_id, course_id="crs_dsa"))
        await db.commit()
        return "crs_dsa", "crs_os"


@pytest.mark.integration
async def test_courses_filters_unknown_ids_404(client: AsyncClient) -> None:
    """semesterId/majorId không tồn tại → 404 NOT_FOUND."""
    uid = await create_user("2300273", "student")
    await seed_two_courses(uid)
    await login(client, "2300273")

    s = await client.get("/api/v1/courses", params={"semesterId": "999999"})
    assert s.status_code == 404
    assert s.json()["error"]["code"] == "NOT_FOUND"

    m = await client.get("/api/v1/courses", params={"majorId": "maj_none"})
    assert m.status_code == 404


@pytest.mark.integration
async def test_courses_search_narrows(client: AsyncClient) -> None:
    """search lọc theo tên/mã: '2001' chỉ gặp học phần IT2001."""
    uid = await create_user("2300273", "student")
    await seed_two_courses(uid)
    await login(client, "2300273")

    resp = await client.get("/api/v1/courses", params={"search": "2001"})
    assert resp.status_code == 200
    rows = resp.json()["data"]
    assert [c["code"] for c in rows] == ["IT2001"]


@pytest.mark.integration
async def test_course_detail_404_unknown(client: AsyncClient) -> None:
    """GET /courses/{id} không tồn tại → 404."""
    await create_user("2300273", "student")
    await login(client, "2300273")

    resp = await client.get("/api/v1/courses/crs_nao_do")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "NOT_FOUND"


@pytest.mark.integration
async def test_course_chapters_empty_without_concepts(client: AsyncClient) -> None:
    """Môn học không có Concepts → chapters = [] (không giả dữ liệu)."""
    uid = await create_user("2300273", "student")
    await seed_two_courses(uid)
    await login(client, "2300273")

    resp = await client.get("/api/v1/courses/crs_os/chapters")
    assert resp.status_code == 200
    assert resp.json()["data"] == []


# ------------------------------- THÔNG BÁO -------------------------------


async def seed_notifications(uid: str, n: int, m_type: str = "system", read: bool = False) -> None:
    async with SessionLocal() as db:
        for i in range(n):
            db.add(
                Notification(
                    user_id=uid, type=m_type, title=f"Tin {i}", body=f"Nội dung {i}", read=read
                )
            )
        await db.commit()


@pytest.mark.integration
async def test_notifications_pagination(client: AsyncClient) -> None:
    """7 thông báo → trang 1 (pageSize 3) đủ 3 items + totalPages 3."""
    uid = await create_user("2300273", "student")
    await seed_notifications(uid, 7)
    await login(client, "2300273")

    page1 = await client.get("/api/v1/notifications", params={"page": 1, "pageSize": 3})
    assert page1.status_code == 200
    data = page1.json()["data"]
    assert len(data["items"]) == 3
    assert data["total"] == 7
    assert data["totalPages"] == 3

    page3 = await client.get("/api/v1/notifications", params={"page": 3, "pageSize": 3})
    assert len(page3.json()["data"]["items"]) == 1


@pytest.mark.integration
async def test_notifications_filters_type_and_unread(client: AsyncClient) -> None:
    """Bộ lọc unreadOnly + types chỉ trả thông báo khớp."""
    uid = await create_user("2300273", "student")
    await seed_notifications(uid, 2, m_type="system", read=False)
    await seed_notifications(uid, 3, m_type="course", read=True)
    await login(client, "2300273")

    unread = await client.get("/api/v1/notifications", params={"unreadOnly": "true"})
    assert unread.status_code == 200
    assert [n["read"] for n in unread.json()["data"]["items"]] == [False, False]

    typed = await client.get("/api/v1/notifications", params={"types": "course"})
    assert typed.status_code == 200
    data = typed.json()["data"]
    assert data["total"] == 3
    assert all(n["type"] == "course" for n in data["items"])


# ------------------------------- HỒ SƠ / CSV -------------------------------


@pytest.mark.integration
async def test_users_me_patch_profile_fields(client: AsyncClient) -> None:
    """PATCH /users/me nhận trường hồ sơ; user_payload trả đủ goal/mục tiêu."""
    await create_user("2300273", "student", email="2300273@student.alh.edu.vn")
    assert (await login(client, "2300273")).status_code == 200

    resp = await client.patch(
        "/api/v1/users/me",
        json={
            "fullName": "Nam Chỉnh Sửa",
            "bio": "Tự giới thiệu",
            "learningGoal": "Ôn thi cuối kỳ",
        },
        headers=CSRF_HEADERS,
    )
    assert resp.status_code == 200, resp.text[:200]
    data = resp.json()["data"]
    assert data["fullName"] == "Nam Chỉnh Sửa"
    assert data["bio"] == "Tự giới thiệu"

    me = await client.get("/api/v1/auth/me")
    me_data = me.json()["data"]
    assert me_data.get("fullName") == "Nam Chỉnh Sửa"


@pytest.mark.integration
async def test_student_cannot_patch_other(client: AsyncClient) -> None:
    """Sinh viên không được PATCH /users/{id khác} → 403 (cả khi chỉ sửa hồ sơ)."""
    await create_user("2300273", "student")
    other = await create_user("2400158", "student")
    await login(client, "2300273")

    resp = await client.patch(
        f"/api/v1/users/{other}", json={"fullName": "Giả Sửa"}, headers=CSRF_HEADERS
    )
    assert resp.status_code == 403


@pytest.mark.integration
async def test_devices_after_login_lists_row(client: AsyncClient) -> None:
    """Sau login, /auth/devices có ít nhất 1 thiết bị."""
    await create_user("2300273", "student")
    assert (await login(client, "2300273")).status_code == 200

    resp = await client.get("/api/v1/auth/devices")
    assert resp.status_code == 200
    devices = resp.json()["data"]
    assert len(devices) >= 1
    assert "device" in devices[0] and "ip" in devices[0]


@pytest.mark.integration
async def test_import_csv_duplicate_skipped(client: AsyncClient) -> None:
    """Nhập 2 lần cùng CSV: lần 2 báo dòng trùng (failed=1)."""
    _admin = await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    await login(client, "AD0001")

    csv_text = "Mã số,Họ tên,Email,Vai trò,Lớp\n2600978,SV Trùng,,student,\n"
    first = await client.post(
        "/api/v1/admin/users/import-csv", json={"fileContent": csv_text}, headers=CSRF_HEADERS
    )
    assert first.status_code == 200
    assert first.json()["data"]["imported"] == 1

    second = await client.post(
        "/api/v1/admin/users/import-csv", json={"fileContent": csv_text}, headers=CSRF_HEADERS
    )
    assert second.status_code == 200
    data = second.json()["data"]
    assert data["imported"] == 0
    assert data["failed"] == 1
    assert "tồn tại" in data["errors"][0]["reason"]
