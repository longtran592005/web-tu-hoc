"""Bộ định tuyến Nhật ký sự kiện học tập (mốc 4, mục 0) — API thật."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Query, status
from pydantic import BaseModel
from sqlalchemy import delete, desc, select

from app.api.deps import DB, CurrentUser
from app.models.models import LearningEventRecord

router = APIRouter(prefix="/learning-events", tags=["learning-events"])


class EmitLearningEventPayload(BaseModel):
    id: str | None = None
    type: str
    courseId: str | None = None
    conceptIds: list[str] = []
    minutes: int = 0
    payload: dict[str, Any] = {}


def _format_event(rec: LearningEventRecord) -> dict[str, Any]:
    return {
        "id": rec.id,
        "type": rec.type,
        "userId": str(rec.user_id),
        "courseId": rec.course_id,
        "conceptIds": rec.concept_ids or [],
        "minutes": rec.minutes,
        "payload": rec.payload or {},
        "occurredAt": rec.occurred_at.isoformat()
        if rec.occurred_at
        else datetime.now(UTC).isoformat(),
        "processed": rec.processed,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def emit_learning_event(
    payload: EmitLearningEventPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    # Idempotent: nếu id đã tồn tại, trả lại bản ghi cũ thay vì lỗi hoặc nhân bản
    if payload.id:
        existing = await db.get(LearningEventRecord, payload.id)
        if existing:
            return _format_event(existing)

    event_id = payload.id or f"lev_{uuid.uuid4().hex[:12]}"
    now = datetime.now(UTC)

    rec = LearningEventRecord(
        id=event_id,
        user_id=current_user.id,
        type=payload.type,
        course_id=payload.courseId,
        concept_ids=payload.conceptIds,
        minutes=payload.minutes,
        payload=payload.payload,
        occurred_at=now,
        processed=False,
        is_sample=False,
    )
    db.add(rec)
    await db.commit()
    await db.refresh(rec)

    return _format_event(rec)


@router.get("")
async def list_learning_events(
    db: DB,
    current_user: CurrentUser,
    limit: int = Query(50, ge=1, le=200),
    type: str | None = Query(None),
) -> list[dict[str, Any]]:
    # CHỈ trả sự kiện của chính user
    stmt = (
        select(LearningEventRecord)
        .where(LearningEventRecord.user_id == current_user.id)
        .order_by(desc(LearningEventRecord.occurred_at))
    )
    if type and type != "all":
        stmt = stmt.where(LearningEventRecord.type == type)
    stmt = stmt.limit(limit)

    res = await db.execute(stmt)
    records = res.scalars().all()
    return [_format_event(r) for r in records]


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def clear_learning_events(
    db: DB,
    current_user: CurrentUser,
) -> None:
    # CHỈ xóa sự kiện của chính user
    await db.execute(
        delete(LearningEventRecord).where(LearningEventRecord.user_id == current_user.id)
    )
    await db.commit()
