"""CUR-12a A4: Verify /code/run works without prior submission and matches /code/submit on sample cases."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient

from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_run_without_prior_submission_matches_submit_on_samples(
    client: AsyncClient,
) -> None:
    """Fresh student can /code/run immediately with real compileError, WA, TLE, and Accepted."""
    await create_user("2600911", "student", full_name="Run Consistency Student", password="Password123!")
    await create_user("GV00911", "teacher", full_name="Run Consistency Teacher", password="Password123!")

    await login(client, "GV00911", "Password123!")
    slug = f"prob-run-cons-{uuid.uuid4().hex[:6]}"
    create_res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Sum A+B",
            "slug": slug,
            "description": "Return a + b",
            "language": "python",
            "solutionCode": "def solve(a: int, b: int) -> int:\n    return a + b\n",
            "testCases": [
                {"input": "2 3", "expectedOutput": "5", "isHidden": False},
                {"input": "10 20", "expectedOutput": "30", "isHidden": True},
            ],
        },
        headers=CSRF_HEADERS,
    )
    assert create_res.status_code in (200, 201), create_res.text

    await login(client, "2600911", "Password123!")

    # 1. Compile error (syntax error) -> must include compileError details with line/SyntaxError
    r_err = await client.post(
        "/api/v1/code/run",
        headers=CSRF_HEADERS,
        json={"problemId": slug, "language": "python", "code": "def solve(a:) int, b: int):\n    return a + b"},
    )
    assert r_err.status_code == 200
    d_err = r_err.json()["data"]
    assert d_err["status"] in {"compile_error", "runtime_error"}
    assert d_err.get("compileError"), "execute_run_code must return non-empty compileError"
    assert "SyntaxError" in d_err["compileError"] or "cú pháp" in d_err["compileError"].lower()

    # 2. Wrong answer
    r_wa = await client.post(
        "/api/v1/code/run",
        headers=CSRF_HEADERS,
        json={"problemId": slug, "language": "python", "code": "a, b = map(int, input().split())\nprint(a - b)"},
    )
    assert r_wa.status_code == 200
    assert r_wa.json()["data"]["status"] == "wrong_answer"

    # 3. Infinite loop -> time_limit
    r_tle = await client.post(
        "/api/v1/code/run",
        headers=CSRF_HEADERS,
        json={"problemId": slug, "language": "python", "code": "while True:\n    pass"},
    )
    assert r_tle.status_code == 200
    assert r_tle.json()["data"]["status"] == "time_limit"

    # 4. Correct code -> accepted (both before any submission and matches submit)
    good_code = "a, b = map(int, input().split())\nprint(a + b)"
    r_ok = await client.post(
        "/api/v1/code/run",
        headers=CSRF_HEADERS,
        json={"problemId": slug, "language": "python", "code": good_code},
    )
    assert r_ok.status_code == 200
    d_ok = r_ok.json()["data"]
    assert d_ok["status"] == "accepted"
    assert d_ok["passedCount"] == d_ok["totalCount"] >= 1

    r_sub = await client.post(
        "/api/v1/code/submit",
        headers=CSRF_HEADERS,
        json={"problemId": slug, "language": "python", "code": good_code},
    )
    assert r_sub.status_code == 200
    assert r_sub.json()["data"]["status"] == "accepted"
