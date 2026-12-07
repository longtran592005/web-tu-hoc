"""Unified search service across courses, documents, concepts, quizzes, forum questions and notes."""

from __future__ import annotations

import unicodedata
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import (
    Concept,
    Course,
    Document,
    ForumQuestion,
    PersonalNote,
    QuizQuestion,
    User,
)


def remove_accents(text: str) -> str:
    """Normalize text by removing accents for search indexing/matching."""
    if not text:
        return ""
    text = text.replace("đ", "d").replace("Đ", "D")
    normalized = unicodedata.normalize("NFKD", text)
    return "".join(c for c in normalized if not unicodedata.combining(c)).lower()


def compute_match_score(
    title: str, content: str, query: str, updated_at: datetime | None = None
) -> tuple[int, str]:
    """Compute relevance score and match type (title, keyword, semantic)."""
    norm_title = remove_accents(title)
    norm_content = remove_accents(content)
    norm_q = remove_accents(query).strip()

    if not norm_q:
        return 0, "keyword"

    score = 0
    match_type = "keyword"

    # Title prefix match
    if norm_title.startswith(norm_q):
        score += 100
        match_type = "title"
    # Title contains match
    elif norm_q in norm_title:
        score += 60
        match_type = "title"
    # Content contains match
    elif norm_q in norm_content:
        score += 30
        match_type = "keyword"
    else:
        # Token overlap
        q_tokens = set(norm_q.split())
        title_tokens = set(norm_title.split())
        content_tokens = set(norm_content.split())
        overlap = len(q_tokens & title_tokens) * 20 + len(q_tokens & content_tokens) * 10
        if overlap > 0:
            score += min(40, overlap)
            match_type = "semantic"
        else:
            return 0, "keyword"

    # Recency bonus (0 - 10)
    if updated_at:
        dt = updated_at.astimezone(UTC) if updated_at.tzinfo else updated_at.replace(tzinfo=UTC)
        days_old = max(0, (datetime.now(UTC) - dt).days)
        bonus = max(0, 10 - min(10, days_old // 30))
        score += bonus

    return score, match_type


async def execute_global_search(
    db: AsyncSession,
    query: str,
    user: User,
    mode: str | None = None,
    limit: int = 30,
) -> list[dict[str, Any]]:
    """Search courses, documents, concepts, quizzes, forum questions and user notes."""
    _ = mode
    q_norm = remove_accents(query).strip()
    if not q_norm:
        return []

    candidates: list[dict[str, Any]] = []

    # 1. Courses
    courses = (await db.scalars(select(Course))).all()
    for c in courses:
        score, m_type = compute_match_score(c.name, f"{c.code} {c.description or ''}", q_norm)
        if score > 0:
            candidates.append(
                {
                    "id": c.id,
                    "title": c.name,
                    "subtitle": c.code,
                    "snippet": c.description[:160] if c.description else "",
                    "href": f"/courses/{c.id}",
                    "entityType": "course",
                    "icon": "book-open",
                    "updatedAt": datetime.now(UTC).isoformat(),
                    "matchScore": score,
                    "matchType": m_type,
                }
            )

    # 2. Documents (only published if student)
    doc_stmt = select(Document)
    if user.role == "student":
        doc_stmt = doc_stmt.where(Document.status == "published")
    docs = (await db.scalars(doc_stmt)).all()
    for d in docs:
        score, m_type = compute_match_score(d.title, d.description or "", q_norm, d.updated_at)
        if score > 0:
            is_video = d.resource_type == "video"
            candidates.append(
                {
                    "id": d.id,
                    "title": d.title,
                    "subtitle": d.course_id or "Tài liệu",
                    "snippet": d.description[:160] if d.description else "",
                    "href": f"/{'video' if is_video else 'documents'}/{d.id}",
                    "entityType": "video" if is_video else "document",
                    "icon": "video" if is_video else "file-text",
                    "updatedAt": d.updated_at.isoformat(),
                    "matchScore": score,
                    "matchType": m_type,
                }
            )

    # 3. Concepts
    concepts = (await db.scalars(select(Concept))).all()
    for cp in concepts:
        score, m_type = compute_match_score(cp.name, cp.description or "", q_norm, None)
        if score > 0:
            candidates.append(
                {
                    "id": cp.id,
                    "title": cp.name,
                    "subtitle": cp.course_id or "Khái niệm",
                    "snippet": cp.description[:160] if cp.description else "",
                    "href": f"/knowledge-graph?concept={cp.id}",
                    "entityType": "concept",
                    "icon": "git-commit",
                    "updatedAt": datetime.now(UTC).isoformat(),
                    "matchScore": score,
                    "matchType": m_type,
                }
            )

    # 4. Quizzes
    quiz_questions = (await db.scalars(select(QuizQuestion))).all()
    for q in quiz_questions:
        q_title = q.topic or (q.content[:60] if q.content else "Bài tập trắc nghiệm")
        score, m_type = compute_match_score(q_title, q.content or "", q_norm, q.created_at)
        if score > 0:
            candidates.append(
                {
                    "id": str(q.id),
                    "title": q_title,
                    "subtitle": q.course_id or "Bài trắc nghiệm",
                    "snippet": (q.content or "")[:160],
                    "href": f"/quiz/{q.id}",
                    "entityType": "quiz",
                    "icon": "check-square",
                    "updatedAt": q.created_at.isoformat()
                    if q.created_at
                    else datetime.now(UTC).isoformat(),
                    "matchScore": score,
                    "matchType": m_type,
                }
            )

    # 5. Forum questions
    questions = (await db.scalars(select(ForumQuestion))).all()
    for fq in questions:
        score, m_type = compute_match_score(
            fq.title, fq.content_markdown or "", q_norm, fq.updated_at
        )
        if score > 0:
            candidates.append(
                {
                    "id": str(fq.id),
                    "title": fq.title,
                    "subtitle": fq.course_id or "Diễn đàn",
                    "snippet": (fq.content_markdown or "")[:160],
                    "href": f"/community/questions/{fq.id}",
                    "entityType": "forum",
                    "icon": "message-circle",
                    "updatedAt": fq.updated_at.isoformat(),
                    "matchScore": score,
                    "matchType": m_type,
                }
            )

    # 6. Personal Notes (strictly user-scoped!)
    notes = (await db.scalars(select(PersonalNote).where(PersonalNote.user_id == user.id))).all()
    for n in notes:
        score, m_type = compute_match_score(n.title, n.content or "", q_norm, n.updated_at)
        if score > 0:
            candidates.append(
                {
                    "id": str(n.id),
                    "title": n.title,
                    "subtitle": n.course_name or "Ghi chú cá nhân",
                    "snippet": n.content[:160] if n.content else "",
                    "href": f"/notes?id={n.id}",
                    "entityType": "note",
                    "icon": "bookmark",
                    "updatedAt": n.updated_at.isoformat(),
                    "matchScore": score,
                    "matchType": m_type,
                }
            )

    # Sort descending by matchScore
    candidates.sort(key=lambda x: x["matchScore"], reverse=True)
    return candidates[:limit]
