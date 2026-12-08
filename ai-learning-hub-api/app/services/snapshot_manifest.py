"""Typed format and validation for immutable local database snapshots."""

from __future__ import annotations

import hashlib
import json
import re
import tarfile
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path, PurePosixPath
from typing import IO, Protocol

SNAPSHOT_MANIFEST_VERSION = 1
SUPPORTED_POSTGRES_MAJORS = frozenset({16})
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_COMMIT_RE = re.compile(r"^(?:[0-9a-f]{40}|[0-9a-f]{64})$")
_POSTGRES_VERSION_RE = re.compile(r"^PostgreSQL\s+(\d+)(?:\.(\d+))?")
_PGVECTOR_VERSION_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")


class SnapshotValidationError(ValueError):
    """Raised when a snapshot is incomplete, incompatible, or tampered with."""


class SnapshotExportError(RuntimeError):
    """Raised when a complete validated snapshot cannot be created."""


class SnapshotCompatibilityError(SnapshotValidationError):
    """Raised when the target cannot safely restore a source snapshot."""


class SnapshotObjectStore(Protocol):
    """Private immutable object storage, separate from user-upload storage."""

    def put_immutable(self, key: str, source: Path, sha256: str) -> None:
        """Create an object exactly once; implementations must not return public URLs."""

    def get_to_file(self, key: str, destination: Path) -> None:
        """Download a private object into a local file."""


@dataclass(frozen=True, slots=True)
class SnapshotExtension:
    name: str
    version: str
    schema: str

    def to_dict(self) -> dict[str, str]:
        return {"name": self.name, "version": self.version, "schema": self.schema}


def _postgres_version_tuple(version: str) -> tuple[int, int]:
    match = _POSTGRES_VERSION_RE.match(version)
    if not match:
        raise SnapshotCompatibilityError("PostgreSQL version metadata is invalid.")
    return int(match.group(1)), int(match.group(2) or 0)


def validate_snapshot_compatibility(
    source_postgres_version: str,
    source_extensions: Sequence[SnapshotExtension],
    target_postgres_version: str,
    target_extensions: Sequence[SnapshotExtension],
) -> None:
    """Reject restore targets older than source or with incompatible pgvector."""
    source_version = _postgres_version_tuple(source_postgres_version)
    target_version = _postgres_version_tuple(target_postgres_version)
    if source_version[0] != 16:
        raise SnapshotCompatibilityError("Only PostgreSQL 16 snapshots are supported.")
    if target_version < source_version:
        raise SnapshotCompatibilityError("Target PostgreSQL version is older than the snapshot.")

    source_vector = next(
        (extension.version for extension in source_extensions if extension.name == "vector"),
        None,
    )
    if source_vector is None:
        return
    target_vector = next(
        (extension.version for extension in target_extensions if extension.name == "vector"),
        None,
    )
    source_match = _PGVECTOR_VERSION_RE.fullmatch(source_vector)
    target_match = _PGVECTOR_VERSION_RE.fullmatch(target_vector or "")
    if source_match is None:
        raise SnapshotCompatibilityError("Source pgvector version metadata is invalid.")
    if target_match is None:
        raise SnapshotCompatibilityError("Target does not provide a compatible pgvector version.")
    source_parts = tuple(map(int, source_match.groups()))
    target_parts = tuple(map(int, target_match.groups()))
    if target_parts[:2] != source_parts[:2] or target_parts[2] < source_parts[2]:
        raise SnapshotCompatibilityError(
            "Target pgvector version is incompatible with the snapshot."
        )


@dataclass(frozen=True, slots=True)
class SnapshotAsset:
    path: str
    size_bytes: int
    sha256: str

    def to_dict(self) -> dict[str, str | int]:
        return {"path": self.path, "size_bytes": self.size_bytes, "sha256": self.sha256}


@dataclass(frozen=True, slots=True)
class SnapshotManifest:
    manifest_version: int
    snapshot_id: str
    created_at: str
    app_commit: str
    alembic_revision: str
    postgres_major: int
    postgres_version: str
    extensions: tuple[SnapshotExtension, ...]
    assets: tuple[SnapshotAsset, ...]

    def to_dict(self) -> dict[str, object]:
        return {
            "manifest_version": self.manifest_version,
            "snapshot_id": self.snapshot_id,
            "created_at": self.created_at,
            "app_commit": self.app_commit,
            "alembic_revision": self.alembic_revision,
            "postgres_major": self.postgres_major,
            "postgres_version": self.postgres_version,
            "extensions": [extension.to_dict() for extension in self.extensions],
            "assets": [asset.to_dict() for asset in self.assets],
        }

    @classmethod
    def from_dict(cls, value: object) -> SnapshotManifest:
        if not isinstance(value, dict):
            raise SnapshotValidationError("Snapshot manifest must be a JSON object.")

        try:
            extensions_raw = value["extensions"]
            assets_raw = value["assets"]
            if not isinstance(extensions_raw, list) or not isinstance(assets_raw, list):
                raise TypeError
            extensions = tuple(
                SnapshotExtension(
                    name=_required_text(extension, "name"),
                    version=_required_text(extension, "version"),
                    schema=_required_text(extension, "schema"),
                )
                for extension in extensions_raw
            )
            assets = tuple(
                SnapshotAsset(
                    path=_required_text(asset, "path"),
                    size_bytes=_required_int(asset, "size_bytes"),
                    sha256=_required_text(asset, "sha256"),
                )
                for asset in assets_raw
            )
            version = _required_int(value, "manifest_version")
            postgres_major = _required_int(value, "postgres_major")
            manifest = cls(
                manifest_version=version,
                snapshot_id=_required_text(value, "snapshot_id"),
                created_at=_required_text(value, "created_at"),
                app_commit=_required_text(value, "app_commit"),
                alembic_revision=_required_text(value, "alembic_revision"),
                postgres_major=postgres_major,
                postgres_version=_required_text(value, "postgres_version"),
                extensions=extensions,
                assets=assets,
            )
        except (KeyError, TypeError, ValueError) as error:
            if isinstance(error, SnapshotValidationError):
                raise
            raise SnapshotValidationError(
                "Snapshot manifest has missing or invalid fields."
            ) from None

        _validate_manifest_fields(manifest)
        return manifest


def _required_text(data: object, key: str) -> str:
    if not isinstance(data, dict):
        raise TypeError
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        raise TypeError
    return value


def _required_int(data: object, key: str) -> int:
    if not isinstance(data, dict):
        raise TypeError
    value = data.get(key)
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError
    return value


def _validate_asset_path(raw_path: str) -> str:
    if "\\" in raw_path or "\x00" in raw_path or re.match(r"^[A-Za-z]:", raw_path):
        raise SnapshotValidationError("Snapshot asset path is unsafe.")
    path = PurePosixPath(raw_path)
    if (
        not raw_path
        or path.is_absolute()
        or raw_path.startswith("/")
        or any(part in {"", ".", ".."} for part in raw_path.split("/"))
        or path.as_posix() != raw_path
    ):
        raise SnapshotValidationError("Snapshot asset path is unsafe.")
    return raw_path


def _validate_manifest_fields(manifest: SnapshotManifest) -> None:
    if manifest.manifest_version != SNAPSHOT_MANIFEST_VERSION:
        raise SnapshotValidationError(
            f"Unsupported snapshot manifest version: {manifest.manifest_version}."
        )
    try:
        uuid.UUID(manifest.snapshot_id)
        created_at = datetime.fromisoformat(manifest.created_at.replace("Z", "+00:00"))
    except ValueError:
        raise SnapshotValidationError("Snapshot ID or creation timestamp is invalid.") from None
    if created_at.tzinfo is None:
        raise SnapshotValidationError("Snapshot creation timestamp must include a timezone.")
    if not _COMMIT_RE.fullmatch(manifest.app_commit):
        raise SnapshotValidationError("Snapshot application commit is invalid.")
    if manifest.postgres_major not in SUPPORTED_POSTGRES_MAJORS:
        raise SnapshotValidationError(
            f"Unsupported PostgreSQL source major: {manifest.postgres_major}."
        )
    version_match = _POSTGRES_VERSION_RE.match(manifest.postgres_version)
    if not version_match or int(version_match.group(1)) != manifest.postgres_major:
        raise SnapshotValidationError("PostgreSQL version metadata does not match its major.")
    if not manifest.alembic_revision.strip():
        raise SnapshotValidationError("Snapshot Alembic revision is missing.")

    extension_names: set[str] = set()
    for extension in manifest.extensions:
        if (
            not extension.name.strip()
            or not extension.version.strip()
            or not extension.schema.strip()
            or extension.name in extension_names
        ):
            raise SnapshotValidationError("Snapshot extension metadata is invalid.")
        extension_names.add(extension.name)
    if (
        tuple(sorted(manifest.extensions, key=lambda extension: extension.name))
        != manifest.extensions
    ):
        raise SnapshotValidationError("Snapshot extension metadata must be sorted.")

    paths: list[str] = []
    for asset in manifest.assets:
        path = _validate_asset_path(asset.path)
        if path == "manifest.json":
            raise SnapshotValidationError("The manifest cannot reference itself as an asset.")
        if asset.size_bytes < 0 or not _SHA256_RE.fullmatch(asset.sha256):
            raise SnapshotValidationError("Snapshot asset size or hash is invalid.")
        paths.append(path)
    if paths != sorted(set(paths)):
        raise SnapshotValidationError("Snapshot assets must have unique, sorted paths.")
    if "database.dump" not in paths or "database_metadata.json" not in paths:
        raise SnapshotValidationError("Snapshot is missing required database assets.")


def _sha256_file(source: IO[bytes]) -> str:
    digest = hashlib.sha256()
    while chunk := source.read(1024 * 1024):
        digest.update(chunk)
    return digest.hexdigest()


def _verify_custom_dump(source: IO[bytes]) -> None:
    if source.read(5) != b"PGDMP":
        raise SnapshotValidationError("Snapshot database dump is not a custom-format archive.")
    source.seek(0)


def _validate_directory(bundle_path: Path, manifest: SnapshotManifest) -> None:
    root = bundle_path.resolve()
    referenced_paths = {"manifest.json", *(asset.path for asset in manifest.assets)}
    actual_paths: set[str] = set()
    for path in bundle_path.rglob("*"):
        if path.is_symlink():
            raise SnapshotValidationError("Snapshot directory contains a symbolic link.")
        if path.is_file():
            actual_paths.add(path.relative_to(bundle_path).as_posix())
    if actual_paths != referenced_paths:
        raise SnapshotValidationError("Snapshot directory contains missing or unreferenced files.")
    for asset in manifest.assets:
        asset_path = root.joinpath(*PurePosixPath(asset.path).parts)
        try:
            asset_path.resolve().relative_to(root)
        except ValueError:
            raise SnapshotValidationError("Snapshot asset path escapes the bundle.") from None
        if not asset_path.is_file():
            raise SnapshotValidationError(f"Snapshot is missing referenced asset: {asset.path}.")
        if asset_path.stat().st_size != asset.size_bytes:
            raise SnapshotValidationError(f"Snapshot asset size mismatch: {asset.path}.")
        with asset_path.open("rb") as source:
            if asset.path == "database.dump":
                _verify_custom_dump(source)
            if _sha256_file(source) != asset.sha256:
                raise SnapshotValidationError(f"Snapshot asset hash mismatch: {asset.path}.")


def _archive_members(archive: tarfile.TarFile) -> dict[str, tarfile.TarInfo]:
    members: dict[str, tarfile.TarInfo] = {}
    for member in archive.getmembers():
        name = member.name.rstrip("/") if member.isdir() else member.name
        if not name or _validate_asset_path(name) != name or name in members:
            raise SnapshotValidationError("Snapshot archive contains unsafe or duplicate paths.")
        if not member.isfile():
            raise SnapshotValidationError("Snapshot archive contains a non-file entry.")
        members[name] = member
    return members


def _validate_archive(bundle_path: Path, manifest: SnapshotManifest) -> None:
    try:
        with tarfile.open(bundle_path, "r:*") as archive:
            members = _archive_members(archive)
            expected = {"manifest.json", *(asset.path for asset in manifest.assets)}
            if set(members) != expected:
                raise SnapshotValidationError("Snapshot archive asset references are incomplete.")
            for asset in manifest.assets:
                source = archive.extractfile(members[asset.path])
                if source is None:
                    raise SnapshotValidationError(
                        f"Snapshot is missing referenced asset: {asset.path}."
                    )
                with source:
                    if members[asset.path].size != asset.size_bytes:
                        raise SnapshotValidationError(
                            f"Snapshot asset size mismatch: {asset.path}."
                        )
                    if asset.path == "database.dump":
                        _verify_custom_dump(source)
                    if _sha256_file(source) != asset.sha256:
                        raise SnapshotValidationError(
                            f"Snapshot asset hash mismatch: {asset.path}."
                        )
    except (OSError, tarfile.TarError) as error:
        raise SnapshotValidationError("Snapshot bundle archive is unreadable.") from error


def _read_bundle_asset(bundle_path: Path, asset_path: str) -> bytes:
    try:
        if bundle_path.is_dir():
            return bundle_path.joinpath(*PurePosixPath(asset_path).parts).read_bytes()
        with tarfile.open(bundle_path, "r:*") as archive:
            source = archive.extractfile(asset_path)
            if source is None:
                raise SnapshotValidationError(
                    f"Snapshot is missing referenced asset: {asset_path}."
                )
            with source:
                return source.read()
    except (OSError, tarfile.TarError):
        raise SnapshotValidationError(
            f"Snapshot is missing or cannot read asset: {asset_path}."
        ) from None


def _validate_database_metadata(
    bundle_path: Path,
    manifest: SnapshotManifest,
) -> None:
    try:
        metadata = json.loads(_read_bundle_asset(bundle_path, "database_metadata.json"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise SnapshotValidationError("Snapshot database metadata is invalid.") from None
    if not isinstance(metadata, dict):
        raise SnapshotValidationError("Snapshot database metadata is invalid.")
    if (
        metadata.get("alembic_revision") != manifest.alembic_revision
        or metadata.get("postgres_major") != manifest.postgres_major
        or metadata.get("postgres_version") != manifest.postgres_version
        or metadata.get("extensions") != [extension.to_dict() for extension in manifest.extensions]
    ):
        raise SnapshotValidationError("Snapshot database metadata does not match the manifest.")

    schemas = metadata.get("schemas")
    tables = metadata.get("tables")
    sequences = metadata.get("sequences")
    foreign_keys = metadata.get("foreign_keys")
    references = metadata.get("storage_references")
    if (
        not isinstance(schemas, list)
        or not all(isinstance(schema, str) and schema for schema in schemas)
        or schemas != sorted(set(schemas))
        or not isinstance(tables, list)
        or not isinstance(sequences, list)
        or not isinstance(foreign_keys, list)
        or not isinstance(references, list)
    ):
        raise SnapshotValidationError("Snapshot database metadata inventory is incomplete.")

    for table in tables:
        if (
            not isinstance(table, dict)
            or not isinstance(table.get("schema"), str)
            or not isinstance(table.get("name"), str)
            or table.get("kind") not in {"r", "p"}
            or not isinstance(table.get("primary_key"), list)
            or not all(isinstance(column, str) for column in table["primary_key"])
        ):
            raise SnapshotValidationError("Snapshot table inventory is invalid.")
    sequence_integer_fields = (
        "start_value",
        "increment_by",
        "min_value",
        "max_value",
        "cache_size",
    )
    for sequence in sequences:
        if (
            not isinstance(sequence, dict)
            or not isinstance(sequence.get("schema"), str)
            or not isinstance(sequence.get("name"), str)
            or any(
                isinstance(sequence.get(field), bool) or not isinstance(sequence.get(field), int)
                for field in sequence_integer_fields
            )
            or not isinstance(sequence.get("cycle"), bool)
        ):
            raise SnapshotValidationError("Snapshot sequence inventory is invalid.")
    foreign_key_fields = (
        "schema",
        "table",
        "name",
        "referenced_schema",
        "referenced_table",
    )
    foreign_key_arrays = ("columns", "referenced_columns")
    for foreign_key in foreign_keys:
        if (
            not isinstance(foreign_key, dict)
            or any(not isinstance(foreign_key.get(field), str) for field in foreign_key_fields)
            or any(
                not isinstance(foreign_key.get(field), list)
                or not all(isinstance(column, str) for column in foreign_key[field])
                for field in foreign_key_arrays
            )
        ):
            raise SnapshotValidationError("Snapshot foreign-key inventory is invalid.")

    asset_paths = {asset.path for asset in manifest.assets}
    for reference in references:
        if not isinstance(reference, str):
            raise SnapshotValidationError("Snapshot file-reference inventory is invalid.")
        _validate_asset_path(reference)
        if f"storage/{reference}" not in asset_paths:
            raise SnapshotValidationError("Snapshot database metadata references a missing asset.")


def validate_snapshot(bundle_path: Path, expected_revision: str) -> SnapshotManifest:
    """Validate a package directory or tar archive and return its typed manifest."""
    bundle_path = Path(bundle_path)
    if bundle_path.is_dir():
        manifest_path = bundle_path / "manifest.json"
        if manifest_path.is_symlink() or not manifest_path.is_file():
            raise SnapshotValidationError("Snapshot manifest is missing or unreadable.")
        try:
            manifest_data = json.loads(manifest_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            raise SnapshotValidationError("Snapshot manifest is missing or unreadable.") from None
    elif bundle_path.is_file():
        try:
            with tarfile.open(bundle_path, "r:*") as archive:
                members = _archive_members(archive)
                manifest_member = members.get("manifest.json")
                if manifest_member is None:
                    raise SnapshotValidationError("Snapshot manifest is missing from archive.")
                source = archive.extractfile(manifest_member)
                if source is None:
                    raise SnapshotValidationError("Snapshot manifest is unreadable.")
                with source:
                    manifest_data = json.load(source)
        except (OSError, tarfile.TarError, json.JSONDecodeError):
            raise SnapshotValidationError("Snapshot manifest is missing or unreadable.") from None
    else:
        raise SnapshotValidationError("Snapshot bundle path does not exist.")

    manifest = SnapshotManifest.from_dict(manifest_data)
    if manifest.alembic_revision != expected_revision:
        raise SnapshotValidationError(
            "Snapshot Alembic revision does not match the expected revision."
        )
    if bundle_path.is_dir():
        _validate_directory(bundle_path, manifest)
    else:
        _validate_archive(bundle_path, manifest)
    _validate_database_metadata(bundle_path, manifest)
    return manifest
