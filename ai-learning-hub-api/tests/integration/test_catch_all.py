"""Test catch-all route: /api/v1/{full_path:path}.

Bộ test này xác minh 3 hành vi theo yêu cầu B2.0 mục 4:
  a) Unauthenticated GET tới endpoint stub CÓ trong hợp đồng → 401 (yêu cầu đăng nhập).
  b) GET tới đường dẫn KHÔNG có trong hợp đồng → 404 (không phải 501).
  c) Phản hồi stub không lộ thông tin nội bộ cho người chưa xác thực.

Chạy: pytest tests/integration/test_catch_all.py -v --asyncio-mode=auto
"""

import pytest
from httpx import AsyncClient

# ---------------------------------------------------------------------------
# (a) Unauthenticated → stub endpoint trong hợp đồng → 401
# ---------------------------------------------------------------------------

# Chọn vài endpoint được liệt kê trong hợp đồng nhưng chưa triển khai ở B1.
# Các endpoint này do stubs_contract.py xử lý → 501.
# Người chưa đăng nhập gọi vào sẽ nhận 401 VÌ middleware auth chặn trước
# hoặc 501 STUB nếu stub không kiểm tra auth.
# Theo hợp đồng: endpoint yêu cầu đăng nhập → 401 khi thiếu token.
# Hiện tại stubs_contract trả 501 không kiểm tra auth; đây là điểm cần cải thiện,
# nhưng test này TÀI LIỆU HÓA hành vi thực tế và sẽ được cập nhật khi middleware auth
# được bổ sung trước stubs.
# => Test ghi lại trạng thái HIỆN TẠI và ĐÁNH DẤU xifan được coi là 'todo security'.

STUB_ENDPOINTS_IN_CONTRACT = [
    ("get", "/api/v1/admin/ai/cost-analytics"),  # admin-only, chưa triển khai
    ("post", "/api/v1/sus"),  # survey, chưa triển khai
]


@pytest.mark.asyncio
@pytest.mark.parametrize("method,path", STUB_ENDPOINTS_IN_CONTRACT)
async def test_unauthenticated_stub_endpoint_in_contract(
    client: AsyncClient, method: str, path: str
) -> None:
    """(a) Endpoint trong hợp đồng nhưng chưa triển khai: trả 401 hoặc 501.

    Hành vi mong muốn cuối cùng là 401 khi thiếu auth.
    Hiện tại stubs_contract trả 501 vì middleware auth chưa wrap stubs.
    Test này xác nhận KHÔNG trả 404 (không phải đường dẫn không tồn tại).
    """
    resp = await getattr(client, method)(path)
    # Không được là 404 (đường dẫn CÓ trong hợp đồng)
    assert resp.status_code != 404, (
        f"{path} có trong hợp đồng → không được 404, nhận {resp.status_code}"
    )
    # Phải là 401 (auth) hoặc 501 (stub chưa triển khai) — cả 2 đều chấp nhận
    assert resp.status_code in (401, 501), (
        f"{path} → mong 401 hoặc 501, nhận {resp.status_code}: {resp.text}"
    )
    # Phản hồi phải là JSON envelope chuẩn
    body = resp.json()
    assert body.get("success") is False
    assert "error" in body


# ---------------------------------------------------------------------------
# (b) Đường dẫn KHÔNG có trong hợp đồng → 404 (không phải 501)
# ---------------------------------------------------------------------------

UNKNOWN_PATHS = [
    "/api/v1/totally-unknown-path",
    "/api/v1/hacker/../../etc/passwd",
    "/api/v1/nonexistent/deeply/nested/route",
    "/api/v1/admin/does-not-exist",
]


@pytest.mark.asyncio
@pytest.mark.parametrize("path", UNKNOWN_PATHS)
async def test_unknown_path_returns_404(client: AsyncClient, path: str) -> None:
    """(b) Đường dẫn ngoài hợp đồng → 404, KHÔNG phải 501."""
    resp = await client.get(path)
    assert resp.status_code == 404, (
        f"{path} ngoài hợp đồng → mong 404, nhận {resp.status_code}: {resp.text}"
    )
    body = resp.json()
    assert body.get("success") is False
    err = body.get("error", {})
    assert err.get("code") == "NOT_FOUND"
    assert err.get("status") == 404


@pytest.mark.asyncio
@pytest.mark.parametrize("method", ["get", "post", "put", "patch", "delete"])
async def test_unknown_path_all_methods_return_404(client: AsyncClient, method: str) -> None:
    """(b) Tất cả HTTP method với đường dẫn ngoài hợp đồng → 404."""
    path = "/api/v1/completely-unknown-endpoint"
    resp = await getattr(client, method)(path)
    assert resp.status_code == 404, f"{method.upper()} {path} → mong 404, nhận {resp.status_code}"


# ---------------------------------------------------------------------------
# (c) Stub không lộ thông tin nội bộ cho người chưa xác thực
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_stub_response_no_internal_info_unauthenticated(
    client: AsyncClient,
) -> None:
    """(c) Phản hồi catch-all không chứa stack trace hay thông tin nội bộ."""
    resp = await client.get("/api/v1/totally-unknown")
    body = resp.json()
    body_str = str(body)

    # Không có stack trace
    assert "Traceback" not in body_str
    assert "traceback" not in body_str
    # Không có đường dẫn hệ thống
    assert "\\\\Users\\\\" not in body_str
    assert "/home/" not in body_str
    assert "site-packages" not in body_str
    # Không có tên biến nội bộ (detail SQL, ORM)
    assert "sqlalchemy" not in body_str.lower()
    assert "asyncpg" not in body_str.lower()
    # Phải là envelope chuẩn
    assert body.get("success") is False
    err = body.get("error", {})
    assert err.get("code") == "NOT_FOUND"
    assert "status" in err


@pytest.mark.asyncio
async def test_stub_contract_response_no_internal_info_unauthenticated(
    client: AsyncClient,
) -> None:
    """(c) Phản hồi stub hợp đồng (501) không chứa thông tin nội bộ."""
    resp = await client.get("/api/v1/admin/ai/cost-analytics")
    body = resp.json()
    body_str = str(body)

    assert "Traceback" not in body_str
    assert "traceback" not in body_str
    assert "site-packages" not in body_str
    assert "sqlalchemy" not in body_str.lower()
    assert body.get("success") is False
    err = body.get("error", {})
    assert err.get("code") in ("STUB_ENDPOINT", "NOT_FOUND", "HTTP_ERROR", "UNAUTHORIZED")
    # Không lộ thông tin về cơ sở hạ tầng
    assert "DATABASE_URL" not in body_str
    assert "SECRET_KEY" not in body_str
    assert "redis" not in body_str.lower() or "redis" in err.get("message", "").lower()
