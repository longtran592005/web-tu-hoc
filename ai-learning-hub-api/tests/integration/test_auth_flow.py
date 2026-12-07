"""Integration: register/login/refresh/logout/lockout/rate-limit — Redis + Postgres thật."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from tests.integration.helpers import CSRF_HEADERS, create_user, flush_lockout, login


@pytest.mark.integration
async def test_register_new_student(client: AsyncClient) -> None:
    """Đăng ký sinh viên mới → pending duyệt, không có cookie, đăng nhập bị 403 đến khi admin/GV duyệt."""
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Nguyễn Sinh Viên Mới",
            "code": "2600888",
            "email": "2600888@student.alh.edu.vn",
            "password": "Password123",
            "confirmPassword": "Password123",
            "role": "student",
            "agreeTerms": True,
        },
        headers=CSRF_HEADERS,
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["success"] is True
    assert body["data"]["pendingApproval"] is True
    assert body["data"]["user"]["role"] == "student"
    assert body["data"]["user"]["status"] == "pending"
    assert body["data"]["user"]["studentProfile"]["className"] == "DH15-CNTT"
    assert body["data"]["user"]["studentProfile"]["cohort"] == "DH15"
    # Không tạo session ngay khi chưa duyệt
    assert len(resp.cookies) == 0

    # Đăng nhập khi chưa duyệt → 403 ACCOUNT_PENDING_APPROVAL
    login_fail = await client.post(
        "/api/v1/auth/login",
        json={"code": "2600888", "password": "Password123"},
        headers=CSRF_HEADERS,
    )
    assert login_fail.status_code == 403
    assert login_fail.json()["error"]["code"] == "ACCOUNT_PENDING_APPROVAL"

    # Admin duyệt tài khoản
    await create_user("AD0001", "admin", password="Password123!")
    await login(client, "AD0001", "Password123!")
    user_id = body["data"]["user"]["id"]
    appr_resp = await client.post(
        f"/api/v1/admin/users/{user_id}/approve",
        headers=CSRF_HEADERS,
    )
    assert appr_resp.status_code == 200
    assert appr_resp.json()["data"]["status"] == "active"

    # Sau khi duyệt → đăng nhập thành công có cookies
    login_ok = await client.post(
        "/api/v1/auth/login",
        json={"code": "2600888", "password": "Password123"},
        headers=CSRF_HEADERS,
    )
    assert login_ok.status_code == 200
    assert set(login_ok.cookies.keys()) == {"alh_session", "alh_refresh"}


@pytest.mark.integration
async def test_register_rejects_public_teacher_role(client: AsyncClient) -> None:
    """Đăng ký công khai vai trò teacher → 400 (tài khoản khác do quản trị tạo)."""
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Giả Lập Giảng Viên",
            "code": "2600889",
            "email": "2600889@student.alh.edu.vn",
            "password": "Password123",
            "confirmPassword": "Password123",
            "role": "teacher",
            "agreeTerms": True,
        },
        headers=CSRF_HEADERS,
    )
    assert resp.status_code == 400
    err = resp.json()["error"]
    assert err["code"] == "BAD_REQUEST"
    assert "sinh viên" in err["message"]


@pytest.mark.integration
async def test_login_me_and_envelope(client: AsyncClient) -> None:
    """Login thành công → AuthSession; /auth/me mang dữ liệu user."""
    await create_user(
        "2300273", "student", email="2300273@student.alh.edu.vn", full_name="Trần Văn Long"
    )
    resp = await login(client, "2300273")
    assert resp.status_code == 200, resp.text
    data = resp.json()["data"]
    assert data["user"]["fullName"] == "Trần Văn Long"
    assert set(resp.cookies.keys()) == {"alh_session", "alh_refresh"}

    me = await client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["success"] is True
    assert me.json()["data"]["code"] == "2300273"


@pytest.mark.integration
async def test_login_wrong_password_401(client: AsyncClient) -> None:
    """Sai mật khẩu → 401 LOGIN_FAILED với envelope lỗi chuẩn."""
    await create_user("2300273", "student", email="2300273@student.alh.edu.vn")
    resp = await login(client, "2300273", password="wrong-pass")
    assert resp.status_code == 401
    err = resp.json()["error"]
    assert err["code"] == "LOGIN_FAILED"
    assert err["status"] == 401


@pytest.mark.integration
async def test_login_rate_limit_429_redis(client: AsyncClient) -> None:
    """Rate limit Redis thật: cho phép 5 lần/phút; từ lần thứ 6 → 429."""
    for _ in range(5):
        resp = await login(client, "2300999")  # mã không tồn tại → chỉ đếm rate limit
        assert resp.status_code == 401
    sixth = await login(client, "2300999")
    assert sixth.status_code == 429
    err = sixth.json()["error"]
    assert err["code"] == "RATE_LIMITED"
    assert err["details"]["retryAfterSeconds"] >= 0


@pytest.mark.integration
async def test_lockout_423_after_5_failures_then_reset(client: AsyncClient) -> None:
    """Khóa tài khoản sau 5 lần sai (Redis thật); xóa key → đăng nhập lại OK."""
    await create_user(
        "2300273", "student", email="2300273@student.alh.edu.vn", full_name="Trần Văn Long"
    )
    for _ in range(5):
        resp = await login(client, "2300273", password="wrong-pass")
        assert resp.status_code == 401
    locked = await login(client, "2300273", password="123456")  # đúng mật khẩu nhưng đã khóa
    assert locked.status_code == 423
    err = locked.json()["error"]
    assert err["code"] == "ACCOUNT_LOCKED"
    assert err["details"]["retryAfterSeconds"] > 0

    await flush_lockout("2300273")
    resp = await login(client, "2300273")
    assert resp.status_code == 200


@pytest.mark.integration
async def test_refresh_rotation_and_reuse_revokes_session(client: AsyncClient) -> None:
    """Xoay vòng refresh token; dùng lại refresh cũ → thu hồi toàn bộ phiên."""
    await create_user("2600310", "student", email="2600310@student.alh.edu.vn")
    resp = await login(client, "2600310")
    assert resp.status_code == 200
    old_refresh = client.cookies.get("alh_refresh")
    assert old_refresh is not None

    rotated = await client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
    assert rotated.status_code == 200, rotated.text
    assert rotated.json()["data"]["user"]["code"] == "2600310"
    assert client.cookies.get("alh_session") is not None

    me_new = await client.get("/api/v1/auth/me")
    assert me_new.status_code == 200

    # Tái sử dụng refresh cũ: client mới với đúng cookie cũ
    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport,
        base_url="http://testserver",
        cookies={"alh_refresh": old_refresh},
    ) as replay_client:
        replay = await replay_client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
    assert replay.status_code == 401
    assert replay.json()["error"]["code"] == "UNAUTHORIZED"

    # Cả phiên hiện tại của client thường cũng đã bị thu hồi → /auth/me 401
    me_after = await client.get("/api/v1/auth/me")
    assert me_after.status_code == 401


@pytest.mark.integration
async def test_logout_revokes_session(client: AsyncClient) -> None:
    """Logout → thu hồi phiên trong DB → /auth/me 401."""
    await create_user("2600310", "student", email="2600310@student.alh.edu.vn")
    assert (await login(client, "2600310")).status_code == 200

    lo = await client.post("/api/v1/auth/logout", headers=CSRF_HEADERS)
    assert lo.status_code == 200
    assert set(client.cookies.keys()) == set()  # cookie đã dừng gửi sau khi xóa

    me = await client.get("/api/v1/auth/me")
    assert me.status_code == 401


@pytest.mark.integration
async def test_csrf_missing_header_403(client: AsyncClient) -> None:
    """Ghi thiếu X-Requested-With → 403 CSRF_TOKEN_MISSING (không dựa vào Origin)."""
    await create_user("2600310", "student", email="2600310@student.alh.edu.vn")
    assert (await login(client, "2600310")).status_code == 200

    resp = await client.post("/api/v1/auth/logout")  # không có header CSRF
    assert resp.status_code == 403
    err = resp.json()["error"]
    assert err["code"] == "CSRF_TOKEN_MISSING"
    assert err["status"] == 403
