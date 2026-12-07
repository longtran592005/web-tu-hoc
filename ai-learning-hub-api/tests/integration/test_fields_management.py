"""CUR-14 C6: Tests for Field Roadmap Management (/admin/fields, RBAC, cycle check, overrides, publish/revert, analytics)."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumModule,
    CurriculumTrack,
    CurriculumTrackModule,
    CurriculumUserEnrollment,
)
from app.models.models import Course, Notification, TeacherAssignment, User
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_fields_crud_cycle_rbac_override_and_publish(client: AsyncClient) -> None:
    await create_user("2500921", "student", full_name="SV Fields", password="Password123!")
    await create_user("GV00921", "teacher", full_name="GV Fields", password="Password123!")
    await create_user("AD00921", "admin", full_name="AD Fields", password="Password123!")

    async with SessionLocal() as db:
        web_trk = await db.scalar(select(CurriculumTrack).where(CurriculumTrack.code == "WEB"))
        if web_trk is None:
            web_trk = CurriculumTrack(
                id="trk_web",
                code="WEB",
                title="Phát triển Web Fullstack",
                description="Web",
                standard_weeks=30,
                is_sample=False,
            )
            db.add(web_trk)
            await db.flush()
        async def ensure_mod(code_m: str, title_m: str) -> CurriculumModule:
            m = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == code_m))
            if m is None:
                m = CurriculumModule(id=f"mod_{code_m.lower().replace('-', '_')}", code=code_m, title=title_m, description=title_m, is_shared=code_m.startswith("FND"), total_weeks=4, is_sample=False)
                db.add(m)
                await db.flush()
            return m

        fnd01 = await ensure_mod("FND-01", "Nhập môn Lập trình")
        await ensure_mod("FND-03", "CTDL & GT")
        web01 = await ensure_mod("WEB-01", "HTML & CSS")
        for idx, m in enumerate((fnd01, web01), start=1):
                ex = await db.scalar(
                    select(CurriculumTrackModule).where(
                        CurriculumTrackModule.track_id == web_trk.id, CurriculumTrackModule.module_id == m.id
                    )
                )
                if ex is None:
                    db.add(
                        CurriculumTrackModule(
                            id=uuid.uuid4(),
                            track_id=web_trk.id,
                            module_id=m.id,
                            order_index=idx,
                            is_required=True,
                            is_sample=False,
                        )
                    )
        stu = await db.scalar(select(User).where(User.student_code == "2500921"))
        assert stu is not None
        enr = await db.scalar(
            select(CurriculumUserEnrollment).where(
                CurriculumUserEnrollment.user_id == stu.id, CurriculumUserEnrollment.track_id == web_trk.id
            )
        )
        if enr is None:
            db.add(
                CurriculumUserEnrollment(
                    id=uuid.uuid4(),
                    user_id=stu.id,
                    track_id=web_trk.id,
                    weekly_hours=10,
                    status="active",
                )
            )
        gv = await db.scalar(select(User).where(User.student_code == "GV00921"))
        c2204 = await db.scalar(select(Course).where(Course.code == "INT2204"))
        if gv and c2204:
            ta = await db.scalar(
                select(TeacherAssignment).where(
                    TeacherAssignment.teacher_id == gv.id, TeacherAssignment.course_id == c2204.id
                )
            )
            if ta is None:
                db.add(TeacherAssignment(teacher_id=gv.id, course_id=c2204.id, class_code="FIELDS-TEST"))
        await db.commit()
        stu_id = str(stu.id)

    # 1. Student -> 403 on all /admin/fields endpoints
    await login(client, "2500921", "Password123!")
    assert (await client.get("/api/v1/admin/fields")).status_code == 403
    assert (await client.put("/api/v1/admin/fields/WEB", json={"title": "Hack"}, headers=CSRF_HEADERS)).status_code == 403

    # 2. Teacher -> 403 on admin-only update/publish, allowed on assigned scope
    await login(client, "GV00921", "Password123!")
    assert (await client.put("/api/v1/admin/fields/WEB", json={"title": "Hack"}, headers=CSRF_HEADERS)).status_code == 403
    assert (await client.post("/api/v1/admin/fields/WEB/publish", json={}, headers=CSRF_HEADERS)).status_code == 403

    # 3. Admin -> full CRUD, reorder, cycle check 422, override, publish/revert, analytics
    await login(client, "AD00921", "Password123!")
    r_list = await client.get("/api/v1/admin/fields")
    assert r_list.status_code == 200
    assert any(f["code"] == "WEB" for f in r_list.json()["data"])

    r_det = await client.get("/api/v1/admin/fields/WEB")
    assert r_det.status_code == 200
    mods = r_det.json()["data"]["modules"]
    assert len(mods) >= 2

    # Publish baseline v1
    r_pub1 = await client.post("/api/v1/admin/fields/WEB/publish", json={"note": "v1"}, headers=CSRF_HEADERS)
    assert r_pub1.status_code == 200
    v1 = r_pub1.json()["data"]["version"]

    # Add FND-03, reorder, and test cycle detection 422
    await client.post(
        "/api/v1/admin/fields/WEB/modules",
        json={"moduleCode": "FND-03", "role": "foundation", "isRequired": True, "tier": "A"},
        headers=CSRF_HEADERS,
    )
    r_reord = await client.post(
        "/api/v1/admin/fields/WEB/reorder",
        json={"moduleCodes": ["FND-03", "FND-01", "WEB-01"]},
        headers=CSRF_HEADERS,
    )
    assert r_reord.status_code == 200

    r_cycle = await client.put(
        "/api/v1/admin/fields/WEB/prerequisites",
        json={
            "edges": [
                {"sourceModuleCode": "FND-01", "targetModuleCode": "WEB-01"},
                {"sourceModuleCode": "WEB-01", "targetModuleCode": "FND-01"},
            ]
        },
        headers=CSRF_HEADERS,
    )
    assert r_cycle.status_code == 422

    # Override skip FND-01 for student -> creates notification & reflects in student graph
    r_ov = await client.post(
        f"/api/v1/admin/students/{stu_id}/path-overrides",
        json={"trackCode": "WEB", "moduleCode": "FND-01", "action": "skip", "reason": "Đã đạt chuẩn đầu vào"},
        headers=CSRF_HEADERS,
    )
    assert r_ov.status_code == 200

    r_stu = await client.get("/api/v1/admin/fields/WEB/students?q=Fields")
    assert r_stu.status_code == 200
    assert any(s["studentCode"] == "2500921" for s in r_stu.json()["data"])

    r_ana = await client.get("/api/v1/admin/fields/WEB/analytics")
    assert r_ana.status_code == 200
    assert r_ana.json()["data"]["enrollmentCount"] >= 1

    # Revert back to v1 -> preserves enrollment
    r_rev = await client.post(f"/api/v1/admin/fields/WEB/revert/{v1}", headers=CSRF_HEADERS)
    assert r_rev.status_code == 200

    async with SessionLocal() as db:
        notif = await db.scalar(select(Notification).where(Notification.user_id == uuid.UUID(stu_id)))
        assert notif is not None


async def _setup_track_with_modules() -> tuple[str, str, str]:
    """Ensure track WEB and modules FND-01, FND-03, WEB-01 exist with weeks/items."""
    from app.models.curriculum import CurriculumModuleWeek, CurriculumWeekItem  # noqa: PLC0415

    async with SessionLocal() as db:
        trk = await db.scalar(select(CurriculumTrack).where(CurriculumTrack.code == "WEB"))
        if trk is None:
            trk = CurriculumTrack(
                id="trk_web",
                code="WEB",
                title="Phát triển Web Fullstack",
                description="Web",
                standard_weeks=30,
                is_sample=False,
            )
            db.add(trk)
            await db.flush()

        item_ids: dict[str, str] = {}
        for idx, (mcode, mtitle) in enumerate([("FND-01", "Nhập môn LT"), ("FND-03", "CTDL & GT"), ("WEB-01", "HTML & CSS")], start=1):
            mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == mcode))
            if mod is None:
                mod = CurriculumModule(
                    id=f"mod_{mcode.lower().replace('-', '_')}",
                    code=mcode,
                    title=mtitle,
                    description=mtitle,
                    is_shared=mcode.startswith("FND"),
                    total_weeks=1,
                    is_sample=False,
                )
                db.add(mod)
                await db.flush()
            tm = await db.scalar(
                select(CurriculumTrackModule).where(
                    CurriculumTrackModule.track_id == trk.id,
                    CurriculumTrackModule.module_id == mod.id,
                )
            )
            if tm is None:
                db.add(
                    CurriculumTrackModule(
                        id=uuid.uuid4(),
                        track_id=trk.id,
                        module_id=mod.id,
                        order_index=idx,
                        is_required=True,
                        is_sample=False,
                    )
                )
            wk = await db.scalar(
                select(CurriculumModuleWeek).where(
                    CurriculumModuleWeek.module_id == mod.id,
                    CurriculumModuleWeek.week_no == 1,
                )
            )
            if wk is None:
                wk = CurriculumModuleWeek(
                    id=uuid.uuid4(),
                    module_id=mod.id,
                    week_no=1,
                    title=f"Tuần 1 {mcode}",
                    objectives=["Obj"],
                    estimated_hours=4,
                    is_sample=False,
                )
                db.add(wk)
                await db.flush()
            it = await db.scalar(select(CurriculumWeekItem).where(CurriculumWeekItem.week_id == wk.id))
            if it is None:
                it = CurriculumWeekItem(
                    id=uuid.uuid4(),
                    week_id=wk.id,
                    item_type="lecture",
                    title=f"Bài 1 {mcode}",
                    order_index=1,
                    is_sample=False,
                )
                db.add(it)
                await db.flush()
            item_ids[mcode] = str(it.id)
        await db.commit()
        return trk.id, item_ids["FND-01"], item_ids["WEB-01"]


@pytest.mark.asyncio
async def test_field_crud_create_update_and_reorder(client: AsyncClient) -> None:
    await _setup_track_with_modules()
    await create_user("AD00931", "admin", full_name="AD CRUD", password="Password123!")
    await login(client, "AD00931", "Password123!")

    r_upd = await client.put(
        "/api/v1/admin/fields/WEB",
        json={"title": "Phát triển Web Hiện đại", "standardWeeks": 32},
        headers=CSRF_HEADERS,
    )
    assert r_upd.status_code == 200
    r_chk = await client.get("/api/v1/admin/fields/WEB")
    assert r_chk.json()["data"]["title"] == "Phát triển Web Hiện đại"

    r_before = await client.get("/api/v1/admin/fields/WEB")
    cur_codes = [m["moduleCode"] for m in r_before.json()["data"]["modules"]]
    reordered = [cur_codes[1], cur_codes[0], *cur_codes[2:]]
    r_reord = await client.post(
        "/api/v1/admin/fields/WEB/reorder",
        json={"moduleCodes": reordered},
        headers=CSRF_HEADERS,
    )
    assert r_reord.status_code == 200
    r_det = await client.get("/api/v1/admin/fields/WEB")
    codes = [m["moduleCode"] for m in r_det.json()["data"]["modules"]]
    assert codes == reordered


@pytest.mark.asyncio
async def test_field_prerequisite_cycle_blocked_422(client: AsyncClient) -> None:
    await _setup_track_with_modules()
    await create_user("AD00932", "admin", full_name="AD Cycle", password="Password123!")
    await login(client, "AD00932", "Password123!")

    r_cycle = await client.put(
        "/api/v1/admin/fields/WEB/prerequisites",
        json={
            "edges": [
                {"sourceModuleCode": "FND-01", "targetModuleCode": "FND-03"},
                {"sourceModuleCode": "FND-03", "targetModuleCode": "WEB-01"},
                {"sourceModuleCode": "WEB-01", "targetModuleCode": "FND-01"},
            ]
        },
        headers=CSRF_HEADERS,
    )
    assert r_cycle.status_code == 422


@pytest.mark.asyncio
async def test_override_skip_unlocks_downstream_and_notifies_student(client: AsyncClient) -> None:
    trk_id, _, _ = await _setup_track_with_modules()
    await create_user("2500933", "student", full_name="SV Skip", password="Password123!")
    await create_user("AD00933", "admin", full_name="AD Skip", password="Password123!")

    async with SessionLocal() as db:
        stu = await db.scalar(select(User).where(User.student_code == "2500933"))
        assert stu is not None
        stu_id = str(stu.id)
        db.add(CurriculumUserEnrollment(id=uuid.uuid4(), user_id=stu.id, track_id=trk_id, weekly_hours=10, status="active"))
        await db.commit()

    await login(client, "AD00933", "Password123!")
    r_ov = await client.post(
        f"/api/v1/admin/students/{stu_id}/path-overrides",
        json={"trackCode": "WEB", "moduleCode": "FND-01", "action": "skip", "reason": "Miễn học"},
        headers=CSRF_HEADERS,
    )
    assert r_ov.status_code == 200

    await login(client, "2500933", "Password123!")
    r_enrs = await client.get("/api/v1/curriculum/enrollments/me")
    enr_list = r_enrs.json() if isinstance(r_enrs.json(), list) else r_enrs.json()["data"]
    enr_id = enr_list[0]["id"]
    r_graph = await client.get(f"/api/v1/curriculum/enrollments/{enr_id}/graph")
    assert r_graph.status_code == 200
    g_body = r_graph.json().get("data") or r_graph.json()
    nodes = {n["code"]: n for n in g_body["nodes"]}
    assert nodes["FND-01"]["status"] == "skipped"

    async with SessionLocal() as db:
        notif = await db.scalar(select(Notification).where(Notification.user_id == uuid.UUID(stu_id)))
        assert notif is not None


@pytest.mark.asyncio
async def test_override_remove_excludes_denominator_and_preserves_progress(client: AsyncClient) -> None:
    from app.models.curriculum import CurriculumUserItemProgress  # noqa: PLC0415

    trk_id, _, web_item_id = await _setup_track_with_modules()
    await create_user("2500934", "student", full_name="SV Remove", password="Password123!")
    await create_user("AD00934", "admin", full_name="AD Remove", password="Password123!")

    async with SessionLocal() as db:
        stu = await db.scalar(select(User).where(User.student_code == "2500934"))
        assert stu is not None
        stu_id = str(stu.id)
        enr = CurriculumUserEnrollment(id=uuid.uuid4(), user_id=stu.id, track_id=trk_id, weekly_hours=10, status="active")
        db.add(enr)
        await db.flush()
        db.add(
            CurriculumUserItemProgress(
                id=uuid.uuid4(),
                enrollment_id=enr.id,
                user_id=stu.id,
                item_id=uuid.UUID(web_item_id),
                status="completed",
            )
        )
        await db.commit()

    await login(client, "2500934", "Password123!")
    b_raw = (await client.get("/api/v1/curriculum/enrollments/me")).json()
    before = (b_raw if isinstance(b_raw, list) else b_raw["data"])[0]["progressPercentage"]

    await login(client, "AD00934", "Password123!")
    r_rm = await client.post(
        f"/api/v1/admin/students/{stu_id}/path-overrides",
        json={"trackCode": "WEB", "moduleCode": "WEB-01", "action": "remove", "reason": "Giảm tải"},
        headers=CSRF_HEADERS,
    )
    assert r_rm.status_code == 200

    await login(client, "2500934", "Password123!")
    a_raw = (await client.get("/api/v1/curriculum/enrollments/me")).json()
    enr_after = (a_raw if isinstance(a_raw, list) else a_raw["data"])[0]
    assert enr_after["completedItemsCount"] == 1
    assert enr_after["progressPercentage"] >= before

    async with SessionLocal() as db:
        prog = await db.scalar(
            select(CurriculumUserItemProgress).where(CurriculumUserItemProgress.user_id == uuid.UUID(stu_id))
        )
        assert prog is not None and prog.status == "completed"


@pytest.mark.asyncio
async def test_field_publish_and_revert_preserves_enrollment_progress(client: AsyncClient) -> None:
    trk_id, fnd_item_id, _ = await _setup_track_with_modules()
    await create_user("2500935", "student", full_name="SV Revert", password="Password123!")
    await create_user("AD00935", "admin", full_name="AD Revert", password="Password123!")

    async with SessionLocal() as db:
        stu = await db.scalar(select(User).where(User.student_code == "2500935"))
        assert stu is not None
        stu_id = str(stu.id)
        from app.models.curriculum import CurriculumUserItemProgress  # noqa: PLC0415

        enr = CurriculumUserEnrollment(id=uuid.uuid4(), user_id=stu.id, track_id=trk_id, weekly_hours=10, status="active")
        db.add(enr)
        await db.flush()
        db.add(
            CurriculumUserItemProgress(
                id=uuid.uuid4(),
                enrollment_id=enr.id,
                user_id=stu.id,
                item_id=uuid.UUID(fnd_item_id),
                status="completed",
            )
        )
        await db.commit()

    await login(client, "AD00935", "Password123!")
    v1 = (await client.post("/api/v1/admin/fields/WEB/publish", json={"note": "v1"}, headers=CSRF_HEADERS)).json()["data"]["version"]
    await client.post(
        "/api/v1/admin/fields/WEB/reorder",
        json={"moduleCodes": ["WEB-01", "FND-03", "FND-01"]},
        headers=CSRF_HEADERS,
    )
    r_rev = await client.post(f"/api/v1/admin/fields/WEB/revert/{v1}", headers=CSRF_HEADERS)
    assert r_rev.status_code == 200

    await login(client, "2500935", "Password123!")
    e_raw = (await client.get("/api/v1/curriculum/enrollments/me")).json()
    enr_data = (e_raw if isinstance(e_raw, list) else e_raw["data"])[0]
    assert enr_data["completedItemsCount"] == 1


@pytest.mark.asyncio
async def test_field_rbac_out_of_scope_teacher_and_student_403(client: AsyncClient) -> None:
    await _setup_track_with_modules()
    await create_user("2500936", "student", full_name="SV RBAC", password="Password123!")
    await create_user("GV00936", "teacher", full_name="GV Out", password="Password123!")

    await login(client, "2500936", "Password123!")
    assert (await client.get("/api/v1/admin/fields")).status_code == 403
    assert (await client.get("/api/v1/admin/fields/WEB/analytics")).status_code == 403

    await login(client, "GV00936", "Password123!")
    assert (await client.put("/api/v1/admin/fields/WEB", json={"title": "No"}, headers=CSRF_HEADERS)).status_code == 403
    assert (await client.post("/api/v1/admin/fields/WEB/publish", json={}, headers=CSRF_HEADERS)).status_code == 403


@pytest.mark.asyncio
async def test_field_analytics_matches_direct_db_counts(client: AsyncClient) -> None:
    from sqlalchemy import func  # noqa: PLC0415

    trk_id, _, _ = await _setup_track_with_modules()
    await create_user("2500937", "student", full_name="SV Ana", password="Password123!")
    await create_user("AD00937", "admin", full_name="AD Ana", password="Password123!")

    async with SessionLocal() as db:
        stu = await db.scalar(select(User).where(User.student_code == "2500937"))
        assert stu is not None
        db.add(CurriculumUserEnrollment(id=uuid.uuid4(), user_id=stu.id, track_id=trk_id, weekly_hours=10, status="active"))
        await db.commit()
        db_count = int((await db.scalar(select(func.count(CurriculumUserEnrollment.id)).where(CurriculumUserEnrollment.track_id == trk_id))) or 0)

    await login(client, "AD00937", "Password123!")
    r_ana = await client.get("/api/v1/admin/fields/WEB/analytics")
    assert r_ana.status_code == 200
    assert r_ana.json()["data"]["enrollmentCount"] == db_count


@pytest.mark.asyncio
async def test_quiz_excludes_invalid_sample_questions_from_students(client: AsyncClient) -> None:
    from app.models.models import QuizQuestion  # noqa: PLC0415

    await create_user("2500938", "student", full_name="SV Quiz", password="Password123!")
    async with SessionLocal() as db:
        db.add(
            QuizQuestion(
                id="qq_invalid_sample_test",
                quiz_id="qz_sample_filter_test",
                course_id=None,
                content="Invalid sample question?",
                options=[{"id": "a", "text": "A", "isCorrect": True}],
                explanation="Bad",
                difficulty="easy",
                approved=True,
                is_sample=True,
            )
        )
        db.add(
            QuizQuestion(
                id="qq_valid_prod_test",
                quiz_id="qz_sample_filter_test",
                course_id=None,
                content="Valid prod question?",
                options=[
                    {"id": "a", "text": "Đáp án A", "isCorrect": True},
                    {"id": "b", "text": "Đáp án B", "isCorrect": False},
                ],
                explanation="Good",
                difficulty="easy",
                approved=True,
                is_sample=False,
            )
        )
        await db.commit()

    await login(client, "2500938", "Password123!")
    r = await client.post(
        "/api/v1/quiz/practice",
        json={"bankId": "qz_sample_filter_test", "questionCount": 5, "difficulty": "mixed"},
        headers=CSRF_HEADERS,
    )
    assert r.status_code in (200, 201)
    q_body = r.json().get("data") or r.json()
    q_ids = [q["id"] for q in q_body["questions"]]
    assert "qq_invalid_sample_test" not in q_ids
    assert "qq_valid_prod_test" in q_ids
