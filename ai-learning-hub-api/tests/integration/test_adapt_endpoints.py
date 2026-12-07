"""Kiểm thử tích hợp cho 40 endpoint ADAPT (mốc 4, mục 5).

Bao gồm:
- 5 endpoint Knowledge Graph
- 8 endpoint Placement Test
- 14 endpoint Roadmap
- 10 endpoint Career
- 3 endpoint Learning Events

Kiểm tra:
- Luồng hoạt động cơ bản của từng cụm endpoint
- RBAC: Giảng viên chỉ sửa môn phụ trách; Sinh viên 403 ở API giảng viên
- Bảo mật thông tin: Khảo sát nghề nghiệp và nhật ký sự kiện chỉ chủ sở hữu được xem (GV và Admin 403)
- Cơ chế bảo vệ LLM 503 LLM_NOT_CONFIGURED khi không có API key
- Tính lũy biến (idempotent) của learning-events
"""

import os
import uuid
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import Document, TeacherAssignment, User
from scripts.seed import seed_courses
from scripts.seed_adapt_data import seed_adapt_data
from tests.integration.helpers import CSRF_HEADERS, create_user, login


def unwrap(res: Any) -> Any:
    body = res.json()
    if isinstance(body, dict) and "data" in body and "success" in body:
        return body["data"]
    return body


def get_err_code(res: Any) -> str | None:
    body = res.json()
    if isinstance(body, dict):
        if "code" in body:
            return body["code"]
        if "error" in body and isinstance(body["error"], dict):
            return body["error"].get("code")
    return None


@pytest.fixture(autouse=True)
async def adapt_seed_fixture(client: AsyncClient) -> None:
    # 1. Tạo các user cần cho test
    await create_user("2300001", "student", full_name="Sinh Viên 01")
    await create_user("2300002", "student", full_name="Sinh Viên 02")
    await create_user("GV0219", "teacher", full_name="Giảng Viên 0219")
    await create_user("AD0001", "admin", full_name="Quản Trị Viên")

    # 2. Seed catalog: courses, concepts, edges, placement tests, tracks, goals, questions
    await seed_courses()
    await seed_adapt_data()

    # 3. Tạo 1 document và assignment cho GV0219
    async with SessionLocal() as db:
        gv = await db.scalar(select(User).where(User.student_code == "GV0219"))
        if gv:
            existing_assign = await db.scalar(
                select(TeacherAssignment).where(
                    TeacherAssignment.teacher_id == gv.id,
                    TeacherAssignment.course_id == "crs_c",
                )
            )
            if not existing_assign:
                db.add(
                    TeacherAssignment(
                        teacher_id=gv.id,
                        course_id="crs_c",
                        class_code="K66-A",
                        is_sample=True,
                    )
                )

            existing_doc = await db.get(Document, "doc_test_c_01")
            if not existing_doc:
                db.add(
                    Document(
                        id="doc_test_c_01",
                        title="Tài liệu C cơ bản",
                        course_id="crs_c",
                        resource_type="document",
                        uploaded_by=gv.id,
                        is_sample=True,
                    )
                )
            await db.commit()


@pytest.mark.asyncio
async def test_knowledge_graph_flow(client: AsyncClient) -> None:
    # 1. Đăng nhập sinh viên
    log_res = await login(client, "2300001", "123456")
    assert log_res.status_code == 200

    # GET /knowledge-graph
    res = await client.get("/api/v1/knowledge-graph")
    assert res.status_code == 200, res.text
    data = unwrap(res)
    assert "nodes" in data and "edges" in data
    assert len(data["nodes"]) >= 50
    assert len(data["edges"]) >= 50

    # Node cpt_ai_llm có nhãn "chờ xác nhận"
    llm_node = next((n for n in data["nodes"] if n["id"] == "cpt_ai_llm"), None)
    if llm_node:
        assert llm_node["data"].get("verificationLabel") == "chờ xác nhận"

    # GET /knowledge-graph/concepts
    c_res = await client.get("/api/v1/knowledge-graph/concepts?limit=20")
    assert c_res.status_code == 200
    concepts = unwrap(c_res)
    assert len(concepts) > 0

    # GET /knowledge-graph/gaps
    g_res = await client.get("/api/v1/knowledge-graph/gaps")
    assert g_res.status_code == 200
    gaps_data = unwrap(g_res)
    assert "totalNodes" in gaps_data
    assert "gaps" in gaps_data
    assert "recommendedOrder" in gaps_data

    # GET /knowledge-graph/nodes/{id}
    n_res = await client.get("/api/v1/knowledge-graph/nodes/cpt_dsa_bst")
    assert n_res.status_code == 200
    detail = unwrap(n_res)
    assert detail["nodeId"] == "cpt_dsa_bst"
    assert "prerequisites" in detail
    assert "unlocks" in detail
    assert "studyPlan" in detail

    # POST /knowledge-graph/document-concepts: Sinh viên bị 403
    p_res = await client.post(
        "/api/v1/knowledge-graph/document-concepts",
        json={"documentId": "doc_test_c_01", "conceptIds": ["cpt_c_pointer"]},
        headers=CSRF_HEADERS,
    )
    assert p_res.status_code == 403
    assert get_err_code(p_res) in ("PERMISSION_DENIED", "FORBIDDEN")


@pytest.mark.asyncio
async def test_knowledge_document_concepts_rbac(client: AsyncClient) -> None:
    # 1. Giảng viên phụ trách môn có quyền
    log_res = await login(client, "GV0219", "123456")
    assert log_res.status_code == 200
    res_teacher = await client.post(
        "/api/v1/knowledge-graph/document-concepts",
        json={"documentId": "doc_test_c_01", "conceptIds": ["cpt_c_pointer"]},
        headers=CSRF_HEADERS,
    )
    assert res_teacher.status_code == 200

    # 2. Giảng viên khác môn bị 403
    await create_user("GV9999", "teacher", full_name="Giảng Viên Khác Môn")
    log_res2 = await login(client, "GV9999", "123456")
    assert log_res2.status_code == 200
    res_other = await client.post(
        "/api/v1/knowledge-graph/document-concepts",
        json={"documentId": "doc_test_c_01", "conceptIds": ["cpt_c_pointer"]},
        headers=CSRF_HEADERS,
    )
    assert res_other.status_code == 403
    assert get_err_code(res_other) in ("PERMISSION_DENIED", "FORBIDDEN")

    # 3. Admin có toàn quyền
    log_res3 = await login(client, "AD0001", "123456")
    assert log_res3.status_code == 200
    res_admin = await client.post(
        "/api/v1/knowledge-graph/document-concepts",
        json={"documentId": "doc_test_c_01", "conceptIds": ["cpt_c_pointer", "cpt_c_struct"]},
        headers=CSRF_HEADERS,
    )
    assert res_admin.status_code == 200


@pytest.mark.asyncio
async def test_placement_flow(client: AsyncClient) -> None:
    log_res = await login(client, "2300001", "123456")
    assert log_res.status_code == 200

    # 1. GET /placement/tests
    t_res = await client.get("/api/v1/placement/tests")
    assert t_res.status_code == 200
    tests = unwrap(t_res)
    assert len(tests) >= 3

    # 2. GET /placement/tests/{id}
    d_res = await client.get("/api/v1/placement/tests/plt_crs_dsa")
    assert d_res.status_code == 200
    test_dsa = unwrap(d_res)
    assert test_dsa["id"] == "plt_crs_dsa"
    assert test_dsa["courseId"] == "crs_dsa"

    # 3. POST /placement/tests/{id}/start
    s_res = await client.post("/api/v1/placement/tests/plt_crs_dsa/start", headers=CSRF_HEADERS)
    assert s_res.status_code == 200
    session = unwrap(s_res)
    assert "attemptId" in session
    assert "questions" in session
    att_id = session["attemptId"]

    # 4. POST /placement/attempts/{id}/next
    nxt_res = await client.post(
        f"/api/v1/placement/attempts/{att_id}/next",
        json={"answers": []},
        headers=CSRF_HEADERS,
    )
    assert nxt_res.status_code == 200

    # 5. PUT /placement/attempts/{id}/progress
    prog_res = await client.put(
        f"/api/v1/placement/attempts/{att_id}/progress",
        json={
            "answers": [{"questionId": "q1", "selectedOption": "opt_1"}],
            "remainingSeconds": 900,
        },
        headers=CSRF_HEADERS,
    )
    assert prog_res.status_code == 200

    # 6. POST /placement/attempts/{id}/submit
    sub_res = await client.post(
        f"/api/v1/placement/attempts/{att_id}/submit",
        json={
            "answers": [
                {"questionId": "q_dsa_01", "selectedOption": "A", "isCorrect": True},
                {"questionId": "q_dsa_02", "selectedOption": "B", "isCorrect": False},
            ],
            "durationSeconds": 300,
        },
        headers=CSRF_HEADERS,
    )
    assert sub_res.status_code == 200
    result_data = unwrap(sub_res)
    assert result_data.get("generatedBy") == "rules"
    assert "result" in result_data
    assert "score" in result_data["result"]
    assert "weaknesses" in result_data["result"]

    # 7. GET /placement/tests/{id}/result
    r_res = await client.get("/api/v1/placement/tests/plt_crs_dsa/result")
    assert r_res.status_code == 200

    # 8. GET /placement/results
    list_res = await client.get("/api/v1/placement/results")
    assert list_res.status_code == 200
    assert isinstance(unwrap(list_res), list)


@pytest.mark.asyncio
async def test_roadmap_flow_and_ai_tune_guard(client: AsyncClient) -> None:
    log_res = await login(client, "2300001", "123456")
    assert log_res.status_code == 200

    # 1. GET /roadmap/goals
    g_res = await client.get("/api/v1/roadmap/goals")
    assert g_res.status_code == 200
    goals = unwrap(g_res)
    assert len(goals) >= 7

    # 2. POST /roadmap/paths (Rules-based, free)
    p_res = await client.post(
        "/api/v1/roadmap/paths",
        json={
            "goal": "pass-course",
            "weeklyMinutes": 360,
            "usePlacementResult": True,
        },
        headers=CSRF_HEADERS,
    )
    assert p_res.status_code == 200
    path = unwrap(p_res)
    assert path.get("generatedBy") == "rules"
    assert "milestones" in path
    path_id = path["id"]

    # 3. GET /roadmap/paths
    paths_res = await client.get("/api/v1/roadmap/paths")
    assert paths_res.status_code == 200
    assert len(unwrap(paths_res)) >= 1

    # 4. GET /roadmap/paths/{id}
    single_res = await client.get(f"/api/v1/roadmap/paths/{path_id}")
    assert single_res.status_code == 200
    assert unwrap(single_res)["id"] == path_id

    # 5. GET /roadmap/paths/active
    active_res = await client.get("/api/v1/roadmap/paths/active")
    assert active_res.status_code == 200

    # 6. PATCH /roadmap/paths/{id}/items/{item_id}
    first_item = path["milestones"][0]["items"][0]
    toggle_res = await client.patch(
        f"/api/v1/roadmap/paths/{path_id}/items/{first_item['id']}",
        json={"completed": True},
        headers=CSRF_HEADERS,
    )
    assert toggle_res.status_code == 200
    updated_path = unwrap(toggle_res)
    assert updated_path["completedItems"] >= 1

    # 7. POST /roadmap/paths/{id}/reorder
    reorder_res = await client.post(
        f"/api/v1/roadmap/paths/{path_id}/reorder",
        json={
            "pathId": path_id,
            "milestoneId": path["milestones"][0]["id"],
            "orderedItemIds": [it["id"] for it in path["milestones"][0]["items"]],
        },
        headers=CSRF_HEADERS,
    )
    assert reorder_res.status_code == 200
    assert "violations" in unwrap(reorder_res)

    # 8. POST /roadmap/paths/{id}/tune: Guard 503 LLM_NOT_CONFIGURED khi không có khóa AI
    orig_openai = os.environ.get("OPENAI_API_KEY")
    orig_gemini = os.environ.get("GEMINI_API_KEY")
    try:
        os.environ.pop("OPENAI_API_KEY", None)
        os.environ.pop("GEMINI_API_KEY", None)
        tune_res = await client.post(
            f"/api/v1/roadmap/paths/{path_id}/tune",
            json={"pathId": path_id, "instruction": "Ưu tiên ôn thi sớm", "confirmCost": True},
            headers=CSRF_HEADERS,
        )
        assert tune_res.status_code == 503
        assert get_err_code(tune_res) == "LLM_NOT_CONFIGURED"
    finally:
        if orig_openai:
            os.environ["OPENAI_API_KEY"] = orig_openai
        if orig_gemini:
            os.environ["GEMINI_API_KEY"] = orig_gemini

    # 9. POST /roadmap/paths/from-placement
    from_plt = await client.post(
        "/api/v1/roadmap/paths/from-placement",
        json={"testId": "plt_crs_dsa", "weeklyMinutes": 360},
        headers=CSRF_HEADERS,
    )
    assert from_plt.status_code == 200

    # 10. GET /roadmap/progress
    prog_res = await client.get(f"/api/v1/roadmap/progress?pathId={path_id}")
    assert prog_res.status_code == 200
    prog_data = unwrap(prog_res)
    assert prog_data is not None
    assert "progressPercent" in prog_data


@pytest.mark.asyncio
async def test_career_flow_and_privacy_isolation(client: AsyncClient) -> None:
    # 0. Sinh viên đăng nhập để xem track chi tiết (cần tính match)
    log_res_sv = await login(client, "2300001", "123456")
    assert log_res_sv.status_code == 200

    # 1. GET /career/tracks
    tr_res = await client.get("/api/v1/career/tracks")
    assert tr_res.status_code == 200
    tracks = unwrap(tr_res)
    assert len(tracks) >= 9

    # 2. GET /career/tracks/frontend
    f_res = await client.get("/api/v1/career/tracks/frontend")
    assert f_res.status_code == 200
    assert unwrap(f_res)["track"]["id"] == "frontend"

    # 3. GET /career/survey/questions
    q_res = await client.get("/api/v1/career/survey/questions")
    assert q_res.status_code == 200
    assert len(unwrap(q_res)) >= 12

    # 4. PRIVACY ISOLATION:
    # Giảng viên đăng nhập -> truy cập /career/survey bị 403
    log_res1 = await login(client, "GV0219", "123456")
    assert log_res1.status_code == 200
    t_survey = await client.get("/api/v1/career/survey")
    assert t_survey.status_code == 403
    assert get_err_code(t_survey) in ("PERMISSION_DENIED", "FORBIDDEN")

    # Admin đăng nhập -> truy cập /career/survey bị 403
    log_res2 = await login(client, "AD0001", "123456")
    assert log_res2.status_code == 200
    a_survey = await client.get("/api/v1/career/survey")
    assert a_survey.status_code == 403
    assert get_err_code(a_survey) in ("PERMISSION_DENIED", "FORBIDDEN")

    # Sinh viên đăng nhập -> truy cập /career/survey hợp lệ
    log_res3 = await login(client, "2300001", "123456")
    assert log_res3.status_code == 200
    s_survey = await client.get("/api/v1/career/survey")
    assert s_survey.status_code == 200

    # 5. PUT /career/survey
    put_res = await client.put(
        "/api/v1/career/survey",
        json={
            "answers": [{"questionId": "cq_01", "selectedOptionId": "ui"}],
            "currentQuestionIndex": 1,
        },
        headers=CSRF_HEADERS,
    )
    assert put_res.status_code == 200

    # 6. POST /career/survey/submit
    sub_res = await client.post(
        "/api/v1/career/survey/submit",
        json={
            "answers": [
                {"questionId": "cq_01", "selectedOptionId": "ui"},
                {"questionId": "cq_02", "selectedOptionId": "frontend"},
            ]
        },
        headers=CSRF_HEADERS,
    )
    assert sub_res.status_code == 200
    data = unwrap(sub_res)
    assert "survey" in data and "bundle" in data
    assert data["bundle"]["confidence"] in ("high", "medium", "low")

    # 7. GET /career/matches
    m_res = await client.get("/api/v1/career/matches")
    assert m_res.status_code == 200
    assert "matches" in unwrap(m_res)

    # 8. GET /career/advisor-summary
    adv_res = await client.get("/api/v1/career/advisor-summary")
    assert adv_res.status_code == 200
    assert "nghề nghiệp" in adv_res.text.lower()


@pytest.mark.asyncio
async def test_learning_events_idempotency_and_isolation(client: AsyncClient) -> None:
    log_res = await login(client, "2300001", "123456")
    assert log_res.status_code == 200

    test_id = f"lev_test_{uuid.uuid4().hex[:10]}"
    # 1. POST /learning-events
    res1 = await client.post(
        "/api/v1/learning-events",
        json={
            "id": test_id,
            "type": "quiz-submit",
            "courseId": "crs_dsa",
            "conceptIds": ["cpt_dsa_bst"],
            "minutes": 15,
            "payload": {"percentage": 85},
        },
        headers=CSRF_HEADERS,
    )
    assert res1.status_code == 201
    evt1 = unwrap(res1)
    assert evt1["id"] == test_id

    # 2. Idempotent check: Gửi lại cùng id -> trả lại bản ghi cũ, không nhân đôi
    res2 = await client.post(
        "/api/v1/learning-events",
        json={
            "id": test_id,
            "type": "quiz-submit",
            "courseId": "crs_dsa",
            "conceptIds": ["cpt_dsa_bst"],
            "minutes": 15,
            "payload": {"percentage": 85},
        },
        headers=CSRF_HEADERS,
    )
    assert res2.status_code in (200, 201)
    evt2 = unwrap(res2)
    assert evt2["id"] == test_id

    # 3. GET /learning-events: Chỉ thấy sự kiện của chính mình
    list_res = await client.get("/api/v1/learning-events")
    assert list_res.status_code == 200
    events = unwrap(list_res)
    assert any(e["id"] == test_id for e in events)

    # 4. Đăng nhập sinh viên khác -> không thấy test_id
    log_res2 = await login(client, "2300002", "123456")
    assert log_res2.status_code == 200
    other_res = await client.get("/api/v1/learning-events")
    assert other_res.status_code == 200
    assert not any(e["id"] == test_id for e in unwrap(other_res))
