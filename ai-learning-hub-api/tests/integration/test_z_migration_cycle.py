"""Migration round-trip gate for the isolated TEST_DATABASE_URL database."""

import asyncio
import os
import subprocess
import sys
from pathlib import Path

import pytest
from dotenv import dotenv_values
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine


def get_test_db_urls() -> tuple[str, str]:
    project_root = Path(__file__).resolve().parents[2]
    env_file = dotenv_values(project_root / ".env")
    async_url = (
        os.environ.get("TEST_DATABASE_URL")
        or env_file.get("TEST_DATABASE_URL")
        or "postgresql+asyncpg://alh_user:hp7WkSruTYHqyzAPfZldFe8V@localhost:5433/alh_test"
    )
    if "postgresql+asyncpg://" not in async_url and "postgresql://" in async_url:
        async_url = async_url.replace("postgresql://", "postgresql+asyncpg://")
    sync_url = async_url.replace("postgresql+asyncpg://", "postgresql://")
    return async_url, sync_url


async def reset_schema_for_migration_cycle() -> None:
    async_url, _ = get_test_db_urls()
    test_engine = create_async_engine(async_url)
    async with test_engine.begin() as connection:
        await connection.execute(text("DROP SCHEMA public CASCADE"))
        await connection.execute(text("CREATE SCHEMA public"))
        await connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    await test_engine.dispose()


@pytest.mark.integration
def test_migration_cycle_upgrade_downgrade_upgrade_and_check() -> None:
    """Fresh migration history must round-trip without modifying old revisions."""
    asyncio.run(reset_schema_for_migration_cycle())
    commands = (
        ("upgrade", "head"),
        ("downgrade", "base"),
        ("upgrade", "head"),
        ("check",),
    )
    project_root = Path(__file__).resolve().parents[2]
    async_url, sync_url = get_test_db_urls()
    env = dict(os.environ)
    env["DATABASE_URL_SYNC"] = sync_url
    env["DATABASE_URL"] = async_url

    for command in commands:
        completed = subprocess.run(
            [sys.executable, "-m", "alembic", "-c", str(project_root / "alembic.ini"), *command],
            cwd=str(project_root),
            env=env,
            check=False,
            capture_output=True,
            text=True,
        )
        assert completed.returncode == 0, (
            f"alembic {' '.join(command)} failed:\n"
            f"stdout:\n{completed.stdout}\nstderr:\n{completed.stderr}"
        )
