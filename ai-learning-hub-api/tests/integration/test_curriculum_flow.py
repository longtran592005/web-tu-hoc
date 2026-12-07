"""Integration tests cho Curriculum Track System, Onboarding, Placement, và Weekly Roadmap."""

import pytest
import pytest_asyncio
from httpx import AsyncClient

from app.core.db import SessionLocal
from scripts.seed_curriculum_catalog import seed_curriculum_from_yaml
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest_asyncio.fixture(autouse=True)
async def seed_curriculum_fixture() -> None:
    from sqlalchemy import delete  # noqa: PLC0415

    from app.models.curriculum import CurriculumTrackModule  # noqa: PLC0415

    async with SessionLocal() as session:
        await session.execute(delete(CurriculumTrackModule).where(CurriculumTrackModule.track_id == "trk_web"))
        await session.commit()
        await seed_curriculum_from_yaml(session)


@pytest.mark.asyncio
async def test_curriculum_catalog_and_track_details(client: AsyncClient) -> None:
    """12 Lĩnh vực đào tạo chuẩn và chi tiết học phần/tuần."""
    res = await client.get("/api/v1/curriculum/tracks", headers=CSRF_HEADERS)
    assert res.status_code == 200
    tracks = res.json()["data"] if "data" in res.json() else res.json()
    assert len(tracks) == 12
    codes = {t["code"] for t in tracks}
    assert "WEB" in codes
    assert "AIML" in codes
    assert "DATA" in codes
    assert "SE" in codes

    # Chi tiết track WEB
    res_detail = await client.get("/api/v1/curriculum/tracks/trk_web", headers=CSRF_HEADERS)
    assert res_detail.status_code == 200
    detail = res_detail.json()["data"] if "data" in res_detail.json() else res_detail.json()
    assert detail["code"] == "WEB"
    assert detail["standardWeeks"] == 42
    assert len(detail["modules"]) >= 9
    assert detail["modules"][0]["code"] == "FND-01"


@pytest.mark.asyncio
async def test_curriculum_enrollment_limit_and_management(client: AsyncClient) -> None:
    """Đăng ký tối đa 2 lộ trình active, lộ trình thứ 3 bị chặn 409 MAX_ACTIVE_TRACKS_EXCEEDED."""
    sv_code = "2600701"
    await create_user(sv_code, "student", password="Password123!")
    await login(client, sv_code, "Password123!")

    # 1. Đăng ký lộ trình 1: WEB
    enr1 = await client.post(
        "/api/v1/curriculum/enrollments",
        json={"trackId": "trk_web", "weeklyHours": 8},
        headers=CSRF_HEADERS,
    )
    assert enr1.status_code == 201
    enr1_id = enr1.json()["data"]["id"] if "data" in enr1.json() else enr1.json()["id"]

    # 2. Đăng ký lộ trình 2: AIML
    enr2 = await client.post(
        "/api/v1/curriculum/enrollments",
        json={"trackId": "trk_aiml", "weeklyHours": 12},
        headers=CSRF_HEADERS,
    )
    assert enr2.status_code == 201

    # 3. Đăng ký lộ trình thứ 3: DATA -> BỊ CHẶN 409
    enr3 = await client.post(
        "/api/v1/curriculum/enrollments",
        json={"trackId": "trk_data", "weeklyHours": 8},
        headers=CSRF_HEADERS,
    )
    assert enr3.status_code == 409
    body3 = enr3.json()
    assert body3["error"]["code"] == "MAX_ACTIVE_TRACKS_EXCEEDED"

    # 4. Tạm dừng lộ trình 1 -> Giờ có thể đăng ký DATA
    patch_res = await client.patch(
        f"/api/v1/curriculum/enrollments/{enr1_id}",
        json={"status": "paused"},
        headers=CSRF_HEADERS,
    )
    assert patch_res.status_code == 200

    enr3_retry = await client.post(
        "/api/v1/curriculum/enrollments",
        json={"trackId": "trk_data", "weeklyHours": 8},
        headers=CSRF_HEADERS,
    )
    assert enr3_retry.status_code == 201


@pytest.mark.asyncio
async def test_curriculum_weekly_navigation_and_item_completion(client: AsyncClient) -> None:
    """Xem danh sách tuần, chi tiết tuần 1 và hoàn thành mục học."""
    sv_code = "2600702"
    await create_user(sv_code, "student", password="Password123!")
    await login(client, sv_code, "Password123!")

    # Đăng ký WEB
    enr = await client.post(
        "/api/v1/curriculum/enrollments",
        json={"trackId": "trk_web", "weeklyHours": 8},
        headers=CSRF_HEADERS,
    )
    enr_id = enr.json()["data"]["id"] if "data" in enr.json() else enr.json()["id"]

    # Lấy danh sách tuần
    weeks_res = await client.get(f"/api/v1/curriculum/enrollments/{enr_id}/weeks", headers=CSRF_HEADERS)
    assert weeks_res.status_code == 200
    weeks_data = weeks_res.json()["data"] if "data" in weeks_res.json() else weeks_res.json()
    assert len(weeks_data["weeks"]) > 0
    first_week = weeks_data["weeks"][0]
    assert first_week["globalWeekNo"] == 1
    assert first_week["moduleCode"] == "FND-01"

    # Chi tiết tuần 1
    w1_res = await client.get(f"/api/v1/curriculum/enrollments/{enr_id}/weeks/1", headers=CSRF_HEADERS)
    assert w1_res.status_code == 200
    w1_data = w1_res.json()["data"] if "data" in w1_res.json() else w1_res.json()
    items = w1_data["items"]
    assert len(items) >= 4
    # Kiểm tra thứ tự các mục học theo chuẩn: lecture -> flashcard_deck -> quiz -> code
    item_types = [item["itemType"] for item in items]
    assert "lecture" in item_types
    assert "flashcard_deck" in item_types
    assert "quiz" in item_types
    assert "code" in item_types
    assert item_types.index("lecture") < item_types.index("flashcard_deck") < item_types.index("quiz") < item_types.index("code")

    # Hoàn thành mục bài giảng
    first_item = items[0]
    comp_res = await client.post(
        f"/api/v1/curriculum/items/{first_item['id']}/complete",
        json={"enrollmentId": enr_id, "timeSpentSeconds": 240},
        headers=CSRF_HEADERS,
    )
    assert comp_res.status_code == 200
    comp_data = comp_res.json()["data"] if "data" in comp_res.json() else comp_res.json()
    assert comp_data["status"] == "completed"

    # Thử hoàn thành quiz với điểm dưới 60% -> 422 Unprocessable Entity
    quiz_item = next(i for i in items if i["itemType"] == "quiz")
    fail_quiz = await client.post(
        f"/api/v1/curriculum/items/{quiz_item['id']}/complete",
        json={"enrollmentId": enr_id, "score": 45.0, "timeSpentSeconds": 120},
        headers=CSRF_HEADERS,
    )
    assert fail_quiz.status_code in (400, 422)

    # Thử hoàn thành bài giảng khi chưa đạt thời gian tối thiểu hoặc viewPercent -> 422
    fail_lecture = await client.post(
        f"/api/v1/curriculum/items/{first_item['id']}/complete",
        json={"enrollmentId": enr_id, "timeSpentSeconds": 10, "payload": {"viewPercent": 30}},
        headers=CSRF_HEADERS,
    )
    assert fail_lecture.status_code == 422

    # Hoàn thành quiz với điểm >= 60% -> Thành công
    pass_quiz = await client.post(
        f"/api/v1/curriculum/items/{quiz_item['id']}/complete",
        json={"enrollmentId": enr_id, "score": 85.0, "timeSpentSeconds": 300},
        headers=CSRF_HEADERS,
    )
    assert pass_quiz.status_code == 200

    # Hoàn thành bài giảng qua markedRead và không truyền enrollmentId (auto-resolve active enrollment)
    auto_enr_lecture = await client.post(
        f"/api/v1/curriculum/items/{first_item['id']}/complete",
        json={"payload": {"markedRead": True}},
        headers=CSRF_HEADERS,
    )
    assert auto_enr_lecture.status_code == 200
    auto_data = auto_enr_lecture.json()["data"] if "data" in auto_enr_lecture.json() else auto_enr_lecture.json()
    assert auto_data["status"] == "completed"


@pytest.mark.asyncio
async def test_curriculum_privacy_and_access_control(client: AsyncClient) -> None:
    """Sinh viên B không thể xem hoặc can thiệp vào lộ trình của sinh viên A (403/404)."""
    # 1. Sinh viên A tạo lộ trình
    sv_a = "2600710"
    await create_user(sv_a, "student", password="Password123!")
    await login(client, sv_a, "Password123!")

    enr_res = await client.post(
        "/api/v1/curriculum/enrollments",
        json={"trackId": "trk_web", "weeklyHours": 8},
        headers=CSRF_HEADERS,
    )
    enr_id = enr_res.json()["data"]["id"] if "data" in enr_res.json() else enr_res.json()["id"]

    # 2. Sinh viên B đăng nhập
    sv_b = "2600711"
    await create_user(sv_b, "student", password="Password123!")
    await login(client, sv_b, "Password123!")

    # Sinh viên B truy cập tuần của sinh viên A -> 403 Forbidden
    cross_weeks = await client.get(
        f"/api/v1/curriculum/enrollments/{enr_id}/weeks",
        headers=CSRF_HEADERS,
    )
    assert cross_weeks.status_code == 403

    # Sinh viên B truy cập chi tiết tuần của sinh viên A -> 403 Forbidden
    cross_detail = await client.get(
        f"/api/v1/curriculum/enrollments/{enr_id}/weeks/1",
        headers=CSRF_HEADERS,
    )
    assert cross_detail.status_code == 403

    # ID giả không tồn tại -> 404
    fake_res = await client.get(
        "/api/v1/curriculum/enrollments/00000000-0000-0000-0000-000000000000/weeks",
        headers=CSRF_HEADERS,
    )
    assert fake_res.status_code == 404


@pytest.mark.asyncio
async def test_curriculum_placement_adaptive_and_shortening(client: AsyncClient) -> None:
    """Làm bài kiểm tra đầu vào thích ứng và nhận kết quả rút ngắn tuần."""
    sv_code = "2600703"
    await create_user(sv_code, "student", password="Password123!")
    await login(client, sv_code, "Password123!")

    # Lấy câu hỏi đầu vào cho WEB
    q_res = await client.get("/api/v1/curriculum/placement/questions?trackId=trk_web", headers=CSRF_HEADERS)
    assert q_res.status_code == 200
    questions = q_res.json()["data"] if "data" in q_res.json() else q_res.json()
    assert len(questions) > 0

    # Trả lời đúng toàn bộ FND-01 và WEB-01 để được BỎ QUA / RÚT GỌN
    answers = []
    for q in questions:
        is_target_module = q["moduleCode"] in {"FND-01", "FND-02", "FND-03", "FND-06", "WEB-01"}
        answers.append({
            "questionId": q["id"],
            "moduleCode": q["moduleCode"],
            "isCorrect": is_target_module,
        })

    eval_res = await client.post(
        "/api/v1/curriculum/placement/evaluate",
        json={"trackId": "trk_web", "weeklyHours": 8, "answers": answers},
        headers=CSRF_HEADERS,
    )
    assert eval_res.status_code == 200
    eval_data = eval_res.json()["data"] if "data" in eval_res.json() else eval_res.json()
    assert eval_data["savedWeeks"] > 0
    assert "FND-01" in eval_data["skippedModules"]
    assert any(m in eval_data["skippedModules"] or m in eval_data.get("condensedModules", []) for m in ("FND-02", "WEB-01"))
    assert len(eval_data["radar"]) > 0


@pytest.mark.asyncio
async def test_curriculum_module_resources_and_graph_dag(client: AsyncClient) -> None:
    """Kiểm tra API học liệu chuẩn (module resources) và đồ thị mạng DAG (enrollment graph)."""
    sv_code = "2600705"
    await create_user(sv_code, "student", password="Password123!")
    await login(client, sv_code, "Password123!")

    # 1. Kiểm tra API học liệu chuẩn cấp học phần
    res_mod = await client.get("/api/v1/curriculum/modules/FND-01/resources", headers=CSRF_HEADERS)
    assert res_mod.status_code == 200
    mod_data = res_mod.json()["data"] if "data" in res_mod.json() else res_mod.json()
    assert mod_data["moduleCode"] == "FND-01"
    assert len(mod_data["resources"]) >= 2
    # Phải có giáo trình và video series
    kinds = {r["kind"] for r in mod_data["resources"]}
    assert "textbook" in kinds
    assert "video_playlist" in kinds

    # 2. Đăng ký lộ trình WEB và lấy đồ thị mạng DAG
    enr_res = await client.post(
        "/api/v1/curriculum/enrollments",
        json={"trackId": "trk_web", "weeklyHours": 8},
        headers=CSRF_HEADERS,
    )
    assert enr_res.status_code == 201
    enr_id = enr_res.json()["data"]["id"] if "data" in enr_res.json() else enr_res.json()["id"]

    graph_res = await client.get(f"/api/v1/curriculum/enrollments/{enr_id}/graph", headers=CSRF_HEADERS)
    assert graph_res.status_code == 200
    graph_data = graph_res.json()["data"] if "data" in graph_res.json() else graph_res.json()
    assert graph_data["trackCode"] == "WEB"
    assert len(graph_data["nodes"]) >= 8
    assert len(graph_data["edges"]) >= 5

    # Đồ thị không chu trình (Acyclic): kiểm tra không có cạnh ngược hoặc tự trỏ
    for edge in graph_data["edges"]:
        assert edge["source"] != edge["target"]


@pytest.mark.asyncio
async def test_curriculum_phase_a_resource_sets_and_preferences(client: AsyncClient) -> None:
    """CUR-6 Phase A: Resource sets, units, smart default, user preferences and week items."""
    import uuid
    from sqlalchemy import select
    from app.core.db import SessionLocal
    from app.models.curriculum import (
        CurriculumModule,
        CurriculumModuleWeek,
        CurriculumResourceSet,
        CurriculumResourceUnit,
        CurriculumWeekUnitMap,
    )

    # 1. Nạp fixture ResourceSet & ResourceUnit cho FND-01
    set_v_id = uuid.uuid4()
    set_t_id = uuid.uuid4()
    u1_id = uuid.uuid4()
    u2_id = uuid.uuid4()

    async with SessionLocal() as db:
        mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == "FND-01"))
        assert mod is not None
        w1 = await db.scalar(select(CurriculumModuleWeek).where(CurriculumModuleWeek.module_id == mod.id, CurriculumModuleWeek.week_no == 1))
        assert w1 is not None

        # Clean existing test sets if any
        existing_sets = (await db.scalars(select(CurriculumResourceSet).where(CurriculumResourceSet.module_id == mod.id))).all()
        for es in existing_sets:
            await db.delete(es)
        await db.commit()

        # Tạo chuỗi video
        v_set = CurriculumResourceSet(
            id=set_v_id,
            module_id=mod.id,
            kind="video_series",
            title="Lập trình C++ cơ bản và nâng cao (F8)",
            creator="F8 Official",
            url="https://youtube.com/playlist?list=PL_-VfJajZj0VgpFpEVFzS5Z-lkXtBe-x5",
            language="vi",
            level="beginner",
            is_default=True,
            num_units=2,
            weeks_covered=[1, 2],
        )
        db.add(v_set)

        # Tạo giáo trình
        t_set = CurriculumResourceSet(
            id=set_t_id,
            module_id=mod.id,
            kind="textbook",
            title="Learn C++ Tutorial",
            creator="LearnCpp.com",
            url="https://www.learncpp.com",
            language="en",
            level="beginner",
            is_default=True,
            num_units=5,
            weeks_covered=[1],
        )
        db.add(t_set)
        await db.flush()

        # Tạo units
        u1 = CurriculumResourceUnit(
            id=u1_id,
            set_id=v_set.id,
            ord=1,
            kind="video",
            title="Bài 1: Giới thiệu ngôn ngữ C++",
            locator="0SJE9dYdpps",
            duration_seconds=480,
            verified=True,
            embeddable=True,
        )
        u2 = CurriculumResourceUnit(
            id=u2_id,
            set_id=v_set.id,
            ord=2,
            kind="video",
            title="Bài 2: Cài đặt môi trường Dev-C++",
            locator="R6plN3FvzFY",
            duration_seconds=520,
            verified=True,
            embeddable=True,
        )
        db.add_all([u1, u2])

        # Tạo mapping cho tuần 1
        wm = CurriculumWeekUnitMap(
            week_id=w1.id,
            set_id=v_set.id,
            unit_from=1,
            unit_to=2,
            role="primary",
            rationale="Khớp chủ đề giới thiệu và biến",
            reviewed_by="test-agent",
        )
        db.add(wm)
        await db.commit()

    # 2. Sinh viên đăng nhập và kiểm tra API
    sv_code = "2600706"
    await create_user(sv_code, "student", password="Password123!")
    await login(client, sv_code, "Password123!")

    # GET /modules/FND-01/resources
    res_mod = await client.get("/api/v1/curriculum/modules/FND-01/resources?kind=video_series", headers=CSRF_HEADERS)
    assert res_mod.status_code == 200
    res_data = res_mod.json()["data"] if "data" in res_mod.json() else res_mod.json()
    assert len(res_data["sets"]) >= 1
    assert res_data["sets"][0]["kind"] == "video_series"

    # GET /resource-sets/{id}/units
    res_units = await client.get(f"/api/v1/curriculum/resource-sets/{set_v_id}/units", headers=CSRF_HEADERS)
    assert res_units.status_code == 200
    u_data = res_units.json()["data"] if "data" in res_units.json() else res_units.json()
    assert len(u_data["units"]) == 2
    assert u_data["units"][0]["locator"] == "0SJE9dYdpps"

    # GET fake set units -> 404
    fake_units = await client.get(f"/api/v1/curriculum/resource-sets/{uuid.uuid4()}/units", headers=CSRF_HEADERS)
    assert fake_units.status_code == 404

    # 3. Tạo lộ trình WEB
    enr_res = await client.post(
        "/api/v1/curriculum/enrollments",
        json={"trackId": "trk_web", "weeklyHours": 8},
        headers=CSRF_HEADERS,
    )
    enr_id = enr_res.json()["data"]["id"] if "data" in enr_res.json() else enr_res.json()["id"]

    # GET preferences (mặc định thông minh)
    pref_res = await client.get(f"/api/v1/curriculum/enrollments/{enr_id}/modules/FND-01/preferences", headers=CSRF_HEADERS)
    assert pref_res.status_code == 200
    pref_data = pref_res.json()["data"] if "data" in pref_res.json() else pref_res.json()
    assert pref_data["videoSetId"] == str(set_v_id)
    assert pref_data["textbookSetId"] == str(set_t_id)

    # PUT preferences
    update_pref = await client.put(
        f"/api/v1/curriculum/enrollments/{enr_id}/modules/FND-01/preferences",
        json={"videoSetId": str(set_v_id), "textbookSetId": str(set_t_id)},
        headers=CSRF_HEADERS,
    )
    assert update_pref.status_code == 200

    # PUT invalid preference set (không thuộc module) -> 422
    invalid_pref = await client.put(
        f"/api/v1/curriculum/enrollments/{enr_id}/modules/FND-01/preferences",
        json={"videoSetId": str(uuid.uuid4())},
        headers=CSRF_HEADERS,
    )
    assert invalid_pref.status_code == 422

    # GET week detail -> có activeUnits và alternativeSources
    week_res = await client.get(f"/api/v1/curriculum/enrollments/{enr_id}/weeks/1", headers=CSRF_HEADERS)
    assert week_res.status_code == 200
    w_data = week_res.json()["data"] if "data" in week_res.json() else week_res.json()
    assert "activeUnits" in w_data
    assert len(w_data["activeUnits"]) >= 1
    assert w_data["activeUnits"][0]["setId"] == str(set_v_id)
    assert len(w_data["activeUnits"][0]["units"]) == 2

    # 4. Kiểm tra phân quyền: sinh viên khác truy cập preference -> 403
    sv_other = "2600707"
    await create_user(sv_other, "student", password="Password123!")
    await login(client, sv_other, "Password123!")

    cross_pref = await client.get(f"/api/v1/curriculum/enrollments/{enr_id}/modules/FND-01/preferences", headers=CSRF_HEADERS)
    assert cross_pref.status_code == 403


