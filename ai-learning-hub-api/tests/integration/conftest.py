"""Fixture integration: Postgres thật (compose 5433) + Redis thật (6380).

CÔ LẬP DB TEST (mục 2 nhánh b2a-2): toàn bộ test chạy trên DB riêng `alh_test`,
KHÔNG bao giờ đụng DB dev `alh`. Cơ chế:
- conftest đọc TEST_DATABASE_URL (env var đè .env). TỪ CHỐI chạy pytest khi:
  thiếu TEST_DATABASE_URL, tên DB không chứa "test", hoặc trùng tên DB dev.
- Trước khi import app: `os.environ["DATABASE_URL"] = TEST_DATABASE_URL` →
  engine/SessionLocal/worker trong app đều bắn vào DB test (pydantic-settings:
  biến môi trường có độ ưu tiên cao hơn .env).
- Tự tạo DB test lần đầu (container vừa dựng) bằng kết nối tới DB `postgres`
  ruột; extension `vector` + bảng do `reset_database` lo.

Mỗi test:
- tạo extension `vector` + mọi bảng (create_all — thiết kế migration 0001);
- TRUNCATE toàn bộ bảng trong DB TEST + xóa key Redis `alh:*`;
- CHẠY TRỌN lifespan của app (ASGITransport không tự chạy lifespan!) — nhờ đó
  runtime_state (Redis limiter/lockout) khởi tạo như server thật.
Redis dùng CHUNG với dev: conftest chỉ quét prefix `alh:*`; key heartbeat worker
dùng prefix riêng `alhworker:` nên không bị test phá.
"""

import asyncio
import os
import sys
from collections.abc import AsyncIterator
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import pytest
from dotenv import dotenv_values

# --------------------------------------------------------------------------
# GUARD: DB test cô lập — chạy TRƯỚC mọi import của app.
# --------------------------------------------------------------------------
_ENV_FILE = dotenv_values(Path(__file__).resolve().parents[2] / ".env")


def _db_name(url: str) -> str:
    """Trích tên DB từ URL postgresql://user:pass@host:port/name?opts."""
    return url.rsplit("/", 1)[-1].split("?", 1)[0]


TEST_DATABASE_URL: str = (
    os.environ.get("TEST_DATABASE_URL") or _ENV_FILE.get("TEST_DATABASE_URL") or ""
)
DATABASE_URL_DEV: str = os.environ.get("DATABASE_URL") or _ENV_FILE.get("DATABASE_URL") or ""

if not TEST_DATABASE_URL:
    raise pytest.UsageError(
        "[conftest] Từ chối chạy pytest: thiếu TEST_DATABASE_URL.\n"
        "Đặt trong .env hoặc biến môi trường, ví dụ:\n"
        "  TEST_DATABASE_URL=postgresql+asyncpg://alh_user:<mật khẩu>@localhost:5433/alh_test\n"
        "pytest tuyệt đối không được đụng DB dev `alh`."
    )

if "test" not in TEST_DATABASE_URL.lower().split("?")[0]:
    raise pytest.UsageError(
        f"[conftest] Từ chối chạy pytest: tên DB trong TEST_DATABASE_URL "
        f"(='{_db_name(TEST_DATABASE_URL)}') phải chứa chữ 'test' để tránh nhầm DB dev."
    )

if DATABASE_URL_DEV and _db_name(TEST_DATABASE_URL) == _db_name(DATABASE_URL_DEV) and os.environ.get("ALH_CONFTEST_APPLIED") != "1":
    raise pytest.UsageError(
        f"[conftest] Từ chối chạy pytest: TEST_DATABASE_URL trùng DB dev "
        f"(='{_db_name(TEST_DATABASE_URL)}'). DB dev `alh` phải được bảo toàn."
    )

# TỪ ĐÂY app (engine/SessionLocal/settings) sẽ dùng DB test.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["DATABASE_URL_SYNC"] = TEST_DATABASE_URL.replace(
    "postgresql+asyncpg://", "postgresql://"
)
os.environ["RECORD_ENDPOINTS_FILE"] = str(Path(__file__).resolve().parents[2] / ".runtime_endpoints.log")

# --------------------------------------------------------------------------
# Import app SAU khi đã chốt DB test.
# --------------------------------------------------------------------------
import pytest_asyncio  # noqa: E402
import redis.asyncio as aioredis  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402
from sqlalchemy.exc import DBAPIError  # noqa: E402
from sqlalchemy.ext.asyncio import create_async_engine  # noqa: E402

from sqlalchemy.pool import NullPool  # noqa: E402

import app.core.db as core_db  # noqa: E402
from app.core.config import settings  # noqa: E402

settings.database_url_sync = os.environ["DATABASE_URL_SYNC"]

_test_async_url = "postgresql+asyncpg://" + TEST_DATABASE_URL.removeprefix("postgresql://").removeprefix(
    "postgresql+asyncpg://"
)
core_db.engine = create_async_engine(_test_async_url, poolclass=NullPool)
core_db.SessionLocal.configure(bind=core_db.engine)

# Engine và SessionLocal đã trỏ thẳng vào TEST_DATABASE_URL qua NullPool (tránh Event loop is closed)
engine = core_db.engine

from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402

TRUNCATE_TABLES = (
    "user_quest_claims",
    "contribution_ratings",
    "contributions",
    "search_history",
    "pomodoro_sessions",
    "pomodoro_settings",
    "study_group_messages",
    "study_group_members",
    "study_groups",
    "calendar_events",
    "personal_notes",
    "learning_events",
    "career_matches",
    "career_surveys",
    "career_survey_questions",
    "career_tracks",
    "roadmap_items",
    "roadmap_paths",
    "roadmap_goals",
    "placement_results",
    "placement_attempts",
    "placement_tests",
    "concept_mastery",
    "concept_edges",
    "flashcard_reviews",
    "flashcards",
    "flashcard_decks",
    "quiz_review_items",
    "quiz_attempts",
    "quiz_drafts",
    "quiz_questions",
    "ai_messages",
    "ai_conversations",
    "forum_votes",
    "forum_answers",
    "forum_questions",
    "user_gamification",
    "lecture_notes",
    "text_chunks",
    "study_bookmarks",
    "study_heartbeats",
    "study_sessions",
    "chapters",
    "transcripts",
    "processing_jobs",
    "document_concepts",
    "document_versions",
    "documents",
    "login_attempts",
    "audit_logs",
    "sessions",
    "password_reset_tokens",
    "notifications",
    "notification_preferences",
    "teacher_assignments",
    "enrollments",
    "concepts",
    "courses",
    "semesters",
    "majors",
    "faculties",
    "student_profiles",
    "teacher_profiles",
    "admin_profiles",
    "rag_evaluations",
    "app_settings",
    "embeddings",
    "users",
)

_test_db_ensured = {"value": False}


async def ensure_test_database() -> None:
    """Tạo DB test (vd `alh_test`) nếu container chưa có — kết nối tới `postgres`."""
    if _test_db_ensured["value"]:
        return
    url = make_url(TEST_DATABASE_URL)
    admin_engine = create_async_engine(
        url.set(database="postgres").render_as_string(hide_password=False),
        isolation_level="AUTOCOMMIT",  # CREATE DATABASE không chạy trong transaction
    )
    try:
        async with admin_engine.connect() as conn:
            exists = await conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :name"),
                {"name": url.database},
            )
            if exists.scalar() is None:
                await conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    finally:
        await admin_engine.dispose()
    _test_db_ensured["value"] = True


_schema_initialized = {"value": False}


async def _truncate_all() -> None:
    """TRUNCATE toàn bộ bảng, retry khi có lock từ task nền còn chạy.

    FastAPI chạy BackgroundTasks *sau* khi trả response; job xử lý tài liệu của
    test trước có thể còn mở transaction. `lock_timeout` ngắn để không treo,
    mỗi lần thử lại sẽ chờ transaction kia kết thúc rồi TRUNCATE thành công.
    """
    tables = ", ".join(TRUNCATE_TABLES)
    for attempt in range(1, 9):
        try:
            async with engine.begin() as conn:
                await conn.execute(text("SET LOCAL lock_timeout = '3000ms'"))
                await conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
            return
        except DBAPIError:
            if attempt == 8:
                raise
            await asyncio.sleep(0.3 * attempt)


async def reset_database() -> None:
    """Bảo đảm schema đủ dùng và sạch cho từng test (trên DB TEST)."""
    await ensure_test_database()
    async with engine.begin() as conn:
        if not _schema_initialized["value"]:
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS unaccent"))
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
            await conn.run_sync(Base.metadata.create_all)
            await conn.execute(
                text("ALTER TABLE documents ADD COLUMN IF NOT EXISTS chapter_id UUID")
            )
            await conn.execute(
                text("CREATE INDEX IF NOT EXISTS ix_documents_chapter_id ON documents (chapter_id)")
            )
            await conn.execute(
                text("ALTER TABLE majors ADD COLUMN IF NOT EXISTS faculty_id VARCHAR(64)")
            )
            await conn.execute(
                text("ALTER TABLE curriculum_content_sources ADD COLUMN IF NOT EXISTS http_status INTEGER")
            )
            await conn.execute(
                text("ALTER TABLE curriculum_content_sources ADD COLUMN IF NOT EXISTS checked_at TIMESTAMP WITH TIME ZONE")
            )
            _schema_initialized["value"] = True
    # TRUNCATE ở transaction riêng để retry độc lập khi có lock rò rỉ.
    await _truncate_all()


async def clear_redis() -> None:
    """Xóa key session/rate-limit/lockout mà app sinh ra (prefix `alh:`)."""
    client = aioredis.from_url(settings.redis_url, decode_responses=True)  # type: ignore[no-untyped-call]
    try:
        keys = [key async for key in client.scan_iter("alh:*")]
        if keys:
            await client.delete(*keys)
    finally:
        await client.aclose()


@pytest_asyncio.fixture
async def client() -> AsyncIterator[AsyncClient]:
    """Client HTTP gọi app với lifespan đầy đủ; mỗi test = DB test + Redis sạch."""
    await reset_database()
    await clear_redis()
    transport = ASGITransport(app=app)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=transport, base_url="http://testserver") as ac,
    ):
        yield ac
    await asyncio.sleep(0.05)
    await clear_redis()
    await core_db.engine.dispose()
