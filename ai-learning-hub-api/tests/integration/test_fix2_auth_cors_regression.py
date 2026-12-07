"""Regression tests for FIX-2: All 18 seed accounts auth, CORS headers on all status codes,

and 500 envelope safety without stack traces.
"""

from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.main import app
from scripts.seed import seed_accounts
from tests.integration.conftest import clear_redis, reset_database

SEED_ACCOUNTS = [
    # 13 Sinh viên
    ("2300273", "student", "Trần Văn Long (DH12)"),
    ("2400158", "student", "Phạm Thu Hà (DH13)"),
    ("2500342", "student", "Nguyễn Đức Huy (DH14)"),
    ("2300417", "student", "Vũ Thị Mai (DH12)"),
    ("2600091", "student", "Đỗ Minh Quân (DH15)"),
    ("2400523", "student", "Hoàng Thùy Linh (DH13)"),
    ("2300684", "student", "Lê Tuấn Anh (DH12)"),
    ("2500219", "student", "Trần Thị Bích (DH14)"),
    ("2400776", "student", "Bùi Quang Dũng (DH13)"),
    ("2600338", "student", "Ngô Phương Anh (DH15)"),
    ("2400611", "student", "Phan Hữu Thắng (DH13)"),
    ("2500288", "student", "Đinh Hồng Nhung (DH14)"),
    ("2600310", "student", "Nguyễn Văn An (DH15)"),
    # 4 Giảng viên
    ("GV0219", "teacher", "TS. Nguyễn Thị Hồng Nhung"),
    ("GV0345", "teacher", "ThS. Đặng Văn Kiên"),
    ("GV0410", "teacher", "TS. Phan Thị Bích Ngọc"),
    ("GV0522", "teacher", "ThS. Trương Minh Đức"),
    # 1 Quản trị viên
    ("AD0001", "admin", "Lê Quốc Bảo (Admin)"),
]

ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"]


_seeded = False


@pytest_asyncio.fixture
async def seed_client() -> AsyncIterator[AsyncClient]:
    """Client chạy trên lifespan app và đã nạp đủ 18 tài khoản demo."""
    global _seeded  # noqa: PLW0603
    if not _seeded:
        await reset_database()
        await clear_redis()
        await seed_accounts()
        _seeded = True
    else:
        await clear_redis()
    transport = ASGITransport(app=app)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=transport, base_url="http://testserver") as ac,
    ):
        yield ac
    await clear_redis()


@pytest.mark.asyncio
@pytest.mark.parametrize("code,expected_role,_name", SEED_ACCOUNTS)
async def test_auth_all_18_seed_accounts_login_and_me(
    seed_client: AsyncClient, code: str, expected_role: str, _name: str
):
    """Xác thực đăng nhập và lấy hồ sơ /auth/me thành công cho toàn bộ 18 tài khoản seed."""
    # 1. Login
    login_res = await seed_client.post(
        "/api/v1/auth/login",
        json={"code": code, "password": "123456"},
        headers={
            "Origin": "http://localhost:3000",
            "X-Requested-With": "XMLHttpRequest",
        },
    )
    assert login_res.status_code == 200, f"Login failed for {code}: {login_res.text}"
    login_data = login_res.json()
    assert login_data["success"] is True
    user = login_data["data"]["user"]
    assert user["code"] == code
    assert user["role"] == expected_role

    # Verify session cookie was set
    cookies = login_res.cookies
    assert "alh_session" in cookies

    # 2. Get profile /auth/me
    seed_client.cookies.update(cookies)
    me_res = await seed_client.get(
        "/api/v1/auth/me",
        headers={"Origin": "http://127.0.0.1:3000"},
    )
    seed_client.cookies.clear()
    assert me_res.status_code == 200, f"/auth/me failed for {code}: {me_res.text}"
    me_data = me_res.json()
    assert me_data["success"] is True
    assert me_data["data"]["code"] == code
    assert me_data["data"]["role"] == expected_role


@pytest.mark.asyncio
@pytest.mark.parametrize("origin", ORIGINS)
async def test_cors_headers_on_success_and_errors(seed_client: AsyncClient, origin: str):
    """Header CORS phải xuất hiện trên 200, 401, 403, 404, 422, 500 với cả localhost:3000 và 127.0.0.1:3000."""
    # 1. Success 200
    res_200 = await seed_client.get("/health", headers={"Origin": origin})
    assert res_200.status_code == 200
    assert res_200.headers.get("access-control-allow-origin") == origin
    assert res_200.headers.get("access-control-allow-credentials") == "true"
    assert "X-Request-ID" in res_200.headers

    # 2. 401 Unauthorized (sai mật khẩu với CSRF header)
    res_401 = await seed_client.post(
        "/api/v1/auth/login",
        json={"code": "2300273", "password": "wrong_password_999"},
        headers={
            "Origin": origin,
            "X-Requested-With": "XMLHttpRequest",
        },
    )
    assert res_401.status_code == 401
    assert res_401.headers.get("access-control-allow-origin") == origin
    assert res_401.headers.get("access-control-allow-credentials") == "true"
    assert res_401.json()["success"] is False
    assert "X-Request-ID" in res_401.headers

    # 3. 403 CSRF missing on POST
    res_403 = await seed_client.post(
        "/api/v1/auth/login",
        json={"code": "2300273", "password": "123"},
        headers={"Origin": origin},  # Không có X-Requested-With
    )
    assert res_403.status_code == 403
    assert res_403.headers.get("access-control-allow-origin") == origin
    assert res_403.headers.get("access-control-allow-credentials") == "true"
    assert res_403.json()["error"]["code"] == "CSRF_TOKEN_MISSING"

    # 4. 404 Not Found
    res_404 = await seed_client.get(
        "/api/v1/non-existent-endpoint-test",
        headers={"Origin": origin},
    )
    assert res_404.status_code == 404
    assert res_404.headers.get("access-control-allow-origin") == origin
    assert res_404.headers.get("access-control-allow-credentials") == "true"
    assert res_404.json()["success"] is False

    # 5. 422 Validation Error
    res_422 = await seed_client.post(
        "/api/v1/auth/login",
        json={"code": "1"},  # missing password
        headers={
            "Origin": origin,
            "X-Requested-With": "XMLHttpRequest",
        },
    )
    assert res_422.status_code == 422
    assert res_422.headers.get("access-control-allow-origin") == origin
    assert res_422.headers.get("access-control-allow-credentials") == "true"
    assert res_422.json()["success"] is False

    # 6. 423 Locked / 429 Too Many Requests (kích hoạt bằng 5 lần sai mật khẩu liên tiếp)
    target_lock_code = "2300417"
    for _ in range(5):
        await seed_client.post(
            "/api/v1/auth/login",
            json={"code": target_lock_code, "password": "wrong_password_xyz"},
            headers={"Origin": origin, "X-Requested-With": "XMLHttpRequest"},
        )
    res_locked = await seed_client.post(
        "/api/v1/auth/login",
        json={"code": target_lock_code, "password": "wrong_password_xyz"},
        headers={"Origin": origin, "X-Requested-With": "XMLHttpRequest"},
    )
    assert res_locked.status_code in (423, 429)
    assert res_locked.headers.get("access-control-allow-origin") == origin
    assert res_locked.headers.get("access-control-allow-credentials") == "true"
    assert res_locked.json()["success"] is False

    # 7. 500 Internal Server Error (forced)
    res_500 = await seed_client.get(
        "/api/v1/dev/force-500",
        headers={"Origin": origin},
    )
    assert res_500.status_code == 500
    assert res_500.headers.get("access-control-allow-origin") == origin
    assert res_500.headers.get("access-control-allow-credentials") == "true"
    assert "X-Request-ID" in res_500.headers

    # Verify 500 envelope does not expose stack trace
    body_500 = res_500.json()
    assert body_500["success"] is False
    assert body_500["error"]["code"] == "SERVER_ERROR"
    assert "Traceback" not in res_500.text
    assert "RuntimeError" not in body_500["error"]["message"]
    assert body_500["error"]["requestId"] == res_500.headers["X-Request-ID"]
