"""AI Study Advisor & Smart QA Router."""

import os
import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.deps import DB, CurrentUser
from app.api.v1.admin import read_ai_config
from app.core.cache import runtime_state
from app.core.config import settings
from app.core.errors import APIError
from app.models.models import (
    AiCache,
    AiConversation,
    AiMessage,
    AiQuotaUsage,
    AiUsageLog,
    AuditLog,
    Document,
    ForumAnswer,
    ForumQuestion,
    Notification,
    TeacherInboxTicket,
    TextChunk,
    User,
)
from app.services.ai_router import route_ai_pipeline
from app.services.sm2 import vn_date_key

router = APIRouter(prefix="/ai", tags=["ai"])

DAILY_STUDENT_QUOTA = 20


# ------------------------------------------------------------------------------
# Schemas
# ------------------------------------------------------------------------------


class CreateConversationPayload(BaseModel):
    title: str = "Hội thoại mới"
    courseId: str | None = None


class UpdateConversationPayload(BaseModel):
    title: str | None = None


class SendMessagePayload(BaseModel):
    conversationId: str | None = None
    content: str = ""
    message: str | None = None
    courseId: str | None = None
    documentId: str | None = None
    contextDocumentId: str | None = None
    contextPage: int | None = None
    contextTimeSeconds: int | float | None = None
    contextSelectedText: str | None = None
    codeBlock: str | None = None
    clientCacheKey: str | None = None
    mode: str = "rag"  # "rag" | "socratic" | "code-explain" | "career-advice"
    scope: Any = "all"  # str or dict {"scope": "all", ...}
    allowGeneralKnowledge: bool = False
    revealAnswer: bool = False
    socraticTurns: int = 0
    stream: bool = False


class FeedbackPayload(BaseModel):
    rating: str = "like"  # "like" | "dislike"
    reason: str | None = None


class AnswerInboxPayload(BaseModel):
    itemId: str
    answer: str
    saveToFaq: bool = True


# ------------------------------------------------------------------------------
# Quota Endpoints
# ------------------------------------------------------------------------------


async def get_user_daily_used(db: DB, user_id: uuid.UUID) -> int:
    """Lượt hỏi AI hôm nay: đọc trực tiếp bảng ai_quota_usage (DB)."""
    today_key = vn_date_key(datetime.now(UTC))
    used_db = (
        await db.scalar(
            select(AiQuotaUsage.used).where(
                AiQuotaUsage.user_id == user_id, AiQuotaUsage.date == today_key
            )
        )
        or 0
    )
    return int(used_db)


async def increment_user_daily_used(db: DB, user_id: uuid.UUID) -> int:
    """Tăng lượt hỏi AI hôm nay trong bảng ai_quota_usage (upsert theo ngày)."""
    today_key = vn_date_key(datetime.now(UTC))
    row = await db.scalar(
        select(AiQuotaUsage).where(AiQuotaUsage.user_id == user_id, AiQuotaUsage.date == today_key)
    )
    if row is None:
        row = AiQuotaUsage(user_id=user_id, date=today_key, used=1)
        db.add(row)
        return 1
    row.used = int(row.used) + 1
    return int(row.used)


@router.get("/config")
async def get_public_ai_config(db: DB, _current_user: CurrentUser) -> dict[str, Any]:
    """Trả cấu hình AI hiện hành cho người dùng đã đăng nhập (trang Cài đặt)."""
    return await read_ai_config(db)


@router.get("/quota")
async def get_quota(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    used = await get_user_daily_used(db, current_user.id)
    rem = max(0, DAILY_STUDENT_QUOTA - used)
    return {
        "success": True,
        "data": {
            "dailyLimit": DAILY_STUDENT_QUOTA,
            "usedToday": used,
            "remaining": rem,
            "hasQuota": rem > 0,
            "role": current_user.role,
        },
    }


@router.get("/quota/state")
async def get_quota_state(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    used = await get_user_daily_used(db, current_user.id)
    rem = max(0, DAILY_STUDENT_QUOTA - used)
    return {
        "success": True,
        "data": {
            "dailyLimit": DAILY_STUDENT_QUOTA,
            "used": used,
            "remaining": rem,
            "resetTime": "00:00:00 UTC+7",
            "isExceeded": rem <= 0,
        },
    }


# ------------------------------------------------------------------------------
# Conversations
# ------------------------------------------------------------------------------


@router.get("/conversations")
async def list_conversations(
    current_user: CurrentUser,
    db: DB,
    courseId: str | None = Query(None),
) -> dict[str, Any]:
    query = select(AiConversation).where(AiConversation.user_id == current_user.id)
    if courseId:
        query = query.where(AiConversation.course_id == courseId)

    convs = (await db.scalars(query.order_by(AiConversation.updated_at.desc()))).all()

    items = []
    for c in convs:
        last_msg = await db.scalar(
            select(AiMessage)
            .where(AiMessage.conversation_id == c.id)
            .order_by(AiMessage.created_at.desc())
            .limit(1)
        )
        items.append(
            {
                "id": c.id,
                "title": c.title,
                "courseId": c.course_id,
                "createdAt": c.created_at.isoformat(),
                "updatedAt": c.updated_at.isoformat(),
                "lastMessage": last_msg.content[:80] if last_msg else "",
                "messageCount": 1,
            }
        )
    return {"success": True, "data": items}


@router.get("/conversations/{conversation_id}")
async def get_conversation(
    conversation_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    conv = await db.scalar(
        select(AiConversation).where(
            AiConversation.id == conversation_id, AiConversation.user_id == current_user.id
        )
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc hội thoại")

    msgs = (
        await db.scalars(
            select(AiMessage)
            .where(AiMessage.conversation_id == conv.id)
            .order_by(AiMessage.created_at.asc())
        )
    ).all()

    messages_data = []
    for m in msgs:
        messages_data.append(
            {
                "id": m.id,
                "conversationId": m.conversation_id,
                "role": m.role,
                "content": m.content,
                "citations": m.citations or [],
                "isFaq": m.is_faq,
                "createdAt": m.created_at.isoformat(),
            }
        )

    return {
        "success": True,
        "data": {
            "id": conv.id,
            "title": conv.title,
            "courseId": conv.course_id,
            "messages": messages_data,
            "createdAt": conv.created_at.isoformat(),
            "updatedAt": conv.updated_at.isoformat(),
        },
    }


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
async def create_conversation(
    payload: CreateConversationPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    conv_id = f"conv_{uuid.uuid4().hex[:12]}"
    conv = AiConversation(
        id=conv_id,
        user_id=current_user.id,
        title=payload.title,
        course_id=payload.courseId,
    )
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return {
        "success": True,
        "data": {
            "id": conv.id,
            "title": conv.title,
            "courseId": conv.course_id,
            "createdAt": conv.created_at.isoformat(),
            "updatedAt": conv.updated_at.isoformat(),
        },
    }


@router.patch("/conversations/{conversation_id}")
async def update_conversation(
    conversation_id: str,
    payload: UpdateConversationPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    conv = await db.scalar(
        select(AiConversation).where(
            AiConversation.id == conversation_id, AiConversation.user_id == current_user.id
        )
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc hội thoại")

    if payload.title:
        conv.title = payload.title
    await db.commit()
    await db.refresh(conv)
    return {"success": True, "data": {"id": conv.id, "title": conv.title}}


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(
    conversation_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    conv = await db.scalar(
        select(AiConversation).where(
            AiConversation.id == conversation_id, AiConversation.user_id == current_user.id
        )
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc hội thoại")

    await db.delete(conv)
    await db.commit()
    return {"success": True, "data": None}


@router.post("/conversations/{conversation_id}/pin")
async def toggle_pin_conversation(
    conversation_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    conv = await db.scalar(
        select(AiConversation).where(
            AiConversation.id == conversation_id, AiConversation.user_id == current_user.id
        )
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc hội thoại")
    return {"success": True, "data": {"id": conv.id, "pinned": True}}


# ------------------------------------------------------------------------------
# Send Message & Smart QA with Quota Enforcement
# ------------------------------------------------------------------------------


@router.post("/chat", status_code=status.HTTP_201_CREATED)
@router.post("/messages", status_code=status.HTTP_201_CREATED)
async def send_message(
    payload: SendMessagePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    if not payload.content and payload.message:
        payload.content = payload.message
    # 0. Rate limiting Redis (chặn tần suất hỏi dồn dập)
    if runtime_state.limiter:
        rate_key = f"rate:ai:{current_user.id}"
        rate_res = await runtime_state.limiter.check(rate_key, limit=30, window=60)
        if not rate_res["allowed"]:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Quá nhiều yêu cầu hỏi AI, vui lòng thử lại sau.",
                headers={"Retry-After": str(rate_res["retry_after"])},
            )

    # 1. Tìm hoặc tạo conversation
    conv = None
    if payload.conversationId:
        conv = await db.scalar(
            select(AiConversation).where(
                AiConversation.id == payload.conversationId,
                AiConversation.user_id == current_user.id,
            )
        )
    if not conv:
        conv_id = payload.conversationId or f"conv_{uuid.uuid4().hex[:12]}"
        conv = AiConversation(
            id=conv_id,
            user_id=current_user.id,
            title=payload.content[:50] or "Cuộc hội thoại mới",
            course_id=payload.courseId or "crs_c",
        )
        db.add(conv)
        await db.flush()

    course_id = payload.courseId or conv.course_id

    # 2. Lưu tin nhắn của người dùng
    user_msg_id = f"msg_{uuid.uuid4().hex[:12]}"
    user_msg = AiMessage(
        id=user_msg_id,
        conversation_id=conv.id,
        role="user",
        content=payload.content,
        citations=[],
    )
    db.add(user_msg)
    await db.flush()

    # 3. Chạy qua bộ định tuyến AI 5 bước (app/services/ai_router.py)
    ai_config = await read_ai_config(db)
    if not ai_config.get("enabled", True):
        raise APIError(403, "AI_DISABLED", "Trợ lý AI hiện đang tạm tắt bởi quản trị viên.")

    max_chars = int(ai_config.get("maxInputCharacters", 6000))
    if len(payload.content) > max_chars:
        raise APIError(
            400,
            "INPUT_TOO_LONG",
            f"Câu hỏi vượt quá giới hạn {max_chars} ký tự theo cấu hình hệ thống.",
        )

    features = ai_config.get("features") or {}
    if payload.mode == "code-explain" and not features.get("codeExplain", True):
        raise APIError(403, "FEATURE_DISABLED", "Tính năng giải thích code đang tạm tắt.")
    if payload.mode == "career-advice" and not features.get("careerAdvice", True):
        raise APIError(403, "FEATURE_DISABLED", "Tính năng tư vấn nghề nghiệp đang tạm tắt.")

    routing = ai_config.get("routing") or {}
    allow_general = bool(payload.allowGeneralKnowledge or routing.get("allowGeneralKnowledge", False))

    # Kiểm tra cấu hình LLM nếu người dùng chủ động yêu cầu kiến thức chung mà chưa có key
    has_llm_key = bool(
        settings.gemini_api_key or os.getenv("OPENAI_API_KEY") or os.getenv("GEMINI_API_KEY")
    )
    if payload.allowGeneralKnowledge and not has_llm_key:
        raise APIError(
            503,
            "LLM_NOT_CONFIGURED",
            "Cần cấu hình khóa AI (GEMINI_API_KEY hoặc OPENAI_API_KEY) để sinh câu trả lời bằng kiến thức chung.",
        )

    decision = await route_ai_pipeline(
        db=db,
        user=current_user,
        question=payload.content,
        course_id=course_id,
        document_id=payload.documentId,
        mode=payload.mode,
        scope=payload.scope,
        conversation_id=conv.id,
        allow_general_knowledge=allow_general,
        reveal_answer=payload.revealAnswer,
        socratic_turns=payload.socraticTurns,
        config=ai_config,
    )

    # 4. Lưu câu trả lời của AI
    ai_msg_id = f"msg_{uuid.uuid4().hex[:12]}"
    ai_msg = AiMessage(
        id=ai_msg_id,
        conversation_id=conv.id,
        role="assistant",
        content=decision.answer,
        citations=decision.citations,
        is_faq=decision.step == "faq",
    )
    db.add(ai_msg)
    conv.updated_at = datetime.now(UTC)

    # 5. Ghi AuditLog metadata (bảo mật: không ghi câu hỏi/câu trả lời)
    audit = AuditLog(
        actor_id=current_user.id,
        action="ai_query",
        target_type="ai_conversation",
        target_id=conv.id[:32],
        details={
            "step": decision.step,
            "origin": decision.origin,
            "route": decision.route,
            "billed": decision.billed,
            "model": decision.model,
            "tokensIn": decision.tokens_in,
            "tokensOut": decision.tokens_out,
            "citationCount": len(decision.citations),
            "courseId": course_id,
        },
    )
    db.add(audit)
    await db.commit()
    await db.refresh(ai_msg)

    return {
        "success": True,
        "data": {
            "id": ai_msg.id,
            "conversationId": conv.id,
            "role": "assistant",
            "content": ai_msg.content,
            "citations": ai_msg.citations,
            "origin": decision.origin,
            "originDetail": decision.reason,
            "billed": decision.billed,
            "isFaq": decision.step == "faq",
            "status": "done",
            "modelUsed": decision.model,
            "tokensUsed": decision.tokens_in + decision.tokens_out,
            "latencyMs": decision.latency_ms,
            "socraticHints": decision.socratic_hints,
            "followUpQuestions": decision.follow_up_questions,
            "actionCards": decision.action_cards,
            "quickReplies": decision.quick_replies,
            "costBadge": decision.cost_badge
            or {
                "label": "AI (-1 lượt)" if decision.billed else "Miễn phí · Dữ liệu hệ thống",
                "billed": decision.billed,
                "tier": decision.step,
            },
            "createdAt": ai_msg.created_at.isoformat(),
        },
    }


@router.post("/messages/{message_id}/feedback")
async def send_feedback(message_id: str, payload: FeedbackPayload) -> dict[str, Any]:
    return {"success": True, "data": {"messageId": message_id, "rating": payload.rating}}


@router.post("/messages/{message_id}/report")
async def report_answer(message_id: str, _payload: dict[str, Any]) -> dict[str, Any]:
    return {"success": True, "data": {"messageId": message_id, "reported": True}}


@router.post("/messages/{message_id}/faq")
async def save_as_faq(
    message_id: str,
    _current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    msg = await db.scalar(select(AiMessage).where(AiMessage.id == message_id))
    if not msg:
        raise HTTPException(status_code=404, detail="Không tìm thấy tin nhắn")

    msg.is_faq = True
    await db.commit()
    return {"success": True, "data": {"messageId": message_id, "isFaq": True}}


# ------------------------------------------------------------------------------
# FAQ & Suggestions (Free channels)
# ------------------------------------------------------------------------------


@router.get("/faq")
async def get_faq_entries(
    db: DB,
    courseId: str | None = Query(None),
) -> dict[str, Any]:
    # Query approved FAQ messages from DB
    query = select(AiMessage).where(AiMessage.is_faq.is_(True)).order_by(AiMessage.created_at.asc())
    faq_msgs = (await db.scalars(query.limit(50))).all()

    items = []
    for m in faq_msgs:
        # Lấy câu hỏi người dùng đặt ngay trước câu trả lời này trong hội thoại
        user_prompt = await db.scalar(
            select(AiMessage)
            .where(
                AiMessage.conversation_id == m.conversation_id,
                AiMessage.role == "user",
                AiMessage.created_at <= m.created_at,
            )
            .order_by(AiMessage.created_at.desc())
            .limit(1)
        )
        conv = await db.scalar(select(AiConversation).where(AiConversation.id == m.conversation_id))
        c_id = (conv.course_id if conv and conv.course_id else None) or courseId or "crs_c"
        if courseId and courseId not in ("all", c_id):
            continue

        q_text = user_prompt.content if user_prompt else (m.content[:80] + "...")
        course_name = "Lập trình C"
        if c_id == "crs_dsa":
            course_name = "Cấu trúc dữ liệu & Giải thuật"
        elif c_id == "crs_db":
            course_name = "Cơ sở dữ liệu"
        elif c_id == "crs_os":
            course_name = "Hệ điều hành"

        items.append(
            {
                "id": m.id,
                "question": q_text,
                "answer": m.content,
                "courseId": c_id,
                "courseName": course_name,
                "views": 42,
                "citations": m.citations or [],
            }
        )

    return {"success": True, "data": items}


@router.get("/suggestions")
async def get_suggestions(limit: int = Query(6)) -> dict[str, Any]:
    return {
        "success": True,
        "data": [
            {"id": "sug_1", "text": "Khái niệm danh sách liên kết đơn trong CTDL&GT"},
            {"id": "sug_2", "text": "Phân biệt tiến trình (Process) và luồng (Thread)"},
            {"id": "sug_3", "text": "Các chuẩn hoá cơ sở dữ liệu 1NF, 2NF, 3NF"},
            {"id": "sug_4", "text": "Mô hình OSI 7 tầng hoạt động ra sao?"},
        ][:limit],
    }


@router.get("/saving-tip")
async def get_saving_tip() -> dict[str, Any]:
    return {
        "success": True,
        "data": {
            "savedTokensThisWeek": 15000,
            "savedUsdThisWeek": 0.05,
            "cacheHitRate": 82.5,
            "message": (
                "Tra cứu bài giảng và tóm tắt có sẵn trước khi hỏi AI để tiết kiệm quota hàng ngày."
            ),
        },
    }


@router.post("/similar-questions")
async def find_similar_questions(_payload: dict[str, Any]) -> dict[str, Any]:
    return {"success": True, "data": []}


@router.post("/quick-suggestions")
async def find_quick_suggestions(_payload: dict[str, Any]) -> dict[str, Any]:
    return {"success": True, "data": []}


@router.get("/usage/my")
async def get_my_usage(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Sinh viên xem quota còn lại, số lượt đã dùng trong ngày, phân bổ theo route."""
    today_key = vn_date_key(datetime.now(UTC))
    used = await get_user_daily_used(db, current_user.id)
    daily_limit = (
        DAILY_STUDENT_QUOTA
        if current_user.role == "student"
        else (300 if current_user.role == "teacher" else 1000)
    )
    rem = max(0, daily_limit - used)

    today_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    logs = (
        await db.scalars(
            select(AiUsageLog).where(
                AiUsageLog.user_id == current_user.id,
                AiUsageLog.created_at >= today_start,
            )
        )
    ).all()
    route_counts: dict[str, int] = {}
    saved_today = 0
    for log in logs:
        route_counts[log.route] = route_counts.get(log.route, 0) + 1
        if not log.billed:
            saved_today += 1

    return {
        "success": True,
        "data": {
            "dailyLimit": daily_limit,
            "usedToday": used,
            "remaining": rem,
            "savedToday": saved_today,
            "routeBreakdown": route_counts,
            "quotaDate": today_key,
            "resetsAt": "00:00:00 UTC+7",
        },
    }


@router.get("/cache")
async def list_cache_entries(
    db: DB,
    courseId: str | None = Query(None),
    limit: int = Query(50, ge=1, le=100),
) -> dict[str, Any]:
    """Trả danh sách câu trả lời trong cache ngữ nghĩa thật kèm số lượt hit."""
    stmt = select(AiCache)
    if courseId:
        stmt = stmt.where(AiCache.course_id == courseId)
    rows = (await db.scalars(stmt.order_by(AiCache.hit_count.desc()).limit(limit))).all()
    items = []
    for r in rows:
        items.append(
            {
                "id": str(r.id),
                "courseId": r.course_id,
                "documentId": r.document_id,
                "question": r.question_raw,
                "answer": r.answer[:240],
                "citations": r.citations or [],
                "hitCount": r.hit_count,
                "tokensSaved": r.tokens_saved,
                "createdAt": r.created_at.isoformat(),
            }
        )
    return {"success": True, "data": items}


@router.get("/forum-threads")
async def list_forum_threads(
    db: DB,
    courseId: str | None = Query(None),
    limit: int = Query(50, ge=1, le=100),
) -> dict[str, Any]:
    """Trả danh sách chủ đề diễn đàn thật đã có đáp án được chọn/xác nhận."""
    stmt = select(ForumQuestion).where(ForumQuestion.accepted_answer_id.is_not(None))
    if courseId:
        stmt = stmt.where(ForumQuestion.course_id == courseId)
    rows = (await db.scalars(stmt.order_by(ForumQuestion.created_at.desc()).limit(limit))).all()
    items = []
    for q in rows:
        ans = await db.scalar(select(ForumAnswer).where(ForumAnswer.id == q.accepted_answer_id))
        items.append(
            {
                "id": q.id,
                "title": q.title,
                "courseId": q.course_id,
                "viewCount": q.view_count,
                "hasAcceptedAnswer": True,
                "verifiedByTeacher": ans.is_teacher_verified if ans else False,
                "answerPreview": ans.content_markdown[:200] if ans else "",
                "createdAt": q.created_at.isoformat(),
            }
        )
    return {"success": True, "data": items}


@router.post("/document-content")
async def query_document_content(
    payload: dict[str, Any],
    db: DB,
) -> dict[str, Any]:
    """Truy xuất nội dung chunk của tài liệu để AI tóm tắt hoặc sinh trắc nghiệm."""
    doc_id = str(payload.get("documentId") or "")
    if not doc_id:
        raise HTTPException(status_code=400, detail="Thiếu documentId")
    doc = await db.scalar(select(Document).where(Document.id == doc_id))
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")

    chunks = (
        await db.scalars(
            select(TextChunk)
            .where(TextChunk.document_id == doc.id)
            .order_by(TextChunk.chunk_index.asc())
        )
    ).all()
    return {
        "success": True,
        "data": {
            "documentId": doc.id,
            "title": doc.title,
            "courseId": doc.course_id,
            "totalChunks": len(chunks),
            "chunks": [
                {
                    "id": c.id,
                    "index": c.chunk_index,
                    "content": c.content[:300],
                    "pageNumber": c.page_number,
                }
                for c in chunks[:10]
            ],
        },
    }


# ------------------------------------------------------------------------------
# Teacher Inbox & Escalations (Teacher / Admin Only)
# ------------------------------------------------------------------------------


def _ticket_payload(
    ticket: TeacherInboxTicket,
    student_name: str | None = None,
    answered_by: str | None = None,
) -> dict[str, Any]:
    """Dựng payload hộp thư giữ nguyên khuôn JSON như bản in-memory trước đây."""
    data: dict[str, Any] = {
        "id": ticket.id,
        "studentId": str(ticket.user_id),
        "studentName": student_name or "Sinh viên",
        "question": ticket.question_text,
        "courseId": ticket.course_id or "crs_c",
        # "open" hiển thị cho frontend là "pending" (giữ khuôn cũ trước DATA-1).
        "status": "pending" if ticket.status == "open" else ticket.status,
        "assignedTeacherId": (
            str(ticket.assigned_teacher_id) if ticket.assigned_teacher_id else None
        ),
        "createdAt": ticket.created_at.isoformat(),
    }
    if ticket.answer_text is not None:
        data["answer"] = ticket.answer_text
    if answered_by:
        data["answeredBy"] = answered_by
    if ticket.answered_at is not None:
        data["answeredAt"] = ticket.answered_at.isoformat()
    return data


@router.post("/escalations")
async def escalate_to_teacher(
    payload: dict[str, Any],
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Sinh viên gửi câu hỏi vào hộp thư giảng viên -> tạo ticket trong DB."""
    ticket = TeacherInboxTicket(
        user_id=current_user.id,
        course_id=str(payload.get("courseId") or "crs_c"),
        status="open",
        question_text=str(payload.get("question") or ""),
    )
    db.add(ticket)
    await db.commit()
    await db.refresh(ticket)
    return {"success": True, "data": _ticket_payload(ticket, current_user.full_name)}


async def _get_teacher_ticket(
    db: DB, item_id: str, current_user: CurrentUser, *, require_role: bool = True
) -> TeacherInboxTicket:
    """Đọc ticket theo id; kiểm quyền GV/admin và trả 404 nếu không có."""
    if require_role and current_user.role not in ("teacher", "admin"):
        raise HTTPException(status_code=403, detail="Chỉ giảng viên/admin có quyền này")
    ticket = await db.scalar(select(TeacherInboxTicket).where(TeacherInboxTicket.id == item_id))
    if not ticket:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi")
    return ticket


@router.get("/teacher-inbox")
async def list_teacher_inbox(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Danh sách phiếu câu hỏi sinh viên chuyển giảng viên (đọc từ DB)."""
    if current_user.role not in ("teacher", "admin"):
        raise HTTPException(
            status_code=403, detail="Chỉ giảng viên/admin có quyền xem hộp thư câu hỏi"
        )
    tickets = (
        await db.scalars(select(TeacherInboxTicket).order_by(TeacherInboxTicket.created_at.desc()))
    ).all()

    items: list[dict[str, Any]] = []
    user_ids = list({t.user_id for t in tickets})
    students: dict[uuid.UUID, User] = {}
    if user_ids:
        for u in (await db.scalars(select(User).where(User.id.in_(user_ids)))).all():
            students[u.id] = u
    for t in tickets:
        student = students.get(t.user_id)
        answerer: User | None = None
        if t.answerer_id:
            answerer = await db.scalar(select(User).where(User.id == t.answerer_id))
        items.append(
            _ticket_payload(
                t,
                student.full_name if student else None,
                answerer.full_name if answerer else None,
            )
        )
    return {"success": True, "data": items}


@router.post("/teacher-inbox/{item_id}/assign")
async def assign_teacher_inbox(
    item_id: str,
    payload: dict[str, Any],
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Phân công giảng viên phụ trách phiếu (status -> assigned) kèm thông báo và audit log."""
    ticket = await _get_teacher_ticket(db, item_id, current_user)
    raw_teacher = str(payload.get("targetTeacherId") or payload.get("teacherId") or current_user.id)
    try:
        teacher_uuid = uuid.UUID(raw_teacher)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="teacherId không hợp lệ") from exc

    target_teacher = await db.scalar(
        select(User).where(User.id == teacher_uuid, User.role.in_(("teacher", "admin")))
    )
    if not target_teacher:
        raise HTTPException(status_code=404, detail="Giảng viên được gán không tồn tại.")

    ticket.assigned_teacher_id = teacher_uuid
    ticket.status = "assigned"

    # Ghi nhận ký kiểm toán
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="ASSIGN_TEACHER_TICKET",
            target_type="teacher_inbox_ticket",
            target_id=ticket.id,
            description=f"Giảng viên {current_user.full_name} phân công phiếu {ticket.id} cho {target_teacher.full_name}",
            level="info",
            details={"assigned_to": str(teacher_uuid), "teacher_name": target_teacher.full_name},
        )
    )

    # Gửi thông báo cho giảng viên được phân công
    db.add(
        Notification(
            user_id=teacher_uuid,
            type="ticket_assigned",
            title="Phiếu câu hỏi mới được phân công",
            body=f"{current_user.full_name or 'Hệ thống'} đã chuyển phiếu câu hỏi #{ticket.id} cho bạn xử lý.",
            href="/teacher/inbox",
            priority="normal",
        )
    )

    await db.commit()
    await db.refresh(ticket)
    return {
        "success": True,
        "data": _ticket_payload(ticket, current_user.full_name, target_teacher.full_name),
    }


@router.patch("/teacher-inbox/{item_id}/status")
async def update_teacher_inbox_status(
    item_id: str,
    payload: dict[str, Any],
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Đổi trạng thái phiếu (open/new/in_progress/assigned/answered/closed)."""
    ticket = await _get_teacher_ticket(db, item_id, current_user)
    raw_status = str(payload.get("status") or "").lower()
    status_map = {
        "new": "open",
        "open": "open",
        "in_progress": "assigned",
        "assigned": "assigned",
        "answered": "answered",
        "closed": "closed",
    }
    if raw_status not in status_map:
        raise HTTPException(status_code=422, detail="Trạng thái không hợp lệ")

    new_status = status_map[raw_status]
    ticket.status = new_status

    response_text = payload.get("response") or payload.get("answer")
    if response_text:
        ticket.answer_text = str(response_text)
        ticket.answered_at = datetime.now(UTC)
        ticket.answerer_id = current_user.id

    if new_status == "answered" and not ticket.answered_at:
        ticket.answered_at = datetime.now(UTC)
        ticket.answerer_id = current_user.id

    # Ghi nhận ký kiểm toán
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="UPDATE_TEACHER_TICKET_STATUS",
            target_type="teacher_inbox_ticket",
            target_id=ticket.id,
            description=f"Giảng viên {current_user.full_name} đổi trạng thái phiếu {ticket.id} sang {new_status}",
            level="info",
            details={"status": new_status, "has_response": bool(response_text)},
        )
    )

    # Nếu trạng thái là đã trả lời, gửi thông báo cho sinh viên
    if new_status == "answered":
        ans_preview = (ticket.answer_text or "Đã được giảng viên xử lý.")[:180]
        db.add(
            Notification(
                user_id=ticket.user_id,
                type="teacher_inbox_answered",
                title="Giảng viên đã cập nhật câu hỏi của bạn",
                body=f"{current_user.full_name or 'Giảng viên'} đã xử lý phiếu: {ans_preview}",
                href="/ai",
                priority="normal",
            )
        )

    await db.commit()
    await db.refresh(ticket)
    return {"success": True, "data": _ticket_payload(ticket, current_user.full_name)}


@router.post("/teacher-inbox/{item_id}/answer")
async def answer_teacher_inbox(
    item_id: str,
    payload: AnswerInboxPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    if current_user.role not in ("teacher", "admin"):
        raise HTTPException(status_code=403, detail="Không có quyền trả lời")

    ticket = await _get_teacher_ticket(db, item_id, current_user, require_role=False)

    ticket.status = "answered"
    ticket.answer_text = payload.answer
    ticket.answerer_id = current_user.id
    ticket.answered_at = datetime.now(UTC)

    # Thông báo cho sinh viên gửi câu hỏi (producer — DATA-1)
    db.add(
        Notification(
            user_id=ticket.user_id,
            type="teacher_inbox_answered",
            title="Giảng viên đã trả lời câu hỏi của bạn",
            body=f"{current_user.full_name or 'Giảng viên'} đã trả lời: {payload.answer[:180]}",
            href="/ai",
            priority="normal",
        )
    )

    if payload.saveToFaq:
        # Create FAQ item: hội thoại hệ thống + tin nhắn HỎI (role=user) + tin
        # nhắn TRẢ LỜI is_faq=True. Tin nhắn hỏi là mốc để send_message nhận
        # diện sinh viên hỏi lại cùng câu và miễn lượt AI.
        faq_conv = await db.scalar(select(AiConversation).where(AiConversation.id == "faq_system"))
        if not faq_conv:
            db.add(
                AiConversation(
                    id="faq_system",
                    user_id=current_user.id,
                    title="Hỏi-đáp thường gặp (FAQ)",
                    course_id=ticket.course_id,
                )
            )
            await db.flush()
        db.add(
            AiMessage(
                id=f"msg_{uuid.uuid4().hex[:12]}",
                conversation_id="faq_system",
                role="user",
                content=str(ticket.question_text or ""),
                citations=[],
            )
        )
        faq_msg = AiMessage(
            id=f"faq_{uuid.uuid4().hex[:10]}",
            conversation_id="faq_system",
            role="assistant",
            content=f"**Hỏi:** {ticket.question_text}\n\n**Trả lời:** {payload.answer}",
            is_faq=True,
        )
        db.add(faq_msg)
        await db.commit()

    return {"success": True, "data": _ticket_payload(ticket, None, current_user.full_name)}


# ------------------------------------------------------------------------------
# Usage Logs (Security Requirement: Never leak student chat contents to admin)
# ------------------------------------------------------------------------------


@router.get("/usage-logs")
async def list_usage_logs(
    current_user: CurrentUser,
    db: DB,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    route: str | None = Query(None),
    model: str | None = Query(None),
    userId: str | None = Query(None),
) -> dict[str, Any]:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Chỉ quản trị viên có quyền xem nhật ký")

    stmt = select(AiUsageLog)
    if route:
        stmt = stmt.where(AiUsageLog.route == route)
    if model:
        stmt = stmt.where(AiUsageLog.model == model)
    if userId:
        try:
            u_uuid = uuid.UUID(userId)
            stmt = stmt.where(AiUsageLog.user_id == u_uuid)
        except ValueError:
            pass

    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * limit
    logs = (
        await db.scalars(stmt.order_by(AiUsageLog.created_at.desc()).offset(offset).limit(limit))
    ).all()

    # BẢO MẬT BẤT BIẾN: Tuyệt đối không trả ra nội dung hội thoại (câu hỏi/câu trả lời),
    # chỉ trả metadata kỹ thuật phục vụ đo lường và tối ưu chi phí.
    items = []
    for lg in logs:
        items.append(
            {
                "id": lg.id,
                "userId": str(lg.user_id),
                "courseId": lg.course_id,
                "route": lg.route,
                "origin": lg.origin,
                "model": lg.model,
                "tokensIn": lg.tokens_in,
                "tokensOut": lg.tokens_out,
                "tokensUsed": lg.tokens_in + lg.tokens_out,
                "latencyMs": lg.latency_ms,
                "cacheHit": lg.cache_hit,
                "billed": lg.billed,
                "costUsd": lg.cost_usd,
                "createdAt": lg.created_at.isoformat(),
            }
        )
    return {
        "success": True,
        "data": {
            "items": items,
            "total": total,
            "page": page,
            "limit": limit,
            "pages": (total + limit - 1) // limit if limit > 0 else 1,
        },
    }
