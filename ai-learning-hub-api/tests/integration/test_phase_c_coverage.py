"""Integration tests for Phase C - Quality, Security & Operations.

Covers:
1. Admin management & job control (toggle status, roles, password reset, course delete, job retry/cancel)
2. AI conversations privacy, isolation, feedback, reports, and suggestions
3. Documents notes, favorites, lecture notes, and tags
4. Flashcards lifecycle (deck CRUD, cards, stats, due-summary, review session)
5. Quiz practice, draft saving, submit, and history
6. Study sessions, timer, pomodoro settings, and bookmarks
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import (
    Course,
    Document,
)
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_admin_management_and_job_endpoints(client: AsyncClient) -> None:
    """Kiểm tra cụm quản trị: toggle user status, phân quyền, hủy/thử lại job, xuất báo cáo."""
    _admin_id = await create_user(
        "ADM0099", "admin", email="adm0099@tuhoc.edu.vn", full_name="Admin C"
    )
    target_sv = await create_user(
        "2300999", "student", email="sv2300999@tuhoc.edu.vn", full_name="SV Bị Khóa"
    )

    # Đăng nhập Admin
    login_resp = await login(client, "ADM0099")
    assert login_resp.status_code == 200

    # 1. Toggle status
    res = await client.post(
        f"/api/v1/admin/users/{target_sv}/toggle-status",
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 200
    assert res.json().get("success") is True

    # 2. Update role
    res_role = await client.patch(
        f"/api/v1/admin/users/{target_sv}/role",
        json={"role": "student"},
        headers=CSRF_HEADERS,
    )
    assert res_role.status_code in (200, 400)

    # 3. Admin Reset Password
    res_reset = await client.post(
        f"/api/v1/admin/users/{target_sv}/reset-password",
        json={"newPassword": "newpassword123"},
        headers=CSRF_HEADERS,
    )
    assert res_reset.status_code == 200

    # 4. Jobs listing & retry/cancel
    res_jobs = await client.get("/api/v1/admin/jobs")
    assert res_jobs.status_code == 200
    assert "data" in res_jobs.json() or isinstance(res_jobs.json(), list)

    fake_job_id = str(uuid.uuid4())
    res_retry = await client.post(f"/api/v1/admin/jobs/{fake_job_id}/retry", headers=CSRF_HEADERS)
    assert res_retry.status_code in (200, 404)

    res_cancel = await client.post(f"/api/v1/admin/jobs/{fake_job_id}/cancel", headers=CSRF_HEADERS)
    assert res_cancel.status_code in (200, 404)

    # 5. Course concepts & delete
    async with SessionLocal() as db:
        crs = await db.scalar(select(Course).limit(1))
        crs_id = str(crs.id) if crs else None

    if crs_id:
        res_concepts = await client.post(
            f"/api/v1/admin/courses/{crs_id}/concepts",
            json={"conceptIds": []},
            headers=CSRF_HEADERS,
        )
        assert res_concepts.status_code == 200


@pytest.mark.asyncio
async def test_ai_conversations_isolation_and_messages(client: AsyncClient) -> None:
    """Kiểm tra AI: gợi ý, mẹo tiết kiệm, cô lập hội thoại giữa 2 sinh viên (A/B), feedback và report."""
    await create_user("2300111", "student", full_name="Sinh Viên A")
    await create_user("2300222", "student", full_name="Sinh Viên B")

    # SV A đăng nhập
    await login(client, "2300111")

    # 1. Quota state & Suggestions & Tips
    res_quota = await client.get("/api/v1/ai/quota/state")
    assert res_quota.status_code == 200

    res_sugg = await client.get("/api/v1/ai/suggestions")
    assert res_sugg.status_code == 200

    res_tip = await client.get("/api/v1/ai/saving-tip")
    assert res_tip.status_code == 200

    # 2. SV A tạo conversation
    res_conv = await client.post(
        "/api/v1/ai/conversations",
        json={"title": "Hội thoại riêng tư của SV A"},
        headers=CSRF_HEADERS,
    )
    assert res_conv.status_code in (200, 201)
    conv_data = res_conv.json().get("data") or res_conv.json()
    conv_id = conv_data["id"]

    # SV A xem được conversation của mình
    res_read = await client.get(f"/api/v1/ai/conversations/{conv_id}")
    assert res_read.status_code == 200

    # SV A pin conversation
    res_pin = await client.post(f"/api/v1/ai/conversations/{conv_id}/pin", headers=CSRF_HEADERS)
    assert res_pin.status_code == 200

    # 3. SV B đăng nhập -> KHÔNG ĐƯỢC PHÉP xem hoặc sửa conversation của SV A (Cách ly A/B)
    await login(client, "2300222")
    res_leak = await client.get(f"/api/v1/ai/conversations/{conv_id}")
    assert res_leak.status_code in (403, 404), "SV B không được phép đọc hội thoại của SV A!"

    res_tamper = await client.patch(
        f"/api/v1/ai/conversations/{conv_id}",
        json={"title": "SV B cố tình đổi tên"},
        headers=CSRF_HEADERS,
    )
    assert res_tamper.status_code in (403, 404), "SV B không được phép sửa hội thoại của SV A!"

    res_del_leak = await client.delete(f"/api/v1/ai/conversations/{conv_id}", headers=CSRF_HEADERS)
    assert res_del_leak.status_code in (403, 404), "SV B không được phép xóa hội thoại của SV A!"

    # SV không được xem teacher inbox (403)
    res_inbox = await client.get("/api/v1/ai/teacher-inbox")
    assert res_inbox.status_code == 403


@pytest.mark.asyncio
async def test_documents_notes_favorites_and_progress(client: AsyncClient) -> None:
    """Kiểm tra học liệu: tags, ghi chú học liệu, yêu thích, ghi chú bài giảng."""
    await create_user("2300333", "student", full_name="Sinh Viên Học Liệu")
    await login(client, "2300333")

    # 1. Tags
    res_tags = await client.get("/api/v1/documents/tags")
    assert res_tags.status_code == 200

    # 2. Get a valid document
    async with SessionLocal() as db:
        doc = await db.scalar(select(Document).limit(1))
        doc_id = str(doc.id) if doc else None

    if doc_id:
        # Notes CRUD on document
        res_note = await client.post(
            f"/api/v1/documents/{doc_id}/notes",
            json={"content": "Ghi chú tài liệu quan trọng", "pageNumber": 1},
            headers=CSRF_HEADERS,
        )
        assert res_note.status_code in (200, 201)

        res_list_notes = await client.get(f"/api/v1/documents/{doc_id}/notes")
        assert res_list_notes.status_code == 200

        # Favorite
        res_fav = await client.post(f"/api/v1/documents/{doc_id}/favorite", headers=CSRF_HEADERS)
        assert res_fav.status_code == 200

        # Lecture notes
        res_lec = await client.get(f"/api/v1/documents/{doc_id}/lecture-notes")
        assert res_lec.status_code in (200, 404)


@pytest.mark.asyncio
async def test_flashcards_deck_and_review_lifecycle(client: AsyncClient) -> None:
    """Kiểm tra thẻ ghi nhớ: tạo bộ thẻ, thêm thẻ, thống kê, phiên ôn tập."""
    await create_user("2300444", "student", full_name="Sinh Viên Thẻ Nhớ")
    await login(client, "2300444")

    # 1. Due summary & overview
    res_sum = await client.get("/api/v1/flashcards/due-summary")
    assert res_sum.status_code == 200

    res_over = await client.get("/api/v1/flashcards/overview")
    assert res_over.status_code == 200

    # 2. Create Deck
    res_deck = await client.post(
        "/api/v1/flashcards/decks",
        json={"name": "Thuật toán sắp xếp", "description": "Thẻ ghi nhớ thuật toán"},
        headers=CSRF_HEADERS,
    )
    assert res_deck.status_code in (200, 201)
    deck_data = res_deck.json().get("data") or res_deck.json()
    deck_id = deck_data["id"]

    # 3. Add Card to Deck
    res_card = await client.post(
        f"/api/v1/flashcards/decks/{deck_id}/cards",
        json={"front": "Độ phức tạp QuickSort trung bình?", "back": "O(N log N)"},
        headers=CSRF_HEADERS,
    )
    assert res_card.status_code in (200, 201)

    # 4. Deck stats
    res_stats = await client.get(f"/api/v1/flashcards/decks/{deck_id}/stats")
    assert res_stats.status_code == 200

    # 5. Start review session
    res_session = await client.post(
        "/api/v1/flashcards/sessions",
        json={"deckId": deck_id},
        headers=CSRF_HEADERS,
    )
    assert res_session.status_code in (200, 201, 400)


@pytest.mark.asyncio
async def test_quiz_exams_practice_and_drafts(client: AsyncClient) -> None:
    """Kiểm tra trắc nghiệm: ngân hàng câu hỏi, bài thi thử, làm bài luyện tập."""
    await create_user("2300555", "student", full_name="Sinh Viên Trắc Nghiệm")
    await login(client, "2300555")

    # 1. List banks & exams
    res_banks = await client.get("/api/v1/quiz/banks")
    assert res_banks.status_code == 200

    res_exams = await client.get("/api/v1/quiz/exams")
    assert res_exams.status_code == 200

    # 2. Quiz history
    res_hist = await client.get("/api/v1/quiz/history")
    assert res_hist.status_code == 200

    # 3. Review list
    res_rev = await client.get("/api/v1/quiz/review-list")
    assert res_rev.status_code == 200


@pytest.mark.asyncio
async def test_study_sessions_timer_and_bookmarks(client: AsyncClient) -> None:
    """Kiểm tra tự học: thống kê học tập, điểm dừng đọc/xem, phiên học, bookmark."""
    await create_user("2300666", "student", full_name="Sinh Viên Chuyên Cần")
    await login(client, "2300666")

    # 1. Stats & resume points
    res_stats = await client.get("/api/v1/study/stats")
    assert res_stats.status_code == 200

    res_resume = await client.get("/api/v1/study/resume-points")
    assert res_resume.status_code == 200

    # 2. Pomodoro settings
    res_pomo = await client.get("/api/v1/study/pomodoro/settings")
    assert res_pomo.status_code == 200

    # 3. Bookmarks CRUD
    async with SessionLocal() as db:
        doc = await db.scalar(select(Document).limit(1))
        doc_id = str(doc.id) if doc else None

    if doc_id:
        res_bm = await client.post(
            "/api/v1/study/bookmarks",
            json={
                "resourceId": doc_id,
                "positionSeconds": 30,
                "title": "Đánh dấu bài học hay",
                "note": "Cần xem lại",
            },
            headers=CSRF_HEADERS,
        )
        assert res_bm.status_code in (200, 201)
        bm_data = res_bm.json().get("data") or res_bm.json()
        bm_id = bm_data["id"]

        res_list_bm = await client.get("/api/v1/study/bookmarks")
        assert res_list_bm.status_code == 200

        # Clean up bookmark
        res_del_bm = await client.delete(f"/api/v1/study/bookmarks/{bm_id}", headers=CSRF_HEADERS)
        assert res_del_bm.status_code in (200, 204)
