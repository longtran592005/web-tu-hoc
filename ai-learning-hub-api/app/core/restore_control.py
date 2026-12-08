from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlsplit

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.core.config import Settings, settings
from app.core.db import create_engine_for_url
from app.models.restore_job import RestoreControlBase, RestoreControlLock, RestoreJob

ACTIVE_STATUSES = ("queued", "running")
STALE_WORKER_AFTER = timedelta(minutes=5)
PHASE_PROGRESS = {
    "queued": 0,
    "validating": 5,
    "backup": 20,
    "staging": 40,
    "restoring": 65,
    "verifying": 90,
    "completed": 100,
}


class ActiveRestoreJobError(RuntimeError):
    """Raised when another non-terminal restore job exists."""


def _database_identity(raw_url: str) -> tuple[str | None, int | None, str]:
    parts = urlsplit(raw_url)
    port = parts.port
    if port is None and parts.scheme in {"postgres", "postgresql", "postgresql+asyncpg"}:
        port = 5432
    return parts.hostname, port, parts.path.lstrip("/")


def validate_separate_control_database(control_url: str, target_url: str) -> None:
    if not control_url.strip() or not target_url.strip():
        raise ValueError("Restore control and target database URLs must be configured.")
    if _database_identity(control_url) == _database_identity(target_url):
        raise ValueError("Restore control database must be separate from the restore target.")


class RestoreControlRepository:
    """Store restore jobs and serialization locks outside the replaceable database."""

    def __init__(
        self,
        session_factory: async_sessionmaker[AsyncSession],
        *,
        ensure_schema: bool = True,
    ) -> None:
        self._session_factory = session_factory
        self._ensure_schema_enabled = ensure_schema
        self._schema_lock = asyncio.Lock()
        self._schema_ready = False

    async def _ensure_schema(self) -> None:
        if self._schema_ready or not self._ensure_schema_enabled:
            return
        async with self._schema_lock:
            if self._schema_ready:
                return
            async with self._session_factory() as session, session.begin():
                connection = await session.connection()
                await connection.run_sync(RestoreControlBase.metadata.create_all)
            self._schema_ready = True

    async def _lock_control_row(self, session: AsyncSession) -> None:
        statement = (
            insert(RestoreControlLock)
            .values(id=1)
            .on_conflict_do_nothing(index_elements=[RestoreControlLock.id])
        )
        await session.execute(statement)
        await session.execute(
            select(RestoreControlLock).where(RestoreControlLock.id == 1).with_for_update()
        )

    async def has_active_job(self) -> bool:
        await self._ensure_schema()
        async with self._session_factory() as session:
            result = await session.execute(
                select(RestoreJob.id).where(RestoreJob.status.in_(ACTIVE_STATUSES)).limit(1)
            )
            return result.scalar_one_or_none() is not None

    async def create_job(self, **values: Any) -> Any:
        await self._ensure_schema()
        async with self._session_factory() as session, session.begin():
            await self._lock_control_row(session)
            active = await session.execute(
                select(RestoreJob.id).where(RestoreJob.status.in_(ACTIVE_STATUSES)).limit(1)
            )
            if active.scalar_one_or_none() is not None:
                raise ActiveRestoreJobError("An active restore job already exists.")
            job = RestoreJob(**values)
            session.add(job)
            await session.flush()
            return job

    async def get_job(self, job_id: str) -> Any | None:
        await self._ensure_schema()
        try:
            identifier = uuid.UUID(job_id)
        except ValueError:
            return None
        async with self._session_factory() as session:
            result = await session.execute(select(RestoreJob).where(RestoreJob.id == identifier))
            return result.scalar_one_or_none()

    async def claim_next(self, worker_id: str | None = None) -> Any | None:
        await self._ensure_schema()
        now = datetime.now(UTC)
        async with self._session_factory() as session, session.begin():
            await self._lock_control_row(session)
            active_result = await session.execute(
                select(RestoreJob).where(RestoreJob.status == "running").with_for_update().limit(1)
            )
            active_job = active_result.scalar_one_or_none()
            if active_job is not None:
                heartbeat = active_job.heartbeat_at or active_job.started_at
                if heartbeat is not None and heartbeat < now - STALE_WORKER_AFTER:
                    active_job.status = "interrupted"
                    active_job.phase = "interrupted"
                    active_job.error = (
                        "Worker stopped before recording a terminal result; "
                        "verify the target before starting another restore."
                    )
                    active_job.completed_at = now
                    active_job.updated_at = now
                return None

            queued_result = await session.execute(
                select(RestoreJob)
                .where(RestoreJob.status == "queued")
                .order_by(RestoreJob.created_at.asc())
                .with_for_update(skip_locked=True)
                .limit(1)
            )
            job = queued_result.scalar_one_or_none()
            if job is None:
                return None
            job.status = "running"
            job.phase = "validating"
            job.percent = PHASE_PROGRESS["validating"]
            job.worker_id = worker_id or f"restore-worker-{uuid.uuid4().hex[:12]}"
            job.started_at = now
            job.heartbeat_at = now
            job.updated_at = now
            await session.flush()
            return job

    async def recover_interrupted(self) -> bool:
        await self._ensure_schema()
        now = datetime.now(UTC)
        recovered = False
        async with self._session_factory() as session, session.begin():
            await self._lock_control_row(session)
            result = await session.execute(
                select(RestoreJob).where(RestoreJob.status == "running").with_for_update()
            )
            for job in result.scalars():
                heartbeat = job.heartbeat_at or job.started_at
                if heartbeat is not None and heartbeat < now - STALE_WORKER_AFTER:
                    job.status = "interrupted"
                    job.phase = "interrupted"
                    job.error = (
                        "Worker stopped before recording a terminal result; "
                        "verify the target before starting another restore."
                    )
                    job.completed_at = now
                    job.updated_at = now
                    recovered = True
        return recovered

    async def update_phase(self, job_id: str, phase: str, **values: Any) -> None:
        await self._ensure_schema()
        async with self._session_factory() as session, session.begin():
            result = await session.execute(
                select(RestoreJob).where(RestoreJob.id == uuid.UUID(job_id)).with_for_update()
            )
            job = result.scalar_one()
            job.phase = phase
            job.percent = max(job.percent, PHASE_PROGRESS.get(phase, job.percent))
            job.heartbeat_at = datetime.now(UTC)
            job.updated_at = datetime.now(UTC)
            for name in ("backup_reference", "result"):
                if name in values:
                    setattr(job, name, values[name])

    async def heartbeat(self, job_id: str) -> None:
        await self._ensure_schema()
        now = datetime.now(UTC)
        async with self._session_factory() as session, session.begin():
            result = await session.execute(
                select(RestoreJob).where(RestoreJob.id == uuid.UUID(job_id)).with_for_update()
            )
            job = result.scalar_one_or_none()
            if job is not None and job.status == "running":
                job.heartbeat_at = now
                job.updated_at = now

    async def complete(self, job_id: str, **values: Any) -> None:
        await self._ensure_schema()
        now = datetime.now(UTC)
        async with self._session_factory() as session, session.begin():
            result = await session.execute(
                select(RestoreJob).where(RestoreJob.id == uuid.UUID(job_id)).with_for_update()
            )
            job = result.scalar_one()
            job.status = "completed"
            job.phase = "completed"
            job.percent = 100
            job.result = values.get("result")
            job.backup_reference = values.get("backup_reference", job.backup_reference)
            job.completed_at = now
            job.heartbeat_at = now
            job.updated_at = now

    async def mark_failed(self, job_id: str, safe_error: str, **values: Any) -> None:
        await self._ensure_schema()
        now = datetime.now(UTC)
        async with self._session_factory() as session, session.begin():
            result = await session.execute(
                select(RestoreJob).where(RestoreJob.id == uuid.UUID(job_id)).with_for_update()
            )
            job = result.scalar_one()
            job.status = "failed"
            job.phase = "failed"
            job.error = safe_error
            job.backup_reference = values.get("backup_reference", job.backup_reference)
            job.completed_at = now
            job.heartbeat_at = now
            job.updated_at = now

    async def mark_interrupted(self, job_id: str, safe_error: str) -> None:
        await self._ensure_schema()
        now = datetime.now(UTC)
        async with self._session_factory() as session, session.begin():
            result = await session.execute(
                select(RestoreJob).where(RestoreJob.id == uuid.UUID(job_id)).with_for_update()
            )
            job = result.scalar_one()
            job.status = "interrupted"
            job.phase = "interrupted"
            job.error = safe_error
            job.completed_at = now
            job.updated_at = now


class _ControlDatabase:
    def __init__(self) -> None:
        self.engine: AsyncEngine | None = None
        self.session_factory: async_sessionmaker[AsyncSession] | None = None
        self.repository: RestoreControlRepository | None = None
        self.url: str | None = None

    def get_repository(self, control_url: str) -> RestoreControlRepository:
        if self.url is not None and self.url != control_url:
            raise RuntimeError("Restore control database configuration changed at runtime.")
        if self.session_factory is None:
            self.url = control_url
            self.engine = create_engine_for_url(control_url)
            self.session_factory = async_sessionmaker(
                bind=self.engine,
                expire_on_commit=False,
                autoflush=False,
            )
        if self.repository is None:
            self.repository = RestoreControlRepository(self.session_factory)
        return self.repository

    async def close(self) -> None:
        if self.engine is not None:
            await self.engine.dispose()
        self.engine = None
        self.session_factory = None
        self.repository = None
        self.url = None


_control_database = _ControlDatabase()


def get_control_repository(config: Settings = settings) -> RestoreControlRepository:
    """Return a repository bound only to the independently configured control database."""
    control_url = config.restore_control_database_url
    target_url = config.restore_target_database_url or config.database_url_sync
    validate_separate_control_database(control_url, target_url)
    return _control_database.get_repository(control_url)


async def close_control_database() -> None:
    await _control_database.close()
