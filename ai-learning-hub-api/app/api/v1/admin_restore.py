from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, status
from pydantic import BaseModel, ConfigDict, Field

from app.api.deps import CSRF
from app.api.v1.admin import ADMIN_ONLY
from app.core.config import settings
from app.core.errors import APIError
from app.core.restore_control import (
    ActiveRestoreJobError,
)
from app.core.restore_control import (
    get_control_repository as _get_control_repository,
)
from app.services.snapshot_manifest import SnapshotValidationError
from app.worker.restore_worker import S3RestoreSnapshotStore

CONFIRMATION_PHRASE = "RESTORE LOCAL SNAPSHOT"
router = APIRouter(
    prefix="/admin/data-restore",
    tags=["admin"],
    dependencies=[CSRF],
)


class StartRestorePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    snapshot_id: str = Field(alias="snapshotId", min_length=36, max_length=36)
    confirmation: str = Field(min_length=1, max_length=64)


def get_snapshot_store() -> Any:
    return S3RestoreSnapshotStore()


def get_control_repository() -> Any:
    return _get_control_repository()


def _snapshot_public_fields(snapshot: dict[str, Any]) -> dict[str, Any]:
    allowed = (
        "snapshotId",
        "sha256",
        "createdAt",
        "appCommit",
        "alembicRevision",
        "postgresVersion",
        "extensions",
        "assetCount",
    )
    return {key: snapshot[key] for key in allowed if key in snapshot}


def _isoformat(value: datetime | None) -> str | None:
    return value.isoformat() if value is not None else None


def _job_status(job: Any) -> dict[str, Any]:
    result = job.result
    if not isinstance(result, dict):
        result = None
    error = job.error if isinstance(job.error, str) else None
    return {
        "jobId": str(job.id),
        "status": job.status,
        "phase": job.phase,
        "percent": job.percent,
        "createdAt": _isoformat(job.created_at),
        "updatedAt": _isoformat(job.updated_at),
        "startedAt": _isoformat(job.started_at),
        "completedAt": _isoformat(job.completed_at),
        "backupReference": job.backup_reference,
        "result": result,
        "error": error,
    }


@router.get("/snapshots")
async def list_snapshots(_admin_user: ADMIN_ONLY) -> dict[str, Any]:
    revision = settings.restore_expected_alembic_revision
    if not revision:
        raise APIError(
            status=503,
            code="RESTORE_NOT_CONFIGURED",
            message="Snapshot restore is not configured.",
        )
    try:
        snapshots = get_snapshot_store().list_verified_snapshots(revision)
    except Exception:
        raise APIError(
            status=503,
            code="RESTORE_STORAGE_UNAVAILABLE",
            message="Private snapshot storage is temporarily unavailable.",
        ) from None
    return {
        "enabled": settings.restore_enabled,
        "snapshots": [_snapshot_public_fields(snapshot) for snapshot in snapshots],
    }


@router.post("/jobs", status_code=status.HTTP_202_ACCEPTED)
async def start_restore(
    payload: StartRestorePayload,
    admin_user: ADMIN_ONLY,
) -> dict[str, str]:
    if not settings.restore_enabled:
        raise APIError(
            status=403,
            code="RESTORE_DISABLED",
            message="Snapshot restore is disabled.",
        )
    if payload.confirmation != CONFIRMATION_PHRASE:
        raise APIError(
            status=400,
            code="RESTORE_CONFIRMATION_MISMATCH",
            message="The restore confirmation phrase does not match.",
        )
    try:
        snapshot_id = str(UUID(payload.snapshot_id))
    except ValueError:
        raise APIError(
            status=400,
            code="INVALID_SNAPSHOT",
            message="The selected snapshot is invalid.",
        ) from None
    if snapshot_id != payload.snapshot_id:
        raise APIError(
            status=400,
            code="INVALID_SNAPSHOT",
            message="The selected snapshot is invalid.",
        )
    revision = settings.restore_expected_alembic_revision
    if not revision:
        raise APIError(
            status=503,
            code="RESTORE_NOT_CONFIGURED",
            message="Snapshot restore is not configured.",
        )

    repository = get_control_repository()
    try:
        if await repository.has_active_job():
            raise ActiveRestoreJobError
        snapshot = get_snapshot_store().inspect_snapshot(snapshot_id, revision)
        if snapshot.get("snapshotId") != snapshot_id:
            raise SnapshotValidationError("Snapshot identifier does not match.")
        digest = snapshot.get("sha256")
        if (
            not isinstance(digest, str)
            or len(digest) != 64
            or any(character not in "0123456789abcdef" for character in digest)
        ):
            raise SnapshotValidationError("Snapshot archive hash is invalid.")
        job = await repository.create_job(
            initiator_id=str(admin_user.id),
            snapshot_id=snapshot_id,
            snapshot_sha256=digest,
            confirmation=payload.confirmation,
            confirmation_at=datetime.now(UTC),
            status="queued",
            phase="queued",
            percent=0,
        )
    except ActiveRestoreJobError:
        raise APIError(
            status=409,
            code="RESTORE_JOB_ACTIVE",
            message="A restore job is already active.",
        ) from None
    except SnapshotValidationError:
        raise APIError(
            status=400,
            code="INVALID_SNAPSHOT",
            message="The selected snapshot could not be verified.",
        ) from None
    except APIError:
        raise
    except Exception:
        raise APIError(
            status=503,
            code="RESTORE_CONTROL_UNAVAILABLE",
            message="Restore job control is temporarily unavailable.",
        ) from None
    return {"jobId": str(job.id), "status": str(job.status)}


@router.get("/jobs/{job_id}")
async def get_restore_job(job_id: str, _admin_user: ADMIN_ONLY) -> dict[str, Any]:
    try:
        UUID(job_id)
    except ValueError:
        raise APIError(
            status=404,
            code="RESTORE_JOB_NOT_FOUND",
            message="Restore job was not found.",
        ) from None
    try:
        job = await get_control_repository().get_job(job_id)
    except Exception:
        raise APIError(
            status=503,
            code="RESTORE_CONTROL_UNAVAILABLE",
            message="Restore job status is temporarily unavailable.",
        ) from None
    if job is None:
        raise APIError(
            status=404,
            code="RESTORE_JOB_NOT_FOUND",
            message="Restore job was not found.",
        )
    return _job_status(job)
