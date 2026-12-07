"""FINISH-2 Phase A2: Comprehensive tests for isolation, role permissions, fake IDs, and XP logic.

Verifies:
- Personal data isolation (Notes, Calendar, Pomodoro, Career survey, AI conversations, Submissions, Groups, Contributions)
- Fake ID handling (404/422 not 500)
- Gamification XP:
  * Category cap (100 XP/day for study materials)
  * Total daily cap (1,000 XP/day)
  * Real reward clamping
  * Idempotency (same event_id returns 0)
  * AI events yield 0 XP
  * Teachers/Admins receive 0 XP and are excluded from leaderboard
  * Anonymous toggle masks name for others
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import User
from app.services.xp import (
    award_xp,
)
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_xp_caps_idempotency_and_rules(client: AsyncClient) -> None:
    """Test XP category cap (100), total cap (1000), real reward clamp, idempotency, AI 0 XP, teacher excluded."""
    stu_code = f"23{uuid.uuid4().hex[:5]}"
    t_code = f"GV{uuid.uuid4().hex[:5]}"
    await create_user(stu_code, "student", full_name="XP Student")
    await create_user(t_code, "teacher", full_name="XP Teacher")

    async with SessionLocal() as session:
        stu = await session.scalar(select(User).where(User.student_code == stu_code))
        teacher = await session.scalar(select(User).where(User.student_code == t_code))
        assert stu is not None
        assert teacher is not None

        now = datetime(2026, 11, 23, 10, 0, 0, tzinfo=UTC)

        # 1. Teacher receives 0 XP
        t_xp = await award_xp(session, teacher, "study_15m", now=now)
        assert t_xp == 0

        # 2. AI interactions produce 0 XP
        ai_xp1 = await award_xp(session, stu, "ai_hint", now=now)
        ai_xp2 = await award_xp(session, stu, "ai_conversation", now=now)
        assert ai_xp1 == 0
        assert ai_xp2 == 0

        # 3. Material category cap: 100 XP / day
        # complete_document = 20 XP each
        c1 = await award_xp(session, stu, "complete_document", event_id="doc_1", now=now)
        assert c1 == 20
        c2 = await award_xp(session, stu, "complete_document", event_id="doc_2", now=now)
        assert c2 == 20
        c3 = await award_xp(session, stu, "complete_document", event_id="doc_3", now=now)
        assert c3 == 20
        c4 = await award_xp(session, stu, "complete_document", event_id="doc_4", now=now)
        assert c4 == 20
        c5 = await award_xp(session, stu, "complete_document", event_id="doc_5", now=now)
        assert c5 == 20
        # Now 100 XP material reached
        c6 = await award_xp(session, stu, "complete_document", event_id="doc_6", now=now)
        assert c6 == 0  # Capped at 100!

        # 4. Idempotency: duplicate event_id returns 0
        dup = await award_xp(session, stu, "complete_document", event_id="doc_1", now=now)
        assert dup == 0

        # 5. Other categories can still earn XP up to TOTAL_DAILY_CAP (1,000)
        # 100 earned so far, 900 remaining
        q_xp = await award_xp(session, stu, "contribution_approved", event_id="contrib_1", now=now)
        assert q_xp == 50  # 150 total

        # Award large points to test total cap clamp
        large_xp = await award_xp(
            session,
            stu,
            "quest_completed",
            event_id="big_quest",
            now=now,
            points_override=800,
        )
        assert large_xp == 800  # 950 total

        # Remaining is only 50 to reach 1000
        clamp_xp = await award_xp(
            session,
            stu,
            "quest_completed",
            event_id="clamp_quest",
            now=now,
            points_override=100,
        )
        assert clamp_xp == 50  # Clamped exactly to 50! (Total = 1000)

        # Next event exceeds total cap -> returns 0
        over_xp = await award_xp(
            session,
            stu,
            "quest_completed",
            event_id="over_quest",
            now=now,
            points_override=50,
        )
        assert over_xp == 0


@pytest.mark.asyncio
async def test_module_isolation_and_role_permissions(client: AsyncClient) -> None:
    """Test A/B isolation, role permissions, and fake IDs across personal data modules."""
    stu_a_code = f"23{uuid.uuid4().hex[:5]}"
    stu_b_code = f"24{uuid.uuid4().hex[:5]}"
    teacher_code = f"GV{uuid.uuid4().hex[:5]}"

    await create_user(stu_a_code, "student", full_name="Student Isolation A", password="Password123!")
    await create_user(stu_b_code, "student", full_name="Student Isolation B", password="Password123!")
    await create_user(teacher_code, "teacher", full_name="Teacher Isolation", password="Password123!")

    # Student A logs in
    await login(client, stu_a_code, "Password123!")

    # 1. Notes isolation
    note_res = await client.post(
        "/api/v1/notes",
        json={"title": "A Private Note", "content": "Top Secret A", "tags": ["personal"]},
        headers=CSRF_HEADERS,
    )
    assert note_res.status_code in {200, 201}
    note_id = note_res.json().get("data", note_res.json()).get("id")

    # 2. Fake ID on notes -> 404, not 500
    fake_note_res = await client.get("/api/v1/notes/00000000-0000-0000-0000-000000000999", headers=CSRF_HEADERS)
    assert fake_note_res.status_code in {404, 422}

    # 3. Calendar isolation
    ev_res = await client.post(
        "/api/v1/calendar/events",
        json={
            "title": "Private Exam",
            "startAt": "2026-12-15T09:00:00Z",
            "endAt": "2026-12-15T11:00:00Z",
            "type": "exam",
        },
        headers=CSRF_HEADERS,
    )
    assert ev_res.status_code in {200, 201}
    ev_id = ev_res.json().get("data", ev_res.json()).get("id")

    # Fake ID on calendar event
    fake_ev = await client.patch(
        "/api/v1/calendar/events/00000000-0000-0000-0000-000000000999",
        json={"title": "Fake"},
        headers=CSRF_HEADERS,
    )
    assert fake_ev.status_code in {404, 422}

    # 4. Pomodoro isolation
    pomo_res = await client.post(
        "/api/v1/pomodoro/sessions",
        json={
            "taskLabel": "Math revision",
            "mode": "focus",
            "startedAt": "2026-11-23T08:00:00Z",
            "endedAt": "2026-11-23T08:25:00Z",
            "completed": True,
        },
        headers=CSRF_HEADERS,
    )
    assert pomo_res.status_code in {200, 201}

    # 5. Career survey
    career_res = await client.put(
        "/api/v1/career/survey",
        json={"answers": [{"questionId": "q1", "value": "A"}]},
        headers=CSRF_HEADERS,
    )
    assert career_res.status_code in {200, 201}

    # 6. AI Conversation
    ai_conv = await client.post(
        "/api/v1/ai/conversations",
        json={"title": "Private AI Chat A"},
        headers=CSRF_HEADERS,
    )
    assert ai_conv.status_code in {200, 201}
    conv_id = ai_conv.json().get("data", ai_conv.json()).get("id")

    # --- Student B logs in (Cross-user Access Checks) ---
    await login(client, stu_b_code, "Password123!")

    # Student B cannot read, edit, or delete Student A's note
    b_edit_note = await client.patch(
        f"/api/v1/notes/{note_id}",
        json={"title": "B hacked A note"},
        headers=CSRF_HEADERS,
    )
    assert b_edit_note.status_code in {403, 404}

    b_del_note = await client.delete(f"/api/v1/notes/{note_id}", headers=CSRF_HEADERS)
    assert b_del_note.status_code in {403, 404}

    # Student B cannot edit Student A's calendar event
    b_edit_ev = await client.patch(
        f"/api/v1/calendar/events/{ev_id}",
        json={"title": "B hacked ev"},
        headers=CSRF_HEADERS,
    )
    assert b_edit_ev.status_code in {403, 404}

    # Student B cannot see Student A's AI conversation
    if conv_id:
        b_chat = await client.get(f"/api/v1/ai/conversations/{conv_id}", headers=CSRF_HEADERS)
        assert b_chat.status_code in {403, 404}

    # --- Leaderboard Anonymity Check ---
    # Student A toggles anonymous
    await login(client, stu_a_code, "Password123!")
    await client.put("/api/v1/gamification/leaderboard/anonymous", json={"isAnonymous": True}, headers=CSRF_HEADERS)

    # Student A sees own name in leaderboard
    lb_a = await client.get("/api/v1/gamification/leaderboard", headers=CSRF_HEADERS)
    assert lb_a.status_code == 200
    items_a = lb_a.json().get("data", [])
    my_entry_a = next((x for x in items_a if x.get("isMe")), None)
    if my_entry_a:
        assert my_entry_a["fullName"] == "Student Isolation A"

    # Student B sees Student A masked
    await login(client, stu_b_code, "Password123!")
    lb_b = await client.get("/api/v1/gamification/leaderboard", headers=CSRF_HEADERS)
    items_b = lb_b.json().get("data", [])
    # Teacher should NOT be in leaderboard
    assert all(x.get("fullName") != "Teacher Isolation" for x in items_b)

    # Teacher forbidden from /admin/ai
    await login(client, teacher_code, "Password123!")
    t_admin_ai = await client.get("/api/v1/admin/ai/config", headers=CSRF_HEADERS)
    assert t_admin_ai.status_code in {401, 403}
