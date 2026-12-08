import asyncio
import hashlib
import io
import json
import os
import shutil
import subprocess
import tarfile
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

import asyncpg  # type: ignore[import-untyped]
import boto3  # type: ignore[import-untyped]
import pytest

from app.services import snapshot_manifest
from scripts import export_snapshot as exporter


class RecordingObjectStore:
    def __init__(self) -> None:
        self.uploads: list[tuple[str, Path, str]] = []
        self.uploaded_bytes: list[bytes] = []

    def put_immutable(self, key: str, source: Path, sha256: str) -> None:
        self.uploads.append((key, source, sha256))
        self.uploaded_bytes.append(source.read_bytes())

    def get_to_file(self, key: str, destination: Path) -> None:
        raise NotImplementedError


class FakeMultipartS3Client:
    def __init__(self) -> None:
        self.parts: list[bytes] = []
        self.completed: dict[str, Any] | None = None

    def put_object(self, **_: Any) -> None:
        raise AssertionError("Large snapshots must not use a single PUT.")

    def create_multipart_upload(self, **_: Any) -> dict[str, str]:
        return {"UploadId": "upload-1"}

    def upload_part(self, *, PartNumber: int, Body: bytes, **_: Any) -> dict[str, str]:
        self.parts.append(Body)
        return {"ETag": f"part-{PartNumber}"}

    def complete_multipart_upload(self, **kwargs: Any) -> None:
        self.completed = kwargs

    def abort_multipart_upload(self, **_: Any) -> None:
        raise AssertionError("Successful multipart uploads must not be aborted.")


class ConditionalFakeS3Client(FakeMultipartS3Client):
    def __init__(self) -> None:
        super().__init__()
        self.objects: dict[str, bytes] = {}
        self.pending_key = ""

    def create_multipart_upload(self, **kwargs: Any) -> dict[str, str]:
        self.pending_key = str(kwargs["Key"])
        self.parts.clear()
        return {"UploadId": "upload-1"}

    def complete_multipart_upload(self, **kwargs: Any) -> None:
        key = str(kwargs["Key"])
        if_none_match = str(kwargs["IfNoneMatch"])
        self.completed = kwargs
        if if_none_match != "*" or key in self.objects:
            raise RuntimeError("Precondition failed.")
        self.objects[key] = b"".join(self.parts)

    def abort_multipart_upload(self, **_: Any) -> None:
        self.parts.clear()


def _metadata(**overrides: Any) -> dict[str, Any]:
    result: dict[str, Any] = {
        "alembic_revision": "revision-1",
        "postgres_major": 16,
        "postgres_version": "PostgreSQL 16.10",
        "extensions": [{"name": "vector", "version": "0.8.0", "schema": "public"}],
        "schemas": ["public"],
        "tables": [{"schema": "public", "name": "items", "kind": "r", "primary_key": ["id"]}],
        "sequences": [
            {
                "schema": "public",
                "name": "items_id_seq",
                "start_value": 1,
                "increment_by": 1,
                "min_value": 1,
                "max_value": 100,
                "cache_size": 1,
                "cycle": False,
            }
        ],
        "foreign_keys": [
            {
                "schema": "public",
                "table": "items",
                "name": "items_parent_id_fkey",
                "columns": ["parent_id"],
                "referenced_schema": "public",
                "referenced_table": "parents",
                "referenced_columns": ["id"],
            }
        ],
        "storage_references": [],
    }
    result.update(overrides)
    return result


def _install_export_mocks(
    monkeypatch: pytest.MonkeyPatch,
    *,
    metadata: dict[str, Any] | None = None,
    pg_dump_available: bool = True,
) -> list[list[str]]:
    commands: list[list[str]] = []

    async def collect_metadata(_database_url: str) -> dict[str, Any]:
        return metadata or _metadata()

    def which(command: str) -> str | None:
        if command == "pg_dump" and pg_dump_available:
            return "pg_dump"
        if command == "pg_restore":
            return "pg_restore"
        return None

    def run(
        command: list[str],
        *,
        check: bool,
        capture_output: bool,
        env: dict[str, str] | None = None,
        **_: Any,
    ) -> subprocess.CompletedProcess[bytes]:
        assert check is True
        assert capture_output is True
        assert env is not None
        commands.append(command)
        if command[0] == "pg_dump":
            Path(command[command.index("--file") + 1]).write_bytes(b"PGDMPcustom pg dump")
            return subprocess.CompletedProcess(command, 0, b"", b"")
        if command[0] == "pg_restore":
            return subprocess.CompletedProcess(command, 0, b"; Format: CUSTOM\n", b"")
        if command[0] == "git":
            return subprocess.CompletedProcess(command, 0, b"a" * 40, b"")
        raise AssertionError(f"Unexpected subprocess: {command[0]}")

    monkeypatch.setattr(exporter, "_collect_database_metadata", collect_metadata)
    monkeypatch.setattr(exporter, "_app_commit", lambda: "a" * 40)
    monkeypatch.setattr(shutil, "which", which)
    monkeypatch.setattr(subprocess, "run", run)
    return commands


def test_export_uses_full_database_dump_and_uploads_immutable_bundle(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = tmp_path / "storage"
    (storage / "documents").mkdir(parents=True)
    (storage / "documents" / "lesson.pdf").write_bytes(b"lesson")
    commands = _install_export_mocks(
        monkeypatch, metadata=_metadata(storage_references=["documents/lesson.pdf"])
    )
    store = RecordingObjectStore()
    output = tmp_path / "snapshots"

    manifest = exporter.export_snapshot(
        output,
        "postgresql://snapshot_test@localhost/snapshot_test",
        storage,
        store,
        expected_revision="revision-1",
    )

    dump_command = next(command for command in commands if command[0] == "pg_dump")
    assert dump_command[1:] == [
        "--dbname",
        "postgresql://snapshot_test@localhost/snapshot_test",
        "--format=custom",
        "--no-owner",
        "--no-acl",
        "--file",
        dump_command[-1],
    ]
    assert (dump_command.index("--file") + 1) == len(dump_command) - 1
    assert dump_command[-1].endswith("database.dump")
    assert any(command[:2] == ["pg_restore", "--list"] for command in commands)
    assert manifest.postgres_major == 16
    assert manifest.alembic_revision == "revision-1"
    package = output / manifest.snapshot_id
    assert [(asset.path, asset.size_bytes) for asset in manifest.assets] == [
        ("database.dump", len(b"PGDMPcustom pg dump")),
        ("database_metadata.json", len((package / "database_metadata.json").read_bytes())),
        ("storage/documents/lesson.pdf", 6),
    ]
    assert len(store.uploads) == 1
    key, archive, archive_hash = store.uploads[0]
    assert key == f"snapshots/{manifest.snapshot_id}/snapshot.tar.gz"
    uploaded_archive = store.uploaded_bytes[0]
    assert archive.exists() is False
    assert hashlib.sha256(uploaded_archive).hexdigest() == archive_hash
    with tarfile.open(fileobj=io.BytesIO(uploaded_archive), mode="r:gz") as tar:
        assert set(tar.getnames()) == {"manifest.json", *(asset.path for asset in manifest.assets)}
    assert "storage_references" in json.loads(
        (package / "database_metadata.json").read_text(encoding="utf-8")
    )


def test_export_fails_when_pg_dump_is_missing_without_upload(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _install_export_mocks(monkeypatch, pg_dump_available=False)
    store = RecordingObjectStore()

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="pg_dump"):
        exporter.export_snapshot(
            tmp_path / "snapshots",
            "postgresql://snapshot_test@localhost/snapshot_test",
            tmp_path / "storage",
            store,
            expected_revision="revision-1",
        )

    assert store.uploads == []


def test_export_rejects_missing_referenced_file_before_upload(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _install_export_mocks(
        monkeypatch, metadata=_metadata(storage_references=["documents/missing.pdf"])
    )
    store = RecordingObjectStore()
    (tmp_path / "storage").mkdir()

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="referenced"):
        exporter.export_snapshot(
            tmp_path / "snapshots",
            "postgresql://snapshot_test@localhost/snapshot_test",
            tmp_path / "storage",
            store,
            expected_revision="revision-1",
        )

    assert store.uploads == []


def test_export_rejects_source_major_outside_supported_range_before_upload(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _install_export_mocks(monkeypatch, metadata=_metadata(postgres_major=17))
    store = RecordingObjectStore()
    (tmp_path / "storage").mkdir()

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="PostgreSQL"):
        exporter.export_snapshot(
            tmp_path / "snapshots",
            "postgresql://snapshot_test@localhost/snapshot_test",
            tmp_path / "storage",
            store,
            expected_revision="revision-1",
        )

    assert store.uploads == []


def test_export_rejects_database_metadata_changes_before_upload(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = tmp_path / "storage"
    storage.mkdir()
    initial = _metadata()
    changed = _metadata(alembic_revision="revision-2")
    collected = iter((initial, changed))
    _install_export_mocks(monkeypatch)

    async def collect_metadata(_database_url: str) -> dict[str, Any]:
        return next(collected)

    monkeypatch.setattr(
        exporter,
        "_collect_database_metadata",
        collect_metadata,
    )
    store = RecordingObjectStore()

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="changed"):
        exporter.export_snapshot(
            tmp_path / "snapshots",
            "postgresql://snapshot_test@localhost/snapshot_test",
            storage,
            store,
            expected_revision="revision-1",
        )

    assert store.uploads == []


def test_database_password_is_not_in_pg_dump_connection_url() -> None:
    safe_url, password, ssl_password = exporter._parse_storage_url(
        "postgresql://snapshot_user:s3cr3t@localhost/snapshot_test"
        "?sslmode=require&sslpassword=private-key-password"
    )

    assert password == "s3cr3t"
    assert ssl_password == "private-key-password"
    assert "s3cr3t" not in safe_url
    assert "private-key-password" not in safe_url
    assert "password" not in safe_url


def test_export_rejects_deployed_revision_mismatch_before_dump_and_upload(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = tmp_path / "storage"
    storage.mkdir()
    commands = _install_export_mocks(monkeypatch)
    store = RecordingObjectStore()

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="revision"):
        exporter.export_snapshot(
            tmp_path / "snapshots",
            "postgresql://snapshot_test@localhost/snapshot_test",
            storage,
            store,
            expected_revision="deployed-revision",
        )

    assert not any(command[0] == "pg_dump" for command in commands)
    assert store.uploads == []


def test_export_requires_an_explicit_deployed_revision_before_database_access(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = tmp_path / "storage"
    storage.mkdir()
    commands = _install_export_mocks(monkeypatch)
    store = RecordingObjectStore()

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="expected Alembic"):
        exporter.export_snapshot(
            tmp_path / "snapshots",
            "postgresql://snapshot_test@localhost/snapshot_test",
            storage,
            store,
        )

    assert commands == []
    assert store.uploads == []


def test_cli_requires_explicit_deployed_revision(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SNAPSHOT_EXPECTED_ALEMBIC_REVISION", raising=False)

    with pytest.raises(SystemExit) as error:
        exporter.main(
            [
                "--database-url",
                "postgresql://snapshot_test@localhost/snapshot_test",
                "--bucket",
                "private-snapshots",
            ]
        )

    assert error.value.code == 2


def test_large_object_store_upload_uses_immutable_multipart(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(exporter, "_S3_SINGLE_PUT_LIMIT", 4, raising=False)
    monkeypatch.setattr(exporter, "_S3_MULTIPART_LIMIT", 100, raising=False)
    monkeypatch.setattr(exporter, "_S3_PART_SIZE", 3, raising=False)
    store = object.__new__(exporter.S3SnapshotObjectStore)
    client = FakeMultipartS3Client()
    store._client = client
    store._bucket = "private-snapshots"
    source = tmp_path / "large-snapshot.tar.gz"
    source.write_bytes(b"snapshot")
    digest = hashlib.sha256(source.read_bytes()).hexdigest()

    store.put_immutable("snapshots/id/snapshot.tar.gz", source, digest)

    assert client.parts == [b"sna", b"psh", b"ot"]
    assert client.completed is not None
    assert client.completed["IfNoneMatch"] == "*"
    assert client.completed["MultipartUpload"]["Parts"] == [
        {"ETag": "part-1", "PartNumber": 1},
        {"ETag": "part-2", "PartNumber": 2},
        {"ETag": "part-3", "PartNumber": 3},
    ]


def test_immutable_snapshot_key_collision_cannot_replace_existing_contents(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(exporter, "_S3_SINGLE_PUT_LIMIT", 4, raising=False)
    monkeypatch.setattr(exporter, "_S3_MULTIPART_LIMIT", 100, raising=False)
    monkeypatch.setattr(exporter, "_S3_PART_SIZE", 3, raising=False)
    store = object.__new__(exporter.S3SnapshotObjectStore)
    client = ConditionalFakeS3Client()
    store._client = client
    store._bucket = "private-snapshots"
    first = tmp_path / "first.tar.gz"
    second = tmp_path / "second.tar.gz"
    first.write_bytes(b"first123")
    second.write_bytes(b"second!!")

    store.put_immutable(
        "snapshots/immutable-key/snapshot.tar.gz",
        first,
        hashlib.sha256(first.read_bytes()).hexdigest(),
    )
    with pytest.raises(snapshot_manifest.SnapshotExportError, match="upload"):
        store.put_immutable(
            "snapshots/immutable-key/snapshot.tar.gz",
            second,
            hashlib.sha256(second.read_bytes()).hexdigest(),
        )

    assert client.objects["snapshots/immutable-key/snapshot.tar.gz"] == b"first123"


def test_botocore_supports_create_only_put_and_multipart_completion() -> None:
    client = boto3.client(
        "s3",
        region_name="us-east-1",
        aws_access_key_id="unit-test",
        aws_secret_access_key="unit-test",
    )
    service_model = client.meta.service_model

    assert "IfNoneMatch" in service_model.operation_model("PutObject").input_shape.members
    assert (
        "IfNoneMatch"
        in service_model.operation_model("CompleteMultipartUpload").input_shape.members
    )


def test_storage_reference_registry_covers_current_application_fields() -> None:
    expected_fields = {
        ("documents", "storage_path"),
        ("document_versions", "storage_path"),
        ("essay_attachments", "storage_path"),
        ("documents", "file_url"),
        ("essay_attachments", "file_url"),
        ("contributions", "file_url"),
        ("users", "avatar_url"),
        ("study_groups", "avatar_url"),
    }

    assert expected_fields <= set(exporter.STORAGE_REFERENCE_FIELD_REGISTRY)
    assert "storage_path" in exporter._TEXT_COLUMN_MODEL_INVENTORY["essay_attachments"].split()


def test_local_legacy_urls_are_mapped_but_external_avatar_urls_are_not_fetched() -> None:
    assert (
        exporter._resolve_legacy_file_reference(
            "essay_attachments", "file_url", "/uploads/essays/essay.pdf"
        )
        == "essays/essay.pdf"
    )
    assert (
        exporter._resolve_legacy_file_reference(
            "essay_attachments",
            "file_url",
            "/api/v1/essays/attachments/attachment-id/file",
        )
        is None
    )
    assert (
        exporter._resolve_legacy_file_reference(
            "contributions", "file_url", "/storage/contributions/sample.pdf"
        )
        is None
    )
    assert (
        exporter._resolve_legacy_file_reference(
            "contributions", "file_url", "https://cdn.example.test/user-file.pdf"
        )
        is None
    )
    assert (
        exporter._resolve_legacy_file_reference(
            "documents", "file_url", "/api/v1/documents/42/file"
        )
        is None
    )
    assert (
        exporter._resolve_legacy_file_reference(
            "users", "avatar_url", "https://avatars.example.test/profile.png"
        )
        is None
    )


def test_json_storage_reference_scanner_finds_local_paths_only() -> None:
    references = exporter._extract_json_storage_references(
        {
            "attachment": {"storage_path": "essays/submission.pdf"},
            "avatar_url": "https://avatars.example.test/profile.png",
            "nested": [{"file_url": "/uploads/essays/report.pdf"}],
        },
        table_name="essay_attachments",
    )

    assert references == {"essays/report.pdf", "essays/submission.pdf"}


@pytest.mark.parametrize(
    ("target_postgres", "target_vector"),
    [
        ("PostgreSQL 15.18", "0.8.7"),
        ("PostgreSQL 16.8", "0.8.7"),
        ("PostgreSQL 16.9", "0.8.2"),
        ("PostgreSQL 18.7", "0.9.0"),
        ("PostgreSQL 18.7", None),
    ],
)
def test_rejects_lower_or_mismatching_restore_versions(
    target_postgres: str,
    target_vector: str | None,
) -> None:
    checker = snapshot_manifest.validate_snapshot_compatibility
    compatibility_error = snapshot_manifest.SnapshotCompatibilityError
    source_extensions = (snapshot_manifest.SnapshotExtension("vector", "0.8.3", "public"),)
    target_extensions = (
        ()
        if target_vector is None
        else (snapshot_manifest.SnapshotExtension("vector", target_vector, "public"),)
    )

    with pytest.raises(compatibility_error):
        checker("PostgreSQL 16.9", source_extensions, target_postgres, target_extensions)


def test_pg18_7_and_pgvector_0_8_7_are_compatible_with_pg16_source() -> None:
    checker = snapshot_manifest.validate_snapshot_compatibility

    checker(
        "PostgreSQL 16.9",
        (snapshot_manifest.SnapshotExtension("vector", "0.8.3", "public"),),
        "PostgreSQL 18.7 (Debian)",
        (snapshot_manifest.SnapshotExtension("vector", "0.8.7", "public"),),
    )


def test_reference_registry_distinguishes_local_bytes_from_urls_and_routes() -> None:
    assert (
        exporter.STORAGE_REFERENCE_FIELD_REGISTRY[("essay_attachments", "file_url")]
        == "local_storage"
    )
    assert (
        exporter.STORAGE_REFERENCE_FIELD_REGISTRY[("essay_attachments", "storage_path")]
        == "local_storage"
    )
    assert exporter.STORAGE_REFERENCE_FIELD_REGISTRY[("documents", "file_url")] == "local_route"
    assert (
        exporter.STORAGE_REFERENCE_FIELD_REGISTRY[("contributions", "file_url")]
        == "external_reference"
    )
    assert (
        exporter.STORAGE_REFERENCE_FIELD_REGISTRY[("users", "avatar_url")] == "external_reference"
    )
    assert (
        exporter.STORAGE_REFERENCE_FIELD_REGISTRY[("study_groups", "avatar_url")]
        == "external_reference"
    )


def test_snapshot_preflight_rejects_missing_legacy_essay_attachment() -> None:
    class LegacyEssayReferenceConnection:
        async def fetch(self, query: str, *_args: Any) -> list[dict[str, Any]]:
            if "data_type IN ('text', 'character varying', 'character')" in query:
                return [
                    {
                        "table_schema": "public",
                        "table_name": "essay_attachments",
                        "column_name": "file_url",
                        "data_type": "character varying",
                    }
                ]
            if "(data_type = 'json' OR udt_name = 'jsonb')" in query:
                return []
            if 'SELECT "file_url" AS path' in query:
                return [{"path": "/uploads/essays/legacy-submission.pdf"}]
            raise AssertionError(f"Unexpected metadata query: {query}")

    references = asyncio.run(
        exporter._collect_storage_references(LegacyEssayReferenceConnection())
    )
    assert references == ["essays/legacy-submission.pdf"]

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="missing"):
        exporter._check_storage_references(
            {"storage_references": references},
            storage_files=[],
        )


@pytest.mark.integration
def test_pg16_snapshot_round_trip_preserves_ids_sequences_and_foreign_keys(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    source_url = os.environ.get("SNAPSHOT_ROUND_TRIP_SOURCE_DATABASE_URL")
    target_url = os.environ.get("SNAPSHOT_ROUND_TRIP_TARGET_DATABASE_URL")
    if not source_url or not target_url or os.environ.get("SNAPSHOT_ROUND_TRIP_DISPOSABLE") != "1":
        pytest.skip("Disposable PostgreSQL round-trip databases were not explicitly configured.")
    monkeypatch.setattr(exporter, "_app_commit", lambda: "a" * 40)

    source_name = unquote(urlsplit(source_url).path.rsplit("/", 1)[-1]).lower()
    target_name = unquote(urlsplit(target_url).path.rsplit("/", 1)[-1]).lower()
    assert "test" in source_name and "test" in target_name
    assert source_name != target_name

    async def inventory(database_url: str) -> dict[str, Any]:
        connection = await asyncpg.connect(database_url)
        try:
            major = (
                int(await connection.fetchval("SELECT current_setting('server_version_num')"))
                // 10000
            )
            tables = await connection.fetch(
                """
                SELECT n.nspname AS schema, c.relname AS name,
                       COALESCE((
                           SELECT array_agg(a.attname ORDER BY k.ordinality)
                           FROM unnest(pk.conkey) WITH ORDINALITY AS k(attnum, ordinality)
                           JOIN pg_attribute AS a ON a.attrelid = c.oid AND a.attnum = k.attnum
                       ), ARRAY[]::name[]) AS primary_key
                FROM pg_class AS c
                JOIN pg_namespace AS n ON n.oid = c.relnamespace
                LEFT JOIN pg_constraint AS pk ON pk.conrelid = c.oid AND pk.contype = 'p'
                WHERE c.relkind IN ('r', 'p')
                  AND n.nspname NOT IN ('pg_catalog', 'information_schema')
                  AND n.nspname NOT LIKE 'pg_toast%'
                  AND n.nspname NOT LIKE 'pg_temp_%'
                ORDER BY n.nspname, c.relname
                """
            )
            table_data: dict[str, dict[str, Any]] = {}
            for table in tables:
                schema = str(table["schema"])
                name = str(table["name"])
                q_schema = schema.replace('"', '""')
                q_name = name.replace('"', '""')
                count = await connection.fetchval(f'SELECT count(*) FROM "{q_schema}"."{q_name}"')
                primary_key = [str(column) for column in table["primary_key"]]
                selected_ids: list[tuple[Any, ...]] = []
                if primary_key:
                    columns = ", ".join(
                        f'"{column.replace(chr(34), chr(34) * 2)}"' for column in primary_key
                    )
                    rows = await connection.fetch(
                        f'SELECT {columns} FROM "{q_schema}"."{q_name}" ORDER BY {columns} LIMIT 10'
                    )
                    selected_ids = [tuple(row[column] for column in primary_key) for row in rows]
                table_data[f"{schema}.{name}"] = {
                    "count": count,
                    "primary_key": primary_key,
                    "ids": selected_ids,
                }

            foreign_keys = await connection.fetch(
                """
                SELECT source_ns.nspname AS schema, source.relname AS table, con.conname AS name,
                       ARRAY(
                           SELECT attr.attname
                           FROM unnest(con.conkey) WITH ORDINALITY AS key(attnum, ordinality)
                           JOIN pg_attribute AS attr ON attr.attrelid = source.oid AND attr.attnum = key.attnum
                           ORDER BY key.ordinality
                       ) AS columns,
                       target_ns.nspname AS referenced_schema, target.relname AS referenced_table,
                       ARRAY(
                           SELECT attr.attname
                           FROM unnest(con.confkey) WITH ORDINALITY AS key(attnum, ordinality)
                           JOIN pg_attribute AS attr ON attr.attrelid = target.oid AND attr.attnum = key.attnum
                           ORDER BY key.ordinality
                       ) AS referenced_columns
                FROM pg_constraint AS con
                JOIN pg_class AS source ON source.oid = con.conrelid
                JOIN pg_namespace AS source_ns ON source_ns.oid = source.relnamespace
                JOIN pg_class AS target ON target.oid = con.confrelid
                JOIN pg_namespace AS target_ns ON target_ns.oid = target.relnamespace
                WHERE con.contype = 'f' AND source_ns.nspname NOT IN ('pg_catalog', 'information_schema')
                ORDER BY source_ns.nspname, source.relname, con.conname
                """
            )
            sequences = await connection.fetch(
                """
                SELECT n.nspname AS schema, c.relname AS name
                FROM pg_class AS c JOIN pg_namespace AS n ON n.oid = c.relnamespace
                WHERE c.relkind = 'S' AND n.nspname NOT IN ('pg_catalog', 'information_schema')
                ORDER BY n.nspname, c.relname
                """
            )
            sequence_data: dict[str, tuple[Any, Any]] = {}
            for sequence in sequences:
                schema = str(sequence["schema"]).replace('"', '""')
                name = str(sequence["name"]).replace('"', '""')
                row = await connection.fetchrow(
                    f'SELECT last_value, is_called FROM "{schema}"."{name}"'
                )
                sequence_data[f"{sequence['schema']}.{sequence['name']}"] = (
                    row["last_value"],
                    row["is_called"],
                )
            revision = await connection.fetchval("SELECT version_num FROM alembic_version")
            return {
                "major": major,
                "tables": table_data,
                "foreign_keys": [tuple(row.values()) for row in foreign_keys],
                "sequences": sequence_data,
                "alembic_revision": revision,
            }
        finally:
            await connection.close()

    source_state = asyncio.run(inventory(source_url))
    assert source_state["major"] == 16
    storage_dir = tmp_path / "storage"
    storage_dir.mkdir()
    store = RecordingObjectStore()
    manifest = exporter.export_snapshot(
        tmp_path / "snapshots",
        source_url,
        storage_dir,
        store,
        expected_revision=str(source_state["alembic_revision"]),
    )

    async def postgres_major(database_url: str) -> int:
        connection = await asyncpg.connect(database_url)
        try:
            return (
                int(await connection.fetchval("SELECT current_setting('server_version_num')"))
                // 10000
            )
        finally:
            await connection.close()

    assert asyncio.run(postgres_major(target_url)) == 16
    target_pg_url, target_password, target_ssl_password = exporter._parse_storage_url(target_url)
    restore_environment = os.environ.copy()
    if target_password is not None:
        restore_environment["PGPASSWORD"] = target_password
    if target_ssl_password is not None:
        restore_environment["PGSSLPASSWORD"] = target_ssl_password
    try:
        subprocess.run(
            [
                shutil.which("pg_restore") or "pg_restore",
                "--clean",
                "--if-exists",
                "--no-owner",
                "--no-acl",
                "--dbname",
                target_pg_url,
                str(tmp_path / "snapshots" / manifest.snapshot_id / "database.dump"),
            ],
            check=True,
            capture_output=True,
            env=restore_environment,
        )
    except (OSError, subprocess.CalledProcessError):
        pytest.fail("pg_restore failed against the explicitly configured disposable test database.")
    restored_state = asyncio.run(inventory(target_url))

    assert restored_state == source_state
