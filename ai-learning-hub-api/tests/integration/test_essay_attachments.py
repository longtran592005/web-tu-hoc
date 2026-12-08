"""Persistence and access checks for essay attachment uploads."""

import shutil
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import BinaryIO

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.api.v1 import essays as essays_api
from app.core.db import SessionLocal
from app.models.models import EssayAssignmentRecord, EssayAttachmentRecord
from app.services.storage import LocalStorageBackend, StorageBackend
from tests.integration.helpers import CSRF_HEADERS, create_user, login

_STORAGE_PARENT = Path(__file__).parent / ".task3-essay-storage"


@pytest.fixture
def essay_storage(monkeypatch: pytest.MonkeyPatch) -> Iterator[LocalStorageBackend]:
    root = _STORAGE_PARENT / uuid.uuid4().hex
    backend = LocalStorageBackend(root)
    monkeypatch.setattr(essays_api, "storage", backend)
    try:
        yield backend
    finally:
        shutil.rmtree(root, ignore_errors=True)


async def _create_assignment(user_id: str) -> str:
    assignment_id = uuid.uuid4()
    async with SessionLocal() as db:
        db.add(
            EssayAssignmentRecord(
                id=assignment_id,
                title="Storage integration assignment",
                description="Assignment used to verify persisted uploads.",
                course_id="TASK3-TEST",
                due_date=datetime.now(UTC) + timedelta(days=1),
                created_by=uuid.UUID(user_id),
            )
        )
        await db.commit()
    return str(assignment_id)


@pytest.mark.asyncio
async def test_essay_upload_persists_content_and_path(
    client: AsyncClient, essay_storage: LocalStorageBackend
) -> None:
    user_id = await create_user("2303191", "student")
    assignment_id = await _create_assignment(user_id)
    await login(client, "2303191")
    content = b"%PDF-1.7\npersisted essay upload"

    response = await client.post(
        f"/api/v1/essays/{assignment_id}/attachments",
        files={"file": ("draft.pdf", content, "application/pdf")},
        headers=CSRF_HEADERS,
    )

    assert response.status_code == 200
    uploaded = response.json()["data"]
    assert uploaded["url"] == f"/api/v1/essays/attachments/{uploaded['id']}/file"
    assert "s3" not in uploaded["url"].lower()

    async with SessionLocal() as db:
        record = await db.get(EssayAttachmentRecord, uuid.UUID(uploaded["id"]))
        assert record is not None
        assert record.storage_path is not None
        assert record.storage_path.startswith("essays/")
        assert essay_storage.load(record.storage_path) == content
        assert record.file_url == uploaded["url"]


@pytest.mark.asyncio
async def test_essay_file_route_enforces_access(
    client: AsyncClient, essay_storage: LocalStorageBackend
) -> None:
    _ = essay_storage
    owner_id = await create_user("2303192", "student")
    await create_user("2303193", "student")
    assignment_id = await _create_assignment(owner_id)
    await login(client, "2303192")
    content = b"%PDF-1.7\nowner-only attachment"
    upload = await client.post(
        f"/api/v1/essays/{assignment_id}/attachments",
        files={"file": ("private.pdf", content, "application/pdf")},
        headers=CSRF_HEADERS,
    )
    assert upload.status_code == 200
    attachment_url = upload.json()["data"]["url"]

    await login(client, "2303193")
    denied = await client.get(attachment_url)
    assert denied.status_code == 403

    await login(client, "2303192")
    downloaded = await client.get(attachment_url)
    assert downloaded.status_code == 200
    assert downloaded.content == content
    partial = await client.get(attachment_url, headers={"Range": "bytes=9-15"})
    assert partial.status_code == 206
    assert partial.content == content[9:16]


@pytest.mark.asyncio
async def test_essay_upload_storage_failure_does_not_create_metadata(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    class FailedStorage(StorageBackend):
        def save(
            self, data: bytes | BinaryIO, original_filename: str, subfolder: str = ""
        ) -> tuple[str, str, int]:
            raise OSError("object storage unavailable")

        def load(self, storage_path: str) -> bytes:
            raise NotImplementedError

        def read_range(self, storage_path: str, start: int, end: int) -> bytes:
            raise NotImplementedError

        def delete(self, storage_path: str) -> bool:
            raise NotImplementedError

        def exists(self, storage_path: str) -> bool:
            raise NotImplementedError

        def get_size(self, storage_path: str) -> int:
            raise NotImplementedError

    user_id = await create_user("2303194", "student")
    assignment_id = await _create_assignment(user_id)
    await login(client, "2303194")
    monkeypatch.setattr(essays_api, "storage", FailedStorage())

    response = await client.post(
        f"/api/v1/essays/{assignment_id}/attachments",
        files={"file": ("failed.pdf", b"%PDF-1.7", "application/pdf")},
        headers=CSRF_HEADERS,
    )

    assert response.status_code == 503
    async with SessionLocal() as db:
        assert (
            await db.scalars(
                select(EssayAttachmentRecord).where(
                    EssayAttachmentRecord.assignment_id == uuid.UUID(assignment_id)
                )
            )
        ).all() == []
