"""Integration tests for Phase B: Code Practice, Sandbox Judge, and Essay Assignments."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import (
    Course,
)
from tests.integration.helpers import CSRF_HEADERS, create_user, login


async def setup_test_users() -> tuple[str, str, str]:
    """Create student A, student B, and teacher in test DB."""
    uid_a = await create_user(
        "2300273", "student", full_name="Sinh Viên B 1", password="Password123!"
    )
    uid_b = await create_user(
        "2400111", "student", full_name="Sinh Viên B 2", password="Password123!"
    )
    uid_t = await create_user(
        "GV00001", "teacher", full_name="Giảng Viên B", password="Password123!"
    )

    async with SessionLocal() as db:
        c = await db.scalar(select(Course).where(Course.id == "CS101"))
        if not c:
            c = Course(id="CS101", code="CS101", name="Nhập môn lập trình", short_name="NMLT")
            db.add(c)
            await db.commit()

    return uid_a, uid_b, uid_t


async def ensure_problem(client: AsyncClient) -> str:
    """Ensure at least one problem exists and return its id."""
    await login(client, "GV00001", "Password123!")
    res = await client.get("/api/v1/code/problems?language=python", headers=CSRF_HEADERS)
    if res.status_code == 200 and len(res.json()["data"]) > 0:
        return res.json()["data"][0]["id"]

    slug = f"prob-auto-{uuid.uuid4().hex[:6]}"
    c_res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Auto Test Problem",
            "slug": slug,
            "description": "Auto created problem",
            "language": "python",
            "testCases": [
                {"input": "1", "expectedOutput": "1", "isHidden": False},
                {"input": "2", "expectedOutput": "2", "isHidden": True},
            ],
        },
        headers=CSRF_HEADERS,
    )
    return c_res.json()["data"]["id"]


async def ensure_assignment(client: AsyncClient) -> str:
    """Ensure at least one essay assignment exists and return its id."""
    await login(client, "GV00001", "Password123!")
    res = await client.get("/api/v1/essays", headers=CSRF_HEADERS)
    if res.status_code == 200 and len(res.json()["data"]) > 0:
        return res.json()["data"][0]["id"]

    c_res = await client.post(
        "/api/v1/essays/assignments",
        json={
            "title": "Auto Microservices Essay",
            "description": "Auto created essay assignment",
            "courseId": "CS101",
            "rubric": [
                {"id": "c1", "name": "Nội dung & lập luận", "weight": 40.0, "maxPoints": 4.0},
                {"id": "c2", "name": "Cấu trúc & logic", "weight": 25.0, "maxPoints": 2.5},
                {"id": "c3", "name": "Từ khoá chuyên ngành", "weight": 20.0, "maxPoints": 2.0},
                {"id": "c4", "name": "Trích dẫn & tham chiếu", "weight": 15.0, "maxPoints": 1.5},
            ],
            "wordLimitMin": 100,
            "wordLimitMax": 2000,
            "requiredKeywords": ["microservices", "saga"],
            "minReferences": 1,
            "dueDate": "2026-12-31T23:59:59Z",
        },
        headers=CSRF_HEADERS,
    )
    return c_res.json()["data"]["id"]


@pytest.mark.asyncio
async def test_code_problem_crud_and_hidden_test_protection(client: AsyncClient) -> None:
    """Verify code problem creation, hidden test invariant, and teacher vs student privacy."""
    _uid_a, _uid_b, _tid = await setup_test_users()

    # 1. Login as Student A and try to create problem -> 403
    await login(client, "2300273", "Password123!")
    res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Hack Problem",
            "slug": f"hack-prob-{uuid.uuid4().hex[:6]}",
            "description": "Student cannot create",
            "testCases": [{"input": "1", "expectedOutput": "1", "isHidden": True}],
        },
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 403, f"Expected 403 for student create problem, got {res.status_code}"

    # 2. Login as Teacher and create problem WITHOUT hidden tests -> 400
    await login(client, "GV00001", "Password123!")
    bad_slug = f"no-hidden-{uuid.uuid4().hex[:6]}"
    res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "No Hidden Problem",
            "slug": bad_slug,
            "description": "Missing hidden test",
            "testCases": [
                {"input": "1", "expectedOutput": "1", "isHidden": False},
                {"input": "2", "expectedOutput": "2", "isHidden": False},
            ],
        },
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 400, "Should reject problem without hidden tests"

    # 3. Create valid problem with 2 public tests and 2 hidden tests
    valid_slug = f"prob-valid-{uuid.uuid4().hex[:6]}"
    res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Valid Sum Problem",
            "slug": valid_slug,
            "description": "Calculate sum of numbers",
            "language": "python",
            "solutionCode": "print(sum(map(int, input().split())))",
            "solutionApproach": "Use standard input split and sum",
            "testCases": [
                {"input": "1 2", "expectedOutput": "3", "isHidden": False, "weight": 1.0},
                {"input": "10 20", "expectedOutput": "30", "isHidden": False, "weight": 1.0},
                {"input": "100 200", "expectedOutput": "300", "isHidden": True, "weight": 2.0},
                {"input": "-5 5", "expectedOutput": "0", "isHidden": True, "weight": 2.0},
            ],
        },
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 200, (
        f"Expected 200 creating valid problem, got {res.status_code}: {res.text}"
    )
    prob_data = res.json()["data"]
    prob_id = prob_data["id"]

    # 4. Teacher views problem via teacher endpoint -> receives all tests + solution
    res = await client.get(f"/api/v1/code/problems/{prob_id}/teacher", headers=CSRF_HEADERS)
    assert res.status_code == 200
    teacher_view = res.json()["data"]
    assert len(teacher_view["testCases"]) == 4
    assert teacher_view["solutionCode"] != ""
    assert teacher_view["solutionApproach"] != ""

    # 5. Login as Student A and view problem -> hidden tests and solution MUST BE STRIPPED
    await login(client, "2300273", "Password123!")
    res = await client.get(f"/api/v1/code/problems/{prob_id}", headers=CSRF_HEADERS)
    assert res.status_code == 200
    student_view = res.json()["data"]
    assert len(student_view["testCases"]) == 2, "Student must ONLY receive public tests"
    for tc in student_view["testCases"]:
        assert tc["isHidden"] is False
    assert "solutionCode" not in student_view or not student_view.get("solutionCode")
    assert "solutionApproach" not in student_view or not student_view.get("solutionApproach")

    # 6. Student calls teacher endpoint -> 403 FORBIDDEN
    res = await client.get(f"/api/v1/code/problems/{prob_id}/teacher", headers=CSRF_HEADERS)
    assert res.status_code == 403, "Student must receive 403 on teacher endpoint"


@pytest.mark.asyncio
async def test_code_execution_and_ab_submission_isolation(client: AsyncClient) -> None:
    """Verify code run, submission against all tests, status calculation, and A/B student isolation."""
    await setup_test_users()
    prob_id = await ensure_problem(client)

    await login(client, "2300273", "Password123!")

    # 1. Run code test against custom input
    run_res = await client.post(
        "/api/v1/code/run",
        json={
            "problemId": prob_id,
            "language": "python",
            "code": "import sys\nline = sys.stdin.read().strip()\nprint('ECHO:' + line)",
            "customInput": "hello world",
        },
        headers=CSRF_HEADERS,
    )
    assert run_res.status_code == 200
    assert "ECHO:hello world" in run_res.json()["data"]["stdout"]

    # 2. Submit code as Student A
    sub_res = await client.post(
        "/api/v1/code/submit",
        json={
            "problemId": prob_id,
            "language": "python",
            "code": "import sys\nprint('demo output')",
        },
        headers=CSRF_HEADERS,
    )
    assert sub_res.status_code == 200
    sub_data = sub_res.json()["data"]
    sub_id = sub_data["id"]
    assert sub_data["status"] in {"accepted", "wrong_answer"}

    # Verify hidden test data is masked as '*' for student
    for r in sub_data["results"]:
        if r.get("isHidden"):
            assert r["input"] == "*"
            assert r["expectedOutput"] == "*"
            assert r["actualOutput"] == "*"

    # 3. Student A can view their own submission
    res_a = await client.get(f"/api/v1/code/submissions/{sub_id}", headers=CSRF_HEADERS)
    assert res_a.status_code == 200

    # 4. Login as Student B and attempt to view Student A's submission -> 403 FORBIDDEN
    await login(client, "2400111", "Password123!")
    res_b = await client.get(f"/api/v1/code/submissions/{sub_id}", headers=CSRF_HEADERS)
    assert res_b.status_code == 403, (
        f"Expected 403 for cross-student access, got {res_b.status_code}"
    )


@pytest.mark.asyncio
async def test_code_sandbox_security_and_timeout(client: AsyncClient) -> None:
    """Verify AST security checks reject forbidden commands and infinite loops time out safely."""
    await setup_test_users()
    prob_id = await ensure_problem(client)
    await login(client, "2300273", "Password123!")

    # 1. AST check rejects forbidden modules
    res = await client.post(
        "/api/v1/code/run",
        json={
            "problemId": prob_id,
            "language": "python",
            "code": "import os\nos.system('dir')",
            "customInput": "test",
        },
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["status"] == "runtime_error"
    assert "bị cấm" in (data.get("compileError") or data.get("stderr") or "")

    # 2. Timeout check on infinite loop
    res_timeout = await client.post(
        "/api/v1/code/run",
        json={
            "problemId": prob_id,
            "language": "python",
            "code": "while True:\n    pass",
            "customInput": "test",
        },
        headers=CSRF_HEADERS,
    )
    assert res_timeout.status_code == 200
    assert res_timeout.json()["data"]["status"] == "time_limit"


@pytest.mark.asyncio
async def test_hint_tiers_and_solution_gating(client: AsyncClient) -> None:
    """Verify hints gate: level 1 -> level 2 -> solution requires level 2 AND >= 2 submissions."""
    await setup_test_users()
    await login(client, "2400111", "Password123!")

    # Create a fresh problem as teacher
    await login(client, "GV00001", "Password123!")
    slug = f"hint-prob-{uuid.uuid4().hex[:6]}"
    res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Hint Gating Test Problem",
            "slug": slug,
            "description": "Test hint gating",
            "solutionCode": "print('SOLVED')",
            "testCases": [
                {"input": "1", "expectedOutput": "1", "isHidden": False},
                {"input": "2", "expectedOutput": "2", "isHidden": True},
            ],
        },
        headers=CSRF_HEADERS,
    )
    prob_id = res.json()["data"]["id"]

    # Student B logs in
    await login(client, "2400111", "Password123!")

    # Cannot jump to Hint 2 directly without Hint 1
    h2_res = await client.post(
        f"/api/v1/code/problems/{prob_id}/hints",
        json={"level": 2},
        headers=CSRF_HEADERS,
    )
    assert h2_res.status_code == 400

    # Unlock Hint 1
    h1_res = await client.post(
        f"/api/v1/code/problems/{prob_id}/hints",
        json={"level": 1},
        headers=CSRF_HEADERS,
    )
    assert h1_res.status_code == 200

    # Now unlock Hint 2
    h2_ok = await client.post(
        f"/api/v1/code/problems/{prob_id}/hints",
        json={"level": 2},
        headers=CSRF_HEADERS,
    )
    assert h2_ok.status_code == 200

    # Try to unlock solution before 2 submissions -> 400
    sol_res = await client.post(
        f"/api/v1/code/problems/{prob_id}/hints",
        json={"level": 3},
        headers=CSRF_HEADERS,
    )
    assert sol_res.status_code == 400, "Must require >= 2 submissions"

    # Make 2 submissions
    for _ in range(2):
        await client.post(
            "/api/v1/code/submit",
            json={"problemId": prob_id, "language": "python", "code": "print('wrong')"},
            headers=CSRF_HEADERS,
        )

    # Now unlock solution succeeds
    sol_ok = await client.post(
        f"/api/v1/code/problems/{prob_id}/hints",
        json={"level": 3},
        headers=CSRF_HEADERS,
    )
    assert sol_ok.status_code == 200

    # And get_solution returns code
    get_sol = await client.get(f"/api/v1/code/problems/{prob_id}/solution", headers=CSRF_HEADERS)
    assert get_sol.status_code == 200
    assert get_sol.json()["data"]["solutionCode"] == "print('SOLVED')"


@pytest.mark.asyncio
async def test_essay_assignments_and_rubric_validation(client: AsyncClient) -> None:
    """Verify essay assignment creation and strict rubric weight summation to 100."""
    await setup_test_users()

    # Login as Teacher
    await login(client, "GV00001", "Password123!")

    # 1. Invalid rubric: weights sum to 80 (not 100) -> 400
    bad_rubric_res = await client.post(
        "/api/v1/essays/assignments",
        json={
            "title": "Bad Rubric Essay",
            "description": "Weight does not equal 100",
            "courseId": "CS101",
            "rubric": [
                {"id": "c1", "name": "Tiêu chí 1", "weight": 50.0, "maxPoints": 5.0},
                {"id": "c2", "name": "Tiêu chí 2", "weight": 30.0, "maxPoints": 3.0},
            ],
            "dueDate": "2026-12-31T23:59:59Z",
        },
        headers=CSRF_HEADERS,
    )
    assert bad_rubric_res.status_code == 400
    assert "100%" in bad_rubric_res.text

    # 2. Valid rubric: weights sum to exactly 100 -> 200
    good_rubric_res = await client.post(
        "/api/v1/essays/assignments",
        json={
            "title": "Clean Code Architecture Essay",
            "description": "Phân tích thiết kế kiến trúc phần mềm sạch.",
            "courseId": "CS101",
            "rubric": [
                {"id": "c1", "name": "Nội dung & phân tích", "weight": 40.0, "maxPoints": 4.0},
                {"id": "c2", "name": "Cấu trúc bài viết", "weight": 30.0, "maxPoints": 3.0},
                {"id": "c3", "name": "Dẫn chứng thực tế", "weight": 30.0, "maxPoints": 3.0},
            ],
            "wordLimitMin": 200,
            "wordLimitMax": 1500,
            "requiredKeywords": ["solid", "clean architecture", "dependency inversion"],
            "dueDate": "2026-12-31T23:59:59Z",
        },
        headers=CSRF_HEADERS,
    )
    assert good_rubric_res.status_code == 200
    assign_id = good_rubric_res.json()["data"]["id"]

    # 3. Student views assignment
    await login(client, "2300273", "Password123!")
    view_res = await client.get(f"/api/v1/essays/{assign_id}", headers=CSRF_HEADERS)
    assert view_res.status_code == 200
    assert len(view_res.json()["data"]["rubric"]) == 3


@pytest.mark.asyncio
async def test_essay_precheck_submit_grading_and_reopen_flow(client: AsyncClient) -> None:
    """Full lifecycle: precheck (free) -> submit -> rubric grading -> student reopen appeal."""
    await setup_test_users()
    assign_id = await ensure_assignment(client)

    await login(client, "2300273", "Password123!")

    sample_essay_text = (
        "# Đặt vấn đề\n"
        "Kiến trúc microservices giải quyết tính sẵn sàng cao và khả năng mở rộng độc lập của từng module thành phần.\n"
        "Trong bối cảnh hệ thống hiện đại, việc chuyển đổi từ monolithic sang microservices giúp đội ngũ phát triển làm việc song song hiệu quả hơn.\n"
        "# So sánh kiến trúc\n"
        "So với monolithic truyền thống, microservices áp dụng nguyên tắc database-per-service và giao tiếp thông qua API gateway tin cậy.\n"
        "Mỗi dịch vụ đảm nhiệm một nghiệp vụ đơn lẻ, giảm thiểu rủi ro lan truyền lỗi sang các phân vùng khác trong hệ sinh thái.\n"
        "Quy trình xử lý giao dịch phân tán áp dụng Saga pattern để bảo đảm tính nhất quán sau cùng của toàn bộ dữ liệu.\n"
        "# Kết luận\n"
        "Lựa chọn kiến trúc tuỳ thuộc vào quy mô đội ngũ, khối lượng truy cập và độ phức tạp của bài toán nghiệp vụ cụ thể. Tham khảo [1] và [2]."
    )

    # 1. Run free precheck
    precheck_res = await client.post(
        f"/api/v1/essays/{assign_id}/precheck",
        json={"content": sample_essay_text},
        headers=CSRF_HEADERS,
    )
    assert precheck_res.status_code == 200
    pdata = precheck_res.json()["data"]
    assert pdata["wordCount"] > 0
    assert len(pdata["checks"]) == 4

    # 2. Submit essay
    submit_res = await client.post(
        f"/api/v1/essays/{assign_id}/submit",
        json={"title": "Bài làm Microservices", "content": sample_essay_text},
        headers=CSRF_HEADERS,
    )
    assert submit_res.status_code == 200
    sub_id = submit_res.json()["data"]["id"]

    # 3. Teacher grades submission according to rubric
    await login(client, "GV00001", "Password123!")
    grade_res = await client.post(
        f"/api/v1/essays/submissions/{sub_id}/grade",
        json={
            "rubricScores": [
                {"criterionId": "c1", "points": 3.6, "comment": "Hiểu rõ khái niệm."},
                {"criterionId": "c2", "points": 2.2, "comment": "Bố cục mạch lạc."},
                {"criterionId": "c3", "points": 1.8, "comment": "Đủ từ khoá chuyên môn."},
                {"criterionId": "c4", "points": 1.4, "comment": "Trích dẫn đầy đủ."},
            ],
            "teacherFeedback": "Bài làm tốt, phân tích sâu sắc.",
        },
        headers=CSRF_HEADERS,
    )
    assert grade_res.status_code == 200
    gdata = grade_res.json()["data"]
    assert gdata["status"] == "graded"
    assert gdata["finalScore"] is not None
    assert gdata["finalScore"] > 0

    # 4. Student views graded result
    await login(client, "2300273", "Password123!")
    detail_res = await client.get(f"/api/v1/essays/submissions/{sub_id}", headers=CSRF_HEADERS)
    assert detail_res.status_code == 200
    assert detail_res.json()["data"]["status"] == "graded"

    # 5. Student requests reopen / appeal
    reopen_res = await client.post(
        f"/api/v1/essays/submissions/{sub_id}/reopen",
        json={"reason": "Em xin phép giải trình thêm về biểu đồ kiến trúc ở mục 2."},
        headers=CSRF_HEADERS,
    )
    assert reopen_res.status_code == 200
    assert reopen_res.json()["data"]["status"] == "reopened"
    assert reopen_res.json()["data"]["isReopened"] is True


@pytest.mark.asyncio
async def test_essay_cross_student_isolation(client: AsyncClient) -> None:
    """Verify Student B cannot access Student A's essay submission or draft."""
    await setup_test_users()
    assign_id = await ensure_assignment(client)

    # 1. Student A saves draft
    await login(client, "2300273", "Password123!")

    await client.put(
        f"/api/v1/essays/{assign_id}/draft",
        json={"content": "Bản thảo riêng tư của sinh viên A."},
        headers=CSRF_HEADERS,
    )

    # Student A submits
    sub_res = await client.post(
        f"/api/v1/essays/{assign_id}/submit",
        json={
            "title": "Private Essay A",
            "content": "Nội dung bài viết riêng của sinh viên A đủ dài... " * 15,
        },
        headers=CSRF_HEADERS,
    )
    sub_id = sub_res.json()["data"]["id"]

    # 2. Login as Student B and verify isolation
    await login(client, "2400111", "Password123!")

    # Student B's draft is empty (not A's)
    b_draft = await client.get(f"/api/v1/essays/{assign_id}/draft", headers=CSRF_HEADERS)
    assert b_draft.status_code == 200
    assert b_draft.json()["data"]["content"] == ""

    # Student B cannot access A's submission detail -> 403
    b_sub = await client.get(f"/api/v1/essays/submissions/{sub_id}", headers=CSRF_HEADERS)
    assert b_sub.status_code == 403
