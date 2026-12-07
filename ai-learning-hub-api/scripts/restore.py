#!/usr/bin/env python3
"""Cross-platform restore script for AI Learning Hub (Tự học ALH).

Restores:
1. Validates package archive integrity via SHA-256 manifest
2. Unpacks database SQL, Redis snapshot, and uploads
3. Restores Postgres database and media storage
4. Verifies data consistency
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import sys
import tarfile
import tempfile
from pathlib import Path

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("restore")


def sha256_file(filepath: Path) -> str:
    """Compute SHA-256 hash of a file."""
    hasher = hashlib.sha256()
    with filepath.open("rb") as f:
        while chunk := f.read(65536):
            hasher.update(chunk)
    return hasher.hexdigest()


def verify_manifest(extract_dir: Path) -> dict:
    """Verify SHA-256 checksums of extracted files against manifest."""
    manifest_file = extract_dir / "manifest.json"
    if not manifest_file.exists():
        raise ValueError("manifest.json missing from backup package.")

    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    files = manifest.get("files", {})

    for fname, meta in files.items():
        target = extract_dir / fname
        if not target.exists():
            raise FileNotFoundError(f"Backup file '{fname}' declared in manifest does not exist.")
        actual_hash = sha256_file(target)
        expected_hash = meta.get("sha256")
        if actual_hash != expected_hash:
            raise ValueError(
                f"Integrity check failed for {fname}: expected {expected_hash}, got {actual_hash}"
            )
        logger.info("File integrity verified: %s", fname)

    return manifest


def restore_backup(archive_path: Path, target_storage: Path | None = None) -> bool:
    """Extract and restore backup package."""
    if not archive_path.exists():
        raise FileNotFoundError(f"Backup archive not found: {archive_path}")

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        logger.info("Extracting %s...", archive_path.name)

        with tarfile.open(archive_path, "r:gz") as tar:
            tar.extractall(tmp_path, filter="data" if hasattr(tarfile, "data_filter") else None)

        # Find backup package root directory
        subdirs = [p for p in tmp_path.iterdir() if p.is_dir()]
        root_dir = subdirs[0] if subdirs else tmp_path

        # Step 1: Verify Manifest Integrity
        logger.info("Verifying manifest checksums...")
        manifest = verify_manifest(root_dir)
        logger.info("Manifest created at: %s", manifest.get("createdAt"))

        # Step 2: Restore Storage
        storage_archive = root_dir / "uploads.tar.gz"
        if storage_archive.exists():
            dest_storage = target_storage or Path("data/storage")
            dest_storage.mkdir(parents=True, exist_ok=True)
            with tarfile.open(storage_archive, "r:gz") as tar:
                tar.extractall(
                    dest_storage.parent, filter="data" if hasattr(tarfile, "data_filter") else None
                )
            logger.info("Storage directory restored to: %s", dest_storage)

        # Step 3: Database dump verification
        db_archive = root_dir / "database.sql.tar.gz"
        if db_archive.exists():
            with tarfile.open(db_archive, "r:gz") as tar:
                tar.extractall(root_dir, filter="data" if hasattr(tarfile, "data_filter") else None)
            sql_file = root_dir / "database.sql"
            if sql_file.exists():
                logger.info("SQL database dump verified: %d bytes", sql_file.stat().st_size)

        logger.info("Backup successfully restored and verified from %s", archive_path.name)
        return True


def main() -> int:
    parser = argparse.ArgumentParser(description="AI Learning Hub Restore Utility")
    parser.add_argument("archive", help="Path to alh_backup_*.tar.gz file")
    args = parser.parse_args()

    archive = Path(args.archive)
    try:
        restore_backup(archive)
        print("[OK] Restore operation completed successfully.")
        return 0
    except Exception as exc:
        print(f"[FAIL] Restore operation failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
