import ast
import asyncio
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from app.services import snapshot_manifest
from scripts import export_snapshot as exporter

_MODEL_DIR = Path(__file__).resolve().parents[2] / "app" / "models"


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


def _is_reference_field(name: str) -> bool:
    return exporter._is_candidate_storage_reference_name(name)


def _current_model_reference_fields() -> set[tuple[str, str]]:
    fields: set[tuple[str, str]] = set()
    for model_file in _MODEL_DIR.glob("*.py"):
        tree = ast.parse(model_file.read_text(encoding="utf-8"))
        for node in tree.body:
            if not isinstance(node, ast.ClassDef):
                continue
            table_name = next(
                (
                    statement.value.value
                    for statement in node.body
                    if isinstance(statement, ast.Assign)
                    and any(
                        isinstance(target, ast.Name) and target.id == "__tablename__"
                        for target in statement.targets
                    )
                    and isinstance(statement.value, ast.Constant)
                    and isinstance(statement.value.value, str)
                ),
                None,
            )
            if table_name is None:
                continue
            for statement in node.body:
                if (
                    isinstance(statement, ast.AnnAssign)
                    and isinstance(statement.target, ast.Name)
                    and "str" in ast.unparse(statement.annotation)
                    and _is_reference_field(statement.target.id)
                ):
                    fields.add((table_name, statement.target.id))
    return fields


def test_model_audit_classifies_every_current_asset_reference_field() -> None:
    fields = _current_model_reference_fields()
    registry = exporter.STORAGE_REFERENCE_FIELD_REGISTRY
    valid_classifications = {"local_storage", "local_route", "external_reference"}

    assert fields
    assert fields <= set(registry)
    assert set(registry) - fields == {("essay_attachments", "storage_path")}
    assert {registry[field] for field in fields} <= valid_classifications
    assert registry[("essay_attachments", "storage_path")] == "local_storage"
    assert registry[("documents", "storage_path")] == "local_storage"
    assert registry[("document_versions", "storage_path")] == "local_storage"
    assert registry[("essay_attachments", "file_url")] == "local_storage"
    assert registry[("documents", "file_url")] == "local_route"
    assert registry[("contributions", "file_url")] == "external_reference"
    assert registry[("users", "avatar_url")] == "external_reference"
    assert registry[("study_groups", "avatar_url")] == "external_reference"
    assert registry[("courses", "icon")] == "external_reference"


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


@pytest.mark.parametrize(
    "name",
    ["filename", "attachmentURL", "uploadObjectKey", "imageFile"],
)
def test_compound_storage_reference_names_are_candidates(name: str) -> None:
    assert exporter._is_candidate_storage_reference_name(name)


@pytest.mark.parametrize("name", ["coverage", "profile"])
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


@pytest.mark.parametrize(
    "payload",
    [
        {"archive_image": "uploads/private/submission.pdf"},
        {"metadata": "documents/submission.pdf"},
        {"filename": "submission.pdf"},
    ],
)
def test_unknown_json_key_with_local_path_is_rejected(payload: dict[str, str]) -> None:
    with pytest.raises(snapshot_manifest.SnapshotExportError, match=r"JSON.*register"):
        exporter._extract_json_storage_references(
            payload,
            table_name="submissions",
        )


def test_unknown_compound_json_key_rejects_short_relative_filename() -> None:
    with pytest.raises(snapshot_manifest.SnapshotExportError, match=r"JSON.*register"):
        exporter._extract_json_storage_references(
            {"assetname": "a"},
            table_name="submissions",
        )


def test_external_url_under_candidate_json_key_remains_a_reference() -> None:
    assert (
        exporter._extract_json_storage_references(
            {"assetname": "https://cdn.example.test/a"},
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
        ]
    )

    assert asyncio.run(exporter._collect_storage_references(connection)) == []
    assert connection.value_queries == []
