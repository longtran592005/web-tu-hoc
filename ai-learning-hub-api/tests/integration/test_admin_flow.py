"""Integration: quản trị người dùng — CSV, khóa, vai trò, audit, 403 giảng viên."""

import pytest
from httpx import AsyncClient

from tests.integration.helpers import CSRF_HEADERS, create_user, login

CSV_OK = "Mã số,Họ tên,Email,Vai trò,Lớp\n2600990,Người Nhập CSV,,student,\n"


@pytest.mark.integration
async def test_admin_requires_admin_role(client: AsyncClient) -> None:
    """Giảng viên gọi /admin/users → 403 PERMISSION_DENIED."""
    teacher_id = await create_user(
        "GV0219", "teacher", email="gv0219@alh.edu.vn", full_name="Nguyễn Giảng Viên"
    )
    assert (await login(client, "GV0219")).status_code == 200
    _ = teacher_id

    resp = await client.get("/api/v1/admin/users")
    assert resp.status_code == 403
    err = resp.json()["error"]
    assert err["code"] == "PERMISSION_DENIED"


@pytest.mark.integration
async def test_admin_endpoints_need_csrf_header(client: AsyncClient) -> None:
    """Ghi record admin thiếu X-Requested-With → 403; có header → 200."""
    _ = await create_user("AD0001", "admin", email="ad0001@alh.edu.vn", full_name="Lê Quốc Bảo")
    student_id = await create_user("2600991", "student", email="2600991@student.alh.edu.vn")
    assert (await login(client, "AD0001")).status_code == 200

    no_csrf = await client.post(f"/api/v1/admin/users/{student_id}/toggle-status")
    assert no_csrf.status_code == 403
    assert no_csrf.json()["error"]["code"] == "CSRF_TOKEN_MISSING"

    ok = await client.post(
        f"/api/v1/admin/users/{student_id}/toggle-status",
        headers=CSRF_HEADERS,
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["data"]["status"] == "locked"


@pytest.mark.integration
async def test_list_users_and_csv_import(client: AsyncClient) -> None:
    """Danh sách users + import CSV: dòng hợp lệ tạo tài khoản, mã sai bị bỏ qua."""
    _ = await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    assert (await login(client, "AD0001")).status_code == 200

    listed = await client.get("/api/v1/admin/users")
    assert listed.status_code == 200
    data_all = listed.json()["data"]
    assert isinstance(data_all, list) and len(data_all) >= 1
    assert any(u["code"] == "AD0001" for u in data_all)

    csv_bad = (
        "Mã số,Họ tên,Email,Vai trò,Lớp\n"
        "2600990,Người Nhập CSV,,student,\n"
        "1234,Bad Code,,student,\n"
    )
    imported = await client.post(
        "/api/v1/admin/users/import-csv",
        json={"fileContent": csv_bad},
        headers=CSRF_HEADERS,
    )
    assert imported.status_code == 200, imported.text
    data = imported.json()["data"]
    assert data["imported"] == 1
    assert data["failed"] == 1
    assert "Mã số không hợp lệ" in data["errors"][0]["reason"]

    after = await client.get("/api/v1/admin/users", params={"search": "2600990"})
    assert after.status_code == 200
    found = after.json()["data"]
    assert len(found) == 1
    assert found[0]["code"] == "2600990"
    assert found[0]["className"] == "DH15-CNTT"


@pytest.mark.integration
async def test_lock_unlock_role_change_and_audit(client: AsyncClient) -> None:
    """Khóa/mở khóa, đổi vai trò; audit hiển thị đúng action mới tạo."""
    _ = await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    student_id = await create_user("2600992", "student", email="2600992@student.alh.edu.vn")
    assert (await login(client, "AD0001")).status_code == 200

    lock = await client.post(
        f"/api/v1/admin/users/{student_id}/toggle-status", headers=CSRF_HEADERS
    )
    assert lock.status_code == 200 and lock.json()["data"]["status"] == "locked"

    unlock = await client.post(
        f"/api/v1/admin/users/{student_id}/toggle-status", headers=CSRF_HEADERS
    )
    assert unlock.status_code == 200 and unlock.json()["data"]["status"] == "active"

    role = await client.patch(
        f"/api/v1/admin/users/{student_id}/role",
        json={"role": "teacher"},
        headers=CSRF_HEADERS,
    )
    assert role.status_code == 200, role.text
    assert role.json()["data"]["role"] == "teacher"

    audit = await client.get("/api/v1/admin/audit", params={"action": "role.change"})
    assert audit.status_code == 200
    entries = audit.json()["data"]
    assert any(
        e["action"] == "role.change" and "2600992" in (e["targetId"] or "") for e in entries
    ), entries[:3]


@pytest.mark.integration
async def test_rag_evaluation_run_persists(client: AsyncClient) -> None:
    """Đánh giá RAG trong AI-1 đã được hiện thực hoá (trả 200 OK kèm runId)."""
    _ = await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    assert (await login(client, "AD0001")).status_code == 200

    run = await client.post("/api/v1/admin/evaluation/run", headers=CSRF_HEADERS)
    assert run.status_code == 200
    assert "runId" in run.json()["data"]


@pytest.mark.integration
async def test_stub_endpoints_return_501(client: AsyncClient) -> None:
    """Endpoint chưa triển khai → 501 STUB_ENDPOINT (details.phase = 'B2+')."""
    _ = await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    assert (await login(client, "AD0001")).status_code == 200

    # Đều là row CÓ trong hợp đồng §0 (catch-all ngoài hợp đồng đã đổi 404 — B2.0).
    for path in ("/api/v1/ai/config",):
        resp = await client.get(path, headers=CSRF_HEADERS)
        assert resp.status_code == 501, f"{path} -> {resp.status_code}"
        err = resp.json()["error"]
        assert err["code"] == "STUB_ENDPOINT"
