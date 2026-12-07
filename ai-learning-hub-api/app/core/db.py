"""Database setup: async engine, sessions và DeclarativeBase chung."""

import contextlib
import logging
import os
from collections.abc import AsyncIterator
from contextvars import ContextVar
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import event, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.core.config import settings

logger = logging.getLogger("alh.db")


class QueryCounter:
    """Đếm số lượng truy vấn SQL trong phạm vi một request (mutable để chia sẻ qua async tasks)."""

    def __init__(self) -> None:
        self.count: int = 0


query_counter_var: ContextVar[QueryCounter | None] = ContextVar("query_counter_var", default=None)


class Base(DeclarativeBase):
    """Base chung cho mọi model."""


def prepare_asyncpg_url(url: str) -> tuple[str, dict[str, Any]]:
    """Chuẩn hóa URL PostgreSQL sang asyncpg và tách sslmode/channel_binding."""
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url.removeprefix("postgres://")
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url.removeprefix("postgresql://")
    elif not url.startswith("postgresql+asyncpg://"):
        url = "postgresql+asyncpg://" + url

    parts = urlsplit(url)
    query_pairs = parse_qsl(parts.query, keep_blank_values=True)
    connect_args: dict[str, Any] = {}
    filtered_pairs: list[tuple[str, str]] = []
    for k, v in query_pairs:
        if k.lower() == "sslmode":
            if v.lower() in {"require", "verify-ca", "verify-full", "prefer"}:
                connect_args["ssl"] = "require"
        elif k.lower() == "channel_binding":
            continue
        else:
            filtered_pairs.append((k, v))
    clean_url = urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urlencode(filtered_pairs), parts.fragment)
    )
    return clean_url, connect_args


def create_engine_for_url(url: str) -> AsyncEngine:
    """Tạo engine async (luôn dùng driver asyncpg — chuẩn hóa SSL & serverless pool)."""
    clean_url, connect_args = prepare_asyncpg_url(url)

    if os.environ.get("VERCEL"):
        return create_async_engine(
            clean_url,
            poolclass=NullPool,
            connect_args=connect_args,
        )
    return create_async_engine(
        clean_url,
        pool_pre_ping=True,
        pool_recycle=300,
        connect_args=connect_args,
    )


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
