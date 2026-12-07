"""Ma trận RBAC B1c.2 — gọi mỗi endpoint chính với đủ 4 vai trò.

Mỗi dòng ma trận là 1 test item chạy HTTP thật vào PostgreSQL 16 + Redis thật:
- anon (không phiên)  → 401 UNAUTHORIZED;
- student             → 403 PERMISSION_DENIED (với endpoint admin);
- teacher             → 403 hoặc 200 tùy phạm vi (search/students cho phép);
- admin               → 200 + envelope success.
"""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.helpers import CSRF_HEADERS, create_user, login

CSV_OK = "Mã số,Họ tên,Email,Vai trò,Lớp\n2600971,SV Nhập Matrix,,student,\n"

# (id, path, teacher-expected-status, is_csv) — CSV export trả text/csv nguyên bản
# (envelope middleware chỉ bọc JSON), assert theo content-type.
ADMIN_GET_MATRIX: list[tuple[str, str, int, bool]] = [
    ("admin_users", "/api/v1/admin/users", 403, False),
    ("admin_audit", "/api/v1/admin/audit", 403, False),
    ("admin_audit_csv", "/api/v1/admin/audit/export.csv", 403, True),
    ("admin_logs_csv", "/api/v1/admin/logs/export.csv", 403, True),
    ("admin_courses", "/api/v1/admin/courses", 403, False),
    ("admin_ai_config", "/api/v1/admin/ai/config", 403, False),
    ("users_list", "/api/v1/users", 403, False),
    ("users_csv", "/api/v1/users/export.csv", 403, True),
    # Phạm vi giảng viên: search/students cho phép teacher (lọc theo lớp phân công)
    ("search_students", "/api/v1/admin/search/students?query=sv", 200, False),
]

# (id, method, path có placeholder, body) — SID = user student target, TID = teacher target
ADMIN_WRITE_MATRIX: list[tuple[str, str, str, dict[str, Any] | None]] = [
    ("import_csv", "post", "/api/v1/admin/users/import-csv", {"fileContent": CSV_OK}),
    (
        "create_user",
        "post",
        "/api/v1/users",
        {"code": "2600973", "fullName": "SV Tạo Matrix", "role": "student"},
    ),
    ("bulk_status", "post", "/api/v1/users/bulk-status", {"userIds": ["SID"], "status": "locked"}),
    ("assign_teacher", "post", "/api/v1/admin/users/TID/assign", {"classIds": ["DH12-CNTT"]}),
    ("reset_user_password", "post", "/api/v1/admin/users/SID/reset-password", {}),
    ("toggle_status", "post", "/api/v1/admin/users/SID/toggle-status", {}),
    ("change_role", "patch", "/api/v1/admin/users/SID/role", {"role": "teacher"}),
    ("patch_other_profile", "patch", "/api/v1/users/AID", {"phone": "0123456789"}),
    ("soft_delete_user", "delete", "/api/v1/users/SID", None),
    ("ai_config_put", "put", "/api/v1/admin/ai/config", {"enabled": False}),
]

MEMBER_READ_MATRIX: list[tuple[str, str]] = [
    ("courses_list", "/api/v1/courses"),
    ("courses_enrolled_me", "/api/v1/courses/enrolled/me"),
    ("courses_progress_me", "/api/v1/courses/progress/me"),
    ("notifications_summary", "/api/v1/notifications/summary"),
    ("notifications_list", "/api/v1/notifications"),
    ("notifications_prefs", "/api/v1/notifications/preferences"),
    ("auth_me", "/api/v1/auth/me"),
    ("auth_devices", "/api/v1/auth/devices"),
]

ADMIN_B4_STUBS: list[tuple[str, str, str]] = [
    ("job_trigger", "post", "/api/v1/admin/jobs/0/trigger"),
]


async def _seed_trio() -> tuple[str, str, str]:
    """Admin + student + teacher; trả về (sid, tid, admin_id)."""
    admin_id = await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    sid = await create_user("2300273", "student", email="2300273@student.alh.edu.vn")
    tid = await create_user("GV0219", "teacher", email="gv0219@alh.edu.vn")
    return sid, tid, admin_id


@pytest.mark.integration
@pytest.mark.parametrize(("name", "path", "teacher_status", "is_csv"), ADMIN_GET_MATRIX)
async def test_admin_get_rbac_matrix(
    name: str, path: str, teacher_status: int, is_csv: bool, client: AsyncClient
) -> None:
    """GET admin: anon 401 → student 403 → teacher theo phạm vi → admin 200."""
    await _seed_trio()

    anon = await client.get(path)
    assert anon.status_code == 401, f"[{name}] anon"
    assert anon.json()["success"] is False

    assert (await login(client, "2300273")).status_code == 200
    student = await client.get(path)
    assert student.status_code == 403, f"[{name}] student"
    assert student.json()["error"]["code"] == "PERMISSION_DENIED"

    assert (await login(client, "GV0219")).status_code == 200
    teacher = await client.get(path)
    assert teacher.status_code == teacher_status, f"[{name}] teacher"

    assert (await login(client, "AD0001")).status_code == 200
    admin = await client.get(path)
    assert admin.status_code == 200, f"[{name}] admin: {admin.text[:200]}"
    if is_csv:
        assert admin.headers["content-type"].startswith("text/csv"), f"[{name}] csv"
    else:
        assert admin.json()["success"] is True


@pytest.mark.integration
@pytest.mark.parametrize(("name", "method", "path", "body"), ADMIN_WRITE_MATRIX)
async def test_admin_write_rbac_matrix(
    name: str, method: str, path: str, body: dict[str, Any] | None, client: AsyncClient
) -> None:
    """Ghi admin: student 403 → teacher 403 → admin 200 (envelope success)."""
    sid, tid, admin_id = await _seed_trio()
    real_path = path.replace("SID", sid).replace("TID", tid).replace("AID", admin_id)

    def sub(value: Any) -> Any:
        if isinstance(value, str):
            return value.replace("SID", sid).replace("TID", tid).replace("AID", admin_id)
        if isinstance(value, list):
            return [sub(v) for v in value]
        if isinstance(value, dict):
            return {k: sub(v) for k, v in value.items()}
        return value

    real_body: dict[str, Any] | None = None if body is None else sub(body)
    call = getattr(client, method)
    # httpx: get()/delete() không nhận kwarg json
    call_kwargs: dict[str, Any] = {"headers": CSRF_HEADERS}
    if method not in ("get", "delete"):
        call_kwargs["json"] = real_body

    assert (await login(client, "2300273")).status_code == 200
    student = await call(real_path, **call_kwargs)
    assert student.status_code == 403, f"[{name}] student: {student.text[:200]}"

    assert (await login(client, "GV0219")).status_code == 200
    teacher = await call(real_path, **call_kwargs)
    assert teacher.status_code == 403, f"[{name}] teacher: {teacher.text[:200]}"

    assert (await login(client, "AD0001")).status_code == 200
    admin = await call(real_path, **call_kwargs)
    assert admin.status_code == 200, f"[{name}] admin: {admin.text[:200]}"
    assert admin.json()["success"] is True


@pytest.mark.integration
@pytest.mark.parametrize(("name", "path"), MEMBER_READ_MATRIX)
async def test_member_read_endpoints_all_roles(name: str, path: str, client: AsyncClient) -> None:
    """Endpoint thành viên: student và teacher đều 200 (envelope success)."""
    await create_user("2300273", "student", email="2300273@student.alh.edu.vn")
    await create_user("GV0219", "teacher", email="gv0219@alh.edu.vn")

    assert (await login(client, "2300273")).status_code == 200
    student = await client.get(path)
    assert student.status_code == 200, f"[{name}] student: {student.text[:200]}"
    assert student.json()["success"] is True

    assert (await login(client, "GV0219")).status_code == 200
    teacher = await client.get(path)
    assert teacher.status_code == 200, f"[{name}] teacher: {teacher.text[:200]}"
    assert teacher.json()["success"] is True


@pytest.mark.integration
@pytest.mark.parametrize(("name", "method", "path"), ADMIN_B4_STUBS)
async def test_admin_b4_stub_endpoints_501(
    name: str, method: str, path: str, client: AsyncClient
) -> None:
    """Stub B4 trong admin: 501 STUB_ENDPOINT ngay cả khi admin gọi."""
    await create_user("AD0001", "admin", email="ad0001@alh.edu.vn")
    assert (await login(client, "AD0001")).status_code == 200

    call = getattr(client, method)
    # httpx: get() không nhận kwarg json
    if method == "get":
        resp = await call(path, headers=CSRF_HEADERS)
    else:
        resp = await call(path, headers=CSRF_HEADERS, json={})
    assert resp.status_code == 501, f"[{name}] -> {resp.status_code}"
    err = resp.json()["error"]
    assert err["code"] == "STUB_ENDPOINT"


@pytest.mark.integration
async def test_user_detail_self_ok_other_forbidden(client: AsyncClient) -> None:
    """GET /users/{id}: chính chủ được xem (200); sinh viên khác bị 403."""
    sid = await create_user("2300273", "student", email="2300273@student.alh.edu.vn")
    await create_user("2400158", "student", email="2400158@student.alh.edu.vn")

    assert (await login(client, "2300273")).status_code == 200
    self_resp = await client.get(f"/api/v1/users/{sid}")
    assert self_resp.status_code == 200, self_resp.text[:200]
    assert self_resp.json()["data"]["code"] == "2300273"

    assert (await login(client, "2400158")).status_code == 200
    other = await client.get(f"/api/v1/users/{sid}")
    assert other.status_code == 403
    assert other.json()["error"]["code"] == "FORBIDDEN"
