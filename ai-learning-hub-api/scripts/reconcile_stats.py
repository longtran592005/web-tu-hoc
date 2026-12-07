"""CUR-15E E4: Reconcile /study/stats against study_sessions, flashcard_reviews, quiz_attempts, code_submissions."""

from __future__ import annotations

import asyncio
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import func, select

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.api.v1.study import stats as study_stats_endpoint
from app.core.db import SessionLocal
from app.models.models import CodeSubmissionRecord, FlashcardReview, QuizAttempt, StudySession, User


async def reconcile() -> dict[str, int]:
    now_utc = datetime.now(UTC)
    since = now_utc - timedelta(days=7)
    mismatches = 0
    checked = 0
    async with SessionLocal() as db:
        users = (await db.scalars(select(User).where(User.deleted_at.is_(None)).limit(10))).all()
        for u in users:
            checked += 1
            resp = (await study_stats_endpoint(db=db, user=u, range="week"))["data"]
            ss = int((await db.scalar(select(func.coalesce(func.sum(StudySession.active_seconds), 0)).where(StudySession.user_id == u.id, StudySession.started_at >= since))) or 0)
            fc = int((await db.scalar(select(func.count(FlashcardReview.id)).where(FlashcardReview.user_id == u.id, FlashcardReview.reviewed_at >= since))) or 0)
            ca = int((await db.scalar(select(func.count(CodeSubmissionRecord.id)).where(CodeSubmissionRecord.user_id == u.id, CodeSubmissionRecord.created_at >= since, CodeSubmissionRecord.status.in_(["accepted", "Accepted", "AC"])))) or 0)
            qz = int((await db.scalar(select(func.count(QuizAttempt.id)).where(QuizAttempt.user_id == u.id, QuizAttempt.submitted_at >= since, QuizAttempt.is_completed.is_(True)))) or 0)
            if (
                resp["totalSeconds"] != ss
                or resp["flashcardsReviewed"] != fc
                or resp["codeAccepted"] != ca
                or resp["quizCount"] != qz
            ):
                mismatches += 1
    return {"checked_users": checked, "mismatches": mismatches}


def main() -> None:
    res = asyncio.run(reconcile())
    print("RECONCILE_STATS:", res)
    if res["mismatches"] > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
