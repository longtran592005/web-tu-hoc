"""CUR-13 D: Admin/Teacher CTĐT editor RBAC, cycle check, publish/revert, and import preview tests."""

from __future__ import annotations

import uuid
from pathlib import Path

import pytest
import yaml
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import Course, TeacherAssignment, User
from app.models.program import Program, ProgramCourse, ProgramCourseModule, StudentProgramEnrollment
from scripts.import_ctdt import seed_ctdt_to_db
from tests.integration.helpers import CSRF_HEADERS, create_user, login

YAML_PATH = Path(__file__).resolve().parents[2] / "seed_data" / "ctdt" / "dhtb_cntt.yaml"
DOCX_PATH = Path(__file__).resolve().parents[2] / "seed_data" / "ctdt" / "source" / "CTĐT-gửi_Long_làm_ĐATN.docx"


@pytest.mark.asyncio
async def test_admin_teacher_student_rbac_publish_revert_and_import(client: AsyncClient) -> None:
    data = yaml.safe_load(YAML_PATH.read_text(encoding="utf-8"))
    async with SessionLocal() as db:
        await seed_ctdt_to_db(db, data)

    await create_user("2500911", "student", full_name="SV RBAC", password="Password123!")
    await create_user("GV00911", "teacher", full_name="GV RBAC", password="Password123!")
    await create_user("AD00911", "admin", full_name="AD RBAC", password="Password123!")

    # Grab course IDs for testing
    async with SessionLocal() as db:
        prog = await db.scalar(select(Program).where(Program.code == "dhtb-cntt"))
        assert prog is not None
        c_001906 = await db.scalar(
            select(ProgramCourse).where(ProgramCourse.program_id == prog.id, ProgramCourse.course_code == "001906")
        )
        c_003424 = await db.scalar(
            select(ProgramCourse).where(ProgramCourse.program_id == prog.id, ProgramCourse.course_code == "003424")
        )
        assert c_001906 is not None and c_003424 is not None

        # Link 001906 -> FND-03 and assign GV00911 to a course mapped to FND-03 (INT2204) if present
        existing_link = await db.scalar(
            select(ProgramCourseModule).where(
                ProgramCourseModule.course_id == c_001906.id, ProgramCourseModule.module_code == "FND-03"
            )
        )
        if existing_link is None:
            db.add(ProgramCourseModule(id=uuid.uuid4(), course_id=c_001906.id, module_code="FND-03", coverage="full"))
            await db.commit()

        teacher_user = await db.scalar(select(User).where(User.student_code == "GV00911"))
        course_int2204 = await db.scalar(select(Course).where(Course.code == "INT2204"))
        if teacher_user and course_int2204:
            ta = await db.scalar(
                select(TeacherAssignment).where(
                    TeacherAssignment.teacher_id == teacher_user.id,
                    TeacherAssignment.course_id == course_int2204.id,
                    TeacherAssignment.class_code == "CNTT-K25-TEST",
                )
            )
            if ta is None:
                db.add(
                    TeacherAssignment(
                        teacher_id=teacher_user.id,
                        course_id=course_int2204.id,
                        class_code="CNTT-K25-TEST",
                    )
                )
                await db.commit()

    # 1. Student: enroll + verify 403 on admin & teacher endpoints
    await login(client, "2500911", "Password123!")
    r_enr = await client.post("/api/v1/me/program", json={"programCode": "dhtb-cntt", "learningMode": "ctdt"}, headers=CSRF_HEADERS)
    assert r_enr.status_code == 200

    assert (await client.get("/api/v1/admin/programs/dhtb-cntt")).status_code == 403
    assert (await client.get("/api/v1/teacher/programs/dhtb-cntt")).status_code == 403
    assert (
        await client.put(
            f"/api/v1/admin/programs/dhtb-cntt/courses/{c_001906.id}",
            json={"creditsTotal": 5},
            headers=CSRF_HEADERS,
        )
    ).status_code == 403
    assert (await client.post("/api/v1/admin/programs/dhtb-cntt/publish", json={}, headers=CSRF_HEADERS)).status_code == 403

    # 2. Teacher: 403 on admin endpoint, 200 on teacher endpoint, 403 on unassigned course 003424
    await login(client, "GV00911", "Password123!")
    assert (await client.get("/api/v1/admin/programs/dhtb-cntt")).status_code == 403
    r_t = await client.get("/api/v1/teacher/programs/dhtb-cntt")
    assert r_t.status_code == 200
    r_t_unassigned = await client.put(
        f"/api/v1/teacher/programs/dhtb-cntt/courses/{c_003424.id}",
        json={"nameVi": "Hack"},
        headers=CSRF_HEADERS,
    )
    assert r_t_unassigned.status_code == 403

    # 3. Admin: sees all 48 courses (in + out of scope), cycle check 422, publish, revert, import preview
    await login(client, "AD00911", "Password123!")
    r_adm = await client.get("/api/v1/admin/programs/dhtb-cntt")
    assert r_adm.status_code == 200
    adm_data = r_adm.json()["data"]
    assert len(adm_data["courses"]) == 48

    # Cycle detection: 003424 cannot depend on 001906 because 001906 already depends on 003424
    r_cycle = await client.put(
        f"/api/v1/admin/programs/dhtb-cntt/courses/{c_003424.id}",
        json={"prerequisiteCodes": ["001906"]},
        headers=CSRF_HEADERS,
    )
    assert r_cycle.status_code == 422

    # Publish & verify enrollment preserved
    r_pub = await client.post("/api/v1/admin/programs/dhtb-cntt/publish", json={"note": "v2 test"}, headers=CSRF_HEADERS)
    assert r_pub.status_code == 200
    new_ver = r_pub.json()["data"]["version"]

    r_rev = await client.post(f"/api/v1/admin/programs/dhtb-cntt/revert/{new_ver}", headers=CSRF_HEADERS)
    assert r_rev.status_code == 200

    async with SessionLocal() as db:
        stu = await db.scalar(select(User).where(User.student_code == "2500911"))
        enr = await db.scalar(select(StudentProgramEnrollment).where(StudentProgramEnrollment.user_id == stu.id))
        assert enr is not None

    # Import preview with real .docx
    with DOCX_PATH.open("rb") as f:
        r_prev = await client.post(
            "/api/v1/admin/programs/dhtb-cntt/import/preview",
            files={"file": ("ctdt.docx", f, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            headers=CSRF_HEADERS,
        )
    assert r_prev.status_code == 200
    assert r_prev.json()["data"]["totalParsed"] == 48
