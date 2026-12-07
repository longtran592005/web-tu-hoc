"""Integration tests DATA-1.1: kiểm thử bù đắp cho dữ liệu demo và persistence.

1. Test đếm tối thiểu theo bảng và phân bố khóa DH12-DH15 >= 6 SV, 100% docs có concepts.
2. Test idempotent seed: chạy 2 lần không nhân đôi bản ghi.
3. Test cờ is_sample trên các thực thể mẫu.
4. Test restart giữ quota và hộp thư giảng viên (lưu DB).
5. Test producer thông báo forum_verified khi GV / tác giả chấp nhận câu trả lời.
"""

from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.api.deps import cohort_from_code
from app.core.db import SessionLocal
from app.models.models import (
    AiQuotaUsage,
    Course,
    Document,
    DocumentConcept,
    Notification,
    QuizQuestion,
    QuizReviewItem,
    TeacherInboxTicket,
    TextChunk,
    User,
)
from app.services.sm2 import vn_date_key
from scripts.seed import main as seed_base
from scripts.seed_demo import count_sample
from scripts.seed_demo import seed as seed_demo
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_seed_counts_idempotent_and_cohort_distribution(client: AsyncClient) -> None:
    """Kiểm tra toàn bộ luồng seed: đếm tối thiểu, khóa DH12-DH15 >= 6, 100% docs có concepts, idempotent."""
    # 1. Chạy seed lần 1
    await seed_base()
    await seed_demo()

    # 2. Kiểm tra phân bố sinh viên: mỗi khóa DH12-DH15 >= 6 SV
    async with SessionLocal() as db:
        students = (await db.scalars(select(User).where(User.role == "student"))).all()
        by_cohort: dict[str, int] = {}
        for s in students:
            c = cohort_from_code(s.student_code)
            if c:
                by_cohort[c] = by_cohort.get(c, 0) + 1

        for ch in ["DH12", "DH13", "DH14", "DH15"]:
            assert by_cohort.get(ch, 0) >= 6, f"Khóa {ch} có {by_cohort.get(ch, 0)} SV (< 6)"

        # 3. 100% tài liệu có ít nhất 1 khái niệm
        docs = (await db.scalars(select(Document).where(Document.deleted_at.is_(None)))).all()
        assert len(docs) >= 27
        for doc in docs:
            dc = (
                await db.scalars(
                    select(DocumentConcept).where(DocumentConcept.document_id == doc.id)
                )
            ).all()
            assert len(dc) >= 1, f"Tài liệu {doc.id} ({doc.title}) không có khái niệm nào"

        # 4. quiz_review_items chỉ vài dòng (<= 10)
        review_count = await db.scalar(select(func.count(QuizReviewItem.user_id)))
        assert review_count is not None and review_count <= 10

        # 5. Cờ is_sample
        c = await db.scalar(select(Course).where(Course.id == "crs_c"))
        assert c is not None and c.is_sample is True

        q = await db.scalar(select(QuizQuestion).limit(1))
        assert q is not None and q.is_sample is True

    # 6. Đo số lượng bản ghi sau lần 1
    counts_first = await count_sample()

    # 7. Chạy seed lần 2 (idempotent)
    await seed_demo()
    counts_second = await count_sample()

    # Khẳng định không nhân đôi bản ghi
    for key in counts_first:
        assert counts_first[key] == counts_second[key], (
            f"Bảng {key} bị thay đổi khi seed lần 2: {counts_first[key]} != {counts_second[key]}"
        )


@pytest.mark.asyncio
async def test_ai_quota_and_inbox_persisted_in_db(client: AsyncClient) -> None:
    """Hạn mức hỏi AI và hộp thư giảng viên lưu DB thật."""
    async with SessionLocal() as db:
        course = await db.scalar(select(Course).where(Course.id == "crs_c"))
        if not course:
            course = Course(id="crs_c", code="CS101", name="Lập trình C", is_sample=True)
            db.add(course)
            await db.flush()
        user_adm = await db.scalar(select(User).limit(1))
        doc = await db.scalar(select(Document).where(Document.course_id == "crs_c"))
        if not doc and user_adm:
            doc = Document(
                id="doc_c_test",
                course_id="crs_c",
                title="Giáo trình Lập trình C",
                resource_type="pdf",
                uploaded_by=user_adm.id,
                is_sample=True,
            )
            db.add(doc)
            await db.flush()
            chunk = TextChunk(
                document_id="doc_c_test",
                chunk_index=0,
                content="Học lập trình C bắt đầu từ cú pháp cơ bản, biến, hàm, con trỏ và quản lý bộ nhớ.",
            )
            db.add(chunk)
        await db.commit()

    await create_user("2301198", "student")
    await login(client, "2301198")

    conv_res = await client.post(
        "/api/v1/ai/conversations",
        json={"title": "Hội thoại test quota", "courseId": "crs_c"},
        headers=CSRF_HEADERS,
    )
    assert conv_res.status_code == 201
    conv_id = conv_res.json()["data"]["id"]

    msg_res = await client.post(
        "/api/v1/ai/messages",
        json={
            "conversationId": conv_id,
            "content": "Học lập trình C như thế nào?",
            "mode": "socratic",
        },
        headers=CSRF_HEADERS,
    )
    assert msg_res.status_code == 201

    today_key = vn_date_key(datetime.now(UTC))
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == "2301198"))
        assert user is not None
        quota_row = await db.scalar(
            select(AiQuotaUsage).where(
                AiQuotaUsage.user_id == user.id, AiQuotaUsage.date == today_key
            )
        )
        assert quota_row is not None
        assert quota_row.used >= 1

    # Hộp thư chuyển tiếp giảng viên tạo ticket trong DB
    esc_res = await client.post(
        "/api/v1/ai/escalations",
        json={"question": "Giải thích thêm về calloc và malloc", "courseId": "crs_c"},
        headers=CSRF_HEADERS,
    )
    assert esc_res.status_code in (200, 201)
    ticket_id = esc_res.json()["data"]["id"]

    async with SessionLocal() as db:
        ticket = await db.scalar(
            select(TeacherInboxTicket).where(TeacherInboxTicket.id == ticket_id)
        )
        assert ticket is not None
        assert ticket.status == "open"


@pytest.mark.asyncio
async def test_forum_verified_notification_producer(client: AsyncClient) -> None:
    """Chấp nhận câu trả lời tạo thông báo forum_verified cho người trả lời."""
    async with SessionLocal() as db:
        course = await db.scalar(select(Course).where(Course.id == "crs_c"))
        if not course:
            course = Course(id="crs_c", code="CS101", name="Lập trình C", is_sample=True)
            db.add(course)
            await db.flush()
        user_adm = await db.scalar(select(User).limit(1))
        doc = await db.scalar(select(Document).where(Document.course_id == "crs_c"))
        if not doc and user_adm:
            doc = Document(
                id="doc_c_test",
                course_id="crs_c",
                title="Giáo trình Lập trình C",
                resource_type="pdf",
                uploaded_by=user_adm.id,
                is_sample=True,
            )
            db.add(doc)
            await db.flush()
            chunk = TextChunk(
                document_id="doc_c_test",
                chunk_index=0,
                content="Học lập trình C bắt đầu từ cú pháp cơ bản, biến, hàm, con trỏ và quản lý bộ nhớ.",
            )
            db.add(chunk)
        await db.commit()

    # Sinh viên 1 đặt câu hỏi
    await create_user("2301191", "student")
    await login(client, "2301191")
    q_res = await client.post(
        "/api/v1/forum/questions",
        json={
            "title": "Hàm free() trong C hoạt động thế nào?",
            "content": "Giải phóng vùng nhớ con trỏ",
            "courseId": "crs_c",
            "tags": ["c", "pointers"],
        },
        headers=CSRF_HEADERS,
    )
    assert q_res.status_code == 201
    q_id = q_res.json()["data"]["id"]

    # Sinh viên 2 trả lời
    await create_user("2301192", "student")
    await login(client, "2301192")
    ans_res = await client.post(
        f"/api/v1/forum/questions/{q_id}/answers",
        json={"content": "Hàm free() giải phóng vùng nhớ đã cấp phát qua malloc/calloc."},
        headers=CSRF_HEADERS,
    )
    assert ans_res.status_code == 201
    ans_id = ans_res.json()["data"]["id"]

    # Sinh viên 1 chấp nhận câu trả lời
    await login(client, "2301191")
    acc_res = await client.post(
        f"/api/v1/forum/questions/{q_id}/accept/{ans_id}",
        headers=CSRF_HEADERS,
    )
    assert acc_res.status_code == 200

    # Sinh viên 2 phải nhận được thông báo forum_verified
    async with SessionLocal() as db:
        u2 = await db.scalar(select(User).where(User.student_code == "2301192"))
        assert u2 is not None
        noti = await db.scalar(
            select(Notification).where(
                Notification.user_id == u2.id, Notification.type == "forum_verified"
            )
        )
        assert noti is not None
        assert "xác nhận" in noti.title.lower() or "chấp nhận" in noti.title.lower()
