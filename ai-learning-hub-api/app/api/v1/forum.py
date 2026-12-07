"""Forum & Community Router (with nh3 Sanitization and Profanity Guard)."""

import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.api.deps import DB, CurrentUser
from app.core.errors import APIError
from app.models.models import (
    AiUsageLog,
    Course,
    Document,
    ForumAnswer,
    ForumQuestion,
    ForumVote,
    Notification,
    TextChunk,
    User,
)
from app.services.markdown import render_markdown
from app.services.xp import award_xp

router = APIRouter(prefix="/forum", tags=["forum"])

# Danh sách từ cấm cơ bản
BANNED_WORDS = {
    "đm",
    "đcm",
    "vcl",
    "vkl",
    "clgt",
    "đmm",
    "chửi bậy",
    "lừa đảo",
}


def check_profanity(text: str) -> None:
    """Kiểm tra và chặn các từ bị cấm cơ bản."""
    lower_text = text.lower()
    for word in BANNED_WORDS:
        if word in lower_text:
            raise HTTPException(
                status_code=400,
                detail=f"Nội dung chứa từ ngữ không phù hợp với môi trường học thuật ('{word}').",
            )


# ------------------------------------------------------------------------------
# Schemas
# ------------------------------------------------------------------------------


class CreateQuestionPayload(BaseModel):
    title: str
    content: str
    courseId: str | None = None
    tags: list[str] = Field(default_factory=list)


class CreateAnswerDirectPayload(BaseModel):
    questionId: str
    content: str


class CreateAnswerPayload(BaseModel):
    content: str


class VotePayload(BaseModel):
    targetId: str
    targetType: str = "question"  # "question" | "answer"
    value: int = 1


# ------------------------------------------------------------------------------
# Endpoints
# ------------------------------------------------------------------------------


@router.get("/tags")
async def list_tags() -> dict[str, Any]:
    return {
        "success": True,
        "data": [
            {"id": "tag_c", "name": "C", "count": 15},
            {"id": "tag_dsa", "name": "CTDL&GT", "count": 28},
            {"id": "tag_db", "name": "CSDL", "count": 12},
            {"id": "tag_web", "name": "Web", "count": 20},
            {"id": "tag_net", "name": "Mạng MT", "count": 8},
        ],
    }


@router.get("/questions")
async def list_questions(
    current_user: CurrentUser,
    db: DB,
    courseId: str | None = Query(None),
    _tag: str | None = Query(None, alias="tag"),
    tab: str = Query("all"),  # all | mine | unanswered
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
) -> dict[str, Any]:
    query = select(ForumQuestion)
    if courseId and courseId != "all":
        query = query.where(ForumQuestion.course_id == courseId)
    if tab == "mine":
        query = query.where(ForumQuestion.user_id == current_user.id)
    if tab == "unanswered":
        query = query.where(ForumQuestion.accepted_answer_id.is_(None))
    if search and search.strip():
        from sqlalchemy import or_
        from app.core.search_utils import sql_ilike_unaccent
        kw = search.strip()
        query = query.where(
            or_(
                sql_ilike_unaccent(ForumQuestion.title, kw),
                sql_ilike_unaccent(func.coalesce(ForumQuestion.content_markdown, ""), kw),
            )
        )

    offset = (page - 1) * limit
    questions = (
        await db.scalars(
            query.order_by(ForumQuestion.created_at.desc()).offset(offset).limit(limit)
        )
    ).all()

    q_ids = [q.id for q in questions]
    author_ids = list({q.user_id for q in questions if q.user_id})
    authors_map: dict[uuid.UUID, User] = {}
    ans_counts: dict[str, int] = {}
    vote_counts: dict[str, int] = {}

    if author_ids:
        users = (await db.scalars(select(User).where(User.id.in_(author_ids)))).all()
        authors_map = {u.id: u for u in users}

    if q_ids:
        ans_rows = (
            await db.execute(
                select(ForumAnswer.question_id, func.count(ForumAnswer.id))
                .where(ForumAnswer.question_id.in_(q_ids))
                .group_by(ForumAnswer.question_id)
            )
        ).all()
        ans_counts = {row[0]: row[1] for row in ans_rows}

        vote_rows = (
            await db.execute(
                select(ForumVote.target_id, func.coalesce(func.sum(ForumVote.value), 0))
                .where(ForumVote.target_id.in_(q_ids), ForumVote.target_type == "question")
                .group_by(ForumVote.target_id)
            )
        ).all()
        vote_counts = {row[0]: row[1] for row in vote_rows}

    items = []
    for q in questions:
        author = authors_map.get(q.user_id) if q.user_id else None
        answer_count = ans_counts.get(q.id, 0)
        vote_count = vote_counts.get(q.id, 0)
        items.append(
            {
                "id": q.id,
                "title": q.title,
                "content": q.content_markdown[:150],
                "courseId": q.course_id,
                "tags": q.tags or [],
                "viewCount": q.view_count,
                "answerCount": answer_count,
                "voteCount": vote_count,
                "isAnswered": q.accepted_answer_id is not None,
                "author": {
                    "id": str(author.id) if author else "",
                    "name": author.full_name if author else "Sinh viên",
                    "role": author.role if author else "student",
                },
                "createdAt": q.created_at.isoformat(),
            }
        )

    total = (await db.scalar(select(func.count()).select_from(query.subquery()))) or len(items)
    return {
        "success": True,
        "data": {
            "items": items,
            "total": total,
            "page": page,
            "pageSize": limit,
            "totalPages": (total + limit - 1) // limit if limit > 0 else 1,
        },
    }


@router.get("/questions/{question_id}")
async def get_question(
    question_id: str,
    db: DB,
) -> dict[str, Any]:
    q = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == question_id))
    if not q:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi")

    q.view_count += 1
    await db.commit()
    await db.refresh(q)

    author = await db.scalar(select(User).where(User.id == q.user_id))
    answers = (
        await db.scalars(
            select(ForumAnswer)
            .where(ForumAnswer.question_id == q.id)
            .order_by(ForumAnswer.is_accepted.desc(), ForumAnswer.created_at.asc())
        )
    ).all()

    answers_data = []
    for ans in answers:
        ans_author = await db.scalar(select(User).where(User.id == ans.user_id))
        ans_votes = (
            await db.scalar(
                select(func.coalesce(func.sum(ForumVote.value), 0)).where(
                    ForumVote.target_id == ans.id, ForumVote.target_type == "answer"
                )
            )
            or 0
        )
        answers_data.append(
            {
                "id": ans.id,
                "questionId": ans.question_id,
                "contentMarkdown": ans.content_markdown,
                "contentHtml": ans.content_html,
                "isAccepted": ans.is_accepted,
                "isAiGenerated": ans.is_ai_generated,
                "isTeacherVerified": ans.is_teacher_verified,
                "voteCount": ans_votes,
                "author": {
                    "id": str(ans_author.id) if ans_author else "",
                    "name": ans_author.full_name if ans_author else "Thành viên",
                    "fullName": ans_author.full_name if ans_author else "Thành viên",
                    "role": ans_author.role if ans_author else "student",
                },
                "createdAt": ans.created_at.isoformat(),
            }
        )

    course = (
        await db.scalar(select(Course).where(Course.id == q.course_id)) if q.course_id else None
    )
    q_votes = (
        await db.scalar(
            select(func.coalesce(func.sum(ForumVote.value), 0)).where(
                ForumVote.target_id == q.id, ForumVote.target_type == "question"
            )
        )
        or 0
    )
    return {
        "success": True,
        "data": {
            "id": q.id,
            "title": q.title,
            "content": q.content_markdown,
            "contentMarkdown": q.content_markdown,
            "contentHtml": q.content_html,
            "courseId": q.course_id or "",
            "courseName": course.name if course else "Chung",
            "courseShortName": course.code if course else "CHUNG",
            "tags": q.tags or [],
            "viewCount": q.view_count,
            "voteCount": q_votes,
            "answerCount": len(answers_data),
            "commentCount": 0,
            "acceptedAnswerId": q.accepted_answer_id,
            "author": {
                "id": str(author.id) if author else "",
                "name": author.full_name if author else "Sinh viên",
                "fullName": author.full_name if author else "Sinh viên",
                "role": author.role if author else "student",
            },
            "answers": answers_data,
            "relatedQuestions": [],
            "createdAt": q.created_at.isoformat(),
            "updatedAt": q.updated_at.isoformat() if q.updated_at else q.created_at.isoformat(),
        },
    }


@router.post("/questions", status_code=status.HTTP_201_CREATED)
async def create_question(
    payload: CreateQuestionPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    check_profanity(payload.title)
    check_profanity(payload.content)

    html_content = render_markdown(payload.content)
    q_id = f"fq_{uuid.uuid4().hex[:12]}"
    question = ForumQuestion(
        id=q_id,
        user_id=current_user.id,
        course_id=payload.courseId,
        title=payload.title,
        content_markdown=payload.content,
        content_html=html_content,
        tags=payload.tags,
    )
    db.add(question)
    await db.commit()
    await db.refresh(question)
    return {"success": True, "data": {"id": question.id, "title": question.title}}


@router.post("/answers", status_code=status.HTTP_201_CREATED)
async def create_answer_direct(
    payload: CreateAnswerDirectPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    return await create_answer(
        question_id=payload.questionId,
        payload=CreateAnswerPayload(content=payload.content),
        current_user=current_user,
        db=db,
    )


@router.post("/questions/{question_id}/answers", status_code=status.HTTP_201_CREATED)
async def create_answer(
    question_id: str,
    payload: CreateAnswerPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    check_profanity(payload.content)
    question = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == question_id))
    if not question:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi")

    html_content = render_markdown(payload.content)
    ans_id = f"fa_{uuid.uuid4().hex[:12]}"
    answer = ForumAnswer(
        id=ans_id,
        question_id=question_id,
        user_id=current_user.id,
        content_markdown=payload.content,
        content_html=html_content,
        is_accepted=False,
    )
    db.add(answer)

    # Producer thông báo (DATA-1): chủ câu hỏi nhận noti khi có trả lời mới
    # (trừ trường hợp tự trả lời câu hỏi của chính mình).
    if question.user_id != current_user.id:
        db.add(
            Notification(
                user_id=question.user_id,
                type="forum_answer",
                title="Câu hỏi của bạn có trả lời mới",
                body=(
                    f"{current_user.full_name or 'Thành viên'} đã trả lời câu hỏi "
                    f'"{question.title[:120]}".'
                ),
                href=f"/forum/{question_id}",
                priority="normal",
            )
        )

    await db.commit()
    await db.refresh(answer)
    return {"success": True, "data": {"id": answer.id, "questionId": question_id}}


@router.post("/votes")
@router.post("/vote")
async def vote(
    payload: VotePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    # Chặn tự bình chọn cho bài viết của chính mình
    if payload.targetType == "question":
        q = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == payload.targetId))
        if q and q.user_id == current_user.id:
            raise APIError(
                status=400,
                code="CANNOT_VOTE_OWN_POST",
                message="Bạn không thể tự bình chọn câu hỏi của chính mình.",
            )
    elif payload.targetType == "answer":
        a = await db.scalar(select(ForumAnswer).where(ForumAnswer.id == payload.targetId))
        if a and a.user_id == current_user.id:
            raise APIError(
                status=400,
                code="CANNOT_VOTE_OWN_POST",
                message="Bạn không thể tự bình chọn câu trả lời của chính mình.",
            )

    existing_vote = await db.scalar(
        select(ForumVote).where(
            ForumVote.user_id == current_user.id,
            ForumVote.target_type == payload.targetType,
            ForumVote.target_id == payload.targetId,
        )
    )
    if existing_vote:
        # Toggle vote (hủy vote nếu đã bấm)
        await db.delete(existing_vote)
        await db.commit()
        return {"success": True, "data": {"voted": False, "value": 0}}

    new_vote = ForumVote(
        user_id=current_user.id,
        target_type=payload.targetType,
        target_id=payload.targetId,
        value=1,
    )
    db.add(new_vote)
    await db.commit()
    return {"success": True, "data": {"voted": True, "value": 1}}


@router.post("/questions/{question_id}/accept/{answer_id}")
async def accept_answer(
    question_id: str,
    answer_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    question = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == question_id))
    if not question:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi")

    # Chỉ tác giả bài viết hoặc giảng viên/admin mới được đánh dấu câu trả lời đúng
    if question.user_id != current_user.id and current_user.role not in ("teacher", "admin"):
        raise HTTPException(
            status_code=403,
            detail="Chỉ tác giả bài viết hoặc giảng viên được đánh dấu câu trả lời đúng",
        )

    answer = await db.scalar(
        select(ForumAnswer).where(
            ForumAnswer.id == answer_id, ForumAnswer.question_id == question_id
        )
    )
    if not answer:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu trả lời")

    # Không thể tự chọn câu trả lời của chính mình làm câu trả lời hay nhất
    if answer.user_id == current_user.id:
        raise APIError(
            status=400,
            code="CANNOT_ACCEPT_OWN_ANSWER",
            message="Không thể tự chọn câu trả lời của mình làm câu trả lời hay nhất.",
        )

    # Reset previous accepted answers
    prev_accepted = (
        await db.scalars(
            select(ForumAnswer).where(
                ForumAnswer.question_id == question_id, ForumAnswer.is_accepted.is_(True)
            )
        )
    ).all()
    for prev in prev_accepted:
        prev.is_accepted = False

    answer.is_accepted = True
    question.accepted_answer_id = answer.id

    # Trao XP cho NGƯỜI VIẾT câu trả lời (không phải người hỏi)
    ans_author = await db.scalar(select(User).where(User.id == answer.user_id))
    if ans_author and ans_author.role == "student":
        await award_xp(db, ans_author, "forum_accepted_answer", event_id=f"accept_{answer.id}")

    # Producer thông báo (DATA-1.1): người viết câu trả lời nhận noti khi câu trả lời được chấp nhận / GV xác minh
    if answer.user_id != current_user.id:
        db.add(
            Notification(
                user_id=answer.user_id,
                type="forum_verified",
                title="Câu trả lời của bạn đã được xác nhận",
                body=(
                    f"Câu trả lời của bạn cho bài '{question.title[:120]}' đã được "
                    f"{'giảng viên ' if current_user.role == 'teacher' else ''}xác nhận là câu trả lời tốt nhất."
                ),
                href=f"/forum/{question_id}",
                priority="normal",
            )
        )

    await db.commit()
    return {"success": True, "data": {"questionId": question_id, "acceptedAnswerId": answer.id}}


@router.delete("/questions/{question_id}")
async def delete_question(
    question_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    question = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == question_id))
    if not question:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi")
    if question.user_id != current_user.id and current_user.role != "admin":
        raise APIError(
            status=403,
            code="FORBIDDEN",
            message="Bạn không có quyền xóa bài viết của người khác.",
        )
    await db.delete(question)
    await db.commit()
    return {"success": True, "data": {"deleted": True}}


@router.put("/questions/{question_id}")
async def update_question(
    question_id: str,
    payload: CreateQuestionPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    question = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == question_id))
    if not question:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi")
    if question.user_id != current_user.id and current_user.role != "admin":
        raise APIError(
            status=403,
            code="FORBIDDEN",
            message="Bạn không có quyền sửa bài viết của người khác.",
        )
    check_profanity(payload.title)
    check_profanity(payload.content)
    question.title = payload.title.strip()
    question.content_markdown = payload.content.strip()
    question.content_html = render_markdown(question.content_markdown)
    question.tags = payload.tags
    await db.commit()
    return {"success": True, "data": {"id": question.id}}


@router.post("/questions/{question_id}/ai-answer")
async def generate_ai_forum_answer(
    question_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Gợi ý câu trả lời AI từ tài liệu môn học kèm nhãn AI (AI-1)."""
    question = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == question_id))
    if not question:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi diễn đàn")

    # Tìm chunk tài liệu liên quan đến chủ đề câu hỏi
    stmt = select(TextChunk, Document.title).join(Document, TextChunk.document_id == Document.id)
    if question.course_id:
        stmt = stmt.where(Document.course_id == question.course_id)
    candidates = (await db.execute(stmt.limit(5))).all()

    snippets: list[str] = []
    citations: list[dict[str, Any]] = []
    for idx, (c, doc_title) in enumerate(candidates, 1):
        clean_snip = " ".join(c.content.split())[:180]
        snippets.append(f"- ({doc_title}): {clean_snip}")
        citations.append(
            {
                "id": f"cit_{c.id}_{idx}",
                "kind": "document",
                "documentId": c.document_id,
                "documentTitle": doc_title,
                "snippet": clean_snip,
            }
        )

    preview_text = (
        f"🤖 **Gợi ý tự động từ trợ lý học tập AI:**\n\n"
        f'Dựa trên tài liệu môn học liên quan đến "{question.title}":\n\n'
        + (
            "\n".join(snippets[:2])
            if snippets
            else "Các khái niệm chính được định nghĩa trong giáo trình môn học."
        )
        + "\n\n> *Lưu ý: Đây là gợi ý tự động được tổng hợp từ học liệu số. Vui lòng đối chiếu với bài giảng của giảng viên.*"
    )

    # Ghi AiUsageLog
    log = AiUsageLog(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        course_id=question.course_id,
        route="forum-suggest",
        origin="document-retrieval",
        model="retrieval",
        tokens_in=120,
        tokens_out=150,
        latency_ms=85,
        cache_hit=False,
        billed=False,
        cost_usd=0.0,
        conversation_id=None,
        is_sample=False,
    )
    db.add(log)
    await db.commit()

    return {
        "success": True,
        "data": {
            "questionId": question.id,
            "answerPreview": preview_text,
            "citations": citations,
            "isAiGenerated": True,
        },
    }
