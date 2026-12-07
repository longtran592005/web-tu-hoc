"""Seed 64+ câu hỏi vàng chuẩn đánh giá RAG vào bảng rag_gold_questions (AI-1).

Tất cả các bản ghi đều gắn `is_sample=True`, đảm bảo tính an toàn và khả năng hoàn nguyên.
Chạy: python scripts/seed_gold_questions.py
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.models.models import RagGoldQuestion


async def seed_gold_questions() -> None:
    json_path = ROOT / "scripts" / "gold_questions.json"
    if not json_path.exists():
        print(f"Error: {json_path} not found.")
        sys.exit(1)

    with json_path.open(encoding="utf-8") as f:
        data: list[dict] = json.load(f)

    db_url = os.environ.get("DATABASE_URL") or settings.database_url_async
    # Ensure async driver
    if db_url.startswith("postgresql://"):
        db_url = db_url.replace("postgresql://", "postgresql+asyncpg://", 1)

    engine = create_async_engine(db_url, echo=False)
    session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async with session_factory() as session:
        inserted = 0
        updated = 0
        for item in data:
            q_id = item["id"]
            existing = await session.scalar(
                select(RagGoldQuestion).where(RagGoldQuestion.id == q_id)
            )
            if existing:
                existing.category = item["category"]
                existing.corpus_type = item["corpusType"]
                existing.refusal_type = item["refusalType"]
                existing.question = item["question"]
                existing.expected_behavior = item["expectedBehavior"]
                existing.course_id = item.get("courseId")
                existing.expected_source = item.get("expectedSource")
                existing.expected_keywords = item.get("expectedKeywords", [])
                existing.expected_answer_summary = item.get("expectedAnswerSummary", "")
                existing.is_sample = True
                updated += 1
            else:
                row = RagGoldQuestion(
                    id=q_id,
                    category=item["category"],
                    corpus_type=item["corpusType"],
                    refusal_type=item["refusalType"],
                    question=item["question"],
                    expected_behavior=item["expectedBehavior"],
                    course_id=item.get("courseId"),
                    expected_source=item.get("expectedSource"),
                    expected_keywords=item.get("expectedKeywords", []),
                    expected_answer_summary=item.get("expectedAnswerSummary", ""),
                    is_sample=True,
                )
                session.add(row)
                inserted += 1

        await session.commit()
        print(f"Seed Gold Questions: {inserted} inserted, {updated} updated, total {len(data)}.")

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed_gold_questions())
