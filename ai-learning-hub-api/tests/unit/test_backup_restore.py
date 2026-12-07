"""Unit tests for backup and restore scripts (C5)."""

import tarfile
from pathlib import Path

import pytest

from scripts.backup import create_backup
from scripts.restore import restore_backup


def test_backup_and_restore_cycle(tmp_path: Path) -> None:
    backup_dest = tmp_path / "backups"
    backup_dest.mkdir()

    # Step 1: Create backup package
    archive_path = create_backup(backup_dest)
    assert archive_path.exists()
    assert archive_path.name.endswith(".tar.gz")

    # Step 2: Restore backup package to temporary storage
    restore_target = tmp_path / "restored_storage"
    success = restore_backup(archive_path, target_storage=restore_target)
    assert success is True
    assert restore_target.exists()


def test_restore_detects_tampered_manifest(tmp_path: Path) -> None:
    backup_dest = tmp_path / "backups"
    backup_dest.mkdir()

    archive_path = create_backup(backup_dest)

    # Tamper with archive: extract, corrupt database.sql.tar.gz, recompress
    extract_dir = tmp_path / "tamper_extract"
    with tarfile.open(archive_path, "r:gz") as tar:
        tar.extractall(extract_dir, filter="data" if hasattr(tarfile, "data_filter") else None)

    pkg_dir = next(iter(extract_dir.iterdir()))
    db_file = pkg_dir / "database.sql.tar.gz"
    # Overwrite file with corrupt data
    db_file.write_bytes(b"CORRUPTED_DATABASE_CONTENT")

    tampered_archive = tmp_path / "tampered.tar.gz"
    with tarfile.open(tampered_archive, "w:gz") as tar:
        tar.add(pkg_dir, arcname=pkg_dir.name)

    # Attempting to restore tampered archive MUST raise ValueError
    with pytest.raises(ValueError, match="Integrity check failed"):
        restore_backup(tampered_archive)
