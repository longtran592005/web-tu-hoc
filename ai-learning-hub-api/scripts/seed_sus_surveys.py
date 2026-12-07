"""Seed dữ liệu mẫu cho khảo sát SUS Brooke 1986 (AI-1 Section 3.3).

Mỗi bản ghi có 10 câu trả lời (thang 1-5), tính điểm Brooke (thường 65-90, điểm tốt),
phân bổ theo các khóa DH12-DH15 và vai trò sinh viên/giảng viên.
Tất cả gắn is_sample=True.
"""

from __future__ import annotations

import asyncio
import hashlib
import os
import random
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.models.models import SusSurvey, User
from app.services.sus import score_sus


async def seed_sus() -> None:
    db_url = os.environ.get("DATABASE_URL") or settings.database_url
    if db_url.startswith("postgresql://"):
        db_url = db_url.replace("postgresql://", "postgresql+asyncpg://", 1)

    engine = create_async_engine(db_url, echo=False)
    session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async with session_factory() as session:
        users = (await session.scalars(select(User))).all()
        if not users:
            print("Chưa có user để seed SUS.")
            return

        rng = random.Random(101)
        now = datetime.now(UTC)

        inserted = 0
        for u in users:
            # Chọn ~70% user tham gia khảo sát
            if rng.random() > 0.70:
                continue

            u_hash = hashlib.sha256(str(u.id).encode("utf-8")).hexdigest()
            existing = await session.scalar(
                select(SusSurvey).where(SusSurvey.user_id_hash == u_hash)
            )
            if existing:
                continue

            # Sinh câu trả lời thực tế (xu hướng tích cực: câu lẻ điểm cao 4-5, câu chẵn điểm thấp 1-2)
            # Câu 1,3,5,7,9: tích cực (người dùng thích) -> 3, 4, 5
            # Câu 2,4,6,8,10: tiêu cực (người dùng thấy khó) -> 1, 2, 3
            answers = [
                rng.choice([4, 4, 5, 5]),  # q1
                rng.choice([1, 1, 2, 2]),  # q2
                rng.choice([4, 4, 5, 5]),  # q3
                rng.choice([1, 1, 2, 3]),  # q4
                rng.choice([4, 5, 5]),  # q5
                rng.choice([1, 2, 2]),  # q6
                rng.choice([4, 4, 5]),  # q7
                rng.choice([1, 1, 2]),  # q8
                rng.choice([4, 5, 5]),  # q9
                rng.choice([1, 2, 2]),  # q10
            ]
            score = score_sus(answers)

            survey = SusSurvey(
                user_id_hash=u_hash,
                role=u.role,
                q1=answers[0],
                q2=answers[1],
                q3=answers[2],
                q4=answers[3],
                q5=answers[4],
                q6=answers[5],
                q7=answers[6],
                q8=answers[7],
                q9=answers[8],
                q10=answers[9],
                score=score,
                is_sample=True,
                created_at=now - timedelta(days=rng.randint(1, 20)),
            )
            session.add(survey)
            inserted += 1

        await session.commit()
        print(f"Đã seed {inserted} bản ghi SusSurvey (is_sample=True).")

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed_sus())
