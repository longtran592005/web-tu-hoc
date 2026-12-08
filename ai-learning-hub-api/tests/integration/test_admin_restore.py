from __future__ import annotations

import gzip
import hashlib
import io
import json
import tarfile
import time
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from urllib.parse import urlsplit, urlunsplit

import asyncpg
import pytest
from httpx import AsyncClient
from sqlalchemy import delete

from app.api.v1 import admin_restore
from app.core.config import settings
from app.core.restore_control import close_control_database, get_control_repository
from app.models.restore_job import RestoreControlLock, RestoreJob
from app.worker import restore_worker
from app.worker.restore_worker import RestoreWorker
from tests.integration.helpers import CSRF_HEADERS, create_user, login

SNAPSHOT_ID = "11111111-1111-4111-8111-111111111111"
JOB_ID = "22222222-2222-4222-8222-222222222222"


def _make_test_archive() -> tuple[bytes, list[dict[str, Any]], dict[str, Any]]:
    dump = b"PGDMP synthetic test archive"
    database_metadata = {
        "alembic_revision": "0032",
        "postgres_major": 16,
        "postgres_version": "PostgreSQL 16.4",
        "extensions": [{"name": "vector", "version": "0.8.7", "schema": "public"}],
        "schemas": ["public"],
        "tables": [],
        "sequences": [],
        "foreign_keys": [],
        "storage_references": [],
    }
    metadata_bytes = json.dumps(database_metadata, sort_keys=True).encode("utf-8")
    file_contents = {
        "database.dump": dump,
        "database_metadata.json": metadata_bytes,
    }
    assets = [
        {
            "path": path,
            "size_bytes": len(content),
            "sha256": hashlib.sha256(content).hexdigest(),
        }
        for path, content in sorted(file_contents.items())
    ]
    manifest = {
        "manifest_version": 1,
        "snapshot_id": SNAPSHOT_ID,
        "created_at": "2026-12-08T00:00:00+00:00",
        "app_commit": "a" * 40,
        "alembic_revision": "0032",
        "postgres_major": 16,
        "postgres_version": "PostgreSQL 16.4",
        "extensions": [{"name": "vector", "version": "0.8.7", "schema": "public"}],
        "assets": assets,
    }
    file_contents["manifest.json"] = json.dumps(manifest, sort_keys=True).encode("utf-8")
    compressed = io.BytesIO()
    with (
        gzip.GzipFile(fileobj=compressed, mode="wb", mtime=0, filename="") as gzip_stream,
        tarfile.open(fileobj=gzip_stream, mode="w") as archive,
    ):
        for path, content in sorted(file_contents.items()):
            info = tarfile.TarInfo(path)
            info.size = len(content)
            info.mtime = 0
            archive.addfile(info, io.BytesIO(content))
    return compressed.getvalue(), assets, database_metadata


_TEST_ARCHIVE, _TEST_ASSETS, _TEST_METADATA = _make_test_archive()
SNAPSHOT_HASH = hashlib.sha256(_TEST_ARCHIVE).hexdigest()


class FakeSnapshots:
    def __init__(self) -> None:
        self.reads = 0
        self.mutations = 0
        self.invalid = False

    def list_verified_snapshots(self, expected_revision: str) -> list[dict[str, Any]]:
        return [
            {
                "snapshotId": SNAPSHOT_ID,
                "sha256": SNAPSHOT_HASH,
                "createdAt": "2026-12-08T00:00:00+00:00",
                "appCommit": "a" * 40,
                "alembicRevision": expected_revision,
                "postgresVersion": "PostgreSQL 16.4",
                "extensions": [{"name": "vector", "version": "0.8.7", "schema": "public"}],
                "assetCount": 2,
            }
        ]

    def inspect_snapshot(self, snapshot_id: str, expected_revision: str) -> dict[str, Any]:
        self.reads += 1
        if self.invalid:
            raise ValueError("invalid test snapshot")
        return self.list_verified_snapshots(expected_revision)[0]

    def download_snapshot(self, snapshot_id: str, destination: Any) -> None:
        raise AssertionError("This test must not download archive bytes.")


class FakeControl:
    def __init__(self, *, active: bool = False) -> None:
        self.active = active
        self.jobs: dict[str, Any] = {}
        self.mutations = 0

    async def has_active_job(self) -> bool:
        return self.active

    async def create_job(self, **values: Any) -> Any:
        self.mutations += 1
        self.active = True
        job = SimpleNamespace(
            id=JOB_ID,
            created_at=datetime.now(UTC),
            updated_at=datetime.now(UTC),
            started_at=None,
            completed_at=None,
            backup_reference=None,
            result=None,
            error=None,
        )
        for key, value in values.items():
            setattr(job, key, value)
        job.status = "queued"
        job.phase = "queued"
        job.percent = 0
        self.jobs[JOB_ID] = job
        return job

    async def get_job(self, job_id: str) -> Any:
        return self.jobs.get(job_id)


async def _login_admin(client: AsyncClient) -> str:
    admin_id = await create_user("AD0041", "admin", email="ad0041@alh.edu.vn")
    assert (await login(client, "AD0041")).status_code == 200
    return admin_id


def _patch_services(
    monkeypatch: pytest.MonkeyPatch,
    snapshots: FakeSnapshots,
    control: FakeControl,
    *,
    enabled: bool = True,
) -> None:
    monkeypatch.setattr(admin_restore, "get_snapshot_store", lambda: snapshots)
    monkeypatch.setattr(admin_restore, "get_control_repository", lambda: control)
    monkeypatch.setattr(
        admin_restore.settings,
        "restore_expected_alembic_revision",
        "0032",
        raising=False,
    )
    monkeypatch.setattr(admin_restore.settings, "restore_enabled", enabled, raising=False)


@pytest.mark.integration
async def test_restore_disabled_state_exposed(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    snapshots = FakeSnapshots()
    control = FakeControl()
    _patch_services(monkeypatch, snapshots, control, enabled=False)
    await _login_admin(client)

    response = await client.get("/api/v1/admin/data-restore/snapshots")

    assert response.status_code == 200, response.text
    assert response.json()["data"]["enabled"] is False


@pytest.mark.integration
async def test_restore_requires_admin(client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    snapshots = FakeSnapshots()
    control = FakeControl()
    _patch_services(monkeypatch, snapshots, control)
    await create_user("2600041", "student", email="2600041@student.alh.edu.vn")
    assert (await login(client, "2600041")).status_code == 200

    response = await client.get("/api/v1/admin/data-restore/snapshots")

    assert response.status_code == 403
    assert snapshots.reads == control.mutations == 0


@pytest.mark.integration
async def test_restore_requires_csrf(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    snapshots = FakeSnapshots()
    control = FakeControl()
    _patch_services(monkeypatch, snapshots, control)
    await _login_admin(client)

    response = await client.post(
        "/api/v1/admin/data-restore/jobs",
        json={"snapshotId": SNAPSHOT_ID, "confirmation": "RESTORE LOCAL SNAPSHOT"},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "CSRF_TOKEN_MISSING"
    assert snapshots.reads == control.mutations == 0


@pytest.mark.integration
async def test_restore_requires_exact_confirmation(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    snapshots = FakeSnapshots()
    control = FakeControl()
    _patch_services(monkeypatch, snapshots, control)
    await _login_admin(client)

    response = await client.post(
        "/api/v1/admin/data-restore/jobs",
        json={"snapshotId": SNAPSHOT_ID, "confirmation": "restore local snapshot"},
        headers=CSRF_HEADERS,
    )

    assert response.status_code == 400
    assert snapshots.reads == control.mutations == 0
    assert snapshots.mutations == 0


@pytest.mark.integration
async def test_restore_start_rejects_when_disabled(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    snapshots = FakeSnapshots()
    control = FakeControl()
    _patch_services(monkeypatch, snapshots, control, enabled=False)
    await _login_admin(client)

    response = await client.post(
        "/api/v1/admin/data-restore/jobs",
        json={"snapshotId": SNAPSHOT_ID, "confirmation": "RESTORE LOCAL SNAPSHOT"},
        headers=CSRF_HEADERS,
    )

    assert response.status_code == 403
    assert snapshots.reads == control.mutations == 0


@pytest.mark.integration
async def test_restore_rejects_active_job(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    snapshots = FakeSnapshots()
    control = FakeControl(active=True)
    _patch_services(monkeypatch, snapshots, control)
    await _login_admin(client)

    response = await client.post(
        "/api/v1/admin/data-restore/jobs",
        json={"snapshotId": SNAPSHOT_ID, "confirmation": "RESTORE LOCAL SNAPSHOT"},
        headers=CSRF_HEADERS,
    )

    assert response.status_code == 409
    assert snapshots.mutations == control.mutations == 0


@pytest.mark.integration
async def test_restore_creates_job_and_reports_status(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    snapshots = FakeSnapshots()
    control = FakeControl()
    _patch_services(monkeypatch, snapshots, control)
    await _login_admin(client)

    created = await client.post(
        "/api/v1/admin/data-restore/jobs",
        json={"snapshotId": SNAPSHOT_ID, "confirmation": "RESTORE LOCAL SNAPSHOT"},
        headers=CSRF_HEADERS,
    )
    assert created.status_code == 202, created.text
    job_id = created.json()["data"]["jobId"]
    assert created.json()["data"]["status"] == "queued"

    status_response = await client.get(f"/api/v1/admin/data-restore/jobs/{job_id}")
    assert status_response.status_code == 200, status_response.text
    status_data = status_response.json()["data"]
    assert status_data["jobId"] == job_id
    assert status_data["phase"] == "queued"
    assert status_data["percent"] == 0
    assert status_data["backupReference"] is None


@pytest.mark.integration
async def test_restore_rejects_bad_snapshot_before_backup() -> None:
    events: list[str] = []
    worker = RestoreWorker(
        control=SimpleNamespace(
            recover_interrupted=lambda: _async_value(False),
            claim_next=lambda: _async_value(
                SimpleNamespace(
                    id=JOB_ID,
                    snapshot_id=SNAPSHOT_ID,
                    snapshot_sha256=SNAPSHOT_HASH,
                )
            ),
            mark_failed=lambda *_args, **_kwargs: _async_value(None),
        ),
        snapshots=SimpleNamespace(
            inspect_snapshot=lambda *_args: _raise_bad_snapshot(events),
        ),
        target=SimpleNamespace(backup=lambda *_args: events.append("backup")),
        assets=SimpleNamespace(stage=lambda *_args: events.append("assets")),
        expected_revision="0032",
        enabled=True,
    )

    assert await worker.run_once() is True
    assert "backup" not in events
    assert "assets" not in events


async def _async_value(value: Any) -> Any:
    return value


def _raise_bad_snapshot(events: list[str]) -> Any:
    events.append("snapshot-validated")
    raise ValueError("invalid snapshot")


@pytest.mark.integration
async def test_worker_rolls_back_rows_and_paths_on_restore_error() -> None:
    events: list[str] = []
    target = SimpleNamespace(
        backup=lambda *_args: events.append("backup"),
        restore=lambda *_args: _raise_restore_error(events),
    )
    worker = RestoreWorker(
        control=_successful_control(events),
        snapshots=_valid_snapshot_source(events),
        target=target,
        assets=SimpleNamespace(stage=lambda *_args: events.append("assets-staged")),
        expected_revision="0032",
        enabled=True,
    )

    assert await worker.run_once() is True
    assert events.index("backup") < events.index("assets-staged") < events.index("restore-started")
    assert "restore-rolled-back" in events


@pytest.mark.integration
async def test_worker_preserves_old_assets_on_failure() -> None:
    events: list[str] = []
    assets = SimpleNamespace(
        stage=lambda *_args: events.append("assets-staged"),
        discard_staged=lambda *_args: events.append("staged-assets-discarded"),
        preserve_previous=lambda: events.append("old-assets-preserved"),
    )
    worker = RestoreWorker(
        control=_successful_control(events),
        snapshots=_valid_snapshot_source(events),
        target=SimpleNamespace(
            backup=lambda *_args: events.append("backup"),
            restore=lambda *_args: _raise_restore_error(events),
        ),
        assets=assets,
        expected_revision="0032",
        enabled=True,
    )

    assert await worker.run_once() is True
    assert "old-assets-preserved" in events
    assert "staged-assets-discarded" in events


@pytest.mark.integration
async def test_worker_records_cloud_backup_before_mutation() -> None:
    events: list[str] = []
    worker = RestoreWorker(
        control=_successful_control(events),
        snapshots=_valid_snapshot_source(events),
        target=SimpleNamespace(
            backup=lambda *_args: events.append("backup"),
            restore=lambda *_args: events.append("restore"),
        ),
        assets=SimpleNamespace(stage=lambda *_args: events.append("assets-staged")),
        expected_revision="0032",
        enabled=True,
    )

    assert await worker.run_once() is True
    assert events.index("backup") < events.index("assets-staged") < events.index("restore")


@pytest.mark.integration
async def test_worker_reports_each_phase() -> None:
    events: list[str] = []
    phases: list[str] = []
    worker = RestoreWorker(
        control=_successful_control(events, phases),
        snapshots=_valid_snapshot_source(events),
        target=SimpleNamespace(
            backup=lambda *_args: events.append("backup"),
            restore=lambda *_args: events.append("restore"),
        ),
        assets=SimpleNamespace(stage=lambda *_args: events.append("assets-staged")),
        expected_revision="0032",
        enabled=True,
    )

    assert await worker.run_once() is True
    assert phases == ["validating", "backup", "staging", "restoring", "verifying", "completed"]


@pytest.mark.integration
async def test_worker_keeps_lease_alive_during_sync_backup(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    events: list[str] = []
    control = _successful_control(events)

    async def heartbeat(_job_id: str) -> None:
        events.append("heartbeat")

    control.heartbeat = heartbeat
    monkeypatch.setattr(restore_worker, "_HEARTBEAT_INTERVAL_SECONDS", 0.01)

    def slow_backup(*_args: Any) -> None:
        time.sleep(0.06)
        events.append("backup")

    worker = RestoreWorker(
        control=control,
        snapshots=_valid_snapshot_source(events),
        target=SimpleNamespace(
            backup=slow_backup,
            restore=lambda *_args: events.append("restore"),
        ),
        assets=SimpleNamespace(stage=lambda *_args: events.append("assets-staged")),
        expected_revision="0032",
        enabled=True,
    )

    assert await worker.run_once() is True
    assert "heartbeat" in events


@pytest.mark.integration
async def test_worker_preserves_staged_assets_if_completion_record_fails() -> None:
    events: list[str] = []
    control = _successful_control(events)

    async def fail_completion(*_args: Any, **_kwargs: Any) -> None:
        raise RuntimeError("Injected control-plane failure.")

    async def mark_interrupted(*_args: Any) -> None:
        events.append("job-interrupted")

    control.complete = fail_completion
    control.mark_interrupted = mark_interrupted
    assets = SimpleNamespace(
        stage=lambda *_args: events.append("assets-staged"),
        discard_staged=lambda *_args: events.append("staged-assets-discarded"),
        preserve_previous=lambda: events.append("old-assets-preserved"),
    )
    worker = RestoreWorker(
        control=control,
        snapshots=_valid_snapshot_source(events),
        target=SimpleNamespace(
            backup=lambda *_args: events.append("backup"),
            restore=lambda *_args: events.append("restore"),
        ),
        assets=assets,
        expected_revision="0032",
        enabled=True,
    )

    assert await worker.run_once() is True
    assert "job-interrupted" in events
    assert "staged-assets-discarded" not in events
    assert "old-assets-preserved" in events


@pytest.mark.integration
async def test_worker_recovers_interrupted_job_without_blind_retry() -> None:
    events: list[str] = []
    control = SimpleNamespace(
        recover_interrupted=lambda: _async_value(True),
        claim_next=lambda: _async_value(None),
    )
    worker = RestoreWorker(
        control=control,
        snapshots=_valid_snapshot_source(events),
        target=SimpleNamespace(backup=lambda *_args: events.append("backup")),
        assets=SimpleNamespace(stage=lambda *_args: events.append("assets")),
        expected_revision="0032",
        enabled=True,
    )

    assert await worker.run_once() is False
    assert events == []


@pytest.mark.integration
async def test_worker_does_not_claim_queued_job_when_restore_disabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    claims: list[str] = []

    async def claim_next() -> Any:
        claims.append("claim")
        return None

    async def recover_interrupted() -> bool:
        claims.append("recover")
        return False

    monkeypatch.setattr(admin_restore.settings, "restore_enabled", False, raising=False)
    worker = RestoreWorker(
        control=SimpleNamespace(
            claim_next=claim_next,
            recover_interrupted=recover_interrupted,
        ),
        snapshots=SimpleNamespace(),
        target=SimpleNamespace(),
        assets=SimpleNamespace(),
        expected_revision="0032",
    )

    assert await worker.run_once() is False
    assert claims == []


@pytest.mark.integration
async def test_control_database_claims_only_one_durable_job() -> None:
    control_url = settings.restore_control_database_url
    parts = urlsplit(control_url)
    database_name = parts.path.lstrip("/")
    assert "test" in database_name.lower()
    admin_url = urlunsplit(
        (parts.scheme.replace("+asyncpg", ""), parts.netloc, "/postgres", "", "")
    )
    connection = await asyncpg.connect(admin_url)
    try:
        exists = await connection.fetchval(
            "SELECT 1 FROM pg_database WHERE datname = $1",
            database_name,
        )
        if exists is None:
            await connection.execute(f'CREATE DATABASE "{database_name}"')
    finally:
        await connection.close()

    repository = get_control_repository()
    await repository._ensure_schema()
    assert repository._session_factory is not None
    async with repository._session_factory() as session, session.begin():
        await session.execute(delete(RestoreJob))
        await session.execute(delete(RestoreControlLock))

    try:
        created = await repository.create_job(
            initiator_id="00000000-0000-4000-8000-000000000001",
            snapshot_id=SNAPSHOT_ID,
            snapshot_sha256=SNAPSHOT_HASH,
            confirmation="RESTORE LOCAL SNAPSHOT",
            confirmation_at=datetime.now(UTC),
            status="queued",
            phase="queued",
            percent=0,
        )
        claimed = await repository.claim_next(worker_id="restore-test-worker")
        second_claim = await repository.claim_next(worker_id="restore-test-worker-2")

        assert claimed is not None
        assert claimed.id == created.id
        assert claimed.status == "running"
        assert second_claim is None
        assert await repository.has_active_job() is True
        await repository.mark_failed(str(created.id), "test failure")
        persisted = await repository.get_job(str(created.id))
        assert persisted is not None
        assert persisted.status == "failed"
        assert persisted.error == "test failure"
    finally:
        async with repository._session_factory() as session, session.begin():
            await session.execute(delete(RestoreJob))
            await session.execute(delete(RestoreControlLock))
        await close_control_database()


def _successful_control(events: list[str], phases: list[str] | None = None) -> Any:
    async def update_phase(_job_id: str, phase: str, **_kwargs: Any) -> None:
        if phases is not None and (not phases or phases[-1] != phase):
            phases.append(phase)

    async def complete(_job_id: str, **_kwargs: Any) -> None:
        if phases is not None:
            phases.append("completed")

    return SimpleNamespace(
        recover_interrupted=lambda: _async_value(False),
        claim_next=lambda: _async_value(
            SimpleNamespace(id=JOB_ID, snapshot_id=SNAPSHOT_ID, snapshot_sha256=SNAPSHOT_HASH)
        ),
        update_phase=update_phase,
        complete=complete,
        mark_failed=lambda *_args, **_kwargs: _async_value(None),
        mark_interrupted=lambda *_args, **_kwargs: _async_value(None),
    )


def _valid_snapshot_source(events: list[str]) -> Any:
    summary = {
        "snapshotId": SNAPSHOT_ID,
        "sha256": SNAPSHOT_HASH,
        "createdAt": "2026-12-08T00:00:00+00:00",
        "appCommit": "a" * 40,
        "alembicRevision": "0032",
        "postgresVersion": "PostgreSQL 16.4",
        "extensions": [{"name": "vector", "version": "0.8.7", "schema": "public"}],
        "assetCount": len(_TEST_ASSETS),
        "assets": _TEST_ASSETS,
        "databaseMetadata": _TEST_METADATA,
    }

    def download(_snapshot_id: str, destination: Any) -> None:
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(_TEST_ARCHIVE)
        events.append("snapshot-downloaded")

    return SimpleNamespace(
        inspect_snapshot=lambda *_args: summary,
        download_snapshot=download,
    )


def _raise_restore_error(events: list[str]) -> None:
    events.append("restore-started")
    events.append("restore-rolled-back")
    raise RuntimeError("Injected restore failure.")
