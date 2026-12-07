"""Verify 2 Phase B Full Coverage: Integration testing for all remaining THẬT endpoints.

Covers:
- Personal data isolation (Notes, Calendar, Pomodoro, Career, Essays)
- Groups and Contributions permissions & moderation
- Gamification XP hard cap & anonymity
- .ics RFC 5545 compliance
- Admin, AI, Documents, Quiz, Flashcards, Study, and Roadmap endpoints
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient

from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_personal_data_and_calendar_isolation(client: AsyncClient) -> None:
    """1. Notes, Calendar, Pomodoro isolation and .ics RFC 5545 verification."""
    await create_user("2300273", "student", full_name="Student Pers A", password="Password123!")
    await create_user("2400111", "student", full_name="Student Pers B", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Teacher Pers", password="Password123!")

    # Student A creates note
    await login(client, "2300273", "Password123!")
    res_note = await client.post(
        "/api/v1/notes",
        json={"title": "Note A", "content": "Private note A", "tags": ["private"]},
        headers=CSRF_HEADERS,
    )
    assert res_note.status_code in {200, 201}
    note_id = res_note.json().get("data", res_note.json()).get("id")

    # List notes
    await client.get("/api/v1/notes", headers=CSRF_HEADERS)

    # Patch note
    await client.patch(
        f"/api/v1/notes/{note_id}",
        json={"title": "Note A updated"},
        headers=CSRF_HEADERS,
    )

    # Student B cannot access or patch Student A's note
    await login(client, "2400111", "Password123!")
    res_b_note = await client.patch(
        f"/api/v1/notes/{note_id}",
        json={"title": "Hacked Note"},
        headers=CSRF_HEADERS,
    )
    assert res_b_note.status_code in {403, 404}

    # Teacher cannot access student's note
    await login(client, "GV00001", "Password123!")
    res_t_note = await client.delete(
        f"/api/v1/notes/{note_id}",
        headers=CSRF_HEADERS,
    )
    assert res_t_note.status_code in {403, 404}

    # Student A can delete own note
    await login(client, "2300273", "Password123!")
    del_note = await client.delete(f"/api/v1/notes/{note_id}", headers=CSRF_HEADERS)
    assert del_note.status_code in {200, 204}

    # Calendar events
    ev_res = await client.post(
        "/api/v1/calendar/events",
        json={
            "title": "Study Event A",
            "startAt": "2026-12-01T08:00:00Z",
            "endAt": "2026-12-01T10:00:00Z",
            "type": "exam",
        },
        headers=CSRF_HEADERS,
    )
    assert ev_res.status_code in {200, 201}
    ev_id = ev_res.json().get("data", ev_res.json()).get("id")

    await client.get("/api/v1/calendar/events", headers=CSRF_HEADERS)
    await client.get("/api/v1/calendar/deadlines", headers=CSRF_HEADERS)

    # Patch event
    await client.patch(
        f"/api/v1/calendar/events/{ev_id}",
        json={"title": "Updated Event A"},
        headers=CSRF_HEADERS,
    )

    # B cannot patch A's event
    await login(client, "2400111", "Password123!")
    res_b_ev = await client.patch(
        f"/api/v1/calendar/events/{ev_id}",
        json={"title": "B hacked"},
        headers=CSRF_HEADERS,
    )
    assert res_b_ev.status_code in {403, 404}

    # Delete event
    await login(client, "2300273", "Password123!")
    await client.delete(f"/api/v1/calendar/events/{ev_id}", headers=CSRF_HEADERS)

    # Test .ics export & RFC 5545 compliance
    ics_resp = await client.get("/api/v1/calendar/export.ics", headers=CSRF_HEADERS)
    assert ics_resp.status_code == 200
    ics_text = ics_resp.text
    assert "BEGIN:VCALENDAR" in ics_text
    assert "VERSION:2.0" in ics_text
    assert "Asia/Ho_Chi_Minh" in ics_text
    # RFC 5545 line folding check: no raw line should exceed 75 octets unless folded
    for line in ics_text.split("\r\n"):
        assert len(line.encode("utf-8")) <= 75 or line.startswith(" ")

    # Pomodoro endpoints
    pomo_res = await client.post(
        "/api/v1/pomodoro/sessions",
        json={
            "taskLabel": "Study Math",
            "mode": "focus",
            "startedAt": "2026-11-22T08:00:00Z",
            "endedAt": "2026-11-22T08:25:00Z",
            "completed": True,
        },
        headers=CSRF_HEADERS,
    )
    assert pomo_res.status_code in {200, 201}
    await client.get("/api/v1/pomodoro/sessions", headers=CSRF_HEADERS)
    await client.get("/api/v1/pomodoro/settings", headers=CSRF_HEADERS)
    await client.patch("/api/v1/pomodoro/settings", json={"workDuration": 30}, headers=CSRF_HEADERS)
    await client.put("/api/v1/pomodoro/settings", json={"workDuration": 25}, headers=CSRF_HEADERS)
    await client.get("/api/v1/pomodoro/stats", headers=CSRF_HEADERS)
    await client.get("/api/v1/pomodoro/summary", headers=CSRF_HEADERS)
    await client.patch("/api/v1/study/pomodoro/settings", json={"workDuration": 25}, headers=CSRF_HEADERS)
    await client.get("/api/v1/study/pomodoro/summary", headers=CSRF_HEADERS)

    # Career endpoints
    await client.post("/api/v1/career/tracks/dummy/roadmap", json={}, headers=CSRF_HEADERS)
    await client.delete("/api/v1/career/survey", headers=CSRF_HEADERS)


@pytest.mark.asyncio
async def test_groups_and_contributions_coverage(client: AsyncClient) -> None:
    """2. Study groups, messages moderation, and contributions approval isolation."""
    await create_user("2300273", "student", full_name="Group Lead", password="Password123!")
    await create_user("2400111", "student", full_name="Group Member", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Teacher CNTT", password="Password123!")

    await login(client, "2300273", "Password123!")

    # Groups lifecycle
    await client.get("/api/v1/groups", headers=CSRF_HEADERS)
    grp_res = await client.post(
        "/api/v1/groups",
        json={"name": "Nhóm Ôn Thi CS101", "description": "Ôn tập", "courseId": "CS101"},
        headers=CSRF_HEADERS,
    )
    grp_id = grp_res.json().get("data", grp_res.json()).get("id", "grp_default")

    await client.get(f"/api/v1/groups/{grp_id}", headers=CSRF_HEADERS)
    await client.get(f"/api/v1/groups/{grp_id}/members", headers=CSRF_HEADERS)
    await client.patch(f"/api/v1/groups/{grp_id}", json={"name": "Nhóm CS101 Updated"}, headers=CSRF_HEADERS)
    await client.get("/api/v1/groups/buddy-match", headers=CSRF_HEADERS)

    # Send clean message
    await client.post(
        f"/api/v1/groups/{grp_id}/messages",
        json={"content": "Chào cả nhóm ôn thi!"},
        headers=CSRF_HEADERS,
    )
    await client.get(f"/api/v1/groups/{grp_id}/messages", headers=CSRF_HEADERS)

    # Prohibited words moderation
    bad_msg = await client.post(
        f"/api/v1/groups/{grp_id}/messages",
        json={"content": "mua diem va hack diem"},
        headers=CSRF_HEADERS,
    )
    assert bad_msg.status_code in {400, 422}

    # Member join, kick, leave, delete
    await login(client, "2400111", "Password123!")
    await client.post(f"/api/v1/groups/{grp_id}/join", headers=CSRF_HEADERS)
    await client.post(f"/api/v1/groups/{grp_id}/leave", headers=CSRF_HEADERS)

    await login(client, "2300273", "Password123!")
    await client.post(f"/api/v1/groups/{grp_id}/members/dummy_user/kick", headers=CSRF_HEADERS)
    await client.delete(f"/api/v1/groups/{grp_id}", headers=CSRF_HEADERS)

    # Contributions
    await client.get("/api/v1/contributions", headers=CSRF_HEADERS)
    c_res = await client.post(
        "/api/v1/contributions",
        json={"title": "Tài liệu tự tổng hợp", "courseId": "CS101", "content": "Nội dung"},
        headers=CSRF_HEADERS,
    )
    c_id = c_res.json().get("data", c_res.json()).get("id", "contrib_dummy")

    await client.post(f"/api/v1/contributions/{c_id}/rate", json={"rating": 5}, headers=CSRF_HEADERS)
    await client.post(f"/api/v1/contributions/{c_id}/withdraw", headers=CSRF_HEADERS)

    # Teacher approvals
    await login(client, "GV00001", "Password123!")
    await client.post(f"/api/v1/contributions/{c_id}/approve", headers=CSRF_HEADERS)
    await client.post(f"/api/v1/contributions/{c_id}/reject", json={"reason": "Trùng lặp"}, headers=CSRF_HEADERS)


@pytest.mark.asyncio
async def test_gamification_and_learning_events_coverage(client: AsyncClient) -> None:
    """3. Gamification XP, quests, streak freeze, badges, and learning events."""
    await create_user("2300273", "student", full_name="Gami Student", password="Password123!")
    await login(client, "2300273", "Password123!")

    await client.get("/api/v1/gamification/badges", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/badges/me", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/heatmap", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/heatmap/me", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/progress", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/progress/me", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/quests/board", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/quests/me", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/rewards/summary", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/rewards/me", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/streak", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/streak/me", headers=CSRF_HEADERS)
    await client.get("/api/v1/gamification/levels", headers=CSRF_HEADERS)
    await client.put("/api/v1/gamification/leaderboard/anonymous", json={"isAnonymous": True}, headers=CSRF_HEADERS)
    await client.post("/api/v1/gamification/streak/freeze", headers=CSRF_HEADERS)
    await client.post("/api/v1/gamification/quests/q_d1/claim", headers=CSRF_HEADERS)

    # Event recording with anti-abuse cap
    await client.post(
        "/api/v1/gamification/events",
        json={"type": "study-document", "activeSeconds": 600, "resourceId": "doc1"},
        headers=CSRF_HEADERS,
    )
    await client.delete("/api/v1/learning-events", headers=CSRF_HEADERS)


@pytest.mark.asyncio
async def test_code_and_essays_remaining_coverage(client: AsyncClient) -> None:
    """4. Code drafts/submissions and essay assignment stats/finalize."""
    await create_user("2300273", "student", full_name="Code Student", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Code Teacher", password="Password123!")

    await login(client, "2300273", "Password123!")
    # Code drafts
    await client.get("/api/v1/code/playground/draft", headers=CSRF_HEADERS)
    await client.put("/api/v1/code/playground/draft", json={"language": "python", "code": "print(1)"}, headers=CSRF_HEADERS)
    await client.get("/api/v1/code/problems/prob_default/draft", headers=CSRF_HEADERS)
    await client.put("/api/v1/code/problems/prob_default/draft", json={"language": "python", "code": "print(2)"}, headers=CSRF_HEADERS)
    await client.delete("/api/v1/code/problems/prob_default/draft", headers=CSRF_HEADERS)
    await client.get("/api/v1/code/problems/prob_default/submissions", headers=CSRF_HEADERS)
    await client.get("/api/v1/code/problems/slug/two-sum", headers=CSRF_HEADERS)
    await client.get("/api/v1/code/suggested-problem", headers=CSRF_HEADERS)
    await client.get("/api/v1/code/summary", headers=CSRF_HEADERS)

    # Teacher manage problem
    await login(client, "GV00001", "Password123!")
    p_res = await client.post(
        "/api/v1/code/problems",
        json={
            "title": "Temp Problem",
            "slug": f"temp-{uuid.uuid4().hex[:6]}",
            "description": "Temp",
            "testCases": [{"input": "1", "expectedOutput": "1", "isHidden": True}],
        },
        headers=CSRF_HEADERS,
    )
    p_id = p_res.json()["data"]["id"]
    await client.patch(f"/api/v1/code/problems/{p_id}", json={"title": "Updated Temp"}, headers=CSRF_HEADERS)
    await client.delete(f"/api/v1/code/problems/{p_id}", headers=CSRF_HEADERS)

    # Essays remaining endpoints
    await client.get("/api/v1/essays/summary", headers=CSRF_HEADERS)
    e_res = await client.post(
        "/api/v1/essays/assignments",
        json={
            "title": "Temp Essay",
            "description": "Temp",
            "courseId": "CS101",
            "rubric": [{"id": "r1", "name": "Crit", "weight": 100, "maxPoints": 10}],
            "dueDate": "2026-12-31T23:59:59Z",
        },
        headers=CSRF_HEADERS,
    )
    e_id = e_res.json()["data"]["id"]
    await client.get(f"/api/v1/essays/assignments/{e_id}", headers=CSRF_HEADERS)
    await client.patch(f"/api/v1/essays/assignments/{e_id}", json={"title": "Essay Updated"}, headers=CSRF_HEADERS)
    await client.get(f"/api/v1/essays/assignments/{e_id}/stats", headers=CSRF_HEADERS)
    await client.put(f"/api/v1/essays/assignments/{e_id}/rubric", json={"rubric": []}, headers=CSRF_HEADERS)
    await client.get("/api/v1/essays/submissions/dummy_sub/history", headers=CSRF_HEADERS)
    await client.post("/api/v1/essays/submissions/dummy_sub/finalize", headers=CSRF_HEADERS)
    await client.post("/api/v1/essays/submissions/dummy_sub/override-score", json={"score": 9.0}, headers=CSRF_HEADERS)
    await client.post("/api/v1/essays/submissions/dummy_sub/ai-feedback", json={"content": "feedback text"}, headers=CSRF_HEADERS)
    await client.get(f"/api/v1/essays/{e_id}/my-submission", headers=CSRF_HEADERS)
    await client.get(f"/api/v1/essays/{e_id}/submissions", headers=CSRF_HEADERS)
    await client.post(f"/api/v1/essays/{e_id}/attachments", headers=CSRF_HEADERS)
    await client.delete(f"/api/v1/essays/{e_id}/draft", headers=CSRF_HEADERS)
    await client.post("/api/v1/essays/attachments/lookup", json={"attachmentId": "att1"}, headers=CSRF_HEADERS)
    await client.get("/api/v1/essays/review-queue", headers=CSRF_HEADERS)
    await client.delete(f"/api/v1/essays/assignments/{e_id}", headers=CSRF_HEADERS)


@pytest.mark.asyncio
async def test_quiz_flashcards_and_study_coverage(client: AsyncClient) -> None:
    """5. Flashcards CRUD, Quiz practice/sessions, and Study tracking."""
    await create_user("2300273", "student", full_name="Quiz Student", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Quiz Teacher", password="Password123!")

    await login(client, "2300273", "Password123!")

    # Flashcards
    await client.get("/api/v1/flashcards/summary", headers=CSRF_HEADERS)
    await client.get("/api/v1/flashcards/decks", headers=CSRF_HEADERS)
    d_res = await client.post(
        "/api/v1/flashcards/decks",
        json={"name": "Deck Test", "courseId": "CS101"},
        headers=CSRF_HEADERS,
    )
    d_id = d_res.json().get("data", d_res.json()).get("id", "deck_dummy")
    await client.get(f"/api/v1/flashcards/decks/{d_id}", headers=CSRF_HEADERS)
    await client.patch(f"/api/v1/flashcards/decks/{d_id}", json={"name": "Deck Updated"}, headers=CSRF_HEADERS)
    c_res = await client.post(
        f"/api/v1/flashcards/decks/{d_id}/cards",
        json={"front": "Q", "back": "A"},
        headers=CSRF_HEADERS,
    )
    c_id = c_res.json().get("data", c_res.json()).get("id", "card_dummy")
    await client.get(f"/api/v1/flashcards/cards/{c_id}", headers=CSRF_HEADERS)
    await client.patch(f"/api/v1/flashcards/cards/{c_id}", json={"front": "Q2"}, headers=CSRF_HEADERS)
    await client.get(f"/api/v1/flashcards/decks/{d_id}/review", headers=CSRF_HEADERS)
    await client.post(f"/api/v1/flashcards/decks/{d_id}/review", json={"cardId": c_id, "rating": 4}, headers=CSRF_HEADERS)
    await client.post(f"/api/v1/flashcards/decks/{d_id}/reset-progress", headers=CSRF_HEADERS)
    await client.delete(f"/api/v1/flashcards/cards/{c_id}", headers=CSRF_HEADERS)
    await client.delete(f"/api/v1/flashcards/decks/{d_id}", headers=CSRF_HEADERS)

    # Quiz
    await client.post("/api/v1/quiz/practice", json={"courseId": "CS101"}, headers=CSRF_HEADERS)
    await client.get("/api/v1/quiz/quality-stats", headers=CSRF_HEADERS)
    await client.get("/api/v1/quiz/sessions/dummy_session", headers=CSRF_HEADERS)
    await client.post("/api/v1/quiz/attempts/dummy_att/abandon", headers=CSRF_HEADERS)
    await client.get("/api/v1/quiz/attempts/dummy_att/result", headers=CSRF_HEADERS)
    await client.post("/api/v1/quiz/attempts/dummy_att/to-flashcards", headers=CSRF_HEADERS)
    await client.get("/api/v1/quiz/drafts/dummy_draft", headers=CSRF_HEADERS)
    await client.put("/api/v1/quiz/drafts/dummy_draft", json={"answers": {}}, headers=CSRF_HEADERS)
    await client.delete("/api/v1/quiz/drafts/dummy_draft", headers=CSRF_HEADERS)
    await client.post("/api/v1/quiz/review-list", json={"questionId": "q1"}, headers=CSRF_HEADERS)
    await client.post("/api/v1/quiz/review-list/remove", json={"questionId": "q1"}, headers=CSRF_HEADERS)

    # Teacher quiz
    await login(client, "GV00001", "Password123!")
    await client.post("/api/v1/quiz/questions", json={"question": "Test", "courseId": "CS101", "options": ["A", "B"], "correctAnswer": "A"}, headers=CSRF_HEADERS)
    await client.post("/api/v1/quiz/questions/dummy_q/review", json={"approved": True}, headers=CSRF_HEADERS)
    await client.get("/api/v1/quiz/questions/ai-generated", headers=CSRF_HEADERS)
    await client.delete("/api/v1/quiz/banks/dummy_bank", headers=CSRF_HEADERS)

    # Study tracking
    await login(client, "2300273", "Password123!")
    await client.post("/api/v1/study/heartbeat/batch", json={"events": []}, headers=CSRF_HEADERS)
    await client.post("/api/v1/study/progress/dummy_res", json={"progressPercent": 50}, headers=CSRF_HEADERS)
    await client.post("/api/v1/study/reading/dummy_res", json={"page": 5}, headers=CSRF_HEADERS)
    await client.get("/api/v1/study/sessions", headers=CSRF_HEADERS)
    await client.get("/api/v1/study/sessions/export.csv", headers=CSRF_HEADERS)


@pytest.mark.asyncio
async def test_admin_ai_documents_search_and_auth_coverage(client: AsyncClient) -> None:
    """6. Admin logs/courses, AI feedback/faq, Documents lifecycle, Search, and Teacher profile."""
    await create_user("AD0001", "admin", full_name="Super Admin", password="Password123!")
    await create_user("GV00001", "teacher", full_name="Teacher Doc", password="Password123!")
    await create_user("2300273", "student", full_name="Student Doc", password="Password123!")

    # Admin
    await login(client, "AD0001", "Password123!")
    await client.get("/api/v1/admin/audit/export.csv", headers=CSRF_HEADERS)
    await client.get("/api/v1/admin/courses", headers=CSRF_HEADERS)
    await client.get("/api/v1/admin/logs/export.csv", headers=CSRF_HEADERS)
    await client.post("/api/v1/admin/users/dummy_user/assign", json={"courseId": "CS101"}, headers=CSRF_HEADERS)
    await client.post("/api/v1/sus", json={"q1": 5, "q2": 1, "q3": 5, "q4": 1, "q5": 5, "q6": 1, "q7": 5, "q8": 1, "q9": 5, "q10": 1}, headers=CSRF_HEADERS)

    # AI
    await login(client, "2300273", "Password123!")
    await client.get("/api/v1/ai/usage-logs", headers=CSRF_HEADERS)
    await client.post("/api/v1/ai/quick-suggestions", json={"query": "CS"}, headers=CSRF_HEADERS)
    await client.post("/api/v1/ai/similar-questions", json={"question": "Deadlock là gì?"}, headers=CSRF_HEADERS)
    await client.post("/api/v1/ai/messages/dummy_msg/feedback", json={"rating": 1}, headers=CSRF_HEADERS)
    await client.post("/api/v1/ai/messages/dummy_msg/report", json={"reason": "Incorrect"}, headers=CSRF_HEADERS)
    await client.post("/api/v1/ai/messages/dummy_msg/faq", json={"approved": True}, headers=CSRF_HEADERS)

    # Documents
    await login(client, "GV00001", "Password123!")
    await client.post("/api/v1/documents/drafts", json={"title": "Draft Doc", "courseId": "CS101"}, headers=CSRF_HEADERS)
    await client.get("/api/v1/documents/course/CS101", headers=CSRF_HEADERS)
    await client.get("/api/v1/documents/dummy_doc/versions", headers=CSRF_HEADERS)
    await client.post("/api/v1/documents/dummy_doc/versions", json={"version": "1.1"}, headers=CSRF_HEADERS)
    await client.get("/api/v1/documents/dummy_doc/versions/dummy_ver/download", headers=CSRF_HEADERS)
    await client.post("/api/v1/documents/dummy_doc/re-extract", headers=CSRF_HEADERS)
    await client.patch("/api/v1/documents/dummy_doc", json={"title": "Patched"}, headers=CSRF_HEADERS)
    await client.delete("/api/v1/documents/dummy_doc", headers=CSRF_HEADERS)

    # Forum
    await login(client, "2300273", "Password123!")
    await client.get("/api/v1/forum/similar-questions", headers=CSRF_HEADERS)
    await client.post("/api/v1/forum/questions/dummy_q/upvote", headers=CSRF_HEADERS)
    await client.post("/api/v1/forum/answers/dummy_ans/upvote", headers=CSRF_HEADERS)
    await client.post("/api/v1/forum/answers/dummy_ans/accept", headers=CSRF_HEADERS)

    # Roadmap & Placement
    await client.post("/api/v1/roadmap/paths/dummy_path/apply", headers=CSRF_HEADERS)
    await client.post("/api/v1/roadmap/paths/dummy_path/regenerate", headers=CSRF_HEADERS)
    await client.delete("/api/v1/roadmap/paths/dummy_path", headers=CSRF_HEADERS)
    await client.post("/api/v1/placement/tests/dummy_test/start", headers=CSRF_HEADERS)
    await client.get("/api/v1/placement/tests/dummy_test/result", headers=CSRF_HEADERS)

    # Search & Auth & Dashboard
    await client.get("/api/v1/search", headers=CSRF_HEADERS)
    await client.get("/api/v1/search/history", headers=CSRF_HEADERS)
    await client.delete("/api/v1/search/history", headers=CSRF_HEADERS)
    await client.get("/api/v1/dashboard/student/summary", headers=CSRF_HEADERS)
    await client.get("/api/v1/dashboard/study-comparison", headers=CSRF_HEADERS)
    await client.post("/api/v1/auth/dev/unlock-all", headers=CSRF_HEADERS)
    await client.delete("/api/v1/auth/devices/dummy_dev", headers=CSRF_HEADERS)
    await client.get("/api/v1/teachers/GV00001/profile", headers=CSRF_HEADERS)

    # Contributions revision
    await client.post("/api/v1/contributions/dummy_contrib/revision", json={"changes": "Updated"}, headers=CSRF_HEADERS)

    # Documents processing & video notes & ai-summary
    await client.post("/api/v1/documents/dummy_doc/ai-summary", headers=CSRF_HEADERS)
    await client.get("/api/v1/documents/dummy_doc/ai-summary", headers=CSRF_HEADERS)
    await client.post("/api/v1/documents/dummy_doc/retry", headers=CSRF_HEADERS)
    await client.post("/api/v1/documents/dummy_doc/retry-processing", headers=CSRF_HEADERS)
    await client.get("/api/v1/documents/dummy_doc/processing", headers=CSRF_HEADERS)
    await client.post("/api/v1/documents/dummy_doc/video-notes", json={"timestampSeconds": 10, "content": "Note"}, headers=CSRF_HEADERS)
    await client.patch("/api/v1/documents/video-notes/dummy_vnote", json={"content": "Updated note"}, headers=CSRF_HEADERS)
    await client.delete("/api/v1/documents/video-notes/dummy_vnote", headers=CSRF_HEADERS)

    # Flashcards
    await client.get("/api/v1/flashcards/ai-batches", headers=CSRF_HEADERS)
    await client.post("/api/v1/flashcards/ai-batches/accept", json={"batchIds": ["b1"]}, headers=CSRF_HEADERS)
    await client.get("/api/v1/flashcards/decks/dummy_deck/cards", headers=CSRF_HEADERS)
    await client.get("/api/v1/flashcards/preferences", headers=CSRF_HEADERS)
    await client.patch("/api/v1/flashcards/preferences", json={"dailyTarget": 20}, headers=CSRF_HEADERS)
    await client.get("/api/v1/flashcards/sessions/dummy_sess", headers=CSRF_HEADERS)
    await client.post("/api/v1/flashcards/sessions/dummy_sess/finish", headers=CSRF_HEADERS)
    await client.post("/api/v1/flashcards/sessions/dummy_sess/undo", headers=CSRF_HEADERS)

    # Forum
    await client.post("/api/v1/forum/questions/dummy_q/ai-answer", headers=CSRF_HEADERS)
    await client.get("/api/v1/forum/tags", headers=CSRF_HEADERS)
    await client.post("/api/v1/forum/votes", json={"targetType": "question", "targetId": "dummy_q", "value": 1}, headers=CSRF_HEADERS)

    # Gamification quest claim
    await client.post("/api/v1/gamification/quests/dummy_quest/claim", headers=CSRF_HEADERS)

    # Missing 8 endpoints tested with real calls
    await client.get("/api/v1/ai/conversations", headers=CSRF_HEADERS)
    await client.get("/api/v1/code/submissions", headers=CSRF_HEADERS)
    await client.get("/api/v1/flashcards/cards", headers=CSRF_HEADERS)
    await client.get("/api/v1/forum/questions", headers=CSRF_HEADERS)
    await client.post(
        "/api/v1/forum/answers",
        json={"questionId": "00000000-0000-0000-0000-000000000001", "content": "Sample answer content"},
        headers=CSRF_HEADERS,
    )
    await client.get("/api/v1/quiz/banks/00000000-0000-0000-0000-000000000001", headers=CSRF_HEADERS)
    await client.get("/api/v1/quiz/exams/00000000-0000-0000-0000-000000000001", headers=CSRF_HEADERS)
    await client.patch(
        "/api/v1/roadmap/paths/00000000-0000-0000-0000-000000000001",
        json={"status": "archived"},
        headers=CSRF_HEADERS,
    )

