"""CUR-15B B3: Reconcile /me/header-stats against xp_ledger, study_sessions, flashcard_reviews & ai_quota_usage."""

from __future__ import annotations

import asyncio
import sys
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import func, select

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.api.v1.users import get_my_header_stats
from app.core.db import SessionLocal
from app.models.models import AiQuotaUsage, FlashcardReview, StudySession, User, XpLedgerEntry


async def reconcile() -> dict[str, int]:
    vn_tz = ZoneInfo("Asia/Ho_Chi_Minh")
    now_vn = datetime.now(vn_tz)
    today_start_vn = now_vn.replace(hour=0, minute=0, second=0, microsecond=0)
    today_key = now_vn.strftime("%Y-%m-%d")
    now_utc = datetime.now(UTC)

    mismatches = 0
    checked = 0
    async with SessionLocal() as db:
        users = (await db.scalars(select(User).where(User.deleted_at.is_(None)).limit(10))).all()
        for u in users:
            checked += 1
            resp = (await get_my_header_stats(u, db))["data"]
            study_secs = int((await db.scalar(select(func.coalesce(func.sum(StudySession.active_seconds), 0)).where(StudySession.user_id == u.id, StudySession.started_at >= today_start_vn))) or 0)
            q_row = await db.scalar(select(AiQuotaUsage).where(AiQuotaUsage.user_id == u.id, AiQuotaUsage.date == today_key))
            used = int(q_row.used) if q_row else 0

            if resp["todayStudyMinutes"] != study_secs // 60:
                mismatches += 1
            if resp["aiQuotaUsed"] != used:
                mismatches += 1
            if u.role == "student":
                from datetime import timedelta  # noqa: PLC0415

                xp_sum = int((await db.scalar(select(func.coalesce(func.sum(XpLedgerEntry.points), 0)).where(XpLedgerEntry.user_id == u.id))) or 0)
                revs = (await db.scalars(select(FlashcardReview).where(FlashcardReview.user_id == u.id).order_by(FlashcardReview.reviewed_at.desc()))).all()
                latest_c: dict[str, FlashcardReview] = {}
                for rv in revs:
                    latest_c.setdefault(rv.card_id, rv)
                due_cnt = sum(1 for rv in latest_c.values() if rv.reviewed_at + timedelta(days=int(rv.interval_days or 0)) <= now_utc)
                if resp["xp"] != xp_sum or resp["dueFlashcardsToday"] != due_cnt:
                    mismatches += 1
            else:
                if resp["showGamification"] is not False or resp["xp"] is not None:
                    mismatches += 1
    return {"checked_users": checked, "mismatches": mismatches}


def main() -> None:
    res = asyncio.run(reconcile())
    print("RECONCILE_HEADER:", res)
    if res["mismatches"] > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
