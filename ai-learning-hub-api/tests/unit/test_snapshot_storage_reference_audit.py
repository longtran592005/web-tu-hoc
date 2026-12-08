import asyncio
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import JSON, String, Text
from sqlalchemy.dialects.postgresql import JSONB

from app.models import metadata
from app.services import snapshot_manifest
from scripts import export_snapshot as exporter


class FakeReferenceCatalog:
    def __init__(
        self,
        *,
        text_columns: list[dict[str, str]],
        json_columns: list[dict[str, str]] | None = None,
    ) -> None:
        self.text_columns = text_columns
        self.json_columns = json_columns or []
        self.value_queries: list[str] = []

    async def fetch(self, query: str, *_: Any) -> list[dict[str, str]]:
        if "information_schema.columns" in query:
            if "udt_name = 'jsonb'" in query:
                return self.json_columns
            return self.text_columns
        self.value_queries.append(query)
        return []


def _model_asset_semantic_fields() -> set[tuple[str, str]]:
    fields: set[tuple[str, str]] = set()
    semantic_parts = {"file", "path", "upload", "uploaded", "attachment", "media", "image"}
    for table in metadata.tables.values():
        for column in table.columns:
            name = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", column.name).lower()
            if set(name.split("_")) & semantic_parts or name == "filename":
                fields.add((table.name, column.name))
    return fields


def _model_json_fields() -> set[tuple[str, str]]:
    return {
        (table.name, column.name)
        for table in metadata.tables.values()
        for column in table.columns
        if isinstance(column.type, (JSON, JSONB))
    }


def test_model_audit_classifies_every_current_asset_reference_field() -> None:
    fields = _model_asset_semantic_fields()
    registry = exporter.STORAGE_REFERENCE_FIELD_REGISTRY
    valid_classifications = {
        "local_storage",
        "local_route",
        "external_reference",
        "non_storage",
    }

    assert fields
    assert fields <= set(registry)
    assert {registry[field] for field in fields} <= valid_classifications
    assert registry[("documents", "storage_path")] == "local_storage"
    assert registry[("document_versions", "storage_path")] == "local_storage"
    assert registry[("essay_attachments", "file_url")] == "local_storage"
    assert registry[("documents", "file_url")] == "local_route"
    assert registry[("contributions", "file_url")] == "external_reference"
    assert registry[("documents", "file_size")] == "non_storage"
    assert registry[("documents", "uploaded_by")] == "non_storage"
    assert registry[("roadmap_items", "path_id")] == "non_storage"


def test_every_model_textlike_column_has_an_explicit_classification() -> None:
    model_textlike_fields = {
        (table.name, column.name)
        for table in metadata.tables.values()
        for column in table.columns
        if isinstance(column.type, (String, Text))
    }
    declared_textlike_fields = {
        (table, column)
        for table, columns in exporter._TEXT_COLUMN_MODEL_INVENTORY.items()
        for column in columns.split()
    }
    registry = exporter.STORAGE_REFERENCE_FIELD_REGISTRY

    assert model_textlike_fields
    assert declared_textlike_fields == model_textlike_fields
    assert model_textlike_fields <= set(registry)
    assert {registry[field] for field in model_textlike_fields} <= {
        "local_storage",
        "local_route",
        "external_reference",
        "non_storage",
    }
    assert registry[("users", "avatar_url")] == "external_reference"
    assert registry[("courses", "cover_url")] == "external_reference"


def test_every_model_json_column_has_an_explicit_classification() -> None:
    assert set(exporter.JSON_COLUMN_REFERENCE_REGISTRY) == _model_json_fields()
    assert set(exporter.JSON_COLUMN_REFERENCE_REGISTRY.values()) == {"scan_local_paths"}


def test_unknown_candidate_database_column_is_rejected() -> None:
    connection = FakeReferenceCatalog(
        text_columns=[
            {
                "table_schema": "public",
                "table_name": "submissions",
                "column_name": "supporting_image_path",
                "data_type": "text",
            }
        ]
    )

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="register"):
        asyncio.run(exporter._collect_storage_references(connection))


def test_unknown_filename_database_column_is_rejected() -> None:
    connection = FakeReferenceCatalog(
        text_columns=[
            {
                "table_schema": "public",
                "table_name": "submissions",
                "column_name": "filename",
                "data_type": "text",
            }
        ]
    )

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="register"):
        asyncio.run(exporter._collect_storage_references(connection))


@pytest.mark.parametrize("name", ["object_key", "source"])
def test_unknown_textlike_columns_fail_closed_independent_of_name_heuristics(
    name: str,
) -> None:
    connection = FakeReferenceCatalog(
        text_columns=[
            {
                "table_schema": "public",
                "table_name": "future_records",
                "column_name": name,
                "data_type": "text",
            }
        ]
    )

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="Unclassified text-like"):
        asyncio.run(exporter._collect_storage_references(connection))
    assert connection.value_queries == []


@pytest.mark.parametrize("name", ["avatar_url", "cover_url"])
def test_unregistered_future_avatar_and_cover_columns_fail_closed(name: str) -> None:
    connection = FakeReferenceCatalog(
        text_columns=[
            {
                "table_schema": "public",
                "table_name": "future_records",
                "column_name": name,
                "data_type": "character varying",
            }
        ]
    )

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="Unclassified text-like"):
        asyncio.run(exporter._collect_storage_references(connection))


def test_non_reference_column_names_are_not_inferred_as_storage() -> None:
    assert not exporter._is_candidate_storage_reference_name("filed_by")
    assert not exporter._is_candidate_storage_reference_name("asset_category")
    assert (
        exporter._extract_json_storage_references(
            {"filed_by": "alice", "asset_category": "course"},
            table_name="submissions",
        )
        == set()
    )


@pytest.mark.parametrize(
    "name",
    ["filename", "attachmentURL", "uploadObjectKey", "imageFile"],
)
def test_compound_storage_reference_names_are_candidates(name: str) -> None:
    assert exporter._is_candidate_storage_reference_name(name)


@pytest.mark.parametrize("name", ["filed_by", "asset_category", "coverage", "profile"])
def test_unrelated_names_are_not_storage_reference_candidates(name: str) -> None:
    assert not exporter._is_candidate_storage_reference_name(name)


def test_unknown_database_column_aborts_before_dump_or_upload(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    connection = FakeReferenceCatalog(
        text_columns=[
            {
                "table_schema": "public",
                "table_name": "submissions",
                "column_name": "filename",
                "data_type": "text",
            }
        ]
    )
    commands: list[list[str]] = []
    uploads: list[str] = []

    async def collect_metadata(_: str) -> dict[str, Any]:
        await exporter._collect_storage_references(connection)
        raise AssertionError("Unclassified fields must not produce metadata.")

    monkeypatch.setattr(exporter, "_collect_database_metadata", collect_metadata)
    monkeypatch.setattr(shutil, "which", lambda command: command)
    monkeypatch.setattr(subprocess, "run", lambda command, **_: commands.append(command))

    class ObjectStore:
        def put_immutable(self, key: str, *_: Any) -> None:
            uploads.append(key)

        def get_to_file(self, *_: Any) -> None:
            raise AssertionError("Snapshot export does not download objects.")

    storage_dir = tmp_path / "storage"
    storage_dir.mkdir()
    with pytest.raises(snapshot_manifest.SnapshotExportError, match="register"):
        exporter.export_snapshot(
            tmp_path / "snapshots",
            "postgresql://snapshot_test@localhost/snapshot_test",
            storage_dir,
            ObjectStore(),
            expected_revision="revision-1",
        )

    assert commands == []
    assert uploads == []


def test_new_unregistered_json_column_fails_closed_before_value_reads() -> None:
    connection = FakeReferenceCatalog(
        text_columns=[],
        json_columns=[
            {
                "table_schema": "public",
                "table_name": "future_records",
                "column_name": "payload",
            }
        ],
    )

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="Unclassified JSON"):
        asyncio.run(exporter._collect_storage_references(connection))
    assert connection.value_queries == []


@pytest.mark.parametrize("kind", ["text", "json"])
def test_non_public_schema_columns_fail_closed(kind: str) -> None:
    text_columns = (
        [
            {
                "table_schema": "other",
                "table_name": "users",
                "column_name": "avatar_url",
                "data_type": "text",
            }
        ]
        if kind == "text"
        else []
    )
    json_columns = (
        [
            {
                "table_schema": "other",
                "table_name": "courses",
                "column_name": "tags",
            }
        ]
        if kind == "json"
        else []
    )
    connection = FakeReferenceCatalog(text_columns=text_columns, json_columns=json_columns)

    with pytest.raises(snapshot_manifest.SnapshotExportError, match="schema"):
        asyncio.run(exporter._collect_storage_references(connection))
    assert connection.value_queries == []


@pytest.mark.parametrize(
    "payload",
    [
        {"archive_image": "uploads/private/submission.pdf"},
        {"metadata": "documents/submission.pdf"},
        {"filename": "submission.pdf"},
        {"payload": {"novel_key": "storage/private/object.blob"}},
    ],
)
def test_unknown_json_key_with_local_path_is_rejected(payload: dict[str, Any]) -> None:
    with pytest.raises(snapshot_manifest.SnapshotExportError, match=r"JSON.*register"):
        exporter._extract_json_storage_references(
            payload,
            table_name="submissions",
        )


def test_unknown_json_filename_key_rejects_short_relative_filename() -> None:
    with pytest.raises(snapshot_manifest.SnapshotExportError, match=r"JSON.*register"):
        exporter._extract_json_storage_references(
            {"filename": "a"},
            table_name="submissions",
        )


def test_unknown_generic_json_key_with_file_like_basename_is_rejected() -> None:
    with pytest.raises(snapshot_manifest.SnapshotExportError, match=r"JSON.*register"):
        exporter._extract_json_storage_references(
            {"resource": "report.pdf"},
            table_name="submissions",
        )
    assert (
        exporter._extract_json_storage_references(
            {"resource": "https://cdn.example.test/report.pdf"},
            table_name="submissions",
        )
        == set()
    )


def test_external_url_under_candidate_json_key_remains_a_reference() -> None:
    assert (
        exporter._extract_json_storage_references(
            {"filename": "https://cdn.example.test/a"},
            table_name="submissions",
        )
        == set()
    )


def test_unknown_json_array_value_with_local_path_is_rejected() -> None:
    with pytest.raises(snapshot_manifest.SnapshotExportError, match=r"JSON.*register"):
        exporter._extract_json_storage_references(
            ["storage/private/submission.pdf"],
            table_name="submissions",
        )


def test_json_api_routes_are_preserved() -> None:
    assert (
        exporter._extract_json_storage_references(
            {"deep_link": "/api/v1/documents/export.pdf"},
            table_name="notifications",
        )
        == set()
    )


def test_json_prose_and_document_api_route_are_preserved() -> None:
    assert (
        exporter._extract_json_storage_references(
            {"summary": "Please review report.pdf", "deep_link": "/documents/123"},
            table_name="notifications",
        )
        == set()
    )
    connection = FakeReferenceCatalog(
        text_columns=[
            {
                "table_schema": "public",
                "table_name": "documents",
                "column_name": "file_url",
                "data_type": "character varying",
            }
        ]
    )
    assert asyncio.run(exporter._collect_storage_references(connection)) == []
    assert connection.value_queries == []


def test_json_symbolic_icon_identifier_is_not_a_file_reference() -> None:
    assert (
        exporter._extract_json_storage_references(
            {"icon": "book"},
            table_name="application_settings",
        )
        == set()
    )


def test_external_avatar_and_contribution_urls_are_not_asset_fetches() -> None:
    connection = FakeReferenceCatalog(
        text_columns=[
            {
                "table_schema": "public",
                "table_name": "users",
                "column_name": "avatar_url",
                "data_type": "character varying",
            },
            {
                "table_schema": "public",
                "table_name": "contributions",
                "column_name": "file_url",
                "data_type": "character varying",
            },
            {
                "table_schema": "public",
                "table_name": "courses",
                "column_name": "cover_url",
                "data_type": "character varying",
            },
        ]
    )

    assert asyncio.run(exporter._collect_storage_references(connection)) == []
    assert connection.value_queries == []
