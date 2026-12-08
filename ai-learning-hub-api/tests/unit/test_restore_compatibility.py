from __future__ import annotations

import pytest

from app.core.restore_control import validate_separate_control_database
from app.services.snapshot_manifest import (
    SnapshotCompatibilityError,
    SnapshotExtension,
    SnapshotManifest,
)
from app.worker.restore_worker import validate_restore_compatibility


def _manifest(
    *,
    revision: str = "0032",
    postgres_version: str = "PostgreSQL 16.4",
    extensions: tuple[SnapshotExtension, ...] = (SnapshotExtension("vector", "0.8.7", "public"),),
) -> SnapshotManifest:
    return SnapshotManifest(
        manifest_version=1,
        snapshot_id="11111111-1111-4111-8111-111111111111",
        created_at="2026-12-08T00:00:00+00:00",
        app_commit="a" * 40,
        alembic_revision=revision,
        postgres_major=16,
        postgres_version=postgres_version,
        extensions=extensions,
        assets=(),
    )


def test_restore_compatibility_rejects_lower_pgvector_or_wrong_revision() -> None:
    with pytest.raises(SnapshotCompatibilityError, match=r"PostgreSQL 18\.7"):
        validate_restore_compatibility(
            _manifest(),
            target_postgres_version="PostgreSQL 18.6",
            target_extensions=(SnapshotExtension("vector", "0.8.7", "public"),),
            expected_revision="0032",
        )

    with pytest.raises(SnapshotCompatibilityError, match="pgvector"):
        validate_restore_compatibility(
            _manifest(),
            target_postgres_version="PostgreSQL 18.7",
            target_extensions=(SnapshotExtension("vector", "0.8.6", "public"),),
            expected_revision="0032",
        )

    with pytest.raises(SnapshotCompatibilityError, match="Alembic revision"):
        validate_restore_compatibility(
            _manifest(revision="0031"),
            target_postgres_version="PostgreSQL 18.7",
            target_extensions=(SnapshotExtension("vector", "0.8.7", "public"),),
            expected_revision="0032",
        )


def test_restore_control_database_must_differ_from_target() -> None:
    with pytest.raises(ValueError, match="must be separate"):
        validate_separate_control_database(
            "postgresql://restore@db.example:5432/target",
            "postgresql://app@db.example:5432/target",
        )
    with pytest.raises(ValueError, match="must be separate"):
        validate_separate_control_database(
            "postgresql://restore@db.example/target",
            "postgresql://app@db.example:5432/target",
        )

    validate_separate_control_database(
        "postgresql://restore@db.example:5432/restore_control",
        "postgresql://app@db.example:5432/target",
    )
