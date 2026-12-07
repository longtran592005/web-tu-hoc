"""Gamification & Leaderboard Router."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.models.models import User, UserGamification
from app.services.gamification import (
    build_activity_heatmap,
    build_badge_collection,
    build_quest_board,
    build_rewards_summary,
    build_streak_info,
    build_user_progress,
    build_xp_ledger,
    claim_quest_reward,
    get_or_create_gamification,
)
from app.services.xp import calculate_level

router = APIRouter(prefix="/gamification", tags=["gamification"])


class AnonymityPayload(BaseModel):
    isAnonymous: bool


@router.get("/leaderboard")
async def get_leaderboard(
    current_user: CurrentUser,
    db: DB,
    scope: str = Query("all"),
    period: str = Query("all-time"),
    limit: int = Query(20, ge=1, le=100),
) -> dict[str, Any]:
    # QUY TẮC BẮT BUỘC: Giảng viên và Quản trị viên bị LOẠI TRỪ khỏi BXH!
    from datetime import UTC, datetime, timedelta
    from sqlalchemy import func
    from sqlalchemy.orm import selectinload
    from app.models.models import StudentProfile, XpLedgerEntry

    me_prof = await db.scalar(select(StudentProfile).where(StudentProfile.user_id == current_user.id))

    if period in {"week", "month"}:
        days = 7 if period == "week" else 30
        since = datetime.now(UTC) - timedelta(days=days)
        xp_sub = (
            select(
                XpLedgerEntry.user_id.label("uid"),
                func.coalesce(func.sum(XpLedgerEntry.points), 0).label("period_xp"),
            )
            .where(XpLedgerEntry.created_at >= since)
            .group_by(XpLedgerEntry.user_id)
            .subquery()
        )
        stmt = (
            select(UserGamification, User, func.coalesce(xp_sub.c.period_xp, 0).label("score_xp"))
            .join(User, UserGamification.user_id == User.id)
            .outerjoin(xp_sub, xp_sub.c.uid == User.id)
            .options(selectinload(User.student_profile))
            .where(User.role == "student")
        )
        if scope == "class" and me_prof and me_prof.class_name:
            stmt = stmt.join(StudentProfile, StudentProfile.user_id == User.id).where(StudentProfile.class_name == me_prof.class_name)
        elif scope == "cohort" and me_prof and me_prof.cohort:
            stmt = stmt.join(StudentProfile, StudentProfile.user_id == User.id).where(StudentProfile.cohort == me_prof.cohort)
        stmt = stmt.order_by(func.coalesce(xp_sub.c.period_xp, 0).desc(), UserGamification.xp.desc(), User.id.asc()).limit(limit)
        rows = (await db.execute(stmt)).all()
        packed = [(g, u, int(sxp)) for g, u, sxp in rows]
    else:
        stmt2 = (
            select(UserGamification, User)
            .join(User, UserGamification.user_id == User.id)
            .options(selectinload(User.student_profile))
            .where(User.role == "student")
        )
        if scope == "class" and me_prof and me_prof.class_name:
            stmt2 = stmt2.join(StudentProfile, StudentProfile.user_id == User.id).where(StudentProfile.class_name == me_prof.class_name)
        elif scope == "cohort" and me_prof and me_prof.cohort:
            stmt2 = stmt2.join(StudentProfile, StudentProfile.user_id == User.id).where(StudentProfile.cohort == me_prof.cohort)
        stmt2 = stmt2.order_by(UserGamification.xp.desc(), User.id.asc()).limit(limit)
        rows2 = (await db.execute(stmt2)).all()
        packed = [(g, u, g.xp) for g, u in rows2]

    items = []
    for rank, (gamification, u, score_xp) in enumerate(packed, start=1):
        is_me = u.id == current_user.id
        if gamification.is_anonymous and not is_me:
            name = "Sinh viên ẩn danh"
            code = "******"
        else:
            name = u.full_name
            code = u.student_code

        lvl = calculate_level(gamification.xp)[0]
        items.append(
            {
                "rank": rank,
                "userId": str(u.id),
                "fullName": name,
                "studentCode": code,
                "xp": score_xp,
                "level": lvl,
                "streakDays": gamification.streak_days,
                "isMe": is_me,
                "isAnonymous": gamification.is_anonymous,
            }
        )

    return {"success": True, "data": items}


@router.get("/ledger")
async def get_my_ledger(
    current_user: CurrentUser,
    db: DB,
    eventType: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    pageSize: int = Query(15, ge=1, le=100),
) -> dict[str, Any]:
    data = await build_xp_ledger(db, current_user, event_type=eventType, search=search, page=page, page_size=pageSize)
    return {"success": True, "data": data}


@router.put("/leaderboard/anonymous")
async def set_anonymity(
    payload: AnonymityPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    gamification = await get_or_create_gamification(db, current_user.id)
    gamification.is_anonymous = payload.isAnonymous
    await db.flush()
    return {"success": True, "data": {"isAnonymous": payload.isAnonymous}}


@router.get("/levels")
async def get_levels() -> list[dict[str, Any]]:
    return [
        {
            "level": 1,
            "minXp": 0,
            "maxXp": 100,
            "name": "Tập sự",
            "icon": "sprout",
            "colorHex": "#10B981",
            "perks": ["Hỏi đáp AI cơ bản"],
        },
        {
            "level": 2,
            "minXp": 100,
            "maxXp": 250,
            "name": "Nhập môn",
            "icon": "book-open",
            "colorHex": "#3B82F6",
            "perks": ["Tạo flashcard cá nhân"],
        },
        {
            "level": 3,
            "minXp": 250,
            "maxXp": 450,
            "name": "Học viên",
            "icon": "graduation-cap",
            "colorHex": "#6366F1",
            "perks": ["Tham gia nhóm học tập"],
        },
        {
            "level": 4,
            "minXp": 450,
            "maxXp": 700,
            "name": "Cần mẫn",
            "icon": "bookmark",
            "colorHex": "#8B5CF6",
            "perks": ["Mở khóa Pomodoro nâng cao"],
        },
        {
            "level": 5,
            "minXp": 700,
            "maxXp": 1000,
            "name": "Tập trung",
            "icon": "target",
            "colorHex": "#EC4899",
            "perks": ["Đóng góp tài liệu học tập"],
        },
        {
            "level": 6,
            "minXp": 1000,
            "maxXp": 1350,
            "name": "Kỷ luật",
            "icon": "shield",
            "colorHex": "#F59E0B",
            "perks": ["Huy hiệu thành viên nổi bật"],
        },
        {
            "level": 7,
            "minXp": 1350,
            "maxXp": 1750,
            "name": "Nâng cao",
            "icon": "award",
            "colorHex": "#EF4444",
            "perks": ["Tăng hạn ngạch AI"],
        },
        {
            "level": 8,
            "minXp": 1750,
            "maxXp": 2200,
            "name": "Chuyên sâu",
            "icon": "star",
            "colorHex": "#14B8A6",
            "perks": ["Quyền trợ giảng cộng đồng"],
        },
        {
            "level": 9,
            "minXp": 2200,
            "maxXp": 2700,
            "name": "Bậc thầy",
            "icon": "crown",
            "colorHex": "#F97316",
            "perks": ["Huy hiệu Bậc thầy"],
        },
        {
            "level": 10,
            "minXp": 2700,
            "maxXp": 99999,
            "name": "Huyền thoại",
            "icon": "trophy",
            "colorHex": "#EAB308",
            "perks": ["Danh hiệu Huyền thoại"],
        },
    ]


@router.get("/rewards/me")
async def get_my_rewards(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    return await build_rewards_summary(db, current_user)


@router.get("/progress/me")
async def get_my_progress(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    return await build_user_progress(db, current_user)


@router.get("/streak/me")
async def get_my_streak(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    return await build_streak_info(db, current_user)


@router.get("/badges/me")
async def get_my_badges(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    return await build_badge_collection(db, current_user)


@router.get("/quests/me")
async def get_my_quests(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    return await build_quest_board(db, current_user)


@router.post("/quests/{quest_id}/claim")
async def claim_quest(
    quest_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    return await claim_quest_reward(db, current_user, quest_id)


@router.get("/heatmap/me")
async def get_my_heatmap(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    return await build_activity_heatmap(db, current_user)
