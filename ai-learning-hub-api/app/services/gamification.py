"""Gamification service: rewards, progress, streak, badges, quests, heatmap and anti-abuse."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import (
    AiQuotaUsage,
    PersonalNote,
    PomodoroSessionRecord,
    StudySession,
    User,
    UserBadgeRecord,
    UserGamification,
    UserQuestClaim,
    XpLedgerEntry,
)
from app.services.sm2 import vn_date_key
from app.services.xp import LEVEL_TIERS, award_xp, calculate_level

VIETNAM_TZ = timezone(timedelta(hours=7))

ANTI_ABUSE_RULES = [
    {
        "id": "rule_daily_xp_cap",
        "name": "Trần XP ngày",
        "description": "Tối đa 100 XP mỗi ngày từ việc học tài liệu/video.",
        "dailyCapMinutes": 240,
        "minimumEffectiveMinutes": 5,
        "enabled": True,
    },
    {
        "id": "rule_effective_time",
        "name": "Thời gian học hiệu quả",
        "description": "Chỉ tính XP khi phiên học đạt tối thiểu 5 phút liên tục.",
        "dailyCapMinutes": 60,
        "minimumEffectiveMinutes": 5,
        "enabled": True,
    },
]

BASE_BADGES = [
    {
        "id": "bdg_1",
        "code": "first-step",
        "name": "Bước đầu tiên",
        "description": "Hoàn thành phiên học đầu tiên trên nền tảng.",
        "icon": "footprints",
        "rarity": "common",
        "category": "study",
        "requirement": "Học ít nhất 1 phiên",
        "xpReward": 20,
        "quotaReward": 0,
        "metric": "totalSessions",
        "target": 1,
    },
    {
        "id": "bdg_2",
        "code": "steady",
        "name": "Vững bước",
        "description": "Duy trì streak 3 ngày liên tiếp.",
        "icon": "flame",
        "rarity": "common",
        "category": "streak",
        "requirement": "Streak 3 ngày",
        "xpReward": 30,
        "quotaReward": 0,
        "metric": "streak",
        "target": 3,
    },
    {
        "id": "bdg_3",
        "code": "streak-7",
        "name": "Chuỗi 7 ngày",
        "description": "Duy trì streak 7 ngày liên tiếp.",
        "icon": "flame-kindling",
        "rarity": "rare",
        "category": "streak",
        "requirement": "Streak 7 ngày",
        "xpReward": 60,
        "quotaReward": 2,
        "metric": "streak",
        "target": 7,
    },
    {
        "id": "bdg_4",
        "code": "scholar",
        "name": "Học giả",
        "description": "Học tích luỹ đủ 10 giờ (600 phút).",
        "icon": "book-open",
        "rarity": "common",
        "category": "study",
        "requirement": "Tích luỹ 600 phút học",
        "xpReward": 50,
        "quotaReward": 1,
        "metric": "totalMinutes",
        "target": 600,
    },
    {
        "id": "bdg_5",
        "code": "note-master",
        "name": "Ghi chép chuyên nghiệp",
        "description": "Tạo ít nhất 5 ghi chú học tập.",
        "icon": "bookmark",
        "rarity": "common",
        "category": "study",
        "requirement": "Tạo 5 ghi chú",
        "xpReward": 25,
        "quotaReward": 0,
        "metric": "notesCreated",
        "target": 5,
    },
    {
        "id": "bdg_6",
        "code": "pomodoro-champ",
        "name": "Kỷ luật Pomodoro",
        "description": "Hoàn thành 5 phiên tập trung Pomodoro.",
        "icon": "timer",
        "rarity": "rare",
        "category": "study",
        "requirement": "5 phiên Pomodoro",
        "xpReward": 40,
        "quotaReward": 1,
        "metric": "pomodoroSessions",
        "target": 5,
    },
]


async def get_or_create_gamification(db: AsyncSession, user_id: uuid.UUID) -> UserGamification:
    stmt = select(UserGamification).where(UserGamification.user_id == user_id)
    g = await db.scalar(stmt)
    if not g:
        g = UserGamification(
            user_id=user_id,
            xp=0,
            level=1,
            streak_days=0,
            longest_streak=0,
            last_activity_date=None,
            daily_xp={},
            is_anonymous=False,
        )
        db.add(g)
        await db.flush()
    return g


async def build_rewards_summary(db: AsyncSession, user: User) -> dict[str, Any]:
    g = await get_or_create_gamification(db, user.id)
    quota = await db.scalar(select(AiQuotaUsage).where(AiQuotaUsage.user_id == user.id))
    available_quota = max(0, 30 - (quota.used if quota else 0))

    ledger_rows = (
        await db.scalars(
            select(XpLedgerEntry)
            .where(XpLedgerEntry.user_id == user.id)
            .order_by(XpLedgerEntry.created_at.desc())
            .limit(10)
        )
    ).all()

    recent_rewards = [
        {
            "id": str(row.id),
            "source": row.event_type,
            "amount": row.points,
            "label": row.reason or row.event_type,
            "createdAt": row.created_at.isoformat(),
        }
        for row in ledger_rows
    ]

    earned_badges = await db.scalar(
        select(func.count(UserBadgeRecord.id)).where(UserBadgeRecord.user_id == user.id)
    ) or 0

    lvl, lvl_name, xp_in_level, xp_for_next, progress_pct = calculate_level(g.xp)

    # Real study minutes today (Asia/Ho_Chi_Minh)
    today_key = vn_date_key(datetime.now(UTC))
    now_vn = datetime.now(UTC).astimezone(VIETNAM_TZ)
    today_start_utc = now_vn.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)
    today_secs = (
        await db.scalar(
            select(func.coalesce(func.sum(StudySession.active_seconds), 0)).where(
                StudySession.user_id == user.id,
                StudySession.started_at >= today_start_utc,
            )
        )
    ) or 0

    return {
        "totalXp": g.xp,
        "level": lvl,
        "availableQuota": available_quota,
        "antiAbuseRules": ANTI_ABUSE_RULES,
        "pendingXp": 0,
        "recentRewards": recent_rewards,
        "progress": {
            "level": lvl,
            "levelName": lvl_name,
            "xp": g.xp,
            "xpInLevel": xp_in_level,
            "xpForNextLevel": xp_for_next,
            "nextLevelXp": g.xp + max(0, xp_for_next - xp_in_level),
            "progressPercent": progress_pct,
        },
        "streak": {
            "current": g.streak_days,
            "longest": max(g.longest_streak or 0, g.streak_days),
            "todayMinutes": int(today_secs // 60),
            "todayCompleted": g.last_activity_date == today_key,
        },
        "badgeCollection": {
            "totalEarned": int(earned_badges),
            "badges": [],
        },
    }


async def build_user_progress(db: AsyncSession, user: User) -> dict[str, Any]:
    g = await get_or_create_gamification(db, user.id)
    level, level_name, xp_in_level, xp_for_next, progress_pct = calculate_level(g.xp)

    # Compute study minutes
    sum_secs = await db.scalar(
        select(func.sum(StudySession.active_seconds)).where(StudySession.user_id == user.id)
    )
    total_minutes = int((sum_secs or 0) / 60)

    # Today & Week XP
    today_key = vn_date_key(datetime.now(UTC))
    daily_dict = dict(g.daily_xp or {})
    today_xp = int(daily_dict.get(today_key, 0))

    now_vn = datetime.now(UTC).astimezone(VIETNAM_TZ)
    week_start = now_vn - timedelta(days=now_vn.weekday())
    xp_history: list[dict[str, Any]] = []
    week_xp = 0

    for i in range(7):
        d_key = (week_start + timedelta(days=i)).strftime("%Y-%m-%d")
        d_xp = int(daily_dict.get(d_key, 0))
        week_xp += d_xp
        xp_history.append({"date": d_key, "xp": d_xp})

    return {
        "userId": str(user.id),
        "xp": g.xp,
        "level": level,
        "levelName": level_name,
        "xpInLevel": xp_in_level,
        "xpForNextLevel": xp_for_next,
        "progressPercent": progress_pct,
        "totalStudyMinutes": total_minutes,
        "todayXp": today_xp,
        "weekXp": week_xp,
        "xpHistory": xp_history,
    }


async def build_streak_info(db: AsyncSession, user: User) -> dict[str, Any]:
    g = await get_or_create_gamification(db, user.id)
    today_key = vn_date_key(datetime.now(UTC))
    today_completed = g.last_activity_date == today_key

    # Last 14 days calendar
    now_vn = datetime.now(UTC).astimezone(VIETNAM_TZ)
    calendar: list[dict[str, Any]] = []
    daily_dict = dict(g.daily_xp or {})

    for i in range(13, -1, -1):
        dt_key = (now_vn - timedelta(days=i)).strftime("%Y-%m-%d")
        active = dt_key in daily_dict or dt_key == g.last_activity_date
        calendar.append(
            {
                "date": dt_key,
                "active": bool(active),
                "minutes": 30 if active else 0,
            }
        )

    return {
        "currentStreak": g.streak_days,
        "longestStreak": max(g.longest_streak or 0, g.streak_days),
        "todayCompleted": today_completed,
        "freezeAvailable": 2,
        "freezeUsedThisMonth": 0,
        "streakCalendar": calendar,
        "lastStudyDate": g.last_activity_date,
        "nextMilestoneDays": 7 if g.streak_days < 7 else 30,
    }


async def build_badge_collection(db: AsyncSession, user: User) -> dict[str, Any]:
    g = await get_or_create_gamification(db, user.id)

    # Gather metrics
    study_count = (
        await db.scalar(select(func.count(StudySession.id)).where(StudySession.user_id == user.id))
        or 0
    )
    sum_secs = (
        await db.scalar(
            select(func.sum(StudySession.active_seconds)).where(StudySession.user_id == user.id)
        )
        or 0
    )
    total_minutes = int(sum_secs / 60)
    notes_count = (
        await db.scalar(select(func.count(PersonalNote.id)).where(PersonalNote.user_id == user.id))
        or 0
    )
    pomo_count = (
        await db.scalar(
            select(func.count(PomodoroSessionRecord.id)).where(
                PomodoroSessionRecord.user_id == user.id,
                PomodoroSessionRecord.completed == True,  # noqa: E712
            )
        )
        or 0
    )

    metrics: dict[str, int] = {
        "totalSessions": study_count,
        "streak": g.streak_days,
        "totalMinutes": total_minutes,
        "notesCreated": notes_count,
        "pomodoroSessions": pomo_count,
    }

    existing_rows = (
        await db.scalars(select(UserBadgeRecord).where(UserBadgeRecord.user_id == user.id))
    ).all()
    earned_map = {row.badge_id: row.earned_at for row in existing_rows}

    user_badges: list[dict[str, Any]] = []
    earned_count = 0

    for b in BASE_BADGES:
        badge_id = str(b["id"])
        metric_key = str(b.get("metric", ""))
        m_val = metrics.get(metric_key, 0)
        target = int(str(b.get("target", 1)))
        already_earned_at = earned_map.get(badge_id)
        is_earned = already_earned_at is not None or (m_val >= target)

        if is_earned and already_earned_at is None and user.role == "student":
            ins_badge = (
                pg_insert(UserBadgeRecord)
                .values(id=uuid.uuid4(), user_id=user.id, badge_id=badge_id)
                .on_conflict_do_nothing(constraint="uq_user_badges_user_badge")
                .returning(UserBadgeRecord.earned_at)
            )
            new_earned_at = (await db.execute(ins_badge)).scalar_one_or_none()
            if new_earned_at is not None:
                already_earned_at = new_earned_at
                xp_rew = int(str(b.get("xpReward", 0)))
                if xp_rew > 0:
                    await award_xp(
                        db,
                        user,
                        "badge_unlocked",
                        event_id=f"badge_{badge_id}",
                        points_override=xp_rew,
                        reason=f"Đạt huy hiệu: {b['name']}",
                    )

        if is_earned:
            earned_count += 1
        pct = min(100.0, round((m_val / target) * 100, 1)) if target > 0 else 100.0

        user_badges.append(
            {
                "badge": {
                    "id": b["id"],
                    "code": b["code"],
                    "name": b["name"],
                    "description": b["description"],
                    "icon": b["icon"],
                    "rarity": b["rarity"],
                    "category": b["category"],
                    "requirement": b["requirement"],
                    "xpReward": b["xpReward"],
                    "quotaReward": b["quotaReward"],
                    "totalEarnedBy": 100,
                },
                "earnedAt": already_earned_at.isoformat() if already_earned_at else None,
                "progressPercent": pct,
                "isEarned": is_earned,
                "current": m_val,
                "target": target,
            }
        )

    return {
        "badges": user_badges,
        "totalBadges": len(BASE_BADGES),
        "earnedCount": earned_count,
        "stats": metrics,
    }


async def build_quest_board(db: AsyncSession, user: User) -> dict[str, Any]:
    from app.models.curriculum import CurriculumUserItemProgress  # noqa: PLC0415
    from app.models.models import (  # noqa: PLC0415
        CodeSubmissionRecord,
        FlashcardReview,
        LearningEventRecord,
        QuizAttempt,
    )

    now_utc = datetime.now(UTC)
    now_vn = now_utc.astimezone(VIETNAM_TZ)
    today_key = now_vn.strftime("%Y-%m-%d")
    today_start_vn = now_vn.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start_vn = (now_vn - timedelta(days=now_vn.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    week_key = now_vn.strftime("%Y-W%W")

    # Claims for today & this week
    claims_stmt = select(UserQuestClaim.quest_id, UserQuestClaim.claimed_date).where(
        UserQuestClaim.user_id == user.id,
        UserQuestClaim.claimed_date.in_([today_key, week_key]),
    )
    claimed_rows = (await db.execute(claims_stmt)).all()
    claimed_daily = {qid for qid, cdate in claimed_rows if cdate == today_key}
    claimed_weekly = {qid for qid, cdate in claimed_rows if cdate == week_key}

    # Real event metrics (Asia/Ho_Chi_Minh)
    lectures_today = int(
        (
            await db.scalar(
                select(func.count(CurriculumUserItemProgress.id)).where(
                    CurriculumUserItemProgress.user_id == user.id,
                    CurriculumUserItemProgress.status == "completed",
                    CurriculumUserItemProgress.completed_at >= today_start_vn,
                )
            )
        )
        or 0
    ) + int(
        (
            await db.scalar(
                select(func.count(LearningEventRecord.id)).where(
                    LearningEventRecord.user_id == user.id,
                    LearningEventRecord.type == "document-complete",
                    LearningEventRecord.occurred_at >= today_start_vn,
                )
            )
        )
        or 0
    )

    flashcards_today = int(
        (
            await db.scalar(
                select(func.count(FlashcardReview.id)).where(
                    FlashcardReview.user_id == user.id,
                    FlashcardReview.reviewed_at >= today_start_vn,
                )
            )
        )
        or 0
    )

    study_secs_today = int(
        (
            await db.scalar(
                select(func.coalesce(func.sum(StudySession.active_seconds), 0)).where(
                    StudySession.user_id == user.id,
                    StudySession.started_at >= today_start_vn,
                )
            )
        )
        or 0
    )
    study_mins_today = study_secs_today // 60

    quiz_70_today = int(
        (
            await db.scalar(
                select(func.count(QuizAttempt.id)).where(
                    QuizAttempt.user_id == user.id,
                    QuizAttempt.submitted_at >= today_start_vn,
                    QuizAttempt.is_completed.is_(True),
                    QuizAttempt.total_questions > 0,
                    (QuizAttempt.correct_count * 100.0) >= (70.0 * QuizAttempt.total_questions),
                )
            )
        )
        or 0
    )

    code_ac_week = int(
        (
            await db.scalar(
                select(func.count(CodeSubmissionRecord.id)).where(
                    CodeSubmissionRecord.user_id == user.id,
                    CodeSubmissionRecord.created_at >= week_start_vn,
                    CodeSubmissionRecord.status.in_(["accepted", "Accepted", "AC"]),
                )
            )
        )
        or 0
    )

    sessions_week = int(
        (
            await db.scalar(
                select(func.count(StudySession.id)).where(
                    StudySession.user_id == user.id,
                    StudySession.started_at >= week_start_vn,
                )
            )
        )
        or 0
    )

    expires_at = (today_start_vn + timedelta(days=1)).astimezone(UTC).isoformat()
    week_expires_at = (week_start_vn + timedelta(days=7)).astimezone(UTC).isoformat()

    daily_quests = [
        {
            "id": "q_d1",
            "period": "daily",
            "title": "Hoàn thành 1 bài giảng",
            "description": "Đánh dấu hoàn thành ít nhất 1 bài giảng / tài liệu hôm nay.",
            "icon": "book-open",
            "target": 1,
            "current": min(1, lectures_today),
            "unit": "bài",
            "xpReward": 30,
            "quotaReward": 0,
            "completed": lectures_today >= 1,
            "claimed": "q_d1" in claimed_daily,
            "expiresAt": expires_at,
        },
        {
            "id": "q_d2",
            "period": "daily",
            "title": "Ôn 10 thẻ flashcard",
            "description": "Ôn tập ít nhất 10 thẻ flashcard trong ngày.",
            "icon": "layers",
            "target": 10,
            "current": min(10, flashcards_today),
            "unit": "thẻ",
            "xpReward": 30,
            "quotaReward": 0,
            "completed": flashcards_today >= 10,
            "claimed": "q_d2" in claimed_daily,
            "expiresAt": expires_at,
        },
        {
            "id": "q_d3",
            "period": "daily",
            "title": "Học đủ 30 phút",
            "description": "Tích lũy ít nhất 30 phút học tập thực tế hôm nay.",
            "icon": "clock",
            "target": 30,
            "current": min(30, study_mins_today),
            "unit": "phút",
            "xpReward": 35,
            "quotaReward": 1,
            "completed": study_mins_today >= 30,
            "claimed": "q_d3" in claimed_daily,
            "expiresAt": expires_at,
        },
        {
            "id": "q_d4",
            "period": "daily",
            "title": "Làm 1 bài trắc nghiệm >= 70%",
            "description": "Hoàn thành 1 bài trắc nghiệm đạt từ 70% trở lên.",
            "icon": "check-circle",
            "target": 1,
            "current": min(1, quiz_70_today),
            "unit": "bài",
            "xpReward": 40,
            "quotaReward": 0,
            "completed": quiz_70_today >= 1,
            "claimed": "q_d4" in claimed_daily,
            "expiresAt": expires_at,
        },
    ]

    weekly_quests = [
        {
            "id": "q_w1",
            "period": "weekly",
            "title": "Giải 1 bài code Accepted",
            "description": "Nộp thành công (Accepted) ít nhất 1 bài luyện code trong tuần.",
            "icon": "code-2",
            "target": 1,
            "current": min(1, code_ac_week),
            "unit": "bài",
            "xpReward": 80,
            "quotaReward": 2,
            "completed": code_ac_week >= 1,
            "claimed": "q_w1" in claimed_weekly,
            "expiresAt": week_expires_at,
        },
        {
            "id": "q_w2",
            "period": "weekly",
            "title": "Chiến binh tuần",
            "description": "Hoàn thành 5 phiên học trong tuần.",
            "icon": "award",
            "target": 5,
            "current": min(5, sessions_week),
            "unit": "phiên",
            "xpReward": 100,
            "quotaReward": 2,
            "completed": sessions_week >= 5,
            "claimed": "q_w2" in claimed_weekly,
            "expiresAt": week_expires_at,
        },
    ]

    g_for_streak = await get_or_create_gamification(db, user.id)
    cur_streak = g_for_streak.streak_days or 0
    streak_bonus = [
        {
            "id": "q_s1",
            "period": "streak",
            "title": "Duy trì chuỗi 3 ngày",
            "description": "Học liên tục 3 ngày.",
            "icon": "flame",
            "target": 3,
            "current": min(3, cur_streak),
            "unit": "ngày",
            "xpReward": 50,
            "quotaReward": 1,
            "completed": cur_streak >= 3,
            "claimed": "q_s1" in claimed_daily,
            "expiresAt": expires_at,
        }
    ]

    return {
        "daily": daily_quests,
        "weekly": weekly_quests,
        "streakBonus": streak_bonus,
        "resetAt": expires_at,
    }


async def claim_quest_reward(db: AsyncSession, user: User, quest_id: str) -> dict[str, Any]:
    from sqlalchemy.exc import IntegrityError  # noqa: PLC0415

    now_vn = datetime.now(UTC).astimezone(VIETNAM_TZ)
    today_key = now_vn.strftime("%Y-%m-%d")
    week_key = now_vn.strftime("%Y-W%W")
    period_key = week_key if quest_id.startswith("q_w") else today_key

    # Anti-duplicate check
    existing = await db.scalar(
        select(UserQuestClaim).where(
            UserQuestClaim.user_id == user.id,
            UserQuestClaim.quest_id == quest_id,
            UserQuestClaim.claimed_date == period_key,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Nhiệm vụ này đã được nhận thưởng trong kỳ hiện tại.")

    board = await build_quest_board(db, user)
    all_quests = board["daily"] + board["weekly"] + board["streakBonus"]
    target_quest = next((q for q in all_quests if q["id"] == quest_id), None)

    if not target_quest:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhiệm vụ.")

    if not target_quest["completed"]:
        raise HTTPException(
            status_code=400, detail="Nhiệm vụ chưa hoàn thành, không thể nhận thưởng."
        )

    xp_earned = target_quest["xpReward"]
    quota_earned = target_quest["quotaReward"]

    # Record claim with race-condition safety
    claim = UserQuestClaim(
        user_id=user.id,
        quest_id=quest_id,
        claimed_date=period_key,
        xp_earned=xp_earned,
        quota_earned=quota_earned,
    )
    db.add(claim)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Nhiệm vụ này đã được nhận thưởng.")

    # Award XP via immutable ledger (idempotent key)
    await award_xp(
        db,
        user,
        "quest_completed",
        event_id=f"quest_{quest_id}_{period_key}",
        points_override=xp_earned,
        reason=f"Nhận thưởng nhiệm vụ: {target_quest['title']}",
    )
    g = await get_or_create_gamification(db, user.id)
    new_lvl, _, _, _, _ = calculate_level(g.xp)

    await db.commit()

    return {
        "questId": quest_id,
        "xpEarned": xp_earned,
        "quotaEarned": quota_earned,
        "newLevel": new_lvl,
        "newXp": g.xp,
    }


async def build_activity_heatmap(db: AsyncSession, user: User) -> dict[str, Any]:
    now_vn = datetime.now(UTC).astimezone(VIETNAM_TZ)
    total_days = 26 * 7  # 26 weeks
    start_date = (now_vn - timedelta(days=total_days - 1)).date()

    # Query study sessions for user
    sessions = (
        await db.scalars(
            select(StudySession).where(
                StudySession.user_id == user.id,
                StudySession.started_at >= start_date,
            )
        )
    ).all()

    minutes_map: dict[str, int] = {}
    xp_map: dict[str, int] = {}
    for s in sessions:
        k = s.started_at.strftime("%Y-%m-%d")
        mins = int(s.active_seconds / 60)
        minutes_map[k] = minutes_map.get(k, 0) + mins
        xp_map[k] = xp_map.get(k, 0) + mins

    cells: list[dict[str, Any]] = []
    active_days = 0

    for i in range(total_days):
        d = (start_date + timedelta(days=i)).strftime("%Y-%m-%d")
        mins = minutes_map.get(d, 0)
        xp = xp_map.get(d, 0)
        lvl = 0
        if mins > 60:
            lvl = 4
        elif mins > 30:
            lvl = 3
        elif mins > 15:
            lvl = 2
        elif mins > 0:
            lvl = 1

        if mins > 0:
            active_days += 1

        cells.append(
            {
                "date": d,
                "minutes": mins,
                "level": lvl,
                "xp": xp,
            }
        )

    g = await get_or_create_gamification(db, user.id)

    return {
        "cells": cells,
        "totalActiveDays": active_days,
        "currentStreak": g.streak_days,
        "longestStreak": max(g.longest_streak or 0, g.streak_days),
        "maxMinutes": max([*list(minutes_map.values()), 60]),
    }


async def build_xp_ledger(
    db: AsyncSession,
    user: User,
    event_type: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 15,
) -> dict[str, Any]:
    """Return paginated immutable XP ledger history for Achievements page."""
    stmt = select(XpLedgerEntry).where(XpLedgerEntry.user_id == user.id)
    if event_type and event_type != "all":
        stmt = stmt.where(XpLedgerEntry.event_type == event_type)
    if search and search.strip():
        from app.core.search_utils import sql_ilike_unaccent
        kw = search.strip()
        stmt = stmt.where(
            or_(
                sql_ilike_unaccent(XpLedgerEntry.reason, kw),
                sql_ilike_unaccent(XpLedgerEntry.event_type, kw),
            )
        )
    total = (await db.scalar(select(func.count()).select_from(stmt.subquery()))) or 0
    rows = (
        await db.scalars(
            stmt.order_by(XpLedgerEntry.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return {
        "items": [
            {
                "id": str(r.id),
                "eventType": r.event_type,
                "eventKey": r.event_key,
                "refId": r.ref_id,
                "points": r.points,
                "reason": r.reason,
                "createdAt": r.created_at.isoformat(),
            }
            for r in rows
        ],
        "total": int(total),
        "page": page,
        "pageSize": page_size,
        "totalPages": max(1, (int(total) + page_size - 1) // page_size),
    }
