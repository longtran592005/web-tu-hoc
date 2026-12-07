"""CUR-12c C3: Reconcile user_gamification against immutable xp_ledger, level tiers, and streaks."""

from __future__ import annotations

import argparse
import asyncio
import uuid

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.db import SessionLocal
from app.models.models import User, UserBadgeRecord, UserGamification, XpLedgerEntry
from app.services.xp import calculate_level


async def reconcile(fix: bool = False) -> int:
    mismatches = 0
    fixed = 0
    async with SessionLocal() as db:
        users = (await db.scalars(select(User).order_by(User.student_code))).all()
        for u in users:
            g = await db.scalar(select(UserGamification).where(UserGamification.user_id == u.id))
            ledger_sum = (
                await db.scalar(
                    select(func.coalesce(func.sum(XpLedgerEntry.points), 0)).where(
                        XpLedgerEntry.user_id == u.id
                    )
                )
            ) or 0
            ledger_count = (
                await db.scalar(
                    select(func.count(XpLedgerEntry.id)).where(XpLedgerEntry.user_id == u.id)
                )
            ) or 0
            badge_count = (
                await db.scalar(
                    select(func.count(UserBadgeRecord.id)).where(UserBadgeRecord.user_id == u.id)
                )
            ) or 0

            g_xp = g.xp if g else 0
            g_lvl = g.level if g else 1
            expected_lvl = calculate_level(ledger_sum if ledger_count > 0 else g_xp)[0]
            g_streak = g.streak_days if g else 0
            g_longest = g.longest_streak if g else 0

            issues: list[str] = []
            if g_xp != ledger_sum:
                issues.append(f"xp={g_xp} != ledger_sum={ledger_sum}")
            if g_lvl != expected_lvl:
                issues.append(f"level={g_lvl} != expected={expected_lvl}")
            if g_longest < g_streak:
                issues.append(f"longest_streak={g_longest} < streak={g_streak}")

            if issues:
                mismatches += 1
                print(f"[MISMATCH] {u.student_code} ({u.role}): {', '.join(issues)} | badges={badge_count}")
                if fix and g is not None:
                    if ledger_count == 0 and g.xp > 0:
                        await db.execute(
                            pg_insert(XpLedgerEntry)
                            .values(
                                id=uuid.uuid4(),
                                user_id=u.id,
                                event_type="legacy_backfill",
                                event_key="legacy_backfill:init",
                                ref_id="cur-12c",
                                points=g.xp,
                                reason="Đồng bộ số dư XP lịch sử vào sổ cái (CUR-12c)",
                            )
                            .on_conflict_do_nothing(constraint="uq_xp_ledger_user_event_key")
                        )
                        ledger_sum = g.xp
                    g.xp = max(0, int(ledger_sum))
                    g.level = calculate_level(g.xp)[0]
                    g.longest_streak = max(g.longest_streak or 0, g.streak_days or 0)
                    fixed += 1

        if fix:
            await db.commit()

    print(f"SUMMARY: total_users={len(users)}, mismatches={mismatches}, fixed={fixed}")
    return mismatches


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--fix", action="store_true", help="Backfill legacy XP and fix mismatches")
    args = parser.parse_args()
    raise SystemExit(0 if asyncio.run(reconcile(fix=args.fix)) == 0 or args.fix else 1)
