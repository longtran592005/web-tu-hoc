from __future__ import annotations

import datetime
import uuid
from typing import Any

from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class RestoreControlBase(DeclarativeBase):
    """Metadata for restore-control tables, separate from application models."""


class RestoreJob(RestoreControlBase):
    """Durable restore metadata stored in the separate control database."""

    __tablename__ = "admin_restore_jobs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    initiator_id: Mapped[str] = mapped_column(String(36), nullable=False)
    snapshot_id: Mapped[str] = mapped_column(String(36), nullable=False)
    snapshot_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    confirmation: Mapped[str] = mapped_column(String(64), nullable=False)
    confirmation_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="queued")
    phase: Mapped[str] = mapped_column(String(32), nullable=False, default="queued")
    percent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    backup_reference: Mapped[str | None] = mapped_column(Text, nullable=True)
    result: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    worker_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    heartbeat_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    started_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class RestoreControlLock(RestoreControlBase):
    """Singleton row serializing job creation and worker claims."""

    __tablename__ = "admin_restore_control_lock"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
