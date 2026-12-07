"""Personal notes router."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.models.models import PersonalNote
from app.services.notes import calculate_word_count, sanitize_markdown, text_matches_query

router = APIRouter(prefix="/notes", tags=["notes"])


class CreateNotePayload(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    content: str
    targetType: str = "general"
    targetId: str | None = None
    courseId: str | None = None
    position: float | None = None
    positionLabel: str | None = None
    highlightedText: str | None = None
    tags: list[str] = Field(default_factory=list)
    color: str = "yellow"


class UpdateNotePayload(BaseModel):
    title: str | None = None
    content: str | None = None
    targetType: str | None = None
    targetId: str | None = None
    courseId: str | None = None
    position: float | None = None
    positionLabel: str | None = None
    highlightedText: str | None = None
    tags: list[str] | None = None
    color: str | None = None
    pinned: bool | None = None


def note_to_dict(n: PersonalNote) -> dict[str, Any]:
    return {
        "id": str(n.id),
        "userId": str(n.user_id),
        "title": n.title,
        "content": n.content,
        "targetType": n.target_type,
        "targetId": n.target_id,
        "targetTitle": n.target_title,
        "courseId": n.course_id,
        "courseName": n.course_name,
        "position": n.position,
        "positionLabel": n.position_label,
        "highlightedText": n.highlighted_text,
        "tags": n.tags or [],
        "color": n.color,
        "pinned": n.pinned,
        "createdAt": n.created_at.isoformat(),
        "updatedAt": n.updated_at.isoformat(),
        "wordCount": n.word_count,
    }


@router.get("")
async def list_notes(
    current_user: CurrentUser,
    db: DB,
    targetType: str | None = Query(None),
    courseId: str | None = Query(None),
    tag: str | None = Query(None),
    search: str | None = Query(None),
    sortBy: str = Query("recent"),
    page: int = Query(1, ge=1),
    pageSize: int = Query(12, ge=1, le=100),
) -> dict[str, Any]:
    # Strictly owner-scoped
    stmt = select(PersonalNote).where(PersonalNote.user_id == current_user.id)
    if targetType and targetType != "all":
        stmt = stmt.where(PersonalNote.target_type == targetType)
    if courseId and courseId != "all":
        stmt = stmt.where(PersonalNote.course_id == courseId)

    notes = list((await db.scalars(stmt)).all())

    if tag and tag != "all":
        notes = [n for n in notes if tag in (n.tags or [])]

    if search and search.strip():
        notes = [n for n in notes if text_matches_query(f"{n.title} {n.content}", search)]

    if sortBy == "title":
        notes.sort(key=lambda x: x.title.lower())
    elif sortBy == "course":
        notes.sort(key=lambda x: (x.course_name or "").lower())
    else:
        notes.sort(key=lambda x: x.updated_at, reverse=True)

    total = len(notes)
    start = (page - 1) * pageSize
    end = start + pageSize
    items = [note_to_dict(n) for n in notes[start:end]]
    total_pages = max(1, (total + pageSize - 1) // pageSize)

    return {
        "items": items,
        "page": page,
        "pageSize": pageSize,
        "total": total,
        "totalPages": total_pages,
    }


@router.post("", status_code=201)
async def create_note(
    payload: CreateNotePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    clean_content = sanitize_markdown(payload.content)
    words = calculate_word_count(clean_content)

    note = PersonalNote(
        user_id=current_user.id,
        title=payload.title,
        content=clean_content,
        target_type=payload.targetType,
        target_id=payload.targetId,
        course_id=payload.courseId,
        position=payload.position,
        position_label=payload.positionLabel,
        highlighted_text=payload.highlightedText,
        tags=payload.tags,
        color=payload.color,
        word_count=words,
    )
    db.add(note)
    await db.flush()
    await db.refresh(note)
    return note_to_dict(note)


@router.patch("/{note_id}")
async def update_note(
    note_id: str,
    payload: UpdateNotePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    try:
        uid = uuid.UUID(note_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Ghi chú không tồn tại.") from None

    stmt = select(PersonalNote).where(PersonalNote.id == uid)
    note = await db.scalar(stmt)
    if not note:
        raise HTTPException(status_code=404, detail="Ghi chú không tồn tại.")

    if note.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền chỉnh sửa ghi chú này.")

    if payload.title is not None:
        note.title = payload.title
    if payload.content is not None:
        clean_content = sanitize_markdown(payload.content)
        note.content = clean_content
        note.word_count = calculate_word_count(clean_content)
    if payload.targetType is not None:
        note.target_type = payload.targetType
    if payload.targetId is not None:
        note.target_id = payload.targetId
    if payload.courseId is not None:
        note.course_id = payload.courseId
    if payload.position is not None:
        note.position = payload.position
    if payload.positionLabel is not None:
        note.position_label = payload.positionLabel
    if payload.highlightedText is not None:
        note.highlighted_text = payload.highlightedText
    if payload.tags is not None:
        note.tags = payload.tags
    if payload.color is not None:
        note.color = payload.color
    if payload.pinned is not None:
        note.pinned = payload.pinned

    await db.flush()
    await db.refresh(note)
    return note_to_dict(note)


@router.delete("/{note_id}", status_code=204)
async def delete_note(
    note_id: str,
    current_user: CurrentUser,
    db: DB,
) -> None:
    try:
        uid = uuid.UUID(note_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Ghi chú không tồn tại.") from None

    stmt = select(PersonalNote).where(PersonalNote.id == uid)
    note = await db.scalar(stmt)
    if not note:
        raise HTTPException(status_code=404, detail="Ghi chú không tồn tại.")

    if note.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xóa ghi chú này.")

    await db.delete(note)
    await db.flush()
