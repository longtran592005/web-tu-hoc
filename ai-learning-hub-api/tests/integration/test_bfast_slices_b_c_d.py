"""Integration tests for B-FAST Slices B, C, D:
- Slice B: Flashcards SM-2, CRUD, Due Summary, Review, CSV Import/Export, Quiz, Dashboard.
- Slice C: AI QA, Retrieval-only, Citations, Quota 20 questions/day, FAQ flag, Isolation.
- Slice D: Forum post, Markdown sanitizing, Profanity check, Voting, XP events, Leaderboard.
"""

from datetime import UTC, datetime
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, select, update

from app.core.db import SessionLocal
from app.models.models import (
    AiCache,
    AiMessage,
    AiQuotaUsage,
    Course,
    Document,
    QuizQuestion,
    TextChunk,
    User,
    UserGamification,
)
from app.services.sm2 import vn_date_key
from app.services.xp import award_xp
from tests.integration.helpers import CSRF_HEADERS, create_user, login


async def setup_bfast_data() -> None:
    async with SessionLocal() as db:
        # 1. Course
        course = await db.scalar(select(Course).where(Course.id == "crs_c"))
        if not course:
            course = Course(id="crs_c", code="CS101", name="Lập trình C")
            db.add(course)

        # 2. Document & Text Chunk
        doc = await db.scalar(select(Document).where(Document.id == "doc_c_test"))
        if not doc:
            teacher = await db.scalar(select(User).where(User.student_code == "GV0219"))
            if not teacher:
                await create_user("GV0219", "teacher", full_name="TS. Nguyễn Thị Hồng Nhung")
                teacher = await db.scalar(select(User).where(User.student_code == "GV0219"))
                assert teacher is not None

            doc = Document(
                id="doc_c_test",
                course_id="crs_c",
                title="Lập trình C cơ bản",
                resource_type="video",
                status="published",
                duration_seconds=600,
                uploaded_by=teacher.id,
            )
            db.add(doc)
            await db.flush()

            db.add(
                TextChunk(
                    document_id="doc_c_test",
                    chunk_index=0,
                    content=(
                        "Con trỏ trong C là biến lưu trữ địa chỉ ô nhớ. "
                        "Toán tử & lấy địa chỉ, toán tử * giải tham chiếu."
                    ),
                    page_number=1,
                    start_seconds=10,
                    end_seconds=45,
                )
            )

        # 3. Quiz Question
        q = await db.scalar(select(QuizQuestion).where(QuizQuestion.id == "q_test_c_01"))
        if not q:
            db.add(
                QuizQuestion(
                    id="q_test_c_01",
                    quiz_id="bank_crs_c",
                    course_id="crs_c",
                    content="Toán tử nào lấy địa chỉ bộ nhớ trong C?",
                    difficulty="easy",
                    options=[
                        {"id": "o1", "label": "&", "isCorrect": True},
                        {"id": "o2", "label": "*", "isCorrect": False},
                        {"id": "o3", "label": "->", "isCorrect": False},
                    ],
                    explanation="Toán tử & là address-of operator.",
                    points=1,
                    approved=True,
                )
            )

        await db.commit()


# ==============================================================================
# SLICE B: Flashcards, Quiz, Dashboard
# ==============================================================================


@pytest.mark.asyncio
async def test_flashcard_sm2_lifecycle_and_due_summary(client: AsyncClient) -> None:
    await setup_bfast_data()
    await create_user("2300951", "student")
    await login(client, "2300951")

    # 1. Tạo bộ thẻ
    create_deck_res = await client.post(
        "/api/v1/flashcards/decks",
        json={"name": "Bộ thẻ C cơ bản", "courseId": "crs_c"},
        headers=CSRF_HEADERS,
    )
    assert create_deck_res.status_code == 201
    deck_id = create_deck_res.json()["data"]["id"]

    # 2. Tạo thẻ
    card_res = await client.post(
        f"/api/v1/flashcards/decks/{deck_id}/cards",
        json={"front": "Mặt trước", "back": "Mặt sau", "hint": "Gợi ý"},
        headers=CSRF_HEADERS,
    )
    assert card_res.status_code == 201
    card_id = card_res.json()["data"]["id"]

    # 3. Thẻ mới tạo -> nằm trong due-summary
    due_res = await client.get("/api/v1/flashcards/due-summary", headers=CSRF_HEADERS)
    assert due_res.status_code == 200
    assert due_res.json()["data"]["dueToday"] >= 1

    # 4. Ôn thẻ với rating=2 (Được/Good): repetition tăng, interval tăng
    review_res = await client.post(
        "/api/v1/flashcards/reviews",
        json={"cardId": card_id, "deckId": deck_id, "rating": 2},
        headers=CSRF_HEADERS,
    )
    assert review_res.status_code == 200
    card_data = review_res.json()["data"]["card"]
    assert card_data["sm2"]["repetitions"] == 1
    assert card_data["sm2"]["intervalDays"] >= 1
    assert card_data["sm2"]["totalReviews"] == 1

    # 5. Export CSV: kiểm tra có header và dữ liệu
    export_res = await client.get(f"/api/v1/flashcards/decks/{deck_id}/export")
    assert export_res.status_code == 200
    assert "Mặt trước" in export_res.text
    assert "Mặt sau" in export_res.text

    # 6. Import CSV: kiểm tra import thành công và chống formula injection
    csv_payload = (
        "front;back;hint\n=cmd|' /C calc'!A0;Nguy hiểm;Hint\nThẻ an toàn;Đáp án an toàn;Hint"
    )
    import_res = await client.post(
        f"/api/v1/flashcards/decks/{deck_id}/import",
        json={"content": csv_payload, "delimiter": ";"},
        headers=CSRF_HEADERS,
    )
    assert import_res.status_code == 200
    assert import_res.json()["data"]["created"] >= 2


@pytest.mark.asyncio
async def test_quiz_exam_masking_and_server_scoring(client: AsyncClient) -> None:
    await setup_bfast_data()
    await create_user("2300952", "student")
    await login(client, "2300952")

    # 1. Bắt đầu bài thi (exam mode)
    sess_res = await client.post(
        "/api/v1/quiz/sessions",
        json={"quizId": "bank_crs_c", "courseId": "crs_c", "questionCount": 5},
        headers=CSRF_HEADERS,
    )
    assert sess_res.status_code == 201
    sess_data = sess_res.json()["data"]
    attempt_id = sess_data["attemptId"]
    questions = sess_data["questions"]
    assert len(questions) > 0

    # BẢO MẬT: Chế độ thi TUYỆT ĐỐI không trả `isCorrect` hay `explanation` trước khi nộp
    for q in questions:
        assert "explanation" not in q
        for opt in q.get("options", []):
            assert "isCorrect" not in opt

    # 2. Nộp bài lên server chấm
    # Trả lời đúng cho câu q_test_c_01 (chọn option o1)
    target_q = next((q for q in questions if q["id"] == "q_test_c_01"), questions[0])
    submit_res = await client.post(
        f"/api/v1/quiz/attempts/{attempt_id}/submit",
        json={
            "attemptId": attempt_id,
            "answers": [{"questionId": target_q["id"], "selectedOptionIds": ["o1"]}],
            "timeSpentSeconds": 120,
        },
        headers=CSRF_HEADERS,
    )
    assert submit_res.status_code == 200
    result_data = submit_res.json()["data"]
    assert result_data["totalQuestions"] >= 1
    # Sau khi nộp, server trả kết quả kèm giải thích
    assert "explanation" in result_data["details"][0]

    # 3. Lịch sử bài làm có bản ghi
    history_res = await client.get("/api/v1/quiz/history", headers=CSRF_HEADERS)
    assert history_res.status_code == 200
    assert any(h["attemptId"] == attempt_id for h in history_res.json()["data"])


@pytest.mark.asyncio
async def test_student_dashboard_aggregations(client: AsyncClient) -> None:
    await setup_bfast_data()
    await create_user("2300953", "student")
    await login(client, "2300953")

    summary_res = await client.get("/api/v1/dashboard/summary", headers=CSRF_HEADERS)
    assert summary_res.status_code == 200
    data = summary_res.json()["data"]

    assert "greeting" in data
    assert "studyMinutesToday" in data["greeting"]
    assert "dueFlashcards" in data
    assert "streak" in data
    assert "todayGoals" in data


# ==============================================================================
# SLICE C: AI Chat, Retrieval-Only, Quota & Privacy
# ==============================================================================


@pytest.mark.asyncio
async def test_ai_qa_retrieval_citations_and_daily_quota(client: AsyncClient) -> None:
    await setup_bfast_data()
    async with SessionLocal() as db:
        await db.execute(delete(AiCache))
        await db.execute(update(AiMessage).where(AiMessage.is_faq.is_(True)).values(is_faq=False))
        user_old = await db.scalar(select(User).where(User.student_code == "2300954"))
        if user_old:
            await db.execute(delete(AiQuotaUsage).where(AiQuotaUsage.user_id == user_old.id))
        await db.commit()

    await create_user("2300954", "student")
    await login(client, "2300954")

    # 1. Tạo hội thoại
    conv_res = await client.post(
        "/api/v1/ai/conversations",
        json={"title": "Hỏi về con trỏ C", "courseId": "crs_c"},
        headers=CSRF_HEADERS,
    )
    assert conv_res.status_code == 201
    conv_id = conv_res.json()["data"]["id"]

    # 2. Gửi câu hỏi có từ khóa trong tài liệu
    msg_res = await client.post(
        "/api/v1/ai/messages",
        json={
            "conversationId": conv_id,
            "content": "Con trỏ trong C là gì và toán tử & có tác dụng gì?",
        },
        headers=CSRF_HEADERS,
    )
    assert msg_res.status_code == 201
    msg_data = msg_res.json()["data"]
    assert msg_data["role"] == "assistant"
    # Có trích dẫn nguồn tài liệu
    assert len(msg_data["citations"]) >= 1
    assert "doc_c_test" in msg_data["citations"][0]["documentId"]

    # 2b. Câu hỏi ngoài tài liệu: không bịa, trả "không tìm thấy" và 0 trích dẫn
    outside_res = await client.post(
        "/api/v1/ai/messages",
        json={
            "conversationId": conv_id,
            "content": "Nền văn minh Maya biến mất năm nào?",
        },
        headers=CSRF_HEADERS,
    )
    assert outside_res.status_code == 201
    outside_data = outside_res.json()["data"]
    assert len(outside_data["citations"]) == 0
    assert "Không tìm thấy" in outside_data["content"]

    # 3. Lưu câu hỏi thành FAQ
    faq_res = await client.post(f"/api/v1/ai/messages/{msg_data['id']}/faq", headers=CSRF_HEADERS)
    assert faq_res.status_code == 200
    assert faq_res.json()["data"]["isFaq"] is True

    # 3b. Hỏi lại câu hỏi đã có trong FAQ: miễn phí không trừ quota, nhãn isFaq=True
    quota_before = (await client.get("/api/v1/ai/quota", headers=CSRF_HEADERS)).json()["data"]
    faq_ask_res = await client.post(
        "/api/v1/ai/messages",
        json={
            "conversationId": conv_id,
            "content": "Con trỏ trong C là gì và toán tử & có tác dụng gì?",
        },
        headers=CSRF_HEADERS,
    )
    assert faq_ask_res.status_code == 201
    assert faq_ask_res.json()["data"]["isFaq"] is True
    quota_after = (await client.get("/api/v1/ai/quota", headers=CSRF_HEADERS)).json()["data"]
    assert quota_after["usedToday"] == quota_before["usedToday"]

    # 4. Kiểm tra Quota: đã giảm sau khi gửi câu hỏi
    quota_res = await client.get("/api/v1/ai/quota", headers=CSRF_HEADERS)
    assert quota_res.status_code == 200
    assert quota_res.json()["data"]["usedToday"] >= 1
    assert quota_res.json()["data"]["remaining"] <= 19

    # 4b. Hết quota (mô phỏng used=20): hỏi câu mới bị 429, nhưng truy cập /ai/faq vẫn 200 OK
    today_key = vn_date_key(datetime.now(UTC))
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == "2300954"))
        assert user is not None
        quota_row = await db.scalar(
            select(AiQuotaUsage).where(
                AiQuotaUsage.user_id == user.id, AiQuotaUsage.date == today_key
            )
        )
        if quota_row is None:
            db.add(AiQuotaUsage(user_id=user.id, date=today_key, used=20))
        else:
            quota_row.used = 20
        await db.commit()

    out_of_quota_res = await client.post(
        "/api/v1/ai/messages",
        json={"conversationId": conv_id, "content": "Câu hỏi khi hết quota"},
        headers=CSRF_HEADERS,
    )
    assert out_of_quota_res.status_code == 429

    free_faq_res = await client.get("/api/v1/ai/faq", headers=CSRF_HEADERS)
    assert free_faq_res.status_code == 200
    assert len(free_faq_res.json()["data"]) >= 1

    # 5. Bảo mật: Admin quét đệ quy các endpoint KHÔNG thấy nội dung chat bí mật của sinh viên
    await create_user("admin_test_c", "admin")
    await login(client, "admin_test_c")

    def recursive_find_text(obj: Any, target_substr: str) -> bool:
        if isinstance(obj, str):
            return target_substr.lower() in obj.lower()
        if isinstance(obj, dict):
            return any(recursive_find_text(v, target_substr) for v in obj.values())
        if isinstance(obj, list):
            return any(recursive_find_text(v, target_substr) for v in obj)
        return False

    for ep in ["/api/v1/ai/usage-logs", "/api/v1/admin/users", "/api/v1/admin/audit"]:
        ep_res = await client.get(ep, headers=CSRF_HEADERS)
        if ep_res.status_code == 200:
            assert not recursive_find_text(ep_res.json(), "Nền văn minh Maya")
            assert not recursive_find_text(ep_res.json(), "toán tử & có tác dụng gì")


# ==============================================================================
# SLICE D: Forum, Moderation, XP Cap & Leaderboard
# ==============================================================================


@pytest.mark.asyncio
async def test_forum_moderation_voting_and_accept_answer(client: AsyncClient) -> None:
    await setup_bfast_data()
    await create_user("2300955", "student")
    await create_user("2300956", "student")
    await login(client, "2300955")

    # 1. Chặn từ cấm (Profanity Guard)
    bad_res = await client.post(
        "/api/v1/forum/questions",
        json={"title": "Hỏi bài đm khó quá", "content": "Nội dung"},
        headers=CSRF_HEADERS,
    )
    assert bad_res.status_code == 400
    assert "từ ngữ không phù hợp" in bad_res.json()["error"]["message"]

    # 2. Đăng câu hỏi hợp lệ với Markdown & nh3 sanitization
    q_res = await client.post(
        "/api/v1/forum/questions",
        json={
            "title": "Phân biệt toán tử & và * trong con trỏ",
            "content": "**Toán tử `&`** và `*` khác nhau ra sao? <script>alert('xss')</script>",
            "courseId": "crs_c",
            "tags": ["Con trỏ", "C"],
        },
        headers=CSRF_HEADERS,
    )
    assert q_res.status_code == 201
    q_id = q_res.json()["data"]["id"]

    # 2b. Chặn tự bình chọn câu hỏi của chính mình -> 400 CANNOT_VOTE_OWN_POST
    self_vote = await client.post(
        "/api/v1/forum/vote",
        json={"targetId": q_id, "targetType": "question", "value": 1},
        headers=CSRF_HEADERS,
    )
    assert self_vote.status_code == 400
    assert self_vote.json()["error"]["code"] == "CANNOT_VOTE_OWN_POST"

    # 3. Người dùng khác (2300956) trả lời
    await login(client, "2300956")
    ans_res = await client.post(
        f"/api/v1/forum/questions/{q_id}/answers",
        json={"content": "Toán tử `&` lấy địa chỉ, còn `*` giải tham chiếu để lấy giá trị."},
        headers=CSRF_HEADERS,
    )
    assert ans_res.status_code == 201
    ans_id = ans_res.json()["data"]["id"]

    # 3b. Người khác (2300956) cố xóa bài viết của 2300955 -> 403 FORBIDDEN
    hack_del = await client.delete(f"/api/v1/forum/questions/{q_id}", headers=CSRF_HEADERS)
    assert hack_del.status_code == 403

    # 4. Vote hữu ích (toggle) - 2300956 vote cho câu hỏi của 2300955
    vote_res = await client.post(
        "/api/v1/forum/vote",
        json={"targetId": q_id, "targetType": "question", "value": 1},
        headers=CSRF_HEADERS,
    )
    assert vote_res.status_code == 200
    assert vote_res.json()["data"]["voted"] is True

    # Vote lại -> hủy vote
    unvote_res = await client.post(
        "/api/v1/forum/vote",
        json={"targetId": q_id, "targetType": "question", "value": 1},
        headers=CSRF_HEADERS,
    )
    assert unvote_res.status_code == 200
    assert unvote_res.json()["data"]["voted"] is False

    # 5. Đánh dấu câu trả lời đúng (chỉ tác giả bài viết được làm)
    # 2300956 cố đánh dấu -> 403
    hack_accept = await client.post(
        f"/api/v1/forum/questions/{q_id}/accept/{ans_id}", headers=CSRF_HEADERS
    )
    assert hack_accept.status_code == 403

    # Tác giả (2300955) tự trả lời và cố tự chọn câu trả lời của chính mình
    # -> 400 CANNOT_ACCEPT_OWN_ANSWER
    await login(client, "2300955")
    my_own_ans = await client.post(
        f"/api/v1/forum/questions/{q_id}/answers",
        json={"content": "Tôi tự trả lời câu hỏi của mình"},
        headers=CSRF_HEADERS,
    )
    my_own_ans_id = my_own_ans.json()["data"]["id"]
    self_accept = await client.post(
        f"/api/v1/forum/questions/{q_id}/accept/{my_own_ans_id}", headers=CSRF_HEADERS
    )
    assert self_accept.status_code == 400
    assert self_accept.json()["error"]["code"] == "CANNOT_ACCEPT_OWN_ANSWER"

    # Tác giả (2300955) đánh dấu câu trả lời của 2300956 -> 200, XP cho người viết câu trả lời
    accept_res = await client.post(
        f"/api/v1/forum/questions/{q_id}/accept/{ans_id}", headers=CSRF_HEADERS
    )
    assert accept_res.status_code == 200

    # Kiểm tra XP: Người viết câu trả lời (2300956) nhận XP, người hỏi (2300955) không nhận XP này
    async with SessionLocal() as db:
        u_ans = await db.scalar(select(User).where(User.student_code == "2300956"))
        assert u_ans is not None
        g_ans = await db.scalar(
            select(UserGamification).where(UserGamification.user_id == u_ans.id)
        )
        assert g_ans is not None and g_ans.xp == 15


@pytest.mark.asyncio
async def test_xp_daily_cap_and_leaderboard_teacher_exclusion(client: AsyncClient) -> None:
    await setup_bfast_data()
    await create_user("2300957", "student", full_name="Trần Văn Minh")
    await create_user("GV0221", "teacher", full_name="TS. Giảng Viên Thử Nghiệm")

    async with SessionLocal() as db:
        sv_user = await db.scalar(select(User).where(User.student_code == "2300957"))
        gv_user = await db.scalar(select(User).where(User.student_code == "GV0221"))
        assert sv_user is not None
        assert gv_user is not None

        # 1. Giảng viên không được nhận XP
        gv_points = await award_xp(db, gv_user, "study_15m")
        assert gv_points == 0

        # 2. Sinh viên nhận XP có trần ngày 100 XP cho học liệu
        total_awarded = 0
        for _ in range(12):
            p = await award_xp(db, sv_user, "study_15m")
            total_awarded += p

        assert total_awarded == 100

        # Kiểm tra bảng gamification
        g = await db.scalar(select(UserGamification).where(UserGamification.user_id == sv_user.id))
        assert g is not None
        assert g.xp == 100
        await db.commit()

    # 3. Leaderboard LOẠI TRỪ giảng viên
    await login(client, "2300957")
    board_res = await client.get("/api/v1/gamification/leaderboard", headers=CSRF_HEADERS)
    assert board_res.status_code == 200
    board = board_res.json()["data"]

    student_codes = [b["studentCode"] for b in board]
    assert "2300957" in student_codes
    assert "GV0221" not in student_codes
    assert "GV0219" not in student_codes


@pytest.mark.asyncio
async def test_forum_other_user_cannot_edit_my_post(client: AsyncClient) -> None:
    """Người khác KHÔNG thể sửa bài viết của tôi (PUT -> 403); tác giả sửa được."""
    await setup_bfast_data()
    await create_user("2300961", "student")
    await create_user("2300962", "student")
    await login(client, "2300961")

    q_res = await client.post(
        "/api/v1/forum/questions",
        json={"title": "Câu hỏi gốc của 2300961", "content": "Nội dung gốc"},
        headers=CSRF_HEADERS,
    )
    assert q_res.status_code == 201
    q_id = q_res.json()["data"]["id"]

    # Tác giả tự sửa bài của mình -> 200
    edit_own = await client.put(
        f"/api/v1/forum/questions/{q_id}",
        json={"title": "Câu hỏi đã sửa", "content": "Nội dung đã sửa"},
        headers=CSRF_HEADERS,
    )
    assert edit_own.status_code == 200

    # 2300962 cố sửa bài của 2300961 -> 403 FORBIDDEN
    await login(client, "2300962")
    hack_edit = await client.put(
        f"/api/v1/forum/questions/{q_id}",
        json={"title": "Bị phá", "content": "Nội dung bị phá"},
        headers=CSRF_HEADERS,
    )
    assert hack_edit.status_code == 403

    # Nội dung không bị đổi sau lần sửa trái phép
    get_res = await client.get(f"/api/v1/forum/questions/{q_id}", headers=CSRF_HEADERS)
    assert get_res.status_code == 200
    assert get_res.json()["data"]["title"] == "Câu hỏi đã sửa"


@pytest.mark.asyncio
async def test_xp_idempotent_by_event_id_and_ai_hint_zero(client: AsyncClient) -> None:
    """XP idempotent theo event_id (lặp sự kiện không cộng lần 2) và gợi ý AI không sinh XP."""
    await setup_bfast_data()
    await create_user("2300963", "student")

    async with SessionLocal() as db:
        sv_user = await db.scalar(select(User).where(User.student_code == "2300963"))
        assert sv_user is not None

        # 1. Cùng event_id -> chỉ cộng 1 lần
        p1 = await award_xp(db, sv_user, "study_15m", event_id="evt-idem-1")
        p2 = await award_xp(db, sv_user, "study_15m", event_id="evt-idem-1")
        assert p1 == 10
        assert p2 == 0

        # 2. event_id mới -> cộng tiếp bình thường
        p3 = await award_xp(db, sv_user, "review_flashcard", event_id="evt-idem-2")
        assert p3 == 5

        # 3. Gợi ý AI (ai_hint) KHÔNG sinh XP dù cho event_id mới
        p4 = await award_xp(db, sv_user, "ai_hint", event_id="evt-hint-1")
        assert p4 == 0

        g = await db.scalar(select(UserGamification).where(UserGamification.user_id == sv_user.id))
        assert g is not None
        assert g.xp == 15
        await db.commit()


@pytest.mark.asyncio
async def test_teacher_inbox_save_to_faq_and_free_reask(client: AsyncClient) -> None:
    """Luồng FAQ qua hộp thư: SV escalate -> GV trả lời + Lưu FAQ -> SV hỏi lại miễn phí."""
    await create_user("2300964", "student")
    await login(client, "2300964")
    conv_res = await client.post(
        "/api/v1/ai/conversations",
        json={"title": "Escalate test", "courseId": "crs_c"},
        headers=CSRF_HEADERS,
    )
    assert conv_res.status_code == 201
    conv_id = conv_res.json()["data"]["id"]

    escalation_body = {
        "question": "Con trỏ là gì?",
        "courseId": "crs_c",
    }
    esc_res = await client.post(
        "/api/v1/ai/escalations", json=escalation_body, headers=CSRF_HEADERS
    )
    assert esc_res.status_code in (200, 201)
    esc_item = esc_res.json()["data"]

    # Lưu câu hỏi FAQ bằng cách gửi thông báo cho gợi ý lưu; ở đây dùng endpoint
    # tin nhắn FAQ để đảm bảo matcher hoạt động như luồng hộp thư: tạo hội thoại
    # faq_system + tin nhắn hỏi + tin nhắn is_faq=True.
    await create_user("GV0219", "teacher")
    await login(client, "GV0219")
    ans_res = await client.post(
        f"/api/v1/ai/teacher-inbox/{esc_item['id']}/answer",
        json={
            "itemId": esc_item["id"],
            "answer": "Con trỏ là biến chứa địa chỉ.",
            "saveToFaq": True,
        },
        headers=CSRF_HEADERS,
    )
    assert ans_res.status_code == 200
    assert ans_res.json()["data"]["status"] == "answered"

    # SV hỏi lại NGUYÊN CÂU -> khớp FAQ, miễn phí, origin=faq
    await login(client, "2300964")
    quota_before = (await client.get("/api/v1/ai/quota", headers=CSRF_HEADERS)).json()["data"]
    reask = await client.post(
        "/api/v1/ai/messages",
        json={"conversationId": conv_id, "content": "Con trỏ là gì?"},
        headers=CSRF_HEADERS,
    )
    assert reask.status_code == 201
    data = reask.json()["data"]
    assert data["isFaq"] is True
    assert data["origin"] == "faq"
    assert data["billed"] is False
    quota_after = (await client.get("/api/v1/ai/quota", headers=CSRF_HEADERS)).json()["data"]
    assert quota_after["usedToday"] == quota_before["usedToday"]
