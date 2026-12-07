"""Integration tests for CUR-11a2 Requirement 5: Chạy thử (/code/run) invariants & idempotent XP."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.models.models import CodeSubmissionRecord, UserGamification
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.integration
async def test_run_code_no_xp_no_progress_and_separate_rate_limit(client: AsyncClient) -> None:
    """POST /code/run does not award XP, does not create submissions/progress, and uses its own rate limit."""
    stu_id = await create_user("2600811", "student", full_name="Run Invariant Student", password="Password123!")
    await create_user("GV00811", "teacher", full_name="Run Invariant Teacher", password="Password123!")

    await login(client, "GV00811", "Password123!")
    slug = f"prob-run-inv-{uuid.uuid4().hex[:6]}"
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
    assert create_res.status_code == 200, create_res.text
    prob_id = create_res.json()["data"]["id"]

    # Set function-style fields in DB for this test problem
    from sqlalchemy import text
    async with SessionLocal() as db:
        await db.execute(
            text(
                "UPDATE code_problems SET style='function', function_name='solve', "
                "params='[{\"name\":\"a\",\"type\":\"int\"},{\"name\":\"b\",\"type\":\"int\"}]'::jsonb, "
                "return_type='int' WHERE id = :pid"
            ),
            {"pid": prob_id},
        )
        await db.execute(
            text(
                "UPDATE code_test_cases SET args_json='[2, 3]'::jsonb, expected_json='5'::jsonb "
                "WHERE problem_id = :pid AND is_hidden = false"
            ),
            {"pid": prob_id},
        )
        await db.execute(
            text(
                "UPDATE code_test_cases SET args_json='[10, 20]'::jsonb, expected_json='30'::jsonb "
                "WHERE problem_id = :pid AND is_hidden = true"
            ),
            {"pid": prob_id},
        )
        await db.commit()

    await login(client, "2600811", "Password123!")
    good_code = "def solve(a: int, b: int) -> int:\n    return a + b\n"

    # 1. Run "Chạy thử" 3 times (both customArgs and sample tests)
    for args in ([5, 7], None, [100, 200]):
        r = await client.post(
            "/api/v1/code/run",
            json={"problemId": prob_id, "language": "python", "code": good_code, "customArgs": args},
            headers=CSRF_HEADERS,
        )
        assert r.status_code == 200, r.text

    # Verify DB: 0 submissions, 0 XP, 0 learning_events
    async with SessionLocal() as db:
        sub_cnt = await db.scalar(
            select(func.count()).select_from(CodeSubmissionRecord).where(CodeSubmissionRecord.user_id == uuid.UUID(stu_id))
        )
        ev_cnt = await db.scalar(
            text("SELECT COUNT(*) FROM learning_events WHERE user_id = :uid"),
            {"uid": uuid.UUID(stu_id)},
        )
        gam = await db.scalar(
            select(UserGamification).where(UserGamification.user_id == uuid.UUID(stu_id))
        )
        assert sub_cnt == 0, f"Run must not create submissions, got {sub_cnt}"
        assert ev_cnt == 0, f"Run must not create learning events, got {ev_cnt}"
        assert (gam.xp if gam else 0) == 0, f"Run must not award XP, got {gam.xp if gam else 0}"

    # 2. Submit once -> Accepted -> creates 1 submission and awards XP once
    s1 = await client.post(
        "/api/v1/code/submit",
        json={"problemId": prob_id, "language": "python", "code": good_code},
        headers=CSRF_HEADERS,
    )
    assert s1.status_code == 200, s1.text
    s1_data = s1.json()["data"]
    s1_status = s1_data.get("result", s1_data).get("status")
    assert s1_status == "accepted"

    async with SessionLocal() as db:
        sub_cnt1 = await db.scalar(
            select(func.count()).select_from(CodeSubmissionRecord).where(CodeSubmissionRecord.user_id == uuid.UUID(stu_id))
        )
        assert sub_cnt1 == 1
        gam1 = await db.scalar(select(UserGamification).where(UserGamification.user_id == uuid.UUID(stu_id)))
        xp_after_first = gam1.xp if gam1 else 0
        assert xp_after_first == 50, f"First Accepted medium submission should award 50 XP, got {xp_after_first}"

    # 3. Re-submit already-Accepted problem -> must NOT award XP a second time
    s2 = await client.post(
        "/api/v1/code/submit",
        json={"problemId": prob_id, "language": "python", "code": good_code},
        headers=CSRF_HEADERS,
    )
    assert s2.status_code == 200, s2.text
    s2_data = s2.json()["data"]
    s2_status = s2_data.get("result", s2_data).get("status")
    assert s2_status == "accepted"

    async with SessionLocal() as db:
        gam2 = await db.scalar(select(UserGamification).where(UserGamification.user_id == uuid.UUID(stu_id)))
        xp_after_second = gam2.xp if gam2 else 0
        assert xp_after_second == xp_after_first, f"Re-submit awarded duplicate XP: {xp_after_first} -> {xp_after_second}"

    # 4. Verify separate Redis rate-limit keys for /code/run vs /code/submit
    import redis.asyncio as aioredis
    from app.core.config import settings
    rc = aioredis.from_url(settings.redis_url, decode_responses=True)
    try:
        run_keys = [k async for k in rc.scan_iter(f"*rate:code:run:{stu_id}*")]
        sub_keys = [k async for k in rc.scan_iter(f"*rate:code:submit:{stu_id}*")]
        assert len(run_keys) >= 1 and len(sub_keys) >= 1
        assert set(run_keys).isdisjoint(set(sub_keys))
    finally:
        await rc.aclose()
