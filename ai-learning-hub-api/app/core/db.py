"""Database setup: async engine, sessions và DeclarativeBase chung."""

import contextlib
import logging
from collections.abc import AsyncIterator
from contextvars import ContextVar
from typing import Any

from sqlalchemy import event, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

logger = logging.getLogger("alh.db")


class QueryCounter:
    """Đếm số lượng truy vấn SQL trong phạm vi một request (mutable để chia sẻ qua async tasks)."""

    def __init__(self) -> None:
        self.count: int = 0


query_counter_var: ContextVar[QueryCounter | None] = ContextVar("query_counter_var", default=None)


class Base(DeclarativeBase):
    """Base chung cho mọi model."""


def create_engine_for_url(url: str) -> AsyncEngine:
    """Tạo engine async (luôn dùng driver asyncpg — ít phụ thuộc nhất)."""
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url.removeprefix("postgres://")
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url.removeprefix("postgresql://")
    elif not url.startswith("postgresql+asyncpg://"):
        url = "postgresql+asyncpg://" + url
    return create_async_engine(url, pool_pre_ping=True, pool_recycle=300)


engine: AsyncEngine = create_engine_for_url(settings.database_url_async)
SessionLocal = async_sessionmaker(bind=engine, expire_on_commit=False, autoflush=False)


@event.listens_for(engine.sync_engine, "before_cursor_execute")
def receive_before_cursor_execute(
    _conn: Connection,
    _cursor: Any,
    _statement: str,
    _parameters: Any,
    _context: Any,
    _executemany: bool,
) -> None:
    with contextlib.suppress(Exception):
        counter = query_counter_var.get()
        if counter is not None:
            counter.count += 1


async def get_db() -> AsyncIterator[AsyncSession]:
    """Cấp session cho từng request; commit tự động (rollback nếu lỗi)."""
    async with SessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def ping_database() -> bool:
    """Kiểm tra DB sống; không rơi fallback, trả về bool đơn giản."""
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
            return True
    except Exception as exc:
        logger.warning("[db] ping_database FAILED: %s", exc)
        return False


async def dispose_engine() -> None:
    """Đóng pool kết nối."""
    await engine.dispose()
