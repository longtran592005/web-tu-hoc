"""CUR-15F: Integration tests for /teacher/students, /teacher/students/{id}, export, notify, and at-risk scope."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models import AuditLog, Notification, StudentProfile, TeacherProfile, User
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_teacher_students_scope_search_detail_csv_notify_and_at_risk(client: AsyncClient) -> None:
    await create_user("GV901", "teacher", full_name="GV Phạm Vi", password="Password123!")
    await create_user("2500991", "student", full_name="Nguyễn Văn An", password="Password123!")
    await create_user("2500992", "student", full_name="Trần Thị Bình", password="Password123!")
    await create_user("AD901", "admin", full_name="Admin Scope", password="Password123!")

    async with SessionLocal() as db:
        gv = await db.scalar(select(User).where(User.student_code == "GV901"))
        s1 = await db.scalar(select(User).where(User.student_code == "2500991"))
        s2 = await db.scalar(select(User).where(User.student_code == "2500992"))
        assert gv and s1 and s2
        s1_id, s2_id = str(s1.id), str(s2.id)

        tp = await db.scalar(select(TeacherProfile).where(TeacherProfile.user_id == gv.id))
        if tp:
            tp.assigned_class_names = ["DH12-CNTT"]
        else:
            db.add(TeacherProfile(user_id=gv.id, teacher_code="GV901", department_name="CNTT", assigned_class_names=["DH12-CNTT"]))

        for stu, cls in ((s1, "DH12-CNTT"), (s2, "DH13-CNTT")):
            sp = await db.scalar(select(StudentProfile).where(StudentProfile.user_id == stu.id))
            if sp:
                sp.class_name = cls
            else:
                db.add(StudentProfile(user_id=stu.id, class_name=cls, cohort="2025", major="CNTT"))
        await db.commit()

    # 1. Student blocked 403
    await login(client, "2500991", "Password123!")
    assert (await client.get("/api/v1/teacher/students")).status_code == 403
    assert (await client.get(f"/api/v1/teacher/students/{s1_id}")).status_code == 403

    # 2. Teacher sees only DH12-CNTT, unaccented search works, out-of-scope class/detail -> 403
    await login(client, "GV901", "Password123!")
    r_list = await client.get("/api/v1/teacher/students")
    assert r_list.status_code == 200
    items = r_list.json()["data"]["items"]
    codes = [it["studentCode"] for it in items]
    assert "2500991" in codes
    assert "2500992" not in codes

    # Unaccented & accented search
    r_un = await client.get("/api/v1/teacher/students?search=nguyen")
    r_ac = await client.get("/api/v1/teacher/students?search=nguyễn")
    assert len(r_un.json()["data"]["items"]) == 1
    assert len(r_ac.json()["data"]["items"]) == 1

    # Out of scope class & detail -> 403
    assert (await client.get("/api/v1/teacher/students?className=DH13-CNTT")).status_code == 403
    assert (await client.get(f"/api/v1/teacher/students/{s2_id}")).status_code == 403

    # At-risk uses TeacherProfile.assigned_class_names too (not 0/0)
    r_risk = await client.get("/api/v1/analytics/student-risks")
    assert r_risk.status_code == 200
    risk_codes = [x["studentCode"] for x in r_risk.json()["data"]]
    assert "2500991" in risk_codes and "2500992" not in risk_codes

    # Detail in scope -> 200 + AuditLog
    r_det = await client.get(f"/api/v1/teacher/students/{s1_id}")
    assert r_det.status_code == 200
    assert r_det.json()["data"]["student"]["studentCode"] == "2500991"

    # CSV export
    r_csv = await client.get("/api/v1/teacher/students/export.csv")
    assert r_csv.status_code == 200
    assert "2500991" in r_csv.text and "2500992" not in r_csv.text

    # Notify in-scope succeeds, out-of-scope 403
    r_noti = await client.post(
        "/api/v1/teacher/students/notify",
        json={"studentIds": [s1_id], "title": "Nhắc học tuần", "message": "Hoàn thành bài tuần này nhé"},
        headers=CSRF_HEADERS,
    )
    assert r_noti.status_code == 200
    assert r_noti.json()["data"]["sentCount"] == 1
    r_noti_bad = await client.post(
        "/api/v1/teacher/students/notify",
        json={"studentIds": [s2_id], "title": "Nhắc", "message": "Ngoài phạm vi"},
        headers=CSRF_HEADERS,
    )
    assert r_noti_bad.status_code == 403

    async with SessionLocal() as db:
        aud = await db.scalar(select(AuditLog).where(AuditLog.action == "VIEW_STUDENT_DETAIL", AuditLog.target_id == s1_id))
        assert aud is not None
        noti = await db.scalar(select(Notification).where(Notification.user_id == uuid.UUID(s1_id), Notification.type == "teacher_reminder"))
        assert noti is not None

    # 3. Admin sees all classes
    await login(client, "AD901", "Password123!")
    r_adm = await client.get("/api/v1/teacher/students")
    assert r_adm.status_code == 200
    adm_codes = [it["studentCode"] for it in r_adm.json()["data"]["items"]]
    assert "2500991" in adm_codes and "2500992" in adm_codes
