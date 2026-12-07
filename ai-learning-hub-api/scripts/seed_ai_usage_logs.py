"""Seed >= 2,000 bản ghi AiUsageLog mô phỏng thực tế 60 ngày cho 28 SV (AI-1 Section 2.3).

Đặc điểm phân bố:
  - 60 ngày gần nhất (từ t-60 đến t)
  - Ngày đầu cache hit 5-10%, các ngày sau tăng dần 35-45%
  - Tỉ lệ gọi mô hình: model nhỏ ~60%, model mạnh ~40%
  - Các route khác: faq, cache, forum, retrieval, no-context, refused-policy, code-explain, career-advice
  - Tổng chi phí < $15/tháng (~$20-$24 cho 2 tháng)
  - Tất cả gắn is_sample=True, id UUID cố định/tất định theo seed.

Chạy: python scripts/seed_ai_usage_logs.py
"""

from __future__ import annotations

import asyncio
import os
import random
import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.models.models import AiUsageLog, User
from app.services.ai_analytics import PRICE_SMALL_PER_1K, PRICE_STRONG_PER_1K


async def seed_usage_logs() -> None:
    db_url = os.environ.get("DATABASE_URL") or settings.database_url
    if db_url.startswith("postgresql://"):
        db_url = db_url.replace("postgresql://", "postgresql+asyncpg://", 1)

    engine = create_async_engine(db_url, echo=False)
    session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async with session_factory() as session:
        # Lấy danh sách 28 sinh viên
        students = (
            await session.scalars(
                select(User).where(User.role == "student").order_by(User.id.asc())
            )
        ).all()
        if not students:
            print("Chưa có sinh viên để seed usage logs.")
            return

        student_ids = [s.id for s in students]
        print(f"Tìm thấy {len(student_ids)} sinh viên để phân bổ logs.")

        existing_count = (
            await session.scalar(
                select(func.count(AiUsageLog.id)).where(AiUsageLog.is_sample.is_(True))
            )
            or 0
        )
        if existing_count >= 2000:
            print(f"Đã có {existing_count} bản ghi AiUsageLog sample. Bỏ qua (idempotent).")
            return

        # Dùng deterministic RNG seed
        rng = random.Random(42)
        courses = ["crs_c", "crs_dsa", "crs_db", "crs_os"]
        total_target = 2240  # trung bình ~37 logs/ngày trên 60 ngày
        now = datetime.now(UTC)

        logs_to_insert: list[AiUsageLog] = []

        total_cost = 0.0
        model_small_count = 0
        model_strong_count = 0
        cache_hit_count = 0

        for i in range(total_target):
            # Chọn ngày từ 0 (hôm nay) đến 59 (60 ngày trước)
            day_offset = rng.randint(0, 59)
            log_date = now - timedelta(
                days=day_offset,
                hours=rng.randint(7, 22),
                minutes=rng.randint(0, 59),
                seconds=rng.randint(0, 59),
            )

            # Phân bố cache hit tăng dần theo thời gian (càng gần hiện tại cache hit càng cao)
            # day_offset 59 (ngày đầu) -> cache hit ~8%
            # day_offset 0 (ngày gần đây) -> cache hit ~42%
            current_progress = (59 - day_offset) / 59.0  # 0.0 ngày đầu -> 1.0 ngày nay
            cache_prob = 0.08 + current_progress * 0.34  # 0.08 -> 0.42

            rand_val = rng.random()
            user_id = rng.choice(student_ids)
            course_id = rng.choice(courses)

            if rand_val < cache_prob:
                # Trúng cache
                route = "cache"
                origin = "cache"
                model = "cache"
                tokens_in = rng.randint(15, 40)
                tokens_out = rng.randint(60, 180)
                latency = rng.randint(15, 45)
                cache_hit = True
                billed = False
                cost = 0.0
                cache_hit_count += 1
            elif rand_val < cache_prob + 0.10:
                # Trúng FAQ
                route = "faq"
                origin = "faq"
                model = "faq"
                tokens_in = rng.randint(15, 35)
                tokens_out = rng.randint(80, 220)
                latency = rng.randint(20, 60)
                cache_hit = False
                billed = False
                cost = 0.0
            elif rand_val < cache_prob + 0.16:
                # Trúng diễn đàn
                route = "forum"
                origin = "forum"
                model = "forum"
                tokens_in = rng.randint(20, 50)
                tokens_out = rng.randint(70, 200)
                latency = rng.randint(25, 70)
                cache_hit = False
                billed = False
                cost = 0.0
            elif rand_val < cache_prob + 0.28:
                # Trực tiếp tài liệu (retrieval-only)
                route = "retrieval"
                origin = "document-retrieval"
                model = "retrieval"
                tokens_in = rng.randint(20, 60)
                tokens_out = rng.randint(80, 220)
                latency = rng.randint(35, 90)
                cache_hit = False
                billed = False
                cost = 0.0
            elif rand_val < cache_prob + 0.32:
                # no-context
                route = "no-context"
                origin = "no-context"
                model = "no-context"
                tokens_in = rng.randint(15, 35)
                tokens_out = 30
                latency = rng.randint(20, 50)
                cache_hit = False
                billed = False
                cost = 0.0
            elif rand_val < cache_prob + 0.34:
                # refused-policy (vi phạm/từ chối giải hộ)
                route = "refused-policy"
                origin = "refused-policy"
                model = "guard"
                tokens_in = rng.randint(30, 80)
                tokens_out = 45
                latency = rng.randint(30, 75)
                cache_hit = False
                billed = False
                cost = 0.0
            else:
                # Gọi mô hình (60% small model, 40% strong model)
                is_small = rng.random() < 0.60
                if is_small:
                    route = rng.choice(["small", "flashcard-generate"])
                    origin = "document-small-model"
                    model = "gemini-1.5-flash"
                    tokens_in = rng.randint(40, 120)
                    tokens_out = rng.randint(100, 300)
                    latency = rng.randint(80, 250)
                    billed = True
                    cost = round(((tokens_in + tokens_out) / 1000.0) * PRICE_SMALL_PER_1K, 6)
                    model_small_count += 1
                else:
                    route = rng.choice(["strong", "code-explain", "socratic"])
                    origin = "strong-model"
                    model = "gemini-1.5-pro"
                    tokens_in = rng.randint(80, 250)
                    tokens_out = rng.randint(200, 600)
                    latency = rng.randint(250, 750)
                    billed = True
                    cost = round(((tokens_in + tokens_out) / 1000.0) * PRICE_STRONG_PER_1K, 6)
                    model_strong_count += 1
                cache_hit = False
                total_cost += cost

            # Tạo UUID deterministic theo index
            log_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"ai_usage_sample_{i}"))

            log = AiUsageLog(
                id=log_id,
                user_id=user_id,
                course_id=course_id,
                route=route,
                origin=origin,
                model=model,
                tokens_in=tokens_in,
                tokens_out=tokens_out,
                latency_ms=latency,
                cache_hit=cache_hit,
                billed=billed,
                cost_usd=cost,
                conversation_id=None,
                is_sample=True,
                created_at=log_date,
            )
            logs_to_insert.append(log)

        # Batch insert
        session.add_all(logs_to_insert)
        await session.commit()

        total_models = model_small_count + model_strong_count
        small_pct = (model_small_count / total_models * 100) if total_models else 0
        strong_pct = (model_strong_count / total_models * 100) if total_models else 0
        cache_pct = cache_hit_count / total_target * 100

        print(f"Đã seed thành công {len(logs_to_insert)} bản ghi AiUsageLog:")
        print(
            f"  - Tổng chi phí ước tính: ${total_cost:.3f} (~${total_cost / 2:.3f}/tháng, yêu cầu < $15/tháng)"
        )
        print(f"  - Tỉ lệ cache hit tổng thể: {cache_pct:.1f}%")
        print(
            f"  - Model calls: small={model_small_count} ({small_pct:.1f}%), strong={model_strong_count} ({strong_pct:.1f}%)"
        )

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed_usage_logs())
