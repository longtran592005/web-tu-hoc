"""Pomodoro service: session management, stats aggregation and double-counting avoidance."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import PomodoroSessionRecord, StudySession

VIETNAM_TZ = timezone(timedelta(hours=7))


async def check_study_time_overlap(
    db: AsyncSession,
    user_id: uuid.UUID,
    started_at: datetime,
    ended_at: datetime,
) -> bool:
    """Check if a video/document study session already covered this exact time interval.

    Avoids double-counting study minutes (A.4).
    """
    stmt = (
        select(StudySession)
        .where(
            StudySession.user_id == user_id,
            StudySession.started_at < ended_at,
            StudySession.ended_at > started_at,
        )
        .limit(1)
    )
    res = await db.scalar(stmt)
    return res is not None


async def get_pomodoro_user_stats(
    db: AsyncSession,
    user_id: uuid.UUID,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Calculate daily, weekly and total Pomodoro statistics."""
    if now is None:
        now = datetime.now(UTC)

    now_vn = now.astimezone(VIETNAM_TZ)
    today_start = now_vn.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)
    week_start = (
        (now_vn - timedelta(days=now_vn.weekday()))
        .replace(hour=0, minute=0, second=0, microsecond=0)
        .astimezone(UTC)
    )

    # All sessions
    sessions_stmt = (
        select(PomodoroSessionRecord)
        .where(PomodoroSessionRecord.user_id == user_id)
        .order_by(PomodoroSessionRecord.started_at.desc())
    )
    rows = (await db.scalars(sessions_stmt)).all()

    total_sessions = len(rows)
    total_focus_minutes = sum(s.actual_minutes for s in rows if s.mode == "focus" and s.completed)
    completed_rounds = sum(1 for s in rows if s.mode == "focus" and s.completed)

    today_sessions = sum(1 for s in rows if s.started_at >= today_start)
    today_focus_minutes = sum(
        s.actual_minutes
        for s in rows
        if s.started_at >= today_start and s.mode == "focus" and s.completed
    )

    week_sessions = sum(1 for s in rows if s.started_at >= week_start)
    week_focus_minutes = sum(
        s.actual_minutes
        for s in rows
        if s.started_at >= week_start and s.mode == "focus" and s.completed
    )

    recent_sessions = [
        {
            "id": s.id,
            "userId": str(s.user_id),
            "taskLabel": s.task_label,
            "mode": s.mode,
            "startedAt": s.started_at.isoformat(),
            "endedAt": s.ended_at.isoformat(),
            "plannedMinutes": s.planned_minutes,
            "actualMinutes": s.actual_minutes,
            "completed": s.completed,
            "pauseCount": s.pause_count,
            "courseId": s.course_id,
            "createdAt": s.created_at.isoformat(),
        }
        for s in rows[:10]
    ]

    return {
        "todaySessions": today_sessions,
        "todayFocusMinutes": today_focus_minutes,
        "weekSessions": week_sessions,
        "weekFocusMinutes": week_focus_minutes,
        "completedRounds": completed_rounds,
        "totalSessions": total_sessions,
        "totalFocusMinutes": total_focus_minutes,
        "recentSessions": recent_sessions,
    }
