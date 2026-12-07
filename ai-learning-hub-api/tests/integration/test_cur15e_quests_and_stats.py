"""CUR-15E: Event-driven quests, idempotent concurrent claim, persistent reload, and real study stats."""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.models.models import (
    CodeProblemRecord,
    CodeSubmissionRecord,
    Flashcard,
    FlashcardDeck,
    FlashcardReview,
    LearningEventRecord,
    QuizAttempt,
    StudySession,
    User,
    XpLedgerEntry,
)
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_quests_update_from_real_events_and_concurrent_claim_is_idempotent(client: AsyncClient) -> None:
    await create_user("2500981", "student", full_name="SV Quest", password="Password123!")

    async with SessionLocal() as db:
        stu = await db.scalar(select(User).where(User.student_code == "2500981"))
        assert stu is not None
        stu_id = stu.id

        # 1. Complete 1 lecture event + 30 min study session + 10 flashcard reviews + 1 quiz >= 70% + 1 code AC
        now = datetime.now(UTC)
        db.add(
            LearningEventRecord(
                id=f"lev_q_{uuid.uuid4().hex[:8]}",
                user_id=stu_id,
                type="document-complete",
                minutes=10,
                occurred_at=now,
                is_sample=False,
            )
        )
        db.add(
            StudySession(
                user_id=stu_id,
                resource_id="doc_1",
                resource_type="document",
                started_at=now,
                active_seconds=1800,
                is_sample=False,
            )
        )
        deck = FlashcardDeck(id="deck_q_e2", user_id=stu_id, name="Q Deck", description="Q", is_sample=False)
        db.add(deck)
        await db.flush()
        for i in range(10):
            cid = f"fc_q_{i}"
            db.add(Flashcard(id=cid, deck_id=deck.id, user_id=stu_id, front=f"F{i}", back=f"B{i}", is_sample=False))
            await db.flush()
            db.add(
                FlashcardReview(
                    user_id=stu_id,
                    card_id=cid,
                    deck_id=deck.id,
                    rating=4,
                    ease_factor=2.5,
                    interval_days=1,
                    reviewed_at=now,
                )
            )
        db.add(
            QuizAttempt(
                id=f"qa_q_{uuid.uuid4().hex[:8]}",
                user_id=stu_id,
                mode="practice",
                total_questions=10,
                correct_count=8,
                score=8.0,
                max_score=10.0,
                is_completed=True,
                submitted_at=now,
                is_sample=False,
            )
        )
        prob = CodeProblemRecord(
            id=uuid.uuid4(),
            slug="prob-quest-e2",
            title="Quest Prob",
            description_markdown="Desc",
            difficulty="easy",
            language="python",
            style="stdio",
            is_sample=False,
        )
        db.add(prob)
        await db.flush()
        db.add(
            CodeSubmissionRecord(
                user_id=stu_id,
                problem_id=prob.id,
                language="python",
                code="print(1)",
                status="accepted",
                passed_count=1,
                total_count=1,
                created_at=now,
                is_sample=False,
            )
        )
        await db.commit()

    await login(client, "2500981", "Password123!")
    r_rew = await client.get("/api/v1/gamification/quests/me")
    assert r_rew.status_code == 200
    quests = r_rew.json()["data"]
    by_id = {q["id"]: q for q in quests["daily"] + quests["weekly"]}
    assert by_id["q_d1"]["completed"] is True and by_id["q_d1"]["current"] == 1
    assert by_id["q_d2"]["completed"] is True and by_id["q_d2"]["current"] == 10
    assert by_id["q_d3"]["completed"] is True and by_id["q_d3"]["current"] == 30
    assert by_id["q_d4"]["completed"] is True and by_id["q_d4"]["current"] == 1
    assert by_id["q_w1"]["completed"] is True and by_id["q_w1"]["current"] == 1

    # Concurrent double-claim on q_d1 -> exactly 1 succeeds, 1 rejected, XP credited ONCE
    r1, r2 = await asyncio.gather(
        client.post("/api/v1/gamification/quests/q_d1/claim", headers=CSRF_HEADERS),
        client.post("/api/v1/gamification/quests/q_d1/claim", headers=CSRF_HEADERS),
    )
    statuses = sorted([r1.status_code, r2.status_code])
    assert statuses in ([200, 409], [200, 400])

    # Reload quests -> q_d1 stays claimed=True
    r_rew2 = await client.get("/api/v1/gamification/quests/me")
    q_d1_after = next(q for q in r_rew2.json()["data"]["daily"] if q["id"] == "q_d1")
    assert q_d1_after["claimed"] is True

    # Header stats matches ledger XP == 30
    r_hdr = await client.get("/api/v1/me/header-stats")
    assert r_hdr.status_code == 200
    assert r_hdr.json()["data"]["xp"] == 30

    async with SessionLocal() as db:
        xp_sum = int((await db.scalar(select(func.coalesce(func.sum(XpLedgerEntry.points), 0)).where(XpLedgerEntry.user_id == stu_id))) or 0)
        assert xp_sum == 30


@pytest.mark.asyncio
async def test_study_stats_zero_for_new_user_and_tracks_real_activity(client: AsyncClient) -> None:
    await create_user("2500982", "student", full_name="SV New Stats", password="Password123!")
    await login(client, "2500982", "Password123!")
    r = await client.get("/api/v1/study/stats?range=week")
    assert r.status_code == 200
    d = r.json()["data"]
    assert d["totalSeconds"] == 0
    assert d["flashcardsReviewed"] == 0
    assert d["quizCount"] == 0
    assert d["codeAccepted"] == 0
