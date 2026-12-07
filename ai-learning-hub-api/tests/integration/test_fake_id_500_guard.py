"""DATA-1 mục 0.2: endpoint THẬT không được trả 500 khi dữ liệu không tồn tại.

- id giả (không phải UUID) / UUID không tồn tại → 404 envelope NOT_FOUND,
  không được ném DBAPIError → 500 (regression: admin users/:id/*).
- /dev/force-500 chỉ tồn tại khi ENVIRONMENT=development: dev → 500 envelope;
  production → 403 và KHÔNG xuất hiện trong OpenAPI.
"""

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.main import build_app
from tests.integration.helpers import CSRF_HEADERS, create_user, login

FAKE_GARBAGE_ID = "usr_fake123"
FAKE_UUID_MISSING = "11111111-1111-1111-1111-111111111111"


@pytest.mark.integration
async def test_admin_user_fake_id_returns_404_not_500(client: AsyncClient) -> None:
    """toggle-status / assign / reset-password / role với id giả → 404 envelope."""
    _ = await create_user("AD0001", "admin", email="ad0001@alh.edu.vn", full_name="Lê Quốc Bảo")
    assert (await login(client, "AD0001")).status_code == 200

    for user_id in (FAKE_GARBAGE_ID, FAKE_UUID_MISSING):
        for path in (
            f"/api/v1/admin/users/{user_id}/toggle-status",
            f"/api/v1/admin/users/{user_id}/assign",
            f"/api/v1/admin/users/{user_id}/reset-password",
        ):
            resp = await client.post(path, headers=CSRF_HEADERS)
            assert resp.status_code == 404, f"{path}: {resp.status_code} {resp.text[:200]}"
            err = resp.json()["error"]
            assert err["code"] == "NOT_FOUND"
            assert err["status"] == 404
            assert resp.json()["success"] is False

        role_resp = await client.patch(
            f"/api/v1/admin/users/{user_id}/role",
            json={"role": "teacher"},
            headers=CSRF_HEADERS,
        )
        assert role_resp.status_code == 404, role_resp.text[:200]
        assert role_resp.json()["error"]["code"] == "NOT_FOUND"


@pytest.mark.integration
async def test_dev_force_500_development_envelope(client: AsyncClient) -> None:
    """ENVIRONMENT=development: /dev/force-500 ném lỗi 500 nhưng vẫn envelope chuẩn."""
    assert settings.environment == "development"
    resp = await client.get("/api/v1/dev/force-500", headers=CSRF_HEADERS)
    assert resp.status_code == 500
    body = resp.json()
    assert body["success"] is False
    assert body["error"]["code"] == "SERVER_ERROR"
    assert body["error"]["status"] == 500


@pytest.mark.integration
async def test_dev_force_500_production_403_and_hidden_in_openapi(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """ENVIRONMENT=production: trả 403 và endpoint không có trong OpenAPI."""
    monkeypatch.setattr(settings, "environment", "production")
    prod_app = build_app()
    # endpoint biến mất khỏi OpenAPI khi production (include_in_schema=False)
    assert "/api/v1/dev/force-500" not in prod_app.openapi().get("paths", {})

    transport = ASGITransport(app=prod_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        prod_resp = await ac.get("/api/v1/dev/force-500", headers=CSRF_HEADERS)
    assert prod_resp.status_code == 403
    assert prod_resp.json()["error"]["code"] == "FORBIDDEN"
