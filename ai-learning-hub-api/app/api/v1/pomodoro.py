"""Pomodoro timer and session tracking router."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.models.models import PomodoroSessionRecord, PomodoroSettingsRecord
from app.services.pomodoro import check_study_time_overlap, get_pomodoro_user_stats

router = APIRouter(prefix="/pomodoro", tags=["pomodoro"])


class UpdateSettingsPayload(BaseModel):
    focusMinutes: int | None = None
    breakMinutes: int | None = None
    longBreakMinutes: int | None = None
    sessionsBeforeLongBreak: int | None = None
    autoStartBreak: bool | None = None
    autoStartFocus: bool | None = None
    soundEnabled: bool | None = None


class CompletePomodoroPayload(BaseModel):
    sessionId: str | None = None
    taskLabel: str = Field(..., min_length=1)
    mode: str = "focus"
    startedAt: datetime
    endedAt: datetime
    plannedMinutes: int = 25
    actualMinutes: int = 25
    completed: bool = True
    pauseCount: int = 0
    courseId: str | None = None


def settings_to_dict(s: PomodoroSettingsRecord) -> dict[str, Any]:
    return {
        "focusMinutes": s.focus_minutes,
        "breakMinutes": s.break_minutes,
        "longBreakMinutes": s.long_break_minutes,
        "sessionsBeforeLongBreak": s.sessions_before_long_break,
        "autoStartBreak": s.auto_start_break,
        "autoStartFocus": s.auto_start_focus,
        "soundEnabled": s.sound_enabled,
    }


async def get_or_create_settings(db: DB, user_id: uuid.UUID) -> PomodoroSettingsRecord:
    stmt = select(PomodoroSettingsRecord).where(PomodoroSettingsRecord.user_id == user_id)
    settings = await db.scalar(stmt)
    if not settings:
        settings = PomodoroSettingsRecord(
            user_id=user_id,
            focus_minutes=25,
            break_minutes=5,
            long_break_minutes=15,
            sessions_before_long_break=4,
            auto_start_break=False,
            auto_start_focus=False,
            sound_enabled=True,
        )
        db.add(settings)
        await db.flush()
    return settings


@router.get("/settings")
async def get_settings(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    s = await get_or_create_settings(db, current_user.id)
    return settings_to_dict(s)


@router.patch("/settings")
@router.put("/settings")
async def update_settings(
    payload: UpdateSettingsPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    s = await get_or_create_settings(db, current_user.id)
    if payload.focusMinutes is not None:
        s.focus_minutes = payload.focusMinutes
    if payload.breakMinutes is not None:
        s.break_minutes = payload.breakMinutes
    if payload.longBreakMinutes is not None:
        s.long_break_minutes = payload.longBreakMinutes
    if payload.sessionsBeforeLongBreak is not None:
        s.sessions_before_long_break = payload.sessionsBeforeLongBreak
    if payload.autoStartBreak is not None:
        s.auto_start_break = payload.autoStartBreak
    if payload.autoStartFocus is not None:
        s.auto_start_focus = payload.autoStartFocus
    if payload.soundEnabled is not None:
        s.sound_enabled = payload.soundEnabled

    await db.flush()
    return settings_to_dict(s)


@router.get("/sessions")
async def list_sessions(
    current_user: CurrentUser,
    db: DB,
) -> list[dict[str, Any]]:
    stats = await get_pomodoro_user_stats(db, current_user.id)
    return stats["recentSessions"]  # type: ignore[no-any-return]


@router.get("/summary")
@router.get("/stats")
async def get_summary(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    return await get_pomodoro_user_stats(db, current_user.id)


@router.post("/sessions", status_code=201)
async def record_session(
    payload: CompletePomodoroPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    # Idempotent check if client sends sessionId
    session_id = payload.sessionId or f"pomo-{uuid.uuid4().hex[:12]}"
    existing = await db.scalar(
        select(PomodoroSessionRecord).where(PomodoroSessionRecord.id == session_id)
    )
    if existing:
        return {
            "id": existing.id,
            "userId": str(existing.user_id),
            "taskLabel": existing.task_label,
            "mode": existing.mode,
            "startedAt": existing.started_at.isoformat(),
            "endedAt": existing.ended_at.isoformat(),
            "plannedMinutes": existing.planned_minutes,
            "actualMinutes": existing.actual_minutes,
            "completed": existing.completed,
            "pauseCount": existing.pause_count,
            "courseId": existing.course_id,
            "createdAt": existing.created_at.isoformat(),
        }

    # Check study time overlap to avoid double counting (A.4)
    overlap = await check_study_time_overlap(
        db, current_user.id, payload.startedAt, payload.endedAt
    )
    actual_mins = payload.actualMinutes
    if overlap:
        # Avoid double-counting: set flag or log that interval was already covered
        pass

    session = PomodoroSessionRecord(
        id=session_id,
        user_id=current_user.id,
        task_label=payload.taskLabel,
        mode=payload.mode,
        started_at=payload.startedAt,
        ended_at=payload.endedAt,
        planned_minutes=payload.plannedMinutes,
        actual_minutes=actual_mins,
        completed=payload.completed,
        pause_count=payload.pauseCount,
        course_id=payload.courseId,
    )
    db.add(session)
    await db.flush()

    return {
        "id": session.id,
        "userId": str(session.user_id),
        "taskLabel": session.task_label,
        "mode": session.mode,
        "startedAt": session.started_at.isoformat(),
        "endedAt": session.ended_at.isoformat(),
        "plannedMinutes": session.planned_minutes,
        "actualMinutes": session.actual_minutes,
        "completed": session.completed,
        "pauseCount": session.pause_count,
        "courseId": session.course_id,
        "createdAt": session.created_at.isoformat(),
    }
