"""Root pytest conftest: ensure DATABASE_URL points to TEST_DATABASE_URL before any unit/integration module imports app.core.db."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import dotenv_values

_PROJECT_ROOT = Path(__file__).resolve().parents[1]
_ENV_FILE = dotenv_values(_PROJECT_ROOT / ".env") if (_PROJECT_ROOT / ".env").exists() else {}

_test_url = os.environ.get("TEST_DATABASE_URL") or _ENV_FILE.get("TEST_DATABASE_URL") or ""
_dev_url = os.environ.get("DATABASE_URL") or _ENV_FILE.get("DATABASE_URL") or ""


def _db_name(url: str) -> str:
    return url.rsplit("/", 1)[-1].split("?", 1)[0]


if _test_url and "test" in _test_url.lower().split("?")[0]:
    if _dev_url and _db_name(_test_url) == _db_name(_dev_url):
        raise RuntimeError(
            f"[conftest] Refusing pytest: TEST_DATABASE_URL matches dev DB ({_db_name(_test_url)})."
        )
    os.environ["DATABASE_URL"] = _test_url
    os.environ["DATABASE_URL_SYNC"] = _test_url.replace("postgresql+asyncpg://", "postgresql://")
    os.environ["ALH_CONFTEST_APPLIED"] = "1"
