"""Alembic env (async engine + metadata từ app.models).

- URL đọc từ biến môi trường DATABASE_URL_SYNC (compose hoặc .env local).
- Nếu URL là `postgresql://` sẽ tự chuyển sang asyncpg.
- alembic check đối chiếu metadata với DB (phát hiện drift schema).
"""

import asyncio
import os
from logging.config import fileConfig

from sqlalchemy import pool
from sqlalchemy.ext.asyncio import create_async_engine

from alembic import context
from app.core.config import settings
from app.core.db import prepare_asyncpg_url
from app.models import metadata

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

raw_url = (
    os.environ.get("DATABASE_URL")
    or os.environ.get("DATABASE_URL_SYNC")
    or settings.database_url_sync
    or config.get_main_option("sqlalchemy.url")
    or ""
)
url, _alembic_connect_args = prepare_asyncpg_url(raw_url)
config.set_main_option("sqlalchemy.url", url)

target_metadata = metadata


def _include_object(object_: object, name: str | None, type_: str, reflected: bool, compare_to: object) -> bool:
    """Ignore functional pg_trgm GIN indexes created in raw SQL migrations."""
    if type_ == "index" and name and name.endswith("_trgm"):
        return False
    return True


def run_migrations_offline() -> None:
    """Chạy offline: chỉ sinh SQL không kết nối DB."""
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        include_object=_include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def _do_run_migrations(connection) -> None:  # type: ignore[no-untyped-def]
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
        include_object=_include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


async def _run_async_migrations() -> None:
    connectable = create_async_engine(
        url,
        poolclass=pool.NullPool,
        connect_args=_alembic_connect_args,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(_do_run_migrations)
    await connectable.dispose()


def run_migrations_online() -> None:
    """Chạy online: kết nối asyncpg và migrate."""
    asyncio.run(_run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
