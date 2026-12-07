"""Integration tests DATA-1: lưu trạng thái AI vào DB (không còn in-memory).

- Quota hỏi AI 20 câu/ngày đọc/ghi bảng `ai_quota_usage` — giữ nguyên qua
  "restart" (SessionLocal mới + reset runtime_state fallback).
- Hộp thư giảng viên: escalation -> inbox -> assign -> answer -> Notification
  -> ticket status answered/closed, tất cả qua bảng `teacher_inbox_tickets`.
- Forum: trả lời câu hỏi -> Notification cho chủ câu hỏi.
- Deadline reminder: GET /study/summary không nhân đôi noti trong 24h.
"""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, func, select

from app.api.v1.ai import DAILY_STUDENT_QUOTA
from app.core.cache import MemoryLockoutManager, MemoryRateLimiter, runtime_state
from app.core.db import SessionLocal
from app.models.models import AiQuotaUsage, Notification, QuizAttempt, TeacherInboxTicket, User
from app.services.sm2 import vn_date_key
from tests.integration.helpers import CSRF_HEADERS, create_user, login

# conftest chỉ TRUNCATE các bảng cũ — 2 bảng mới của DATA-1 phải tự dọn để
# mỗi test bắt đầu sạch (đặc biệt hộp thư liệt kê TẤT CẢ ticket trong DB).
TABLES_DATA1 = (TeacherInboxTicket, AiQuotaUsage)


@pytest.fixture(autouse=True)
async def clean_data1_tables(client: AsyncClient) -> None:
    """Xóa dữ liệu còn sót của bảng DATA-1 trong DB test trước mỗi test."""
    async with SessionLocal() as db:
        for table in TABLES_DATA1:
            await db.execute(delete(table))
        await db.commit()


async def _student_by_code(code: str) -> User:
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == code))
    assert user is not None
    return user


# ==============================================================================
# 1. Quota hỏi AI: bảng ai_quota_usage giữ nguyên qua "restart"
# ==============================================================================


@pytest.mark.asyncio
async def test_ai_quota_persisted_in_db_survives_restart(client: AsyncClient) -> None:
    await create_user("2301101", "student")
    await login(client, "2301101")

    conv_res = await client.post(
        "/api/v1/ai/conversations",
        json={"title": "Quota DB", "courseId": "crs_c"},
        headers=CSRF_HEADERS,
    )
    assert conv_res.status_code == 201
    conv_id = conv_res.json()["data"]["id"]

    r1 = await client.post(
        "/api/v1/ai/messages",
        json={"conversationId": conv_id, "content": "Câu hỏi dùng lượt số 1?", "mode": "socratic"},
        headers=CSRF_HEADERS,
    )
    assert r1.status_code == 201
    r2 = await client.post(
        "/api/v1/ai/messages",
        json={"conversationId": conv_id, "content": "Câu hỏi dùng lượt số 2?", "mode": "socratic"},
        headers=CSRF_HEADERS,
    )
    assert r2.status_code == 201

    # Bảng ai_quota_usage có dòng dùng đúng (=2)
    today_key = vn_date_key(datetime.now(UTC))
    user = await _student_by_code("2301101")
    async with SessionLocal() as db:
        row = await db.scalar(
            select(AiQuotaUsage).where(
                AiQuotaUsage.user_id == user.id, AiQuotaUsage.date == today_key
            )
        )
    assert row is not None
    assert int(row.used) == 2

    # Mô phỏng "restart": runtime_state rơi về fallback (mọi state RAM bị bỏ)
    runtime_state.set_fallback(MemoryRateLimiter(), MemoryLockoutManager())

    # Đẩy used lên đúng ngưỡng trong DB (như thể sinh viên đã hỏi hết 20 câu)
    async with SessionLocal() as db:
        row = await db.scalar(
            select(AiQuotaUsage).where(
                AiQuotaUsage.user_id == user.id, AiQuotaUsage.date == today_key
            )
        )
        assert row is not None
        row.used = DAILY_STUDENT_QUOTA
        await db.commit()

    # Lần gọi thứ 3 khi đã đạt 20 -> 429 (quota đọc từ DB, không phải RAM)
    r3 = await client.post(
        "/api/v1/ai/messages",
        json={"conversationId": conv_id, "content": "Câu hỏi khi đã hết quota?"},
        headers=CSRF_HEADERS,
    )
    assert r3.status_code == 429

    # Bị chặn không làm tăng used trong DB
    async with SessionLocal() as db:
        row = await db.scalar(
            select(AiQuotaUsage).where(
                AiQuotaUsage.user_id == user.id, AiQuotaUsage.date == today_key
            )
        )
    assert row is not None
    assert int(row.used) == DAILY_STUDENT_QUOTA


# ==============================================================================
# 2. Hộp thư giảng viên: bảng teacher_inbox_tickets + Notification
# ==============================================================================


@pytest.mark.asyncio
async def test_teacher_inbox_persisted_flow_with_notification(client: AsyncClient) -> None:
    await create_user("2301102", "student")
    await create_user("GV1102", "teacher")

    # Sinh viên gửi hộp thư -> tạo ticket (DB)
    await login(client, "2301102")
    esc_res = await client.post(
        "/api/v1/ai/escalations",
        json={"question": "Danh sách liên kết đơn là gì?", "courseId": "crs_c"},
        headers=CSRF_HEADERS,
    )
    assert esc_res.status_code in (200, 201)
    esc_data = esc_res.json()["data"]
    assert esc_data["id"].startswith("tkt_")
    ticket_id = esc_data["id"]

    # GV thấy ticket trong hộp thư
    await login(client, "GV1102")
    inbox_res = await client.get("/api/v1/ai/teacher-inbox", headers=CSRF_HEADERS)
    assert inbox_res.status_code == 200
    matched = [i for i in inbox_res.json()["data"] if i["id"] == ticket_id]
    assert matched, "GV phải thấy ticket vừa tạo"
    assert matched[0]["question"] == "Danh sách liên kết đơn là gì?"

    # GV phân công phụ trách -> status assigned
    assign_res = await client.post(
        f"/api/v1/ai/teacher-inbox/{ticket_id}/assign", json={}, headers=CSRF_HEADERS
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["data"]["status"] == "assigned"

    # GV trả lời -> status answered
    ans_res = await client.post(
        f"/api/v1/ai/teacher-inbox/{ticket_id}/answer",
        json={
            "itemId": ticket_id,
            "answer": "DSLK là chuỗi node nối bằng con trỏ.",
            "saveToFaq": False,
        },
        headers=CSRF_HEADERS,
    )
    assert ans_res.status_code == 200
    assert ans_res.json()["data"]["status"] == "answered"

    # Sinh viên nhận Notification
    await login(client, "2301102")
    notifs = await client.get("/api/v1/notifications")
    assert notifs.status_code == 200
    items = notifs.json()["data"]["items"]
    assert any(n["type"] == "teacher_inbox_answered" for n in items)

    # Ticket trong DB: answered + nội dung trả lời
    async with SessionLocal() as db:
        ticket = await db.scalar(
            select(TeacherInboxTicket).where(TeacherInboxTicket.id == ticket_id)
        )
    assert ticket is not None
    assert ticket.status == "answered"
    assert ticket.answer_text == "DSLK là chuỗi node nối bằng con trỏ."

    # GV đóng phiếu -> closed
    await login(client, "GV1102")
    close_res = await client.patch(
        f"/api/v1/ai/teacher-inbox/{ticket_id}/status",
        json={"status": "closed"},
        headers=CSRF_HEADERS,
    )
    assert close_res.status_code == 200
    assert close_res.json()["data"]["status"] == "closed"


# ==============================================================================
# 3. Forum: trả lời -> Notification cho chủ câu hỏi
# ==============================================================================


@pytest.mark.asyncio
async def test_forum_answer_creates_notification_for_question_owner(
    client: AsyncClient,
) -> None:
    await create_user("2301103", "student")
    await create_user("2301104", "student")

    await login(client, "2301103")
    q_res = await client.post(
        "/api/v1/forum/questions",
        json={"title": "Con trỏ NULL trỏ vào đâu?", "content": "Khi nào con trỏ là NULL?"},
        headers=CSRF_HEADERS,
    )
    assert q_res.status_code == 201
    question_id = q_res.json()["data"]["id"]

    await login(client, "2301104")
    a_res = await client.post(
        f"/api/v1/forum/questions/{question_id}/answers",
        json={"content": "Con trỏ NULL không trỏ tới vùng nhớ nào cả."},
        headers=CSRF_HEADERS,
    )
    assert a_res.status_code == 201

    # Chủ câu hỏi nhận noti forum_answer trỏ về đúng câu hỏi
    await login(client, "2301103")
    notifs = await client.get("/api/v1/notifications")
    assert notifs.status_code == 200
    items = notifs.json()["data"]["items"]
    assert any(
        n["type"] == "forum_answer" and n["href"] == f"/forum/{question_id}" for n in items
    ), items


# ==============================================================================
# 4. Deadline reminder: không nhân đôi trong 24h
# ==============================================================================


@pytest.mark.asyncio
async def test_deadline_reminder_not_duplicated_within_24h(client: AsyncClient) -> None:
    uid = await create_user("2301105", "student")

    # Seed 1 lượt thi chưa nộp (bắt đầu trong 3 ngày qua)
    user = await _student_by_code("2301105")
    async with SessionLocal() as db:
        db.add(
            QuizAttempt(
                id=f"att_{uuid.uuid4().hex[:12]}",
                user_id=user.id,
                course_id="crs_c",
                mode="exam",
                is_completed=False,
                started_at=datetime.now(UTC) - timedelta(days=1),
            )
        )
        await db.commit()
    _ = uid

    await login(client, "2301105")
    s1 = await client.get("/api/v1/study/summary", headers=CSRF_HEADERS)
    assert s1.status_code == 200
    assert s1.json()["data"]["unfinishedQuizAttempts"] >= 1
    assert s1.json()["data"]["deadlineReminderCreated"] is True

    # Lần 2 trong 24h -> KHÔNG tạo thêm noti
    s2 = await client.get("/api/v1/study/summary", headers=CSRF_HEADERS)
    assert s2.status_code == 200
    assert s2.json()["data"]["deadlineReminderCreated"] is False

    async with SessionLocal() as db:
        count = await db.scalar(
            select(func.count(Notification.id)).where(
                Notification.user_id == user.id,
                Notification.type == "deadline_reminder",
            )
        )
    assert int(count or 0) == 1
