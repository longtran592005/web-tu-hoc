"""Test tích hợp users (7 endpoints), ma trận RBAC, 4 khóa DH12-DH15,
phạm vi giảng viên, bảo mật audit và reset password."""

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.db import SessionLocal
from app.models import AuditLog, PasswordResetToken, User
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.integration
async def test_users_crud_and_bulk_status(client: AsyncClient) -> None:
    """Kiểm tra GET /users, GET /users/{id}, POST /users, PATCH, DELETE, bulk-status, export.csv."""
    await create_user("AD0001", "admin", email="admin@alh.edu.vn")
    sid = await create_user("2300273", "student", full_name="Trần Văn Long")
    await login(client, "AD0001")

    # 1. GET /users
    resp = await client.get("/api/v1/users?role=student")
    assert resp.status_code == 200
    users = resp.json()["data"]["items"] if "items" in resp.json()["data"] else resp.json()["data"]
    assert any(u.get("code") == "2300273" or u.get("studentCode") == "2300273" for u in users)

    # 2. GET /users/{id}
    u_detail = await client.get(f"/api/v1/users/{sid}")
    assert u_detail.status_code == 200

    # 3. POST /users (tạo user mới)
    create_resp = await client.post(
        "/api/v1/users",
        json={
            "code": "2600123",
            "fullName": "Lê Sinh Viên",
            "email": "2600123@student.alh.edu.vn",
            "role": "student",
            "password": "Password123!",
        },
        headers=CSRF_HEADERS,
    )
    assert create_resp.status_code == 200
    new_user = create_resp.json()["data"]
    assert new_user.get("studentCode") == "2600123" or new_user.get("code") == "2600123"

    # 4. PATCH /users/{id}
    patch_resp = await client.patch(
        f"/api/v1/users/{sid}",
        json={"fullName": "Trần Văn Long Updated", "phone": "0987654321"},
        headers=CSRF_HEADERS,
    )
    assert patch_resp.status_code == 200

    # 5. POST /users/bulk-status
    bulk_resp = await client.post(
        "/api/v1/users/bulk-status",
        json={"userIds": [sid], "status": "locked"},
        headers=CSRF_HEADERS,
    )
    assert bulk_resp.status_code == 200
    assert bulk_resp.json()["data"]["updated"] >= 1

    # 6. DELETE /users/{id}
    del_resp = await client.delete(f"/api/v1/users/{sid}", headers=CSRF_HEADERS)
    assert del_resp.status_code == 200

    # 7. GET /users/export.csv
    csv_resp = await client.get("/api/v1/users/export.csv")
    assert csv_resp.status_code == 200


@pytest.mark.integration
async def test_all_four_cohorts_server_inference(client: AsyncClient) -> None:
    """Khẳng định đủ 4 khóa: 23->DH12, 24->DH13, 25->DH14, 26->DH15; client override bị bỏ qua."""
    test_cases = [
        ("2300111", "DH12", "DH12-CNTT"),
        ("2400222", "DH13", "DH13-CNTT"),
        ("2500333", "DH14", "DH14-CNTT"),
        ("2600444", "DH15", "DH15-CNTT"),
    ]
    for code, expected_cohort, expected_class in test_cases:
        reg_resp = await client.post(
            "/api/v1/auth/register",
            json={
                "code": code,
                "fullName": f"SV {code}",
                "email": f"{code}@student.alh.edu.vn",
                "password": "Password123!",
                "confirmPassword": "Password123!",
                "agreeTerms": True,
                "className": "DH99-CNTT",  # Client gửi override bị bỏ qua
            },
            headers=CSRF_HEADERS,
        )
        assert reg_resp.status_code == 200, reg_resp.text
        data = reg_resp.json()["data"]["user"]
        student_profile = data.get("studentProfile", {})
        # Phải theo server suy luận, KHÔNG nhận DH99-CNTT
        assert student_profile.get("className") == expected_class
        assert student_profile.get("cohort") == expected_cohort


@pytest.mark.integration
async def test_rbac_matrix_forbidden(client: AsyncClient) -> None:
    """Sinh viên và giảng viên truy cập /admin bị 403 Forbidden; unauth bị 401."""
    # 1. Unauthenticated -> 401
    unauth = await client.get("/api/v1/admin/users")
    assert unauth.status_code == 401

    # 2. Student -> 403
    await create_user("2300273", "student")
    await login(client, "2300273")
    student_admin = await client.get("/api/v1/admin/users")
    assert student_admin.status_code == 403

    # 3. Teacher -> 403 on admin
    await create_user("GV0219", "teacher", email="gv0219@alh.edu.vn")
    await login(client, "GV0219")
    teacher_admin = await client.get("/api/v1/admin/users")
    assert teacher_admin.status_code == 403


@pytest.mark.integration
async def test_teacher_scope_isolation(client: AsyncClient) -> None:
    """GV0219 chỉ thấy lớp được phân công so với GV0345."""
    t1_id = await create_user("GV0219", "teacher", email="gv0219@alh.edu.vn")
    t2_id = await create_user("GV0345", "teacher", email="gv0345@alh.edu.vn")
    await create_user("2300273", "student", full_name="SV Khoa 12")
    await create_user("2400158", "student", full_name="SV Khoa 13")

    async with SessionLocal() as db:
        stmt1 = select(User).options(selectinload(User.teacher_profile)).where(User.id == t1_id)
        u1 = (await db.execute(stmt1)).scalar_one()
        if u1.teacher_profile:
            u1.teacher_profile.assigned_class_names = ["DH12-CNTT"]

        stmt2 = select(User).options(selectinload(User.teacher_profile)).where(User.id == t2_id)
        u2 = (await db.execute(stmt2)).scalar_one()
        if u2.teacher_profile:
            u2.teacher_profile.assigned_class_names = ["DH13-CNTT"]
        await db.commit()

    # GV0219 tìm kiếm sinh viên
    await login(client, "GV0219")
    res1 = await client.get("/api/v1/admin/search/students", params={"query": "SV"})
    assert res1.status_code == 200
    students_t1 = res1.json()["data"]
    assert any(s.get("code") == "2300273" or s.get("studentCode") == "2300273" for s in students_t1)
    assert not any(
        s.get("code") == "2400158" or s.get("studentCode") == "2400158" for s in students_t1
    )

    # GV0345 tìm kiếm sinh viên
    await login(client, "GV0345")
    res2 = await client.get("/api/v1/admin/search/students", params={"query": "SV"})
    assert res2.status_code == 200
    students_t2 = res2.json()["data"]
    assert any(s.get("code") == "2400158" or s.get("studentCode") == "2400158" for s in students_t2)
    assert not any(
        s.get("code") == "2300273" or s.get("studentCode") == "2300273" for s in students_t2
    )

    # CUR-14e Mục 1: GET /users với teacher scope (có/không dấu), teacher ngoài phạm vi rỗng, student 403
    r_u1 = await client.get("/api/v1/users?role=student&search=Khoa%2013")
    assert r_u1.status_code == 200
    assert any(u.get("code") == "2400158" for u in r_u1.json()["data"])
    assert not any(u.get("code") == "2300273" for u in r_u1.json()["data"])

    await create_user("GV0999", "teacher", email="gv0999@alh.edu.vn")
    await login(client, "GV0999")
    r_empty = await client.get("/api/v1/users?role=student")
    assert r_empty.status_code == 200
    assert r_empty.json()["data"] == []

    await login(client, "2300273")
    assert (await client.get("/api/v1/users?role=student")).status_code == 403


@pytest.mark.integration
async def test_forgot_and_reset_password_flow(client: AsyncClient) -> None:
    """Quên mật khẩu -> token một lần -> đặt lại mật khẩu -> đăng nhập bằng mk mới."""
    uid = await create_user(
        "2300273", "student", email="sinhvien@alh.edu.vn", password="OldPassword123!"
    )

    # 1. Yêu cầu forgot-password (phản hồi đồng nhất, chống timing)
    forgot_resp = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "sinhvien@alh.edu.vn"},
        headers=CSRF_HEADERS,
    )
    assert forgot_resp.status_code == 200
    assert "hướng dẫn" in forgot_resp.json()["data"]["message"].lower()

    # Lấy token từ DB (vì email gateway là scope B2+)
    async with SessionLocal() as db:
        stmt = select(PasswordResetToken).where(PasswordResetToken.user_id == uid)
        token_row = (await db.execute(stmt)).scalar_one()
        reset_token = token_row.token

    # 2. Reset password bằng token
    reset_resp = await client.post(
        "/api/v1/auth/reset-password",
        json={
            "token": reset_token,
            "password": "NewPassword123!",
            "confirmPassword": "NewPassword123!",
        },
        headers=CSRF_HEADERS,
    )
    assert reset_resp.status_code == 200

    # 3. Đăng nhập bằng mật khẩu cũ thất bại 401
    fail_login = await login(client, "2300273", "OldPassword123!")
    assert fail_login.status_code == 401

    # 4. Đăng nhập bằng mật khẩu mới thành công 200
    ok_login = await login(client, "2300273", "NewPassword123!")
    assert ok_login.status_code == 200


@pytest.mark.integration
async def test_audit_log_never_leaks_secrets(client: AsyncClient) -> None:
    """Khẳng định AuditLog không bao giờ lưu mật khẩu hoặc token thô dạng plaintext."""
    await create_user("AD0001", "admin", email="admin@alh.edu.vn")
    await login(client, "AD0001")

    # Tạo user kèm mật khẩu (schema POST /users dùng trường `code`)
    secret_pass = "SuperSecretPassword123!"
    user_resp = await client.post(
        "/api/v1/users",
        json={
            "code": "2500999",
            "fullName": "Bảo Mật Test",
            "email": "2500999@student.alh.edu.vn",
            "role": "student",
            "password": secret_pass,
        },
        headers=CSRF_HEADERS,
    )
    assert user_resp.status_code == 200, user_resp.text  # user thật sự được tạo

    async with SessionLocal() as db:
        logs = (await db.execute(select(AuditLog))).scalars().all()
        assert len(logs) >= 1
        for log in logs:
            desc = log.description or ""
            # Không bao giờ lưu mật khẩu/hết token trong description.
            assert secret_pass not in desc
            assert secret_pass.lower() not in desc.lower()
            assert "PBKDF2" not in desc  # không rò hash
