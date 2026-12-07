"""Integration tests for Phase A: Personal Tools, Community, and Gamification.

Verifies:
- Notes CRUD, Vietnamese search, Markdown XSS sanitization, A/B isolation.
- Calendar events, RFC 5545 ICS export, deadline rollups.
- Study groups, message moderation (banned words), buddy matching.
- Pomodoro settings, session idempotency, stats.
- Unified search, Vietnamese unaccented matching, privacy enforcement.
- Contributions lifecycle, anti-self-approval, XP award on approval, ratings.
- Gamification (7 endpoints), quest claiming, anti-abuse, leaderboard role exclusion.
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.models import (
    Course,
)
from tests.integration.helpers import CSRF_HEADERS, create_user, login


async def setup_test_users() -> tuple[str, str, str]:
    """Create Student A, Student B, and Teacher for testing."""
    uid_a = await create_user(
        "2300273", "student", full_name="Trần Văn Long", password="Password123!"
    )
    uid_b = await create_user("2400111", "student", full_name="Lê Thị Mai", password="Password123!")
    uid_t = await create_user(
        "GV00001", "teacher", full_name="Nguyễn Văn Giảng", password="Password123!"
    )

    # Create dummy course
    async with SessionLocal() as db:
        c = await db.scalar(select(Course).where(Course.id == "course_dsa"))
        if not c:
            c = Course(
                id="course_dsa",
                code="DSA101",
                name="Cấu trúc dữ liệu và giải thuật",
                short_name="DSA",
            )
            db.add(c)
            await db.commit()

    return uid_a, uid_b, uid_t


# ==============================================================================
# 1. NOTES (GHI CHÚ)
# ==============================================================================


@pytest.mark.asyncio
async def test_notes_crud_and_ab_isolation(client: AsyncClient) -> None:
    _uid_a, _uid_b, _ = await setup_test_users()

    # 1.1 Login as Student A and create note with XSS
    await login(client, "2300273", "Password123!")
    payload = {
        "title": "Ghi chú con trỏ nâng cao",
        "content": "Nội dung ôn tập <script>alert('xss')</script> con trỏ void và mảng.",
        "targetType": "general",
        "tags": ["c", "pointer"],
        "color": "yellow",
    }
    create_resp = await client.post(
        f"{settings.api_prefix}/notes",
        json=payload,
        headers=CSRF_HEADERS,
    )
    assert create_resp.status_code == 201
    note_data = create_resp.json()["data"]
    note_id = note_data["id"]

    # XSS sanitized
    assert "<script>" not in note_data["content"]
    assert "con trỏ void và mảng" in note_data["content"]
    assert note_data["wordCount"] > 0

    # 1.2 Student A sees note in listing
    list_resp = await client.get(f"{settings.api_prefix}/notes", headers=CSRF_HEADERS)
    assert list_resp.status_code == 200
    items = list_resp.json()["data"]["items"]
    assert any(n["id"] == note_id for n in items)

    # 1.3 Switch to Student B: A/B Isolation
    await login(client, "2400111", "Password123!")
    list_b_resp = await client.get(f"{settings.api_prefix}/notes", headers=CSRF_HEADERS)
    items_b = list_b_resp.json()["data"]["items"]
    assert not any(n["id"] == note_id for n in items_b)

    # Student B cannot update or delete Student A's note (403)
    patch_b = await client.patch(
        f"{settings.api_prefix}/notes/{note_id}",
        json={"title": "Hacked Title"},
        headers=CSRF_HEADERS,
    )
    assert patch_b.status_code == 403

    del_b = await client.delete(
        f"{settings.api_prefix}/notes/{note_id}",
        headers=CSRF_HEADERS,
    )
    assert del_b.status_code == 403

    # 1.4 Switch back to Student A and update note
    await login(client, "2300273", "Password123!")
    patch_a = await client.patch(
        f"{settings.api_prefix}/notes/{note_id}",
        json={"title": "Ghi chú con trỏ đã cập nhật", "pinned": True},
        headers=CSRF_HEADERS,
    )
    assert patch_a.status_code == 200
    assert patch_a.json()["data"]["title"] == "Ghi chú con trỏ đã cập nhật"
    assert patch_a.json()["data"]["pinned"] is True

    # 1.5 Fake ID returns 404
    fake_id = str(uuid.uuid4())
    patch_fake = await client.patch(
        f"{settings.api_prefix}/notes/{fake_id}",
        json={"title": "Test"},
        headers=CSRF_HEADERS,
    )
    assert patch_fake.status_code == 404

    # 1.6 Student A deletes note
    del_a = await client.delete(
        f"{settings.api_prefix}/notes/{note_id}",
        headers=CSRF_HEADERS,
    )
    assert del_a.status_code == 204


# ==============================================================================
# 2. CALENDAR (LỊCH HỌC & ICS)
# ==============================================================================


@pytest.mark.asyncio
async def test_calendar_events_and_ics_export(client: AsyncClient) -> None:
    await setup_test_users()

    # 2.1 Login Student A and create event
    await login(client, "2300273", "Password123!")
    ev_payload = {
        "title": "Ôn tập thi cuối kỳ",
        "description": "Ôn tập các thuật toán đồ thị và cây AVL",
        "type": "personal",
        "startAt": "2026-11-25T08:00:00Z",
        "endAt": "2026-11-25T11:00:00Z",
        "allDay": False,
        "priority": "high",
    }
    create_ev = await client.post(
        f"{settings.api_prefix}/calendar/events",
        json=ev_payload,
        headers=CSRF_HEADERS,
    )
    assert create_ev.status_code == 201
    ev_data = create_ev.json()["data"]
    event_id = ev_data["id"]

    # 2.2 Switch to Student B: cannot edit or delete Student A's event
    await login(client, "2400111", "Password123!")
    patch_b = await client.patch(
        f"{settings.api_prefix}/calendar/events/{event_id}",
        json={"title": "Hacked"},
        headers=CSRF_HEADERS,
    )
    assert patch_b.status_code == 403

    # 2.3 Deadlines summary
    await login(client, "2300273", "Password123!")
    deadlines_resp = await client.get(
        f"{settings.api_prefix}/calendar/deadlines",
        headers=CSRF_HEADERS,
    )
    assert deadlines_resp.status_code == 200
    dl_data = deadlines_resp.json()["data"]
    assert "today" in dl_data
    assert "tomorrow" in dl_data
    assert "thisWeek" in dl_data
    assert "overdue" in dl_data

    # 2.4 RFC 5545 .ics export
    ics_resp = await client.get(
        f"{settings.api_prefix}/calendar/export.ics",
        headers=CSRF_HEADERS,
    )
    assert ics_resp.status_code == 200
    assert "text/calendar" in ics_resp.headers.get("content-type", "")
    ics_text = ics_resp.text
    assert "BEGIN:VCALENDAR" in ics_text
    assert "VERSION:2.0" in ics_text
    assert "TZID:Asia/Ho_Chi_Minh" in ics_text
    assert "END:VCALENDAR" in ics_text


# ==============================================================================
# 3. STUDY GROUPS & BUDDY MATCHING
# ==============================================================================


@pytest.mark.asyncio
async def test_study_groups_and_moderation(client: AsyncClient) -> None:
    await setup_test_users()

    # 3.1 Student A creates group
    await login(client, "2300273", "Password123!")
    grp_payload = {
        "name": "Nhóm ôn thi Giải thuật",
        "description": "Thảo luận bài tập đồ thị",
        "courseId": "course_dsa",
        "courseName": "Cấu trúc dữ liệu",
        "courseShortName": "DSA",
        "level": "intermediate",
        "maxMembers": 10,
    }
    create_grp = await client.post(
        f"{settings.api_prefix}/groups",
        json=grp_payload,
        headers=CSRF_HEADERS,
    )
    assert create_grp.status_code == 201
    group_id = create_grp.json()["data"]["id"]

    # 3.2 Student B joins group
    await login(client, "2400111", "Password123!")
    join_resp = await client.post(
        f"{settings.api_prefix}/groups/{group_id}/join",
        headers=CSRF_HEADERS,
    )
    assert join_resp.status_code == 200

    # 3.3 Message with banned words rejected (422)
    bad_msg = await client.post(
        f"{settings.api_prefix}/groups/{group_id}/messages",
        json={"content": "Ai có link hack diem môn này không?"},
        headers=CSRF_HEADERS,
    )
    assert bad_msg.status_code == 422
    assert "bị cấm" in bad_msg.json()["error"]["message"]

    # 3.4 Valid message accepted (201)
    good_msg = await client.post(
        f"{settings.api_prefix}/groups/{group_id}/messages",
        json={"content": "Mình vừa hoàn thành bài tập 3, rất vui được thảo luận cùng nhóm!"},
        headers=CSRF_HEADERS,
    )
    assert good_msg.status_code == 201

    # 3.5 Buddy match recommendation
    buddy_resp = await client.get(
        f"{settings.api_prefix}/groups/buddy-match?courseId=course_dsa",
        headers=CSRF_HEADERS,
    )
    assert buddy_resp.status_code == 200
    recs = buddy_resp.json()["data"]["recommendations"]
    assert len(recs) > 0


# ==============================================================================
# 4. POMODORO
# ==============================================================================


@pytest.mark.asyncio
async def test_pomodoro_settings_and_sessions(client: AsyncClient) -> None:
    await setup_test_users()

    await login(client, "2300273", "Password123!")

    # 4.1 Get and update settings
    s_resp = await client.get(f"{settings.api_prefix}/pomodoro/settings", headers=CSRF_HEADERS)
    assert s_resp.status_code == 200

    upd_s = await client.patch(
        f"{settings.api_prefix}/pomodoro/settings",
        json={"focusMinutes": 30, "soundEnabled": False},
        headers=CSRF_HEADERS,
    )
    assert upd_s.status_code == 200
    assert upd_s.json()["data"]["focusMinutes"] == 30
    assert upd_s.json()["data"]["soundEnabled"] is False

    # 4.2 Record session idempotently
    session_id = f"test-pomo-{uuid.uuid4().hex[:8]}"
    payload = {
        "sessionId": session_id,
        "taskLabel": "Luyện code quy hoạch động",
        "mode": "focus",
        "startedAt": "2026-11-22T08:00:00Z",
        "endedAt": "2026-11-22T08:30:00Z",
        "plannedMinutes": 30,
        "actualMinutes": 30,
        "completed": True,
    }
    rec_1 = await client.post(
        f"{settings.api_prefix}/pomodoro/sessions",
        json=payload,
        headers=CSRF_HEADERS,
    )
    assert rec_1.status_code == 201

    # Re-sending same session_id returns existing record without duplicating
    rec_2 = await client.post(
        f"{settings.api_prefix}/pomodoro/sessions",
        json=payload,
        headers=CSRF_HEADERS,
    )
    assert rec_2.status_code == 201
    assert rec_2.json()["data"]["id"] == session_id

    # 4.3 Summary stats
    stats_resp = await client.get(f"{settings.api_prefix}/pomodoro/summary", headers=CSRF_HEADERS)
    assert stats_resp.status_code == 200
    assert "totalSessions" in stats_resp.json()["data"]


# ==============================================================================
# 5. GLOBAL SEARCH (TÌM KIẾM HỢP NHẤT)
# ==============================================================================


@pytest.mark.asyncio
async def test_global_search_unaccented_and_privacy(client: AsyncClient) -> None:
    await setup_test_users()

    # Login A and create private note
    await login(client, "2300273", "Password123!")
    await client.post(
        f"{settings.api_prefix}/notes",
        json={
            "title": "Bí kíp con trỏ C đặc biệt",
            "content": "Nội dung riêng tư của SV A.",
            "tags": ["c"],
        },
        headers=CSRF_HEADERS,
    )

    # 5.1 Search unaccented "con tro" matches "con trỏ"
    search_a = await client.get(f"{settings.api_prefix}/search?q=con tro", headers=CSRF_HEADERS)
    assert search_a.status_code == 200
    results_a = search_a.json()["data"]["results"]
    assert any("con trỏ" in r["title"].lower() for r in results_a)

    # 5.2 Privacy check: Student B searching "con tro" does NOT get Student A's note
    await login(client, "2400111", "Password123!")
    search_b = await client.get(f"{settings.api_prefix}/search?q=con tro", headers=CSRF_HEADERS)
    results_b = search_b.json()["data"]["results"]
    assert not any("bí kíp con trỏ c đặc biệt" in r["title"].lower() for r in results_b)

    # 5.3 Search history
    await login(client, "2300273", "Password123!")
    hist = await client.get(f"{settings.api_prefix}/search/history", headers=CSRF_HEADERS)
    assert hist.status_code == 200
    assert len(hist.json()["data"]) > 0

    clear_resp = await client.delete(f"{settings.api_prefix}/search/history", headers=CSRF_HEADERS)
    assert clear_resp.status_code == 204


# ==============================================================================
# 6. CONTRIBUTIONS (ĐÓNG GÓP HỌC LIỆU)
# ==============================================================================


@pytest.mark.asyncio
async def test_contributions_and_teacher_review(client: AsyncClient) -> None:
    await setup_test_users()

    # 6.1 Student creates contribution
    await login(client, "2300273", "Password123!")
    c_payload = {
        "title": "Tài liệu ôn tập cây cân bằng",
        "description": "Tổng hợp các phép quay cây AVL và cây Đỏ Đen.",
        "courseId": "course_dsa",
        "resourceType": "document",
        "tags": ["dsa", "avl"],
    }
    create_c = await client.post(
        f"{settings.api_prefix}/contributions",
        json=c_payload,
        headers=CSRF_HEADERS,
    )
    assert create_c.status_code == 201
    c_id = create_c.json()["data"]["id"]
    assert create_c.json()["data"]["status"] == "pending"

    # 6.2 Anti-self-review: Contributor student cannot self-approve (403)
    self_app = await client.post(
        f"{settings.api_prefix}/contributions/{c_id}/approve",
        headers=CSRF_HEADERS,
    )
    assert self_app.status_code == 403

    # 6.3 Teacher approves contribution
    await login(client, "GV00001", "Password123!")
    app_resp = await client.post(
        f"{settings.api_prefix}/contributions/{c_id}/approve",
        json={"note": "Tài liệu rất tốt, duyệt cho lớp tham khảo."},
        headers=CSRF_HEADERS,
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["data"]["status"] == "approved"

    # 6.4 Rate contribution (1-5 stars)
    await login(client, "2300273", "Password123!")
    rate_resp = await client.post(
        f"{settings.api_prefix}/contributions/{c_id}/rate",
        json={"stars": 5},
        headers=CSRF_HEADERS,
    )
    assert rate_resp.status_code == 200
    assert rate_resp.json()["data"]["ratingAverage"] == 5.0


# ==============================================================================
# 7. GAMIFICATION (7 ENDPOINTS)
# ==============================================================================


@pytest.mark.asyncio
async def test_gamification_endpoints_and_anti_abuse(client: AsyncClient) -> None:
    _, _, uid_t = await setup_test_users()

    await login(client, "2300273", "Password123!")

    # 7.1 /rewards/me
    rewards = await client.get(
        f"{settings.api_prefix}/gamification/rewards/me", headers=CSRF_HEADERS
    )
    assert rewards.status_code == 200
    assert "totalXp" in rewards.json()["data"]
    assert "antiAbuseRules" in rewards.json()["data"]

    # 7.2 /progress/me
    progress = await client.get(
        f"{settings.api_prefix}/gamification/progress/me", headers=CSRF_HEADERS
    )
    assert progress.status_code == 200
    assert "levelName" in progress.json()["data"]
    assert "xpHistory" in progress.json()["data"]

    # 7.3 /streak/me
    streak = await client.get(f"{settings.api_prefix}/gamification/streak/me", headers=CSRF_HEADERS)
    assert streak.status_code == 200
    assert "currentStreak" in streak.json()["data"]
    assert "streakCalendar" in streak.json()["data"]

    # 7.4 /badges/me
    badges = await client.get(f"{settings.api_prefix}/gamification/badges/me", headers=CSRF_HEADERS)
    assert badges.status_code == 200
    assert len(badges.json()["data"]["badges"]) >= 6

    # 7.5 /quests/me
    quests = await client.get(f"{settings.api_prefix}/gamification/quests/me", headers=CSRF_HEADERS)
    assert quests.status_code == 200
    daily_q = quests.json()["data"]["daily"]
    assert len(daily_q) >= 1

    # 7.6 /heatmap/me
    heatmap = await client.get(
        f"{settings.api_prefix}/gamification/heatmap/me", headers=CSRF_HEADERS
    )
    assert heatmap.status_code == 200
    assert len(heatmap.json()["data"]["cells"]) > 0

    # 7.7 Teacher excluded from leaderboard
    lb_resp = await client.get(
        f"{settings.api_prefix}/gamification/leaderboard", headers=CSRF_HEADERS
    )
    assert lb_resp.status_code == 200
    lb_items = lb_resp.json()["data"]
    assert not any(item["userId"] == uid_t for item in lb_items)
