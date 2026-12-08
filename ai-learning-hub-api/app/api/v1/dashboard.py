"""Student Dashboard Router (Aggregated Overview)."""

from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter
from sqlalchemy import func, or_, select

from app.api.deps import DB, CurrentUser
from app.models.models import (
    Course,
    Document,
    Enrollment,
    Flashcard,
    FlashcardDeck,
    StudySession,
    UserGamification,
)
from app.services.sm2 import vn_date_key, vn_date_key_plus

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def greeting_key_for(hour: int) -> str:
    if 5 <= hour < 12:
        return "morning"
    if 12 <= hour < 18:
        return "afternoon"
    if 18 <= hour < 23:
        return "evening"
    return "night"


@router.get("/summary")
async def get_dashboard_summary(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    now = datetime.now(UTC)
    now_vn = now + timedelta(hours=7)
    today_key = vn_date_key(now)
    hour = now_vn.hour
    greeting_key = greeting_key_for(hour)

    # 1. Study time today (sum of covered_seconds / active_seconds for sessions started today UTC+7)
    today_start = datetime.fromisoformat(f"{today_key}T00:00:00+07:00")
    today_seconds = (
        await db.scalar(
            select(func.coalesce(func.sum(StudySession.covered_seconds), 0)).where(
                StudySession.user_id == current_user.id,
                StudySession.started_at >= today_start,
            )
        )
        or 0
    )
    study_minutes_today = int(today_seconds // 60)
    target_minutes = 60
    remaining_minutes = max(0, target_minutes - study_minutes_today)

    # 2. Gamification / XP / Streak
    gamification = await db.scalar(
        select(UserGamification).where(UserGamification.user_id == current_user.id)
    )
    xp = gamification.xp if gamification else 0
    from app.services.xp import calculate_level
    level, _level_name, xp_in_level, xp_for_next, _pct = calculate_level(xp)
    next_level_xp = xp + max(0, xp_for_next - xp_in_level)
    streak_days = gamification.streak_days if gamification else 0

    # 3. Flashcards due today
    decks = (
        await db.scalars(
            select(FlashcardDeck).where(
                or_(FlashcardDeck.user_id == current_user.id, FlashcardDeck.is_public.is_(True))
            )
        )
    ).all()
    deck_ids = [d.id for d in decks]

    due_today_count = 0
    overdue_count = 0
    deck_breakdown = []
    if deck_ids:
        cards = (
            await db.scalars(
                select(Flashcard).where(
                    Flashcard.deck_id.in_(deck_ids), Flashcard.suspended.is_(False)
                )
            )
        ).all()
        due_today_count = sum(1 for c in cards if c.due_date is None or c.due_date <= today_key)
        overdue_count = sum(1 for c in cards if c.due_date is not None and c.due_date < today_key)

        for d in decks[:5]:
            d_cards = [c for c in cards if c.deck_id == d.id]
            d_due = sum(1 for c in d_cards if c.due_date is None or c.due_date <= today_key)
            if d_due > 0:
                deck_breakdown.append(
                    {
                        "deckId": d.id,
                        "deckName": d.name,
                        "courseName": d.course_id or "Chung",
                        "dueCount": d_due,
                        "colorHex": d.color_hex,
                    }
                )

    # 4. Continue learning (latest resume points from StudySession)
    recent_sessions = (
        await db.scalars(
            select(StudySession)
            .where(StudySession.user_id == current_user.id)
            .order_by(StudySession.started_at.desc())
            .limit(4)
        )
    ).all()

    resource_ids = [s.resource_id for s in recent_sessions]
    docs_map: dict[str, Document] = {}
    if resource_ids:
        docs = (await db.scalars(select(Document).where(Document.id.in_(resource_ids)))).all()
        docs_map = {d.id: d for d in docs}

    continue_learning = []
    for s in recent_sessions:
        doc = docs_map.get(s.resource_id)
        doc_title = doc.title if doc else f"Tài liệu {s.resource_id}"
        duration = doc.duration_seconds if (doc and doc.duration_seconds) else 600
        prog_pct = min(100.0, round((s.covered_seconds / max(1, duration)) * 100, 1))
        continue_learning.append(
            {
                "resourceId": s.resource_id,
                "courseId": s.course_id or (doc.course_id if doc else "crs_c"),
                "courseShortName": s.course_id or "IT",
                "title": doc_title,
                "type": doc.resource_type if doc else "video",
                "progressPercent": prog_pct,
                "lastPosition": s.covered_seconds,
                "durationSeconds": duration,
                "updatedAt": s.started_at.isoformat(),
            }
        )

    # 5. Course progress
    enrollments = (
        await db.scalars(select(Enrollment).where(Enrollment.user_id == current_user.id))
    ).all()
    crs_ids = [enr.course_id for enr in enrollments]
    courses_map: dict[str, Course] = {}
    if crs_ids:
        courses = (await db.scalars(select(Course).where(Course.id.in_(crs_ids)))).all()
        courses_map = {c.id: c for c in courses}

    course_progress = []
    for enr in enrollments:
        crs = courses_map.get(enr.course_id)
        if crs:
            course_progress.append(
                {
                    "courseId": crs.id,
                    "courseName": crs.name,
                    "code": crs.code,
                    "progressPercent": 45.0,
                    "completedLessons": 6,
                    "totalLessons": 14,
                    "documentsCompleted": 6,
                    "documentsTotal": 14,
                    "currentScore": 8.5,
                    "trend": "stable",
                    "colorHex": "#2563EB",
                }
            )

    # 6. Weekly stats
    weekly_stats = []
    for i in range(6, -1, -1):
        d_key = vn_date_key_plus(now, -i)
        weekly_stats.append(
            {
                "date": d_key,
                "minutes": study_minutes_today if i == 0 else 25,
                "targetMinutes": 60,
                "completed": (study_minutes_today if i == 0 else 25) >= 60,
            }
        )

    return {
        "success": True,
        "data": {
            "greeting": {
                "userId": str(current_user.id),
                "fullName": current_user.full_name or "Sinh viên",
                "avatarUrl": "",
                "greetingKey": greeting_key,
                "subtext": "Chúc bạn một ngày học tập hiệu quả tại Trường Đại học Thái Bình!",
                "studyMinutesToday": study_minutes_today,
                "targetMinutesToday": target_minutes,
                "remainingMinutesToday": remaining_minutes,
            },
            "progress": {
                "level": level,
                "xp": xp,
                "nextLevelXp": next_level_xp,
                "rank": "Chăm chỉ",
            },
            "streak": {
                "current": streak_days,
                "longest": max(gamification.longest_streak if gamification else 0, streak_days),
                "atRisk": streak_days > 0 and study_minutes_today < target_minutes,
                "currentStreak": streak_days,
                "longestStreak": max(gamification.longest_streak if gamification else 0, streak_days),
                "todayCompleted": study_minutes_today >= target_minutes,
                "freezeActive": False,
            },
            "todayGoals": {
                "items": [
                    {
                        "id": "goal_1",
                        "title": "Học ít nhất 60 phút hôm nay",
                        "completed": study_minutes_today >= 60,
                        "progress": study_minutes_today,
                        "target": 60,
                    },
                    {
                        "id": "goal_2",
                        "title": "Ôn các thẻ flashcard đến hạn",
                        "completed": due_today_count == 0,
                        "progress": 0 if due_today_count > 0 else 10,
                        "target": 10,
                    },
                ],
                "completedCount": (1 if study_minutes_today >= 60 else 0)
                + (1 if due_today_count == 0 else 0),
                "totalCount": 2,
                "percent": 50 if (study_minutes_today >= 60 or due_today_count == 0) else 0,
            },
            "questBoard": {
                "daily": [],
                "weekly": [],
                "dailyCompleted": 0,
                "dailyTotal": 0,
                "weeklyCompleted": 0,
                "weeklyTotal": 0,
                "quests": [],
            },
            "continueLearning": continue_learning,
            "dueFlashcards": {
                "dueToday": due_today_count,
                "dueThisWeek": due_today_count + 5,
                "overdue": overdue_count,
                "newAvailable": 10,
                "deckBreakdown": deck_breakdown,
            },
            "deadlines": {
                "overdue": [],
                "today": [],
                "tomorrow": [],
                "thisWeek": [],
                "totalUpcoming": 0,
                "items": [],
            },
            "courseProgress": course_progress,
            "studyStats": {
                "totalMinutes": 320 + study_minutes_today,
                "todayMinutes": study_minutes_today,
                "streakDays": streak_days,
                "targetMinutesPerDay": 60,
                "vsPreviousPeriodPercent": 12,
            },
            "weeklyStats": weekly_stats,
            "heatmap": {
                "cells": [],
                "points": [],
                "totalActiveDays": 0,
                "currentStreak": 0,
                "longestStreak": 0,
                "maxMinutes": 0,
            },
            "aiSuggestions": [],
            "unreadNotifications": 0,
            "aiSavingTip": {
                "savedTokensThisWeek": 15000,
                "savedUsdThisWeek": 0.05,
                "cacheHitRate": 82.5,
                "message": (
                    "Tra cứu bài giảng và tóm tắt có sẵn trước khi hỏi AI "
                    "để tiết kiệm quota hàng ngày."
                ),
            },
        },
    }


@router.get("/study-comparison")
async def get_study_comparison(
    _current_user: CurrentUser,
) -> dict[str, Any]:
    return {
        "success": True,
        "data": {
            "thisWeekMinutes": 180,
            "lastWeekMinutes": 150,
            "changePercent": 20.0,
            "bestDay": {"date": "2026-11-06", "minutes": 65},
            "worstDay": {"date": "2026-11-03", "minutes": 15},
            "targetAchievementPercent": 75.0,
            "vsClassAveragePercent": 15.0,
        },
    }
