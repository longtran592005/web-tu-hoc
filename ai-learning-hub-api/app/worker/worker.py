"""Tiến trình Worker chạy nền xử lý tài liệu."""

import asyncio
import logging
import os
import sys

import redis.asyncio as redis
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import ProcessingJob
from app.worker.tasks import execute_processing_job

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("alh.worker.main")


async def run_worker_loop(poll_interval: float = 2.0, run_once: bool = False) -> None:
    """Vòng lặp xử lý các job đang ở trạng thái 'queued'."""
    logger.info("Khởi động ALH Processing Worker...")
    while True:
        try:
            heartbeat = redis.from_url(os.environ["REDIS_URL"])  # type: ignore[no-untyped-call]
            try:
                await heartbeat.set("alhworker:heartbeat", "ok", ex=15)
            finally:
                await heartbeat.aclose()
            async with SessionLocal() as session:
                result = await session.execute(
                    select(ProcessingJob)
                    .where(ProcessingJob.stage == "queued")
                    .order_by(ProcessingJob.created_at.asc())
                    .limit(5)
                )
                jobs = result.scalars().all()

            for job in jobs:
                logger.info(f"Đang nhận job: {job.id} (doc={job.document_id})")
                await execute_processing_job(job.id)

        except Exception as e:
            logger.error(f"Lỗi trong vòng lặp worker: {e}", exc_info=True)

        if run_once:
            break
        await asyncio.sleep(poll_interval)


if __name__ == "__main__":
    run_once = "--once" in sys.argv
    asyncio.run(run_worker_loop(run_once=run_once))
