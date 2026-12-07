"""Integration test for CUR-9 Phase C: Curriculum Editing, Audit Logs, Permissions, Publish & Rollback."""

from __future__ import annotations

import uuid
import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.models import (
    AuditLog,
    CodeProblemRecord,
    Course,
    CurriculumModule,
    CurriculumModuleWeek,
    TeacherAssignment,
    User,
)
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_curriculum_management_flow(client: AsyncClient) -> None:
    # 1. Setup accounts
    admin_code = "AD0001"
    await create_user(admin_code, "admin", password="Password123!")

    teacher_code = "GV0219"
    t_id = await create_user(teacher_code, "teacher", password="Password123!")

    student_code = "2600703"
    await create_user(student_code, "student", password="Password123!")

    # Assign teacher GV0219 to crs_c (INT2201 -> FND-01)
    from app.core.db import SessionLocal
    async with SessionLocal() as db:
        # Ensure CurriculumModule FND-01 exists
        mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == "FND-01"))
        if not mod:
            mod = CurriculumModule(
                id="mod_fnd_01",
                code="FND-01",
                title="Nhập môn Lập trình",
                total_weeks=15,
            )
            db.add(mod)
            for w in range(1, 16):
                db.add(CurriculumModuleWeek(
                    module_id="mod_fnd_01",
                    week_no=w,
                    title=f"Tuần {w}",
                ))
            await db.flush()

        crs = await db.scalar(select(Course).where(Course.id == "crs_c"))
        if not crs:
            crs = Course(
                id="crs_c",
                code="INT2201",
                name="Lập trình C",
                credits=3,
                document_count=0,
            )
            db.add(crs)
            await db.flush()

        existing_ta = await db.scalar(
            select(TeacherAssignment).where(
                TeacherAssignment.teacher_id == uuid.UUID(t_id),
                TeacherAssignment.course_id == "crs_c",
            )
        )
        if not existing_ta:
            db.add(TeacherAssignment(
                teacher_id=uuid.UUID(t_id),
                course_id="crs_c",
                class_code="DH12-CNTT",
            ))
            await db.commit()

        # Seed 1 code problem for bank search
        prob = await db.scalar(select(CodeProblemRecord).where(CodeProblemRecord.slug == "prob-test"))
        if not prob:
            db.add(CodeProblemRecord(
                id=uuid.uuid4(),
                slug="prob-test",
                title="Kiểm tra số chẵn lẻ",
                description_markdown="Cho số n, kiểm tra n chẵn hay lẻ.",
                statement_md="Cho số n, kiểm tra n chẵn hay lẻ.",
                difficulty="easy",
                module_code="FND-01",
                week_number=1,
                order_index=1,
            ))
            await db.commit()

    # 2. Student calls editor endpoint (Read-only, canEdit=False)
    await login(client, student_code, "Password123!")
    res_ed = await client.get("/api/v1/curriculum/modules/FND-01/editor", headers=CSRF_HEADERS)
    assert res_ed.status_code == 200
    res_json = res_ed.json()
    ed_data = res_json["data"] if "data" in res_json else res_json
    assert ed_data["canEdit"] is False
    assert len(ed_data["weeks"]) > 0

    # Student attempts to add an item -> MUST BE 403
    bad_res = await client.post(
        "/api/v1/curriculum/modules/FND-01/items",
        json={
            "weekNumber": 1,
            "blockType": "learning",
            "itemType": "video",
            "itemId": "vid_hack",
            "title": "Hacker Lecture",
        },
        headers=CSRF_HEADERS,
    )
    assert bad_res.status_code == 403

    # 3. Teacher logs in -> Can edit FND-01, but gets 403 on WEB-01
    await login(client, teacher_code, "Password123!")
    t_ed = await client.get("/api/v1/curriculum/modules/FND-01/editor", headers=CSRF_HEADERS)
    assert t_ed.status_code == 200
    t_ed_json = t_ed.json()
    t_data = t_ed_json["data"] if "data" in t_ed_json else t_ed_json
    assert t_data["canEdit"] is True

    # Teacher adds an item to FND-01 practice block
    t_add = await client.post(
        "/api/v1/curriculum/modules/FND-01/items",
        json={
            "weekNumber": 1,
            "blockType": "practice",
            "itemType": "code_problem",
            "itemId": "prob_test_t1",
            "title": "Bài tập luyện C tuần 1",
            "dueDayOfWeek": 7,
            "estimatedMinutes": 45,
        },
        headers=CSRF_HEADERS,
    )
    assert t_add.status_code == 201
    add_json = t_add.json()
    created_item = add_json["data"] if "data" in add_json else add_json
    created_id = created_item["id"]
    assert created_item["title"] == "Bài tập luyện C tuần 1"

    # Teacher tries to add an item to WEB-01 (unassigned) -> MUST BE 403
    t_bad = await client.post(
        "/api/v1/curriculum/modules/WEB-01/items",
        json={
            "weekNumber": 1,
            "blockType": "practice",
            "itemType": "code_problem",
            "itemId": "prob_web_bad",
            "title": "Bài tập Web trái phép",
        },
        headers=CSRF_HEADERS,
    )
    assert t_bad.status_code == 403

    # 4. Admin logs in -> Can edit WEB-01, FND-01, update, reorder, delete, publish, rollback
    await login(client, admin_code, "Password123!")

    # Admin updates item properties
    up_res = await client.patch(
        f"/api/v1/curriculum/modules/FND-01/items/{created_id}",
        json={"title": "Bài tập luyện C tuần 1 (Cập nhật)", "dueDayOfWeek": 6},
        headers=CSRF_HEADERS,
    )
    assert up_res.status_code == 200
    up_json = up_res.json()
    up_data = up_json["data"] if "data" in up_json else up_json
    assert up_data["title"] == "Bài tập luyện C tuần 1 (Cập nhật)"
    assert up_data["dueDayOfWeek"] == 6

    # Admin reorders items
    reorder_res = await client.put(
        "/api/v1/curriculum/modules/FND-01/reorder",
        json={
            "items": [
                {"id": created_id, "ord": 99, "blockType": "practice", "weekNumber": 1}
            ]
        },
        headers=CSRF_HEADERS,
    )
    assert reorder_res.status_code == 200
    reorder_json = reorder_res.json()
    reorder_data = reorder_json["data"] if "data" in reorder_json else reorder_json
    assert reorder_data["updatedCount"] >= 1

    # Admin publishes new version with changelog
    pub_res = await client.post(
        "/api/v1/curriculum/modules/FND-01/publish",
        json={"changelog": "CUR-9 Cập nhật bài luyện tập C"},
        headers=CSRF_HEADERS,
    )
    assert pub_res.status_code == 200
    pub_json = pub_res.json()
    pub_data = pub_json["data"] if "data" in pub_json else pub_json
    assert pub_data["version"] >= 2
    published_v = pub_data["version"]

    # Check versions list
    ver_res = await client.get("/api/v1/curriculum/modules/FND-01/versions", headers=CSRF_HEADERS)
    assert ver_res.status_code == 200
    ver_json = ver_res.json()
    versions = ver_json["data"] if "data" in ver_json else ver_json
    assert len(versions) >= 2
    assert versions[0]["versionNumber"] == published_v
    assert versions[0]["isActive"] is True

    # Admin rollbacks to version 1
    v1 = next(v for v in versions if v["versionNumber"] == 1)
    rb_res = await client.post(
        f"/api/v1/curriculum/modules/FND-01/rollback/{v1['id']}",
        headers=CSRF_HEADERS,
    )
    assert rb_res.status_code == 200
    rb_json = rb_res.json()
    rb_data = rb_json["data"] if "data" in rb_json else rb_json
    assert rb_data["restoredVersion"] == 1

    # 5. Test search library and bank endpoints
    lib_res = await client.get("/api/v1/curriculum/library/search?module_code=FND-01", headers=CSRF_HEADERS)
    assert lib_res.status_code == 200
    lib_json = lib_res.json()
    lib_data = lib_json["data"] if "data" in lib_json else lib_json
    assert isinstance(lib_data, list)

    bank_res = await client.get("/api/v1/curriculum/bank/search?type=code_problem", headers=CSRF_HEADERS)
    assert bank_res.status_code == 200
    bank_json = bank_res.json()
    bank_data = bank_json["data"] if "data" in bank_json else bank_json
    assert len(bank_data) > 0

    # 6. Verify audit logs were written
    async with SessionLocal() as db:
        audits = (
            await db.scalars(
                select(AuditLog).where(AuditLog.target_type == "curriculum_module")
            )
        ).all()
        actions = {a.action for a in audits}
        assert "CURRICULUM_ITEM_CREATE" in actions
        assert "CURRICULUM_ITEM_UPDATE" in actions
        assert "CURRICULUM_REORDER" in actions
        assert "CURRICULUM_PUBLISH" in actions
        assert "CURRICULUM_ROLLBACK" in actions
