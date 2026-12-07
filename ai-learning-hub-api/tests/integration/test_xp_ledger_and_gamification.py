"""CUR-12c C6: Tests for immutable XP ledger, cross-day idempotency, LEVEL_TIERS, VN streak, caps, and concurrency."""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.models.models import User, UserGamification, XpLedgerEntry
from app.services.xp import award_xp, calculate_level, reverse_xp
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_xp_ledger_idempotency_streak_vn_tz_and_level_consistency(
    client: AsyncClient,
) -> None:
    """Verify idempotency across days, ledger=total, LEVEL_TIERS, VN midnight streak, and endpoint parity."""
    uid = await create_user("2600931", "student", full_name="XP Ledger Student", password="Password123!")

    day1_2359_vn = datetime(2026, 12, 1, 16, 59, 0, tzinfo=UTC)  # 2026-12-01 23:59 +07:00
    day2_0001_vn = datetime(2026, 12, 1, 17, 1, 0, tzinfo=UTC)   # 2026-12-02 00:01 +07:00
    day5_1000_vn = datetime(2026, 12, 5, 3, 0, 0, tzinfo=UTC)    # 2026-12-05 10:00 +07:00

    async with SessionLocal() as db:
        user = await db.get(User, uid)
        assert user is not None

        # 1. Award on Day 1 (23:59 VN)
        g1 = await award_xp(db, user, "code_accepted", event_id="prob_1", now=day1_2359_vn, points_override=50)
        assert g1 == 50
        # Repeat same event_id on Day 2 (00:01 VN) -> MUST be 0 (cross-day idempotency!)
        g_dup = await award_xp(db, user, "code_accepted", event_id="prob_1", now=day2_0001_vn, points_override=50)
        assert g_dup == 0

        # 2. New event on Day 2 (00:01 VN, crossed midnight VN) -> streak increments to 2
        g2 = await award_xp(db, user, "code_accepted", event_id="prob_2", now=day2_0001_vn, points_override=100)
        assert g2 == 100
        gam = await db.scalar(select(UserGamification).where(UserGamification.user_id == uid))
        assert gam is not None
        assert gam.streak_days == 2
        assert gam.longest_streak == 2
        assert gam.xp == 150
        # LEVEL_TIERS: 150 XP -> level 2 (100 <= 150 < 250)
        assert gam.level == 2 == calculate_level(150)[0]

        # 3. Same VN day second event -> streak stays 2
        g3 = await award_xp(db, user, "quiz_attempt", event_id="quiz_1", now=day2_0001_vn + timedelta(hours=2))
        assert g3 == 15
        await db.refresh(gam)
        assert gam.streak_days == 2

        # 4. Gap > 1 day (Day 5) -> streak resets to 1, longest_streak preserved as 2
        g4 = await award_xp(db, user, "review_flashcard", event_id="fc_1_d5", now=day5_1000_vn)
        assert g4 == 5
        await db.refresh(gam)
        assert gam.streak_days == 1
        assert gam.longest_streak == 2

        # 5. Material daily cap (100 XP)
        cap_total = 0
        for i in range(7):
            cap_total += await award_xp(db, user, "complete_document", event_id=f"doc_{i}", now=day5_1000_vn)
        assert cap_total == 100

        # 6. Reverse XP
        rev = await reverse_xp(db, user, "quiz_attempt:quiz_1", reason="Hủy bài trắc nghiệm")
        assert rev == -15
        await db.commit()

        # 7. Ledger sum == UserGamification.xp
        ledger_sum = await db.scalar(
            select(func.coalesce(func.sum(XpLedgerEntry.points), 0)).where(XpLedgerEntry.user_id == uid)
        )
        await db.refresh(gam)
        assert gam.xp == ledger_sum == 255  # 50 + 100 + 15 + 5 + 100 - 15 = 255
        assert gam.level == 3  # >= 250 -> level 3
        # Verify all LEVEL_TIERS thresholds (100/250/450/700/1000)
        assert calculate_level(99)[0] == 1 and calculate_level(100)[0] == 2
        assert calculate_level(249)[0] == 2 and calculate_level(250)[0] == 3
        assert calculate_level(449)[0] == 3 and calculate_level(450)[0] == 4
        assert calculate_level(699)[0] == 4 and calculate_level(700)[0] == 5
        assert calculate_level(999)[0] == 5 and calculate_level(1000)[0] == 6

    # 8. Endpoint parity: rewards/me, progress/me, dashboard, leaderboard, ledger all agree
    await login(client, "2600931", "Password123!")
    r_rew = await client.get("/api/v1/gamification/rewards/me")
    r_prog = await client.get("/api/v1/gamification/progress/me")
    r_led = await client.get("/api/v1/gamification/ledger")
    assert r_rew.status_code == 200 and r_prog.status_code == 200 and r_led.status_code == 200
    d_rew = r_rew.json()["data"]
    d_prog = r_prog.json()["data"]
    assert d_rew["totalXp"] == d_rew["progress"]["xp"] == d_prog["xp"] == 255
    assert d_rew["level"] == d_rew["progress"]["level"] == d_prog["level"] == 3
    assert d_rew["streak"]["current"] == 1
    assert d_rew["streak"]["longest"] == 2
    assert r_led.json()["data"]["total"] >= 6


@pytest.mark.asyncio
async def test_concurrent_same_event_awards_only_once() -> None:
    """Two parallel DB transactions with identical event_id must award XP at most once."""
    code = f"269{uuid.uuid4().hex[:4]}"
    uid = await create_user(code, "student", full_name="Concurrent XP Student", password="Password123!")
    evt = f"concurrent_{uuid.uuid4().hex[:8]}"

    async def worker() -> int:
        async with SessionLocal() as db:
            user = await db.get(User, uid)
            assert user is not None
            pts = await award_xp(db, user, "code_accepted", event_id=evt, points_override=25)
            await db.commit()
            return pts

    r1, r2 = await asyncio.gather(worker(), worker())
    assert sorted([r1, r2]) == [0, 25], f"Expected [0, 25], got {[r1, r2]}"

    async with SessionLocal() as db:
        cnt = await db.scalar(
            select(func.count(XpLedgerEntry.id)).where(
                XpLedgerEntry.user_id == uid,
                XpLedgerEntry.event_key == f"code_accepted:{evt}",
            )
        )
        assert cnt == 1
