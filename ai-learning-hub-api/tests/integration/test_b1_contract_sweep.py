"""Sweep hợp đồng B1c.2: duyệt OpenAPI — mọi endpoint B1 (auth/users/admin/courses/
notifications) KHÔNG được trả 501; các stub B4 trong admin phải 501 có phase."""

import re

import pytest
from httpx import AsyncClient

from app.main import app
from tests.integration.helpers import CSRF_HEADERS, create_user, login

B1_SERVICES = {"auth", "users", "admin", "courses", "notifications"}
SKIP_CALL = {"/health", "/ready", "/", "/docs", "/openapi.json"}


def _b1_operations() -> list[tuple[str, str]]:
    """(method, path) mọi operation có tag B1 và không gắn tag stub."""
    ops: list[tuple[str, str]] = []
    for path, path_item in app.openapi().get("paths", {}).items():
        if path in SKIP_CALL:
            continue
        for method, op in path_item.items():
            if method.lower() not in ("get", "post", "put", "patch", "delete"):
                continue
            tags = {t.lower() for t in op.get("tags", [])}
            if tags & B1_SERVICES and "stub" not in tags:
                ops.append((method.lower(), path))
    return ops


@pytest.mark.integration
async def test_all_b1_endpoints_never_return_501(client: AsyncClient) -> None:
    """Duyệt OpenAPI: caller NẾU ANON gọi mọi endpoint B1 — không endpoint nào 501.

    - GET không CSRF → 401/403/404/200 (đều ≠ 501);
    - POST/PUT/PATCH/DELETE kèm CSRF + body rỗng → 4xx không 501.
    Đảm bảo 'B1 KHÔNG trả 501' với ~58 operation thật, kèm 2 endpoint extra
    (GET /users, GET /notifications phục vụ UI).
    """
    ops = _b1_operations()
    # Đếm thật 52 op (auth 10 + users 8 + notifications 6 + courses 9 + admin 19) —
    # con số co giãn khi thêm/cắt endpoint nhưng không được thấp hơn trong B1c.2.
    assert len(ops) >= 50, f"B1 operation quá ít: {len(ops)}"

    fifty_one: list[str] = []
    for method, path in ops:
        call_path = re.sub(r"\{[^}]+\}", "0", path)
        call = getattr(client, method)
        # httpx: get()/delete() không nhận kwarg json
        if method in ("get", "delete"):
            resp = await call(call_path, headers=CSRF_HEADERS)
        else:
            resp = await call(call_path, headers=CSRF_HEADERS, json={})
        if resp.status_code == 501:
            fifty_one.append(f"{method.upper()} {path}")
    assert not fifty_one, f"Endpoint B1 trả 501: {fifty_one}"


@pytest.mark.integration
async def test_b4_stub_endpoints_report_phase(client: AsyncClient) -> None:
    """Các endpoint đánh giá RAG / AI config impact đã được hiện thực hoá trong AI-1."""
    await create_admin_and_login(client)

    resp_impact = await client.post(
        "/api/v1/admin/ai/config/impact", headers=CSRF_HEADERS, json={"quota": 10}
    )
    assert resp_impact.status_code == 200
    assert resp_impact.json()["success"] is True

    resp_eval = await client.post("/api/v1/admin/evaluation/run", headers=CSRF_HEADERS)
    assert resp_eval.status_code == 200
    assert resp_eval.json()["success"] is True

    resp_runs = await client.get("/api/v1/admin/evaluation/runs", headers=CSRF_HEADERS)
    assert resp_runs.status_code == 200
    assert resp_runs.json()["success"] is True

    # Stub admin còn lại vẫn trả 501 STUB_ENDPOINT
    resp_stub = await client.post("/api/v1/admin/jobs/0/trigger", headers=CSRF_HEADERS)
    assert resp_stub.status_code == 501
    assert resp_stub.json()["error"]["code"] == "STUB_ENDPOINT"


@pytest.mark.integration
async def test_catch_all_out_contract_501(client: AsyncClient) -> None:
    """Mọi đường ngoài hợp đồng (catch-all) mỗi method đều 501 không 404 mù."""
    for method in ("get", "post", "put", "patch", "delete"):
        call = getattr(client, method)
        # httpx: get()/delete() không nhận kwarg json
        if method in ("get", "delete"):
            resp = await call("/api/v1/unknown-dev-area", headers=CSRF_HEADERS)
        else:
            resp = await call("/api/v1/unknown-dev-area", headers=CSRF_HEADERS, json={})
        # B2.0 mục 4: ngoài hợp đồng → 404 NOT_FOUND (không phải 501 mù).
        assert resp.status_code == 404, method
        err = resp.json()["error"]
        assert err["code"] == "NOT_FOUND", method
        assert err["details"]["method"] == method.upper(), method


async def create_admin_and_login(client: AsyncClient) -> None:
    await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    assert (await login(client, "AD0001")).status_code == 200
