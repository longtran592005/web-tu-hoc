"""Student Dashboard Router (Aggregated Overview)."""

from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter
from sqlalchemy import func, or_, select

from app.api.deps import DB, CurrentUser
from app.models.models import (
    AiUsageLog,
    Course,
    Document,
    Enrollment,
    Flashcard,
    FlashcardDeck,
    Notification,
    QuizAttempt,
    StudySession,
    UserGamification,
)
from app.services.ai_analytics import PRICE_SMALL_PER_1K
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
    due_week_count = 0
    overdue_count = 0
    new_available_count = 0
    week_end_key = vn_date_key_plus(now, 7)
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
        due_week_count = sum(1 for c in cards if c.due_date is None or c.due_date <= week_end_key)
        overdue_count = sum(1 for c in cards if c.due_date is not None and c.due_date < today_key)
        new_available_count = sum(1 for c in cards if (c.repetitions or 0) == 0)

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
            total_docs = (
                await db.scalar(
                    select(func.count(Document.id)).where(
                        Document.course_id == crs.id, Document.deleted_at.is_(None)
                    )
                )
                or 0
            )
            completed_docs = (
                await db.scalar(
                    select(func.count(func.distinct(StudySession.resource_id))).where(
                        StudySession.user_id == current_user.id,
                        StudySession.course_id == crs.id,
                        StudySession.completed.is_(True),
                    )
                )
                or 0
            )
            avg_quiz = await db.scalar(
                select(func.avg(QuizAttempt.score)).where(
                    QuizAttempt.user_id == current_user.id,
                    QuizAttempt.course_id == crs.id,
                    QuizAttempt.is_completed.is_(True),
                )
            )
            pct = round((completed_docs / total_docs) * 100, 1) if total_docs > 0 else 0.0
            course_progress.append(
                {
                    "courseId": crs.id,
                    "courseName": crs.name,
                    "code": crs.code,
                    "progressPercent": pct,
                    "completedLessons": int(completed_docs),
                    "totalLessons": int(total_docs),
                    "documentsCompleted": int(completed_docs),
                    "documentsTotal": int(total_docs),
                    "currentScore": round(float(avg_quiz), 1) if avg_quiz is not None else 0.0,
                    "trend": "up" if completed_docs > 0 else "stable",
                    "colorHex": "#2563EB",
                }
            )

    # 6. Weekly stats & total real study minutes (100% from StudySession)
    week_start_key = vn_date_key_plus(now, -6)
    prev_week_start_key = vn_date_key_plus(now, -13)
    prev_week_start_dt = datetime.fromisoformat(f"{prev_week_start_key}T00:00:00+07:00")
    recent_14d_sessions = (
        await db.scalars(
            select(StudySession).where(
                StudySession.user_id == current_user.id,
                StudySession.started_at >= prev_week_start_dt,
            )
        )
    ).all()
    minutes_by_day: dict[str, int] = {}
    prev_week_minutes = 0
    this_week_minutes = 0
    for sess in recent_14d_sessions:
        s_key = vn_date_key(sess.started_at)
        mins = int((sess.covered_seconds or 0) // 60)
        if s_key >= week_start_key:
            minutes_by_day[s_key] = minutes_by_day.get(s_key, 0) + mins
            this_week_minutes += mins
        else:
            prev_week_minutes += mins

    total_all_seconds = (
        await db.scalar(
            select(func.coalesce(func.sum(StudySession.covered_seconds), 0)).where(
                StudySession.user_id == current_user.id
            )
        )
        or 0
    )
    total_all_minutes = int(total_all_seconds // 60)
    if prev_week_minutes > 0:
        vs_prev_pct = round(((this_week_minutes - prev_week_minutes) / prev_week_minutes) * 100)
    else:
        vs_prev_pct = 0

    weekly_stats = []
    for i in range(6, -1, -1):
        d_key = vn_date_key_plus(now, -i)
        day_mins = minutes_by_day.get(d_key, 0)
        weekly_stats.append(
            {
                "date": d_key,
                "minutes": day_mins,
                "targetMinutes": target_minutes,
                "completed": day_mins >= target_minutes,
            }
        )

    # 7. Real AI savings this week from AiUsageLog
    week_start_dt = datetime.fromisoformat(f"{week_start_key}T00:00:00+07:00")
    ai_logs_week = (
        await db.scalars(
            select(AiUsageLog).where(
                AiUsageLog.user_id == current_user.id,
                AiUsageLog.created_at >= week_start_dt,
            )
        )
    ).all()
    total_ai_calls = len(ai_logs_week)
    free_ai_calls = sum(1 for lg in ai_logs_week if not lg.billed)
    saved_tokens_week = sum(
        (lg.tokens_in or 0) + (lg.tokens_out or 0) for lg in ai_logs_week if not lg.billed
    )
    saved_usd_week = round((saved_tokens_week / 1000.0) * PRICE_SMALL_PER_1K, 4)
    cache_hit_rate = (
        round((free_ai_calls / total_ai_calls) * 100, 1) if total_ai_calls > 0 else 0.0
    )

    # 8. Real rule-based suggestions (0 LLM) + unread notifications
    unread_notif_count = (
        await db.scalar(
            select(func.count(Notification.id)).where(
                Notification.user_id == current_user.id,
                Notification.read_at.is_(None),
            )
        )
        or 0
    )
    ai_suggestions: list[dict[str, Any]] = []
    if due_today_count > 0:
        ai_suggestions.append(
            {
                "id": "sug_flashcards_due",
                "kind": "review",
                "icon": "Layers",
                "title": f"Ôn tập {due_today_count} thẻ Flashcard đến hạn",
                "description": "Ôn tập ngắt quãng đúng hạn giúp ghi nhớ lâu hơn.",
                "reason": f"Hiện có {due_today_count} thẻ sẵn sàng ôn hôm nay",
                "estimatedMinutes": min(30, max(5, due_today_count // 2)),
                "href": "/flashcards",
            }
        )
    if study_minutes_today < target_minutes:
        ai_suggestions.append(
            {
                "id": "sug_roadmap_today",
                "kind": "document",
                "icon": "Compass",
                "title": "Tiếp tục lộ trình học tập hôm nay",
                "description": f"Còn {remaining_minutes} phút nữa để đạt mục tiêu {target_minutes} phút/ngày.",
                "reason": f"Đã học {study_minutes_today}/{target_minutes} phút hôm nay",
                "estimatedMinutes": max(15, remaining_minutes),
                "href": "/roadmap",
            }
        )
    if streak_days > 0 and study_minutes_today < target_minutes:
        ai_suggestions.append(
            {
                "id": "sug_keep_streak",
                "kind": "streak",
                "icon": "Flame",
                "title": f"Giữ chuỗi {streak_days} ngày học liên tiếp",
                "description": "Mở phiên Pomodoro 25 phút để hoàn thành mục tiêu ngày.",
                "reason": "Chuỗi ngày học cần thêm hoạt động hôm nay",
                "estimatedMinutes": 25,
                "href": "/tools/pomodoro",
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
                "dueThisWeek": due_week_count,
                "overdue": overdue_count,
                "newAvailable": new_available_count,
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
                "totalMinutes": total_all_minutes,
                "todayMinutes": study_minutes_today,
                "streakDays": streak_days,
                "targetMinutesPerDay": target_minutes,
                "vsPreviousPeriodPercent": vs_prev_pct,
            },
            "weeklyStats": weekly_stats,
            "heatmap": {
                "cells": [],
                "points": [],
                "totalActiveDays": len([m for m in minutes_by_day.values() if m > 0]),
                "currentStreak": streak_days,
                "longestStreak": max(gamification.longest_streak if gamification else 0, streak_days),
                "maxMinutes": max(minutes_by_day.values(), default=0),
            },
            "aiSuggestions": ai_suggestions,
            "unreadNotifications": int(unread_notif_count),
            "aiSavingTip": {
                "savedTokensThisWeek": int(saved_tokens_week),
                "savedUsdThisWeek": saved_usd_week,
                "cacheHitRate": cache_hit_rate,
                "message": (
                    "Tra cứu bài giảng, lộ trình và cache có sẵn trước khi hỏi LLM "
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
