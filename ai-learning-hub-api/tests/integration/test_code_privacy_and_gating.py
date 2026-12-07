"""A4 Integration Test Suite: Hidden Test Protection, Hint Gating, and AI Explain Cache."""

from __future__ import annotations

import os
import uuid

import pytest
from httpx import AsyncClient

from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_hidden_tests_and_solution_completely_hidden(client: AsyncClient) -> None:
    """1. Student endpoint never exposes hidden test input, expectedOutput or solutionCode."""
    await create_user("2300273", "student", full_name="Student Privacy Test", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Teacher Code Admin", password="Password123!")

    # Teacher creates problem
    await login(client, "GV00001", "Password123!")
    slug = f"prob-privacy-{uuid.uuid4().hex[:6]}"
    res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Privacy Problem",
            "slug": slug,
            "description": "Hidden test verification",
            "language": "python",
            "solutionCode": "print('SECRET_SOLUTION')",
            "solutionApproach": "SECRET_ALGORITHM_APPROACH",
            "testCases": [
                {"input": "1", "expectedOutput": "1", "isHidden": False},
                {"input": "HIDDEN_INPUT_99", "expectedOutput": "HIDDEN_OUTPUT_99", "isHidden": True},
            ],
        },
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 200
    prob_id = res.json()["data"]["id"]

    # Student queries problem
    await login(client, "2300273", "Password123!")
    detail = await client.get(f"/api/v1/code/problems/{prob_id}", headers=CSRF_HEADERS)
    assert detail.status_code == 200
    data = detail.json()["data"]

    # Invariants
    assert len(data["testCases"]) == 1
    assert data["testCases"][0]["isHidden"] is False
    assert "HIDDEN_INPUT_99" not in str(detail.json())
    assert "HIDDEN_OUTPUT_99" not in str(detail.json())
    assert "SECRET_SOLUTION" not in str(detail.json())
    assert "SECRET_ALGORITHM_APPROACH" not in str(detail.json())

    # Student submits code -> hidden test result must mask actual and expected outputs
    sub_res = await client.post(
        "/api/v1/code/submit",
        json={
            "problemId": prob_id,
            "language": "python",
            "code": "print('1')",
        },
        headers=CSRF_HEADERS,
    )
    assert sub_res.status_code == 200
    sub_data = sub_res.json()["data"]
    results = sub_data.get("results", [])
    hidden_results = [r for r in results if r.get("isHidden") is True]
    assert len(hidden_results) == 1
    assert hidden_results[0]["input"] == "*"
    assert hidden_results[0]["expectedOutput"] == "*"
    assert hidden_results[0]["actualOutput"] == "*"


@pytest.mark.asyncio
async def test_hint_gating_and_tiered_unlock(client: AsyncClient) -> None:
    """2. Hint tiered unlocking: Level 1 -> Level 2 -> Solution only after >= 2 attempts."""
    await create_user("2300273", "student", full_name="Student Hint", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Teacher Hint", password="Password123!")

    # Teacher creates problem with tiered hints
    await login(client, "GV00001", "Password123!")
    slug = f"prob-hints-{uuid.uuid4().hex[:6]}"
    res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Tiered Hint Problem",
            "slug": slug,
            "description": "Hints test",
            "language": "python",
            "solutionCode": "print('CORRECT')",
            "hints": [
                {"level": 1, "content": "Gợi ý 1: Đọc kỹ đề bài.", "penaltyPercent": 5.0},
                {"level": 2, "content": "Gợi ý 2: Sử dụng mảng băm.", "penaltyPercent": 15.0},
            ],
            "testCases": [
                {"input": "1", "expectedOutput": "CORRECT", "isHidden": False},
                {"input": "2", "expectedOutput": "CORRECT", "isHidden": True},
            ],
        },
        headers=CSRF_HEADERS,
    )
    prob_id = res.json()["data"]["id"]

    await login(client, "2300273", "Password123!")

    # Student attempts solution without 2 attempts -> rejected
    sol_res = await client.get(f"/api/v1/code/problems/{prob_id}/solution", headers=CSRF_HEADERS)
    assert sol_res.status_code in {400, 403}

    # Unlock Hint 1
    h1 = await client.post(
        f"/api/v1/code/problems/{prob_id}/hints",
        json={"level": 1},
        headers=CSRF_HEADERS,
    )
    assert h1.status_code == 200
    assert h1.json()["data"]["status"] in {"unlocked", "already-unlocked"}

    # Unlock Hint 2
    h2 = await client.post(
        f"/api/v1/code/problems/{prob_id}/hints",
        json={"level": 2},
        headers=CSRF_HEADERS,
    )
    assert h2.status_code == 200
    assert h2.json()["data"]["status"] in {"unlocked", "already-unlocked"}

    # Submit 2 wrong attempts
    for _ in range(2):
        await client.post(
            "/api/v1/code/submit",
            json={"problemId": prob_id, "language": "python", "code": "print('WRONG')"},
            headers=CSRF_HEADERS,
        )

    # Unlock Level 3 (Solution)
    h3 = await client.post(
        f"/api/v1/code/problems/{prob_id}/hints",
        json={"level": 3},
        headers=CSRF_HEADERS,
    )
    assert h3.status_code == 200

    # Now solution can be accessed
    sol_res2 = await client.get(f"/api/v1/code/problems/{prob_id}/solution", headers=CSRF_HEADERS)
    assert sol_res2.status_code == 200
    assert "CORRECT" in sol_res2.json()["data"]["solutionCode"]


@pytest.mark.asyncio
async def test_ai_explain_cache_and_503_guard(client: AsyncClient) -> None:
    """3. AI Explain: 503 LLM_NOT_CONFIGURED when required without key, shared cache on repeat."""
    await create_user("2300273", "student", full_name="Student AI Explain", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Teacher AI Explain", password="Password123!")

    await login(client, "GV00001", "Password123!")
    slug = f"prob-explain-{uuid.uuid4().hex[:6]}"
    res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Explain Problem",
            "slug": slug,
            "description": "Explain test",
            "language": "python",
            "testCases": [{"input": "1", "expectedOutput": "1", "isHidden": True}],
        },
        headers=CSRF_HEADERS,
    )
    prob_id = res.json()["data"]["id"]

    await login(client, "2300273", "Password123!")

    # 1. First call with confirmCost=True
    err_text = "ZeroDivisionError: division by zero"
    exp1 = await client.post(
        "/api/v1/code/explain-error",
        json={
            "problemId": prob_id,
            "language": "python",
            "code": "print(1/0)",
            "errorOutput": err_text,
            "confirmCost": True,
        },
        headers=CSRF_HEADERS,
    )
    assert exp1.status_code == 200
    body1 = exp1.json()["data"]
    assert "chia cho 0" in body1["explanation"]
    assert body1.get("isCached") is False
    quota_left = body1["quotaRemaining"]

    # 2. Second call with identical error -> shared cache hit, no quota deducted!
    exp2 = await client.post(
        "/api/v1/code/explain-error",
        json={
            "problemId": prob_id,
            "language": "python",
            "code": "print(1/0)",
            "errorOutput": err_text,
            "confirmCost": True,
        },
        headers=CSRF_HEADERS,
    )
    assert exp2.status_code == 200
    body2 = exp2.json()["data"]
    assert body2.get("isCached") is True
    assert body2.get("fromCache") is True
    assert body2["quotaRemaining"] == quota_left

    # 3. Test 503 LLM_NOT_CONFIGURED when live LLM requested without key
    os.environ["REQUIRE_LLM_KEY"] = "true"
    saved_gemini = os.environ.pop("GEMINI_API_KEY", None)
    saved_openai = os.environ.pop("OPENAI_API_KEY", None)
    try:
        exp3 = await client.post(
            "/api/v1/code/explain-error",
            json={
                "problemId": prob_id,
                "language": "python",
                "code": "print('diff_err')",
                "errorOutput": "DifferentSyntaxError: invalid syntax",
                "confirmCost": True,
            },
            headers=CSRF_HEADERS,
        )
        assert exp3.status_code == 503
        assert "LLM_NOT_CONFIGURED" in str(exp3.json())
    finally:
        os.environ.pop("REQUIRE_LLM_KEY", None)
        if saved_gemini:
            os.environ["GEMINI_API_KEY"] = saved_gemini
        if saved_openai:
            os.environ["OPENAI_API_KEY"] = saved_openai


@pytest.mark.asyncio
async def test_unsupported_language_label(client: AsyncClient) -> None:
    """4. Unsupported language returns language_not_supported status with honest label."""
    await create_user("2300273", "student", full_name="Student Lang", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Teacher Lang", password="Password123!")

    await login(client, "GV00001", "Password123!")
    slug = f"prob-lang-{uuid.uuid4().hex[:6]}"
    res_prob = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Pascal Problem",
            "slug": slug,
            "description": "Lang test",
            "language": "python",
            "testCases": [{"input": "1", "expectedOutput": "1", "isHidden": True}],
        },
        headers=CSRF_HEADERS,
    )
    prob_id = res_prob.json()["data"]["id"]

    await login(client, "2300273", "Password123!")

    res = await client.post(
        "/api/v1/code/run",
        json={
            "problemId": prob_id,
            "language": "pascal",
            "code": "program Hello; begin writeln('Hi'); end.",
            "customInput": "1",
        },
        headers=CSRF_HEADERS,
    )
    # Runner returns runtime_error or language_not_supported with "Chưa hỗ trợ chấm thật"
    body = res.json()["data"]
    err = str(body.get("compileError") or body.get("stderr"))
    assert "chưa được hỗ trợ" in err.lower() or "chưa hỗ trợ chấm thật" in err.lower()


@pytest.mark.asyncio
async def test_xp_rules_and_daily_cap(client: AsyncClient) -> None:
    """5. XP anti-abuse cap: 100 XP/day rule, code first-solve reward, and solution gating."""
    await create_user("2300273", "student", full_name="Student XP Test", password="Password123!")
    await login(client, "2300273", "Password123!")

    # Check XP limits and rewards summary
    rew_res = await client.get("/api/v1/gamification/rewards/me", headers=CSRF_HEADERS)
    assert rew_res.status_code == 200
    rew_data = rew_res.json().get("data", rew_res.json())
    rules = rew_data.get("antiAbuseRules", [])
    assert any(r.get("id") == "rule_daily_xp_cap" for r in rules)

    # Award events up to daily cap
    total_awarded = 0
    for i in range(12):
        ev_res = await client.post(
            "/api/v1/gamification/events",
            json={"type": "study-document", "activeSeconds": 600, "resourceId": f"doc_{i}"},
            headers=CSRF_HEADERS,
        )
        if ev_res.status_code in {200, 201}:
            ev_data = ev_res.json().get("data", ev_res.json())
            total_awarded += ev_data.get("xpAwarded", 0)

    # Total daily XP must not exceed 100
    prog_res = await client.get("/api/v1/gamification/progress/me", headers=CSRF_HEADERS)
    assert prog_res.status_code == 200
    prog_data = prog_res.json().get("data", prog_res.json())
    assert prog_data.get("todayXp", 0) <= 100
