import hashlib
import json
import tarfile
from pathlib import Path

import pytest

from app.services.snapshot_manifest import SnapshotValidationError, validate_snapshot


def _write_snapshot(
    bundle_path: Path,
    *,
    manifest_version: int = 1,
    revision: str = "revision-1",
    asset_bytes: bytes = b"database dump",
    include_asset: bool = True,
) -> None:
    bundle_path.mkdir()
    if not asset_bytes.startswith(b"PGDMP"):
        asset_bytes = b"PGDMP" + asset_bytes
    (bundle_path / "database.dump").write_bytes(asset_bytes)
    metadata_bytes = json.dumps(
        {
            "alembic_revision": revision,
            "postgres_major": 16,
            "postgres_version": "PostgreSQL 16.10",
            "extensions": [{"name": "vector", "version": "0.8.0", "schema": "public"}],
            "schemas": ["public"],
            "tables": [],
            "sequences": [],
            "foreign_keys": [],
            "storage_references": [],
        }
    ).encode()
    (bundle_path / "database_metadata.json").write_bytes(metadata_bytes)
    manifest = {
        "manifest_version": manifest_version,
        "snapshot_id": "f4e28961-7f28-48a5-bcdf-1e765d1888fa",
        "created_at": "2026-12-08T01:00:00+00:00",
        "app_commit": "a" * 40,
        "alembic_revision": revision,
        "postgres_major": 16,
        "postgres_version": "PostgreSQL 16.10",
        "extensions": [{"name": "vector", "version": "0.8.0", "schema": "public"}],
        "assets": [
            {
                "path": "database.dump",
                "size_bytes": len(asset_bytes),
                "sha256": hashlib.sha256(asset_bytes).hexdigest(),
            },
            {
                "path": "database_metadata.json",
                "size_bytes": len(metadata_bytes),
                "sha256": hashlib.sha256(metadata_bytes).hexdigest(),
            },
        ],
    }
    if not include_asset:
        (bundle_path / "database.dump").unlink()
    (bundle_path / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")


def test_rejects_tampered_snapshot_hash(tmp_path: Path) -> None:
    bundle = tmp_path / "tampered"
    _write_snapshot(bundle)
    (bundle / "database.dump").write_bytes(b"PGDMPmodified dump")

    with pytest.raises(SnapshotValidationError, match="hash"):
        validate_snapshot(bundle, expected_revision="revision-1")


def test_rejects_unsupported_manifest_version(tmp_path: Path) -> None:
    bundle = tmp_path / "unsupported"
    _write_snapshot(bundle, manifest_version=2)

    with pytest.raises(SnapshotValidationError, match="version"):
        validate_snapshot(bundle, expected_revision="revision-1")


def test_rejects_revision_mismatch(tmp_path: Path) -> None:
    bundle = tmp_path / "revision-mismatch"
    _write_snapshot(bundle, revision="revision-1")

    with pytest.raises(SnapshotValidationError, match="revision"):
        validate_snapshot(bundle, expected_revision="revision-2")


def test_rejects_missing_referenced_asset(tmp_path: Path) -> None:
    bundle = tmp_path / "missing-asset"
    _write_snapshot(bundle, include_asset=False)

    with pytest.raises(SnapshotValidationError, match="missing"):
        validate_snapshot(bundle, expected_revision="revision-1")


def test_rejects_unsafe_snapshot_asset_path(tmp_path: Path) -> None:
    bundle = tmp_path / "unsafe-path"
    _write_snapshot(bundle)
    manifest_path = bundle / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["assets"][0]["path"] = "../database.dump"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

    with pytest.raises(SnapshotValidationError, match="path"):
        validate_snapshot(bundle, expected_revision="revision-1")


def test_rejects_unreferenced_snapshot_file(tmp_path: Path) -> None:
    bundle = tmp_path / "unreferenced"
    _write_snapshot(bundle)
    (bundle / "unexpected.bin").write_bytes(b"unreferenced")

    with pytest.raises(SnapshotValidationError, match="unreferenced"):
        validate_snapshot(bundle, expected_revision="revision-1")


def test_rejects_mismatched_database_metadata(tmp_path: Path) -> None:
    bundle = tmp_path / "metadata-mismatch"
    _write_snapshot(bundle)
    metadata_path = bundle / "database_metadata.json"
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    metadata["postgres_major"] = 18
    metadata_bytes = json.dumps(metadata).encode()
    metadata_path.write_bytes(metadata_bytes)
    manifest_path = bundle / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    metadata_asset = next(
        asset for asset in manifest["assets"] if asset["path"] == "database_metadata.json"
    )
    metadata_asset["size_bytes"] = len(metadata_bytes)
    metadata_asset["sha256"] = hashlib.sha256(metadata_bytes).hexdigest()
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

    with pytest.raises(SnapshotValidationError, match="metadata"):
        validate_snapshot(bundle, expected_revision="revision-1")


def test_rejects_non_custom_database_dump(tmp_path: Path) -> None:
    bundle = tmp_path / "invalid-dump"
    _write_snapshot(bundle)
    dump_path = bundle / "database.dump"
    dump_bytes = b"XXXXX" + dump_path.read_bytes()[5:]
    dump_path.write_bytes(dump_bytes)
    manifest_path = bundle / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    dump_asset = next(asset for asset in manifest["assets"] if asset["path"] == "database.dump")
    dump_asset["size_bytes"] = len(dump_bytes)
    dump_asset["sha256"] = hashlib.sha256(dump_bytes).hexdigest()
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

    with pytest.raises(SnapshotValidationError, match="custom-format"):
        validate_snapshot(bundle, expected_revision="revision-1")


def test_validates_archived_snapshot_without_extracting_paths(tmp_path: Path) -> None:
    directory = tmp_path / "snapshot"
    _write_snapshot(directory)
    archive = tmp_path / "snapshot.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        for path in directory.iterdir():
            tar.add(path, arcname=path.name)

    manifest = validate_snapshot(archive, expected_revision="revision-1")

    assert manifest.alembic_revision == "revision-1"
