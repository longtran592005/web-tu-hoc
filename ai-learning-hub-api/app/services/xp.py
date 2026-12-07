"""Gamification, immutable XP Ledger, Level Tiers, Streak (Asia/Ho_Chi_Minh), and Daily Caps."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import User, UserGamification, XpLedgerEntry
from app.services.sm2 import vn_date_key

MATERIAL_DAILY_CAP = 100  # Trần theo loại: tối đa 100 XP/ngày cho học liệu/tài liệu
TOTAL_DAILY_CAP = 1000    # Trần tổng: tối đa 1.000 XP/ngày toàn hệ thống
DAILY_XP_CAP = TOTAL_DAILY_CAP  # Giữ tương thích ngược

LEVEL_TIERS: list[tuple[int, int, str]] = [
    (1, 0, "Tập sự (Novice)"),
    (2, 100, "Nhập môn (Beginner)"),
    (3, 250, "Học viên (Student)"),
    (4, 450, "Cần mẫn (Diligent)"),
    (5, 700, "Tập trung (Focused)"),
    (6, 1000, "Kỷ luật (Disciplined)"),
    (7, 1350, "Nâng cao (Advanced)"),
    (8, 1750, "Chuyên sâu (Expert)"),
    (9, 2200, "Bậc thầy (Master)"),
    (10, 2700, "Huyền thoại (Legend)"),
]

EVENT_XP_MAP: dict[str, int] = {
    "study_15m": 10,
    "complete_document": 20,
    "study-document": 20,
    "study-video": 20,
    "review_flashcard": 5,
    "quiz_attempt": 15,
    "forum_accepted_answer": 15,
    "code_accepted": 25,
    "contribution_approved": 50,
    "quest_completed": 30,
    "badge_unlocked": 20,
    "ai_hint": 0,          # Gợi ý AI KHÔNG sinh XP
    "ai_conversation": 0,  # Hội thoại AI KHÔNG sinh XP
}

MATERIAL_EVENT_TYPES: set[str] = {
    "study_15m",
    "complete_document",
    "study-document",
    "study-video",
}


def calculate_level(xp: int) -> tuple[int, str, int, int, float]:
    """Calculate (level, levelName, xpInLevel, xpForNextLevel, progressPercent) using LEVEL_TIERS."""
    xp = max(0, int(xp))
    current_level = 1
    current_name = LEVEL_TIERS[0][2]
    min_xp = 0
    next_xp = LEVEL_TIERS[1][1]

    for lvl, min_val, name in LEVEL_TIERS:
        if xp >= min_val:
            current_level = lvl
            current_name = name
            min_xp = min_val
        else:
            next_xp = min_val
            break
    else:
        next_xp = min_xp + 500

    xp_in_level = max(0, xp - min_xp)
    span = max(1, next_xp - min_xp)
    percent = min(100.0, round((xp_in_level / span) * 100, 1))
    return current_level, current_name, xp_in_level, next_xp - min_xp, percent


def _update_streak(gamification: UserGamification, today_key: str) -> None:
    """Update streak_days and longest_streak using Asia/Ho_Chi_Minh date keys."""
    prev_key = gamification.last_activity_date
    if not prev_key:
        gamification.streak_days = 1
    elif prev_key == today_key:
        gamification.streak_days = max(1, gamification.streak_days or 1)
    else:
        try:
            delta_days = (date.fromisoformat(today_key) - date.fromisoformat(prev_key)).days
        except ValueError:
            delta_days = 2
        if delta_days == 1:
            gamification.streak_days = max(1, (gamification.streak_days or 0) + 1)
        elif delta_days > 1:
            gamification.streak_days = 1
    gamification.longest_streak = max(gamification.longest_streak or 0, gamification.streak_days)
    gamification.last_activity_date = today_key


async def _ensure_gamification_locked(db: AsyncSession, user_id: uuid.UUID, today_key: str) -> UserGamification:
    """Ensure UserGamification row exists and lock it FOR UPDATE for concurrent safety."""
    stmt = pg_insert(UserGamification).values(
        user_id=user_id,
        xp=0,
        level=1,
        streak_days=0,
        longest_streak=0,
        last_activity_date=None,
        daily_xp={},
    ).on_conflict_do_nothing(index_elements=["user_id"])
    await db.execute(stmt)
    g = await db.scalar(
        select(UserGamification).where(UserGamification.user_id == user_id).with_for_update()
    )
    assert g is not None
    return g


async def award_xp(
    db: AsyncSession,
    user: User,
    event_type: str,
    event_id: str | None = None,
    now: datetime | None = None,
    points_override: int | None = None,
    reason: str | None = None,
) -> int:
    """Cộng điểm XP cho sinh viên theo sự kiện với sổ cái bất biến & idempotent tuyệt đối.

    1. Chỉ sinh viên được nhận XP; Giảng viên & Admin KHÔNG nhận XP và KHÔNG có trên BXH.
    2. AI không sinh XP (luôn = 0).
    3. Trần theo loại học liệu: 100 XP/ngày; Trần tổng: 1.000 XP/ngày (trừ badge_unlocked).
    4. Idempotent vĩnh viễn theo (user_id, event_key) trong xp_ledger (chống race condition).
    5. Tổng XP luôn bằng tổng points trong xp_ledger; level dùng LEVEL_TIERS; streak tính theo Asia/Ho_Chi_Minh.
    """
    if user.role != "student":
        return 0

    points = points_override if points_override is not None else EVENT_XP_MAP.get(event_type, 0)
    if points <= 0:
        return 0

    if now is None:
        now = datetime.now(UTC)

    today_key = vn_date_key(now)
    gamification = await _ensure_gamification_locked(db, user.id, today_key)

    event_key = f"{event_type}:{event_id}" if event_id else f"{event_type}:{uuid.uuid4().hex}"

    # Check daily caps (badges bypass daily cap)
    daily = dict(gamification.daily_xp or {})
    today_total_earned = int(daily.get(today_key, 0))
    today_material_earned = int(daily.get(f"mat_{today_key}", 0))

    if event_type == "badge_unlocked":
        allowed_points = int(points)
    else:
        remaining_total = max(0, TOTAL_DAILY_CAP - today_total_earned)
        if event_type in MATERIAL_EVENT_TYPES:
            remaining_material = max(0, MATERIAL_DAILY_CAP - today_material_earned)
            allowed_points = int(min(points, remaining_material, remaining_total))
        else:
            allowed_points = int(min(points, remaining_total))

    if allowed_points <= 0:
        return 0

    # Atomic idempotent ledger insert
    ins = (
        pg_insert(XpLedgerEntry)
        .values(
            id=uuid.uuid4(),
            user_id=user.id,
            event_type=event_type,
            event_key=event_key,
            ref_id=event_id,
            points=allowed_points,
            reason=reason or f"Nhận +{allowed_points} XP ({event_type})",
            created_at=now,
        )
        .on_conflict_do_nothing(constraint="uq_xp_ledger_user_event_key")
        .returning(XpLedgerEntry.id)
    )
    inserted_id = (await db.execute(ins)).scalar_one_or_none()
    if inserted_id is None:
        # Duplicate event_key -> idempotent no-op
        return 0

    # Recompute total XP from ledger as single source of truth
    ledger_sum = (
        await db.scalar(
            select(func.coalesce(func.sum(XpLedgerEntry.points), 0)).where(
                XpLedgerEntry.user_id == user.id
            )
        )
    ) or 0
    gamification.xp = max(0, int(ledger_sum))
    gamification.level = calculate_level(gamification.xp)[0]

    if event_type != "badge_unlocked":
        daily[today_key] = today_total_earned + allowed_points
        if event_type in MATERIAL_EVENT_TYPES:
            daily[f"mat_{today_key}"] = today_material_earned + allowed_points
        gamification.daily_xp = daily

    _update_streak(gamification, today_key)
    await db.flush()
    return allowed_points


async def reverse_xp(
    db: AsyncSession,
    user: User,
    orig_event_key: str,
    reason: str = "Thu hồi điểm do nội dung bị xóa/hủy",
) -> int:
    """Ghi bút toán đảo âm vào sổ cái khi nội dung bị xóa/hủy (idempotent theo rev:<orig_event_key>)."""
    if user.role != "student":
        return 0
    orig = await db.scalar(
        select(XpLedgerEntry).where(
            XpLedgerEntry.user_id == user.id,
            XpLedgerEntry.event_key == orig_event_key,
        )
    )
    if not orig or orig.points <= 0:
        return 0

    rev_key = f"rev:{orig_event_key}"
    ins = (
        pg_insert(XpLedgerEntry)
        .values(
            id=uuid.uuid4(),
            user_id=user.id,
            event_type="reversal",
            event_key=rev_key,
            ref_id=orig.ref_id,
            points=-orig.points,
            reason=reason,
        )
        .on_conflict_do_nothing(constraint="uq_xp_ledger_user_event_key")
        .returning(XpLedgerEntry.id)
    )
    inserted_id = (await db.execute(ins)).scalar_one_or_none()
    if inserted_id is None:
        return 0

    gamification = await _ensure_gamification_locked(db, user.id, vn_date_key(datetime.now(UTC)))
    ledger_sum = (
        await db.scalar(
            select(func.coalesce(func.sum(XpLedgerEntry.points), 0)).where(
                XpLedgerEntry.user_id == user.id
            )
        )
    ) or 0
    gamification.xp = max(0, int(ledger_sum))
    gamification.level = calculate_level(gamification.xp)[0]
    await db.flush()
    return -orig.points
