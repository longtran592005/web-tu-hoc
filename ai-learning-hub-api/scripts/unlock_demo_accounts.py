"""Script dev: Mở khóa và xóa lockout / rate-limit của tài khoản demo trong Redis.

CHỈ ĐƯỢC CHẠY Ở MÔI TRƯỜNG DEVELOPMENT / TEST.
Chạy:  python scripts/unlock_demo_accounts.py
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import redis.asyncio as aioredis

from app.core.config import settings


async def unlock_demo_accounts() -> None:
    if settings.is_production:
        print("[ERROR] Không được phép chạy script xóa lockout trên môi trường production!")
        sys.exit(1)

    client = aioredis.from_url(  # type: ignore[no-untyped-call]
        settings.redis_url,
        encoding="utf-8",
        decode_responses=True,
    )
    try:
        patterns = ["alh:lockout:*", "alh:locked:*", "alh:rl:*"]
        deleted_total = 0
        for pattern in patterns:
            keys = await client.keys(pattern)
            if keys:
                deleted = await client.delete(*keys)
                deleted_total += deleted
                print(f"Đã xóa {deleted} keys cho mẫu {pattern}")
            else:
                print(f"Không có key nào cho mẫu {pattern}")

        print(f"Hoàn thành: Đã giải phóng {deleted_total} lockout/rate-limit keys.")
    finally:
        await client.aclose()


if __name__ == "__main__":
    asyncio.run(unlock_demo_accounts())
