from __future__ import annotations

import argparse
import asyncio
import contextlib
import hashlib
import inspect
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tarfile
import uuid
from collections.abc import Mapping, Sequence
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlsplit, urlunsplit

import asyncpg
import boto3

from app.core.config import Settings, settings
from app.core.restore_control import get_control_repository
from app.services.snapshot_manifest import (
    SnapshotCompatibilityError,
    SnapshotExtension,
    SnapshotManifest,
    SnapshotValidationError,
    validate_snapshot,
    validate_snapshot_compatibility,
)
from scripts.export_snapshot import (
    JSON_COLUMN_REFERENCE_REGISTRY,
    STORAGE_REFERENCE_FIELD_REGISTRY,
)

logger = logging.getLogger("alh.restore_worker")
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_HEARTBEAT_INTERVAL_SECONDS = 30
_NONTERMINAL_ERROR = (
    "Restore failed before a verified terminal result; review the retained backup "
    "and target before starting another job."
)


def validate_restore_compatibility(
    manifest: SnapshotManifest,
    *,
    target_postgres_version: str,
    target_extensions: Sequence[SnapshotExtension],
    expected_revision: str,
) -> None:
    target_version_match = re.search(
        r"\bPostgreSQL\s+(\d+)\.(\d+)\b",
        target_postgres_version,
    )
    if target_version_match is None or tuple(
        int(part) for part in target_version_match.groups()
    ) != (18, 7):
        raise SnapshotCompatibilityError("Restore target must use PostgreSQL 18.7.")
    if manifest.alembic_revision != expected_revision:
        raise SnapshotCompatibilityError(
            "Snapshot Alembic revision does not match the deployed application revision."
        )
    validate_snapshot_compatibility(
        manifest.postgres_version,
        manifest.extensions,
        target_postgres_version,
        target_extensions,
    )


async def _call(method: Any, *args: Any, **kwargs: Any) -> Any:
    if inspect.iscoroutinefunction(method):
        return await method(*args, **kwargs)
    result = await asyncio.to_thread(method, *args, **kwargs)
    if inspect.isawaitable(result):
        return await result
    return result


async def _heartbeat_loop(control: Any, job_id: str, stop: asyncio.Event) -> None:
    while True:
        try:
            await asyncio.wait_for(stop.wait(), timeout=_HEARTBEAT_INTERVAL_SECONDS)
            return
        except TimeoutError:
            try:
                await _call(control.heartbeat, job_id)
            except Exception:
                logger.warning("Restore control heartbeat update failed.")


def _safe_failure_message(error: BaseException) -> str:
    if isinstance(error, SnapshotCompatibilityError):
        return "Snapshot or target compatibility checks failed."
    if isinstance(error, SnapshotValidationError):
        return "Snapshot integrity or file-reference checks failed."
    if isinstance(error, FileNotFoundError):
        return "A database-referenced snapshot file is missing."
    return _NONTERMINAL_ERROR


class S3RestoreSnapshotStore:
    """Private snapshot-bucket reader and retained-backup writer."""

    def __init__(self, config: Settings = settings) -> None:
        bucket = config.snapshot_bucket.strip()
        if not bucket:
            raise RuntimeError("Private snapshot storage is not configured.")
        options: dict[str, Any] = {}
        if config.snapshot_region:
            options["region_name"] = config.snapshot_region
        if config.storage_s3_endpoint_url:
            options["endpoint_url"] = config.storage_s3_endpoint_url
        if config.storage_s3_access_key_id:
            options["aws_access_key_id"] = config.storage_s3_access_key_id
        if config.storage_s3_secret_access_key:
            options["aws_secret_access_key"] = config.storage_s3_secret_access_key
        self.client = boto3.client("s3", **options)
        self.bucket = bucket

    @staticmethod
    def _snapshot_key(snapshot_id: str) -> str:
        try:
            identifier = str(uuid.UUID(snapshot_id))
        except ValueError:
            raise ValueError("Snapshot identifier is invalid.") from None
        if identifier != snapshot_id:
            raise ValueError("Snapshot identifier is invalid.")
        return f"snapshots/{identifier}/snapshot.tar.gz"

    def list_verified_snapshots(self, expected_revision: str) -> list[dict[str, Any]]:
        paginator = self.client.get_paginator("list_objects_v2")
        identifiers: set[str] = set()
        try:
            for page in paginator.paginate(Bucket=self.bucket, Prefix="snapshots/"):
                for item in page.get("Contents", []):
                    key = item.get("Key")
                    if not isinstance(key, str) or not key.endswith("/snapshot.tar.gz"):
                        continue
                    parts = key.split("/")
                    if len(parts) == 3 and parts[0] == "snapshots":
                        identifiers.add(parts[1])
        except Exception:
            raise RuntimeError("Unable to list private snapshots.") from None
        snapshots: list[dict[str, Any]] = []
        for snapshot_id in sorted(identifiers):
            try:
                snapshots.append(self.inspect_snapshot(snapshot_id, expected_revision))
            except Exception:
                logger.warning("Skipping an unverified snapshot object.")
        return snapshots

    def inspect_snapshot(self, snapshot_id: str, expected_revision: str) -> dict[str, Any]:
        key = self._snapshot_key(snapshot_id)
        work_dir = Path(settings.restore_work_dir) / "snapshot-inspection"
        work_dir.mkdir(parents=True, exist_ok=True)
        archive_path = work_dir / f"{uuid.uuid4().hex}.tar.gz"
        try:
            response = self.client.head_object(Bucket=self.bucket, Key=key)
            expected_hash = str(response.get("Metadata", {}).get("sha256", ""))
            if not _SHA256_RE.fullmatch(expected_hash):
                raise SnapshotValidationError("Snapshot archive hash metadata is missing.")
            self.download_snapshot(snapshot_id, archive_path)
            if _sha256_file(archive_path) != expected_hash:
                raise SnapshotValidationError("Snapshot archive hash mismatch.")
            manifest = validate_snapshot(archive_path, expected_revision=expected_revision)
            database_metadata = _read_database_metadata(archive_path)
            return _snapshot_summary(manifest, expected_hash, database_metadata)
        except (SnapshotValidationError, SnapshotCompatibilityError):
            raise
        except Exception:
            raise SnapshotValidationError("Snapshot object is missing or unreadable.") from None
        finally:
            archive_path.unlink(missing_ok=True)

    def download_snapshot(self, snapshot_id: str, destination: Path) -> None:
        key = self._snapshot_key(snapshot_id)
        destination.parent.mkdir(parents=True, exist_ok=True)
        try:
            self.client.download_file(self.bucket, key, str(destination))
        except Exception:
            destination.unlink(missing_ok=True)
            raise SnapshotValidationError("Snapshot archive download failed.") from None

    def upload_backup(self, key: str, source: Path, sha256: str) -> None:
        if not _SHA256_RE.fullmatch(sha256):
            raise ValueError("Backup hash is invalid.")
        size = source.stat().st_size
        if size > 5_000_000_000_000:
            raise RuntimeError("Database backup exceeds the private bucket size limit.")
        try:
            if size <= 5_000_000_000:
                with source.open("rb") as body:
                    self.client.put_object(
                        Bucket=self.bucket,
                        Key=key,
                        Body=body,
                        ContentLength=size,
                        Metadata={"sha256": sha256},
                        IfNoneMatch="*",
                        ContentType="application/octet-stream",
                    )
            else:
                self._upload_backup_multipart(key, source, sha256, size)
        except Exception:
            raise RuntimeError("Unable to retain an immutable database backup.") from None

    def _upload_backup_multipart(self, key: str, source: Path, sha256: str, size: int) -> None:
        upload_id: str | None = None
        try:
            upload_id = self.client.create_multipart_upload(
                Bucket=self.bucket,
                Key=key,
                ContentType="application/octet-stream",
                Metadata={"sha256": sha256},
            )["UploadId"]
            parts: list[dict[str, str | int]] = []
            digest = hashlib.sha256()
            part_size = max(64 * 1024**2, (size + 9999) // 10000)
            with source.open("rb") as body:
                part_number = 1
                while chunk := body.read(part_size):
                    digest.update(chunk)
                    result = self.client.upload_part(
                        Bucket=self.bucket,
                        Key=key,
                        UploadId=upload_id,
                        PartNumber=part_number,
                        Body=chunk,
                    )
                    parts.append({"ETag": result["ETag"], "PartNumber": part_number})
                    part_number += 1
            if digest.hexdigest() != sha256:
                raise RuntimeError("Database backup changed during upload.")
            self.client.complete_multipart_upload(
                Bucket=self.bucket,
                Key=key,
                UploadId=upload_id,
                MultipartUpload={"Parts": parts},
                IfNoneMatch="*",
            )
        except Exception:
            if upload_id is not None:
                with contextlib.suppress(Exception):
                    self.client.abort_multipart_upload(
                        Bucket=self.bucket,
                        Key=key,
                        UploadId=upload_id,
                    )
            raise

    def verify_backup(self, key: str, destination: Path, expected_hash: str) -> None:
        try:
            self.client.download_file(self.bucket, key, str(destination))
        except Exception:
            raise RuntimeError("Retained database backup could not be verified.") from None
        if _sha256_file(destination) != expected_hash:
            raise RuntimeError("Retained database backup hash mismatch.")


class S3RestoreAssetStore:
    """Retain the active asset prefix and stage snapshot files under a job prefix."""

    def __init__(self, config: Settings = settings) -> None:
        from app.services.storage import S3StorageBackend, create_storage_backend  # noqa: PLC0415

        backend = create_storage_backend(config)
        if not isinstance(backend, S3StorageBackend):
            raise RuntimeError("Restore requires the configured private S3 storage backend.")
        self.client = backend.client
        self.bucket = backend.bucket
        self._job_prefix: dict[str, str] = {}

    def backup_current(self, job_id: str) -> str:
        prefix = f"restore-backups/{job_id}/assets/"
        paginator = self.client.get_paginator("list_objects_v2")
        try:
            for page in paginator.paginate(Bucket=self.bucket):
                for item in page.get("Contents", []):
                    key = item.get("Key")
                    if not isinstance(key, str):
                        continue
                    if key.startswith(("restore-backups/", "restore-staging/")):
                        continue
                    destination = prefix + key
                    self.client.copy_object(
                        Bucket=self.bucket,
                        Key=destination,
                        CopySource={"Bucket": self.bucket, "Key": key},
                        MetadataDirective="COPY",
                    )
                    copied = self.client.head_object(Bucket=self.bucket, Key=destination)
                    if copied.get("ContentLength") != item.get("Size"):
                        raise RuntimeError
        except Exception:
            raise RuntimeError("Current private assets could not be backed up.") from None
        return prefix

    def stage(
        self,
        job_id: str,
        archive_path: Path,
        snapshot: Mapping[str, Any],
    ) -> dict[str, str]:
        prefix = f"restore-staging/{job_id}/"
        mappings: dict[str, str] = {}
        local_stage = Path(settings.restore_work_dir) / job_id / "staging-assets"
        try:
            with tarfile.open(archive_path, "r:gz") as archive:
                for asset in snapshot.get("assets", []):
                    path = asset.get("path")
                    if not isinstance(path, str) or not path.startswith("storage/"):
                        continue
                    relative = path.removeprefix("storage/")
                    destination = f"{prefix}{relative}"
                    member = archive.extractfile(path)
                    if member is None:
                        raise FileNotFoundError(path)
                    local_path = local_stage.joinpath(*PurePosixPath(relative).parts)
                    local_path.parent.mkdir(parents=True, exist_ok=True)
                    digest = hashlib.sha256()
                    size = 0
                    with member, local_path.open("wb") as target:
                        while chunk := member.read(1024 * 1024):
                            target.write(chunk)
                            digest.update(chunk)
                            size += len(chunk)
                    if size != asset.get("size_bytes"):
                        raise SnapshotValidationError("Snapshot asset size mismatch.")
                    if digest.hexdigest() != asset.get("sha256"):
                        raise SnapshotValidationError("Snapshot asset hash mismatch.")
                    with local_path.open("rb") as source:
                        self.client.put_object(
                            Bucket=self.bucket,
                            Key=destination,
                            Body=source,
                            ContentLength=size,
                            Metadata={"sha256": asset["sha256"]},
                        )
                    stored = self.client.head_object(Bucket=self.bucket, Key=destination)
                    if stored.get("ContentLength") != size or stored.get("Metadata", {}).get(
                        "sha256"
                    ) != asset.get("sha256"):
                        raise SnapshotValidationError(
                            "Staged snapshot asset could not be verified."
                        )
                    local_path.unlink(missing_ok=True)
                    mappings[relative] = destination
        except (FileNotFoundError, SnapshotValidationError):
            raise
        except Exception:
            raise RuntimeError("Snapshot assets could not be staged.") from None
        self._job_prefix[job_id] = prefix
        references = snapshot.get("databaseMetadata", {}).get("storage_references", [])
        if not isinstance(references, list):
            raise SnapshotValidationError("Snapshot file-reference inventory is invalid.")
        missing = [path for path in references if path not in mappings]
        if missing:
            raise FileNotFoundError("A database-referenced snapshot file is missing.")
        return {reference: mappings[reference] for reference in references}

    def discard_staged(self, job_id: str) -> None:
        prefix = self._job_prefix.get(job_id, f"restore-staging/{job_id}/")
        paginator = self.client.get_paginator("list_objects_v2")
        try:
            for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
                objects = [{"Key": item["Key"]} for item in page.get("Contents", [])]
                if objects:
                    self.client.delete_objects(
                        Bucket=self.bucket,
                        Delete={"Objects": objects, "Quiet": True},
                    )
        except Exception:
            logger.warning("Staged restore assets remain for operator cleanup.")

    def preserve_previous(self) -> None:
        return


class PostgresRestoreTarget:
    """PostgreSQL compatibility, backup and one-transaction restore operations."""

    def __init__(self, config: Settings = settings) -> None:
        self.config = config
        if not config.restore_target_database_url:
            raise RuntimeError("Restore target database is not configured.")
        self.database_url = config.restore_target_database_url
        self._clean_url, self._password, self._ssl_password = _clean_database_url(self.database_url)
        self.work_root = Path(config.restore_work_dir)

    async def inspect(self, source_metadata: Mapping[str, Any]) -> dict[str, Any]:
        connection = await _connect_asyncpg(self.database_url)
        try:
            version_row = await connection.fetchrow(
                "SELECT version() AS version, current_setting('server_version_num') AS version_num"
            )
            extensions = await connection.fetch(
                "SELECT extname AS name, extversion AS version, nspname AS schema "
                "FROM pg_extension JOIN pg_namespace ON pg_namespace.oid = pg_extension.extnamespace "
                "ORDER BY extname"
            )
            revision = await connection.fetchval("SELECT version_num FROM alembic_version LIMIT 1")
            schemas = await connection.fetch(
                "SELECT schema_name FROM information_schema.schemata "
                "WHERE schema_name NOT IN ('information_schema', 'pg_catalog') "
                "AND schema_name NOT LIKE 'pg_%' ORDER BY schema_name"
            )
            tables = await connection.fetch(
                """
                SELECT n.nspname AS schema, c.relname AS name, c.relkind AS kind,
                       COALESCE((
                           SELECT array_agg(a.attname ORDER BY k.ordinality)
                           FROM pg_index i
                           CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ordinality)
                           JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
                           WHERE i.indrelid = c.oid AND i.indisprimary
                       ), ARRAY[]::text[]) AS primary_key
                FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
                  AND n.nspname NOT LIKE 'pg_%'
                ORDER BY n.nspname, c.relname
                """
            )
            sequences = await connection.fetch(
                "SELECT schemaname AS schema, sequencename AS name, start_value, increment_by, "
                "min_value, max_value, cache_size, cycle FROM pg_sequences "
                "WHERE schemaname NOT IN ('pg_catalog', 'information_schema') "
                "AND schemaname NOT LIKE 'pg_%' ORDER BY schemaname, sequencename"
            )
            foreign_keys = await connection.fetch(
                """
                SELECT src_ns.nspname AS schema, src.relname AS table, con.conname AS name,
                       ARRAY(SELECT a.attname FROM unnest(con.conkey) WITH ORDINALITY x(attnum, ord)
                             JOIN pg_attribute a ON a.attrelid = src.oid AND a.attnum = x.attnum
                             ORDER BY x.ord) AS columns,
                       ref_ns.nspname AS referenced_schema, ref.relname AS referenced_table,
                       ARRAY(SELECT a.attname FROM unnest(con.confkey) WITH ORDINALITY x(attnum, ord)
                             JOIN pg_attribute a ON a.attrelid = ref.oid AND a.attnum = x.attnum
                             ORDER BY x.ord) AS referenced_columns
                FROM pg_constraint con
                JOIN pg_class src ON src.oid = con.conrelid
                JOIN pg_namespace src_ns ON src_ns.oid = src.relnamespace
                JOIN pg_class ref ON ref.oid = con.confrelid
                JOIN pg_namespace ref_ns ON ref_ns.oid = ref.relnamespace
                WHERE con.contype = 'f' AND src_ns.nspname NOT IN ('pg_catalog', 'information_schema')
                  AND src_ns.nspname NOT LIKE 'pg_%'
                ORDER BY src_ns.nspname, src.relname, con.conname
                """
            )
            actual_metadata = {
                "schemas": [str(row["schema_name"]) for row in schemas],
                "tables": [
                    {
                        "schema": str(row["schema"]),
                        "name": str(row["name"]),
                        "kind": str(row["kind"]),
                        "primary_key": [str(value) for value in row["primary_key"]],
                    }
                    for row in tables
                ],
                "sequences": [
                    {
                        "schema": str(row["schema"]),
                        "name": str(row["name"]),
                        "start_value": int(row["start_value"]),
                        "increment_by": int(row["increment_by"]),
                        "min_value": int(row["min_value"]),
                        "max_value": int(row["max_value"]),
                        "cache_size": int(row["cache_size"]),
                        "cycle": bool(row["cycle"]),
                    }
                    for row in sequences
                ],
                "foreign_keys": [
                    {
                        "schema": str(row["schema"]),
                        "table": str(row["table"]),
                        "name": str(row["name"]),
                        "columns": [str(value) for value in row["columns"]],
                        "referenced_schema": str(row["referenced_schema"]),
                        "referenced_table": str(row["referenced_table"]),
                        "referenced_columns": [str(value) for value in row["referenced_columns"]],
                    }
                    for row in foreign_keys
                ],
            }
            for inventory in ("schemas", "tables", "sequences", "foreign_keys"):
                if actual_metadata[inventory] != source_metadata.get(inventory):
                    raise SnapshotCompatibilityError(
                        f"Target {inventory.replace('_', ' ')} do not match the snapshot."
                    )
            version = str(version_row["version"])
            extensions_typed = tuple(
                SnapshotExtension(
                    name=str(row["name"]),
                    version=str(row["version"]),
                    schema=str(row["schema"]),
                )
                for row in extensions
            )
            return {
                "postgres_version": version,
                "revision": str(revision or ""),
                "extensions": extensions_typed,
            }
        except SnapshotCompatibilityError:
            raise
        except Exception:
            raise SnapshotCompatibilityError(
                "Target PostgreSQL metadata could not be verified."
            ) from None
        finally:
            await connection.close()

    def backup(self, job_id: str, snapshots: S3RestoreSnapshotStore) -> str:
        dump_path = self._job_dir(job_id) / "cloud-backup.dump"
        self._run_pg_dump(dump_path)
        self._verify_dump(dump_path)
        digest = _sha256_file(dump_path)
        backup_key = f"restore-backups/{job_id}/database.dump"
        snapshots.upload_backup(backup_key, dump_path, digest)
        verification_path = self._job_dir(job_id) / "cloud-backup-verified.dump"
        snapshots.verify_backup(backup_key, verification_path, digest)
        self._verify_dump(verification_path)
        verification_path.unlink(missing_ok=True)
        return backup_key

    def restore(
        self,
        job_id: str,
        dump_path: Path,
        snapshot: Mapping[str, Any],
        asset_mapping: Mapping[str, str],
    ) -> None:
        job_dir = self._job_dir(job_id)
        sql_path = job_dir / "restore.sql"
        remapped_path = job_dir / "restore-with-paths.sql"
        pg_restore = shutil.which("pg_restore")
        psql = shutil.which("psql")
        if not pg_restore or not psql:
            raise RuntimeError("PostgreSQL 18 client utilities are unavailable.")
        environment = self._database_environment()
        generate_command = [
            pg_restore,
            "--clean",
            "--if-exists",
            "--exit-on-error",
            "--no-owner",
            "--no-acl",
            "--file",
            str(sql_path),
            str(dump_path),
        ]
        self._run_command(generate_command, environment)
        database_metadata = snapshot.get("databaseMetadata")
        if not isinstance(database_metadata, Mapping):
            raise SnapshotValidationError("Snapshot database metadata is unavailable.")
        with sql_path.open("rb") as source, remapped_path.open("wb") as destination:
            shutil.copyfileobj(source, destination, length=1024 * 1024)
            destination.write(b"\n")
            destination.write(
                _storage_remap_sql(
                    database_metadata.get("storage_references", []),
                    asset_mapping,
                    expected_revision=str(snapshot.get("alembicRevision", "")),
                ).encode("utf-8")
            )
        command = [
            psql,
            "--no-psqlrc",
            "--set",
            "ON_ERROR_STOP=1",
            "--single-transaction",
            "--dbname",
            self._clean_url,
            "--file",
            str(remapped_path),
        ]
        self._run_command(command, environment)

    def _job_dir(self, job_id: str) -> Path:
        try:
            identifier = str(uuid.UUID(job_id))
        except ValueError:
            raise ValueError("Restore job identifier is invalid.") from None
        destination = self.work_root / identifier
        destination.mkdir(parents=True, exist_ok=True)
        return destination

    def _database_environment(self) -> dict[str, str]:
        environment = os.environ.copy()
        if self._password:
            environment["PGPASSWORD"] = self._password
        if self._ssl_password:
            environment["PGSSLPASSWORD"] = self._ssl_password
        return environment

    def _run_pg_dump(self, destination: Path) -> None:
        pg_dump = shutil.which("pg_dump")
        if not pg_dump:
            raise RuntimeError("PostgreSQL 18 backup utility is unavailable.")
        self._run_command(
            [
                pg_dump,
                "--dbname",
                self._clean_url,
                "--format=custom",
                "--no-owner",
                "--no-acl",
                "--file",
                str(destination),
            ],
            self._database_environment(),
        )

    @staticmethod
    def _verify_dump(dump_path: Path) -> None:
        pg_restore = shutil.which("pg_restore")
        if not pg_restore or not dump_path.is_file():
            raise RuntimeError("Database backup archive is unavailable.")
        result = PostgresRestoreTarget._run_command(
            [pg_restore, "--list", str(dump_path)],
            os.environ.copy(),
        )
        if b"format: custom" not in result.stdout.lower():
            raise RuntimeError("Database backup archive could not be verified.")

    @staticmethod
    def _run_command(
        command: list[str], environment: dict[str, str]
    ) -> subprocess.CompletedProcess[bytes]:
        try:
            return subprocess.run(
                command,
                check=True,
                capture_output=True,
                env=environment,
                timeout=60 * 60,
            )
        except (OSError, subprocess.SubprocessError):
            raise RuntimeError("PostgreSQL client operation failed.") from None


class RestoreWorker:
    """Process at most one durable restore job per call."""

    def __init__(
        self,
        *,
        control: Any | None = None,
        snapshots: Any | None = None,
        target: Any | None = None,
        assets: Any | None = None,
        expected_revision: str | None = None,
        work_dir: Path | None = None,
        enabled: bool | None = None,
    ) -> None:
        self.control = control
        self.snapshots = snapshots
        self.target = target
        self.assets = assets
        self.expected_revision = expected_revision or settings.restore_expected_alembic_revision
        self.work_dir = Path(work_dir or settings.restore_work_dir)
        self.enabled = settings.restore_enabled if enabled is None else enabled

    async def run_once(self) -> bool:
        if not self.enabled:
            return False
        control = self.control or get_control_repository()
        snapshots = self.snapshots or S3RestoreSnapshotStore()
        target = self.target or PostgresRestoreTarget()
        assets = self.assets or S3RestoreAssetStore()
        recovered = await _call(control.recover_interrupted)
        if recovered:
            return False
        job = await _call(control.claim_next)
        if job is None:
            return False

        job_id = str(job.id)
        backup_reference: str | None = None
        staged = False
        database_committed = False
        heartbeat_stop = asyncio.Event()
        heartbeat_task = (
            asyncio.create_task(_heartbeat_loop(control, job_id, heartbeat_stop))
            if hasattr(control, "heartbeat")
            else None
        )
        try:
            if not self.expected_revision:
                raise SnapshotCompatibilityError("Expected Alembic revision is not configured.")
            await _call(control.update_phase, job_id, "validating")
            snapshot = await _call(
                snapshots.inspect_snapshot,
                str(job.snapshot_id),
                self.expected_revision,
            )
            self._verify_snapshot_job(job, snapshot)
            source_metadata = snapshot.get("databaseMetadata")
            if not isinstance(source_metadata, Mapping):
                raise SnapshotValidationError("Snapshot database metadata is unavailable.")
            manifest = _manifest_from_summary(snapshot)
            if hasattr(target, "inspect"):
                target_metadata = await _call(target.inspect, source_metadata)
                validate_restore_compatibility(
                    manifest,
                    target_postgres_version=str(target_metadata["postgres_version"]),
                    target_extensions=target_metadata["extensions"],
                    expected_revision=self.expected_revision,
                )
                if target_metadata["revision"] != self.expected_revision:
                    raise SnapshotCompatibilityError(
                        "Target Alembic revision does not match the deployed application revision."
                    )

            await _call(control.update_phase, job_id, "backup")
            backup_reference = await _call(target.backup, job_id, snapshots)
            if hasattr(assets, "backup_current"):
                await _call(assets.backup_current, job_id)
            await _call(
                control.update_phase,
                job_id,
                "backup",
                backup_reference=backup_reference,
            )

            await _call(control.update_phase, job_id, "staging")
            job_dir = self.work_dir / str(uuid.UUID(job_id))
            job_dir.mkdir(parents=True, exist_ok=True)
            archive_path = job_dir / "snapshot.tar.gz"
            await _call(
                snapshots.download_snapshot,
                str(job.snapshot_id),
                archive_path,
            )
            checked_manifest = validate_snapshot(
                archive_path,
                expected_revision=self.expected_revision,
            )
            if checked_manifest.snapshot_id != job.snapshot_id:
                raise SnapshotValidationError("Snapshot ID does not match the queued job.")
            if _sha256_file(archive_path) != job.snapshot_sha256:
                raise SnapshotValidationError(
                    "Snapshot archive hash does not match the queued job."
                )
            staged = True
            mapping = await _call(assets.stage, job_id, archive_path, snapshot)

            await _call(control.update_phase, job_id, "restoring")
            await _call(target.restore, job_id, archive_path, snapshot, mapping)
            database_committed = True
            await _call(control.update_phase, job_id, "verifying")
            await _call(
                control.complete,
                job_id,
                backup_reference=backup_reference,
                result={"snapshotId": snapshot["snapshotId"], "verified": True},
            )
            return True
        except Exception as error:
            if staged and not database_committed and hasattr(assets, "discard_staged"):
                await _call(assets.discard_staged, job_id)
            if hasattr(assets, "preserve_previous"):
                await _call(assets.preserve_previous)
            if database_committed and hasattr(control, "mark_interrupted"):
                await _call(
                    control.mark_interrupted,
                    job_id,
                    "Database restore committed, but its final status could not be recorded; "
                    "verify the target before starting another restore.",
                )
            else:
                await _call(
                    control.mark_failed,
                    job_id,
                    _safe_failure_message(error),
                    backup_reference=backup_reference,
                )
            return True
        finally:
            if heartbeat_task is not None:
                heartbeat_stop.set()
                await heartbeat_task
            if self.work_dir.exists():
                job_path = self.work_dir / job_id
                if job_path.exists():
                    shutil.rmtree(job_path, ignore_errors=True)

    @staticmethod
    def _verify_snapshot_job(job: Any, snapshot: Mapping[str, Any]) -> None:
        if snapshot.get("snapshotId") != str(job.snapshot_id):
            raise SnapshotValidationError("Snapshot ID does not match the queued job.")
        digest = snapshot.get("sha256")
        if (
            digest != job.snapshot_sha256
            or not isinstance(digest, str)
            or not _SHA256_RE.fullmatch(digest)
        ):
            raise SnapshotValidationError("Snapshot hash does not match the queued job.")


def _manifest_from_summary(snapshot: Mapping[str, Any]) -> SnapshotManifest:
    try:
        extensions = tuple(
            SnapshotExtension(
                name=str(extension["name"]),
                version=str(extension["version"]),
                schema=str(extension["schema"]),
            )
            for extension in snapshot["extensions"]
        )
        return SnapshotManifest(
            manifest_version=1,
            snapshot_id=str(snapshot["snapshotId"]),
            created_at=str(snapshot["createdAt"]),
            app_commit=str(snapshot["appCommit"]),
            alembic_revision=str(snapshot["alembicRevision"]),
            postgres_major=int(snapshot["postgresVersion"].split()[1].split(".")[0]),
            postgres_version=str(snapshot["postgresVersion"]),
            extensions=extensions,
            assets=(),
        )
    except (KeyError, TypeError, ValueError, IndexError):
        raise SnapshotValidationError("Snapshot compatibility metadata is invalid.") from None


def _read_database_metadata(bundle_path: Path) -> dict[str, Any]:
    try:
        with tarfile.open(bundle_path, "r:*") as archive:
            member = archive.extractfile("database_metadata.json")
            if member is None:
                raise SnapshotValidationError("Snapshot database metadata is missing.")
            with member:
                value = json.load(member)
        if not isinstance(value, dict):
            raise SnapshotValidationError("Snapshot database metadata is invalid.")
        return value
    except (OSError, tarfile.TarError, json.JSONDecodeError):
        raise SnapshotValidationError("Snapshot database metadata is unreadable.") from None


def _snapshot_summary(
    manifest: SnapshotManifest,
    archive_hash: str,
    database_metadata: Mapping[str, Any],
) -> dict[str, Any]:
    return {
        "snapshotId": manifest.snapshot_id,
        "sha256": archive_hash,
        "createdAt": manifest.created_at,
        "appCommit": manifest.app_commit,
        "alembicRevision": manifest.alembic_revision,
        "postgresVersion": manifest.postgres_version,
        "extensions": [extension.to_dict() for extension in manifest.extensions],
        "assetCount": len(manifest.assets),
        "assets": [asset.to_dict() for asset in manifest.assets],
        "databaseMetadata": dict(database_metadata),
    }


def _sha256_file(source: Path) -> str:
    digest = hashlib.sha256()
    with source.open("rb") as handle:
        while chunk := handle.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def _clean_database_url(raw_url: str) -> tuple[str, str | None, str | None]:
    try:
        parts = urlsplit(raw_url)
        if parts.scheme not in {"postgres", "postgresql", "postgresql+asyncpg"}:
            raise ValueError
        query = parse_qsl(parts.query, keep_blank_values=True)
        password = unquote(parts.password) if parts.password is not None else None
        if password is None:
            password = next(
                (value for key, value in query if key.lower() == "password"),
                None,
            )
        ssl_password = next(
            (value for key, value in query if key.lower() == "sslpassword"),
            None,
        )
        safe_query = [
            (key, value) for key, value in query if key.lower() not in {"password", "sslpassword"}
        ]
        username = quote(unquote(parts.username or ""), safe="")
        host = parts.hostname or ""
        if ":" in host and not host.startswith("["):
            host = f"[{host}]"
        netloc = f"{username}@{host}" if username else host
        if parts.port:
            netloc = f"{netloc}:{parts.port}"
        scheme = "postgresql" if parts.scheme == "postgresql+asyncpg" else parts.scheme
        clean = urlunsplit((scheme, netloc, parts.path, urlencode(safe_query), ""))
        return clean, password, ssl_password
    except (ValueError, TypeError):
        raise RuntimeError("Restore target database URL is invalid.") from None


async def _connect_asyncpg(raw_url: str) -> asyncpg.Connection:
    parts = urlsplit(raw_url)
    if parts.scheme not in {"postgres", "postgresql", "postgresql+asyncpg"}:
        raise RuntimeError("Restore target database URL is invalid.")
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    password = unquote(parts.password) if parts.password is not None else query.get("password")
    kwargs: dict[str, Any] = {
        "host": parts.hostname,
        "port": parts.port or 5432,
        "user": unquote(parts.username) if parts.username else None,
        "password": password,
        "database": parts.path.lstrip("/"),
    }
    if query.get("sslmode", "").lower() in {"require", "verify-ca", "verify-full"}:
        kwargs["ssl"] = "require"
    try:
        return await asyncpg.connect(**kwargs)
    except Exception:
        raise SnapshotCompatibilityError(
            "Target PostgreSQL metadata could not be verified."
        ) from None


def _sql_literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def _storage_remap_sql(
    references: object,
    asset_mapping: Mapping[str, str],
    *,
    expected_revision: str,
) -> str:
    if not isinstance(references, list) or not all(isinstance(item, str) for item in references):
        raise SnapshotValidationError("Snapshot file-reference inventory is invalid.")
    mapping = {path: asset_mapping[path] for path in references if path in asset_mapping}
    if len(mapping) != len(references):
        raise SnapshotValidationError("A database-referenced snapshot file is missing.")
    columns = [
        (table, column)
        for (table, column), classification in STORAGE_REFERENCE_FIELD_REGISTRY.items()
        if classification == "local_storage"
    ]
    sql: list[str] = []
    for table, column in columns:
        aliases: dict[str, str] = dict(mapping)
        if table == "essay_attachments" and column == "file_url":
            aliases.update(
                {
                    f"/uploads/essays/{PurePosixPath(old_path).name}": new_path
                    for old_path, new_path in mapping.items()
                }
            )
        if not aliases:
            continue
        pairs = []
        for old_path, new_path in aliases.items():
            pairs.append(f"WHEN {_sql_literal(old_path)} THEN {_sql_literal(new_path)}")
        if pairs:
            sql.append(
                f'UPDATE "{table}" SET "{column}" = CASE "{column}" '
                + " ".join(pairs)
                + f' ELSE "{column}" END WHERE "{column}" IN ('
                + ", ".join(_sql_literal(path) for path in aliases)
                + ");"
            )
            sql.append(
                "DO $$ BEGIN IF EXISTS (SELECT 1 FROM "
                f'"{table}" WHERE "{column}" IN ('
                + ", ".join(_sql_literal(path) for path in aliases)
                + ")) THEN RAISE EXCEPTION 'unmapped declared storage reference'; "
                "END IF; END $$;"
            )

    json_columns = [
        (table, column)
        for (table, column), classification in JSON_COLUMN_REFERENCE_REGISTRY.items()
        if classification == "scan_local_paths"
    ]
    if mapping and json_columns:
        json_mapping = json.dumps(mapping, ensure_ascii=False).replace("'", "''")
        sql.extend(
            [
                "CREATE FUNCTION pg_temp.rewrite_restore_jsonb(value jsonb, paths jsonb) "
                "RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE result jsonb; item record; "
                "raw text; BEGIN IF value IS NULL THEN RETURN NULL; END IF; "
                "CASE jsonb_typeof(value) "
                "WHEN 'string' THEN raw := value #>> '{}'; "
                "IF paths ? raw THEN RETURN to_jsonb(paths ->> raw); END IF; RETURN value; "
                "WHEN 'array' THEN SELECT COALESCE(jsonb_agg(pg_temp.rewrite_restore_jsonb(v, paths)), "
                "'[]'::jsonb) INTO result FROM jsonb_array_elements(value) AS v; RETURN result; "
                "WHEN 'object' THEN result := '{}'::jsonb; "
                "FOR item IN SELECT key, val FROM jsonb_each(value) AS e(key, val) LOOP "
                "result := result || jsonb_build_object(item.key, "
                "pg_temp.rewrite_restore_jsonb(item.val, paths)); END LOOP; RETURN result; "
                "ELSE RETURN value; END CASE; END; $$;",
                "CREATE FUNCTION pg_temp.contains_restore_reference(value jsonb, paths jsonb) "
                "RETURNS boolean LANGUAGE plpgsql AS $$ DECLARE raw text; BEGIN "
                "IF value IS NULL THEN RETURN false; END IF; "
                "CASE jsonb_typeof(value) WHEN 'string' THEN raw := value #>> '{}'; "
                "RETURN paths ? raw; "
                "WHEN 'array' THEN RETURN EXISTS (SELECT 1 FROM jsonb_array_elements(value) AS v "
                "WHERE pg_temp.contains_restore_reference(v, paths)); "
                "WHEN 'object' THEN RETURN EXISTS (SELECT 1 FROM jsonb_each(value) AS e(key, val) "
                "WHERE pg_temp.contains_restore_reference(e.val, paths)); "
                "ELSE RETURN false; END CASE; END; $$;",
            ]
        )
        for table, column in json_columns:
            sql.append(
                f'UPDATE "{table}" SET "{column}" = '
                f"pg_temp.rewrite_restore_jsonb(\"{column}\", '{json_mapping}'::jsonb) "
                f'WHERE "{column}" IS NOT NULL;'
            )
            sql.append(
                "DO $$ BEGIN IF EXISTS (SELECT 1 FROM "
                f'"{table}" WHERE pg_temp.contains_restore_reference("{column}", '
                f"'{json_mapping}'::jsonb)) THEN "
                "RAISE EXCEPTION 'unmapped declared JSON storage reference'; END IF; END $$;"
            )
    if expected_revision:
        sql.append(
            "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM alembic_version WHERE version_num = "
            f"{_sql_literal(expected_revision)}) THEN RAISE EXCEPTION 'restored revision mismatch'; "
            "END IF; END $$;"
        )
    return "\n".join(sql) + "\n"


async def run_worker_loop(*, poll_interval: float = 2.0, once: bool = False) -> None:
    worker = RestoreWorker()
    while True:
        try:
            handled = await worker.run_once()
            if not handled and not once:
                await asyncio.sleep(poll_interval)
        except Exception:
            logger.exception("Restore worker loop failed.")
            if once:
                raise
            await asyncio.sleep(poll_interval)
        if once:
            return


if __name__ == "__main__":
    arguments = argparse.ArgumentParser()
    arguments.add_argument("--once", action="store_true")
    parsed = arguments.parse_args(sys.argv[1:])
    asyncio.run(run_worker_loop(once=parsed.once))
