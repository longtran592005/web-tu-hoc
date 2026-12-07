"""Test endpoint PATCH /api/v1/documents/{id}/duration."""

import pytest
from httpx import AsyncClient

from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_update_document_duration(client: AsyncClient) -> None:
    """Kiểm tra cập nhật thời lượng tài liệu."""
    await create_user("TCH0099", "teacher", email="tch0099@alh.edu.vn")
    await login(client, "TCH0099")

    # Tạo tài liệu qua link YouTube
    created = await client.post(
        "/api/v1/documents/link",
        json={
            "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "title": "Video Test Duration",
            "scope": "personal",
            "resourceType": "video",
        },
        headers=CSRF_HEADERS,
    )
    assert created.status_code == 201
    doc_id = created.json()["data"]["id"]

    # 1. Cập nhật duration hợp lệ
    res = await client.patch(
        f"/api/v1/documents/{doc_id}/duration",
        json={"durationSeconds": 1850},
        headers=CSRF_HEADERS,
    )
    assert res.status_code == 200
    assert res.json()["data"]["durationSeconds"] == 1850

    # 2. Cập nhật vượt ngưỡng (âm hoặc > 43200) -> 422
    res_bad = await client.patch(
        f"/api/v1/documents/{doc_id}/duration",
        json={"durationSeconds": 50000},
        headers=CSRF_HEADERS,
    )
    assert res_bad.status_code == 422
    assert res_bad.json()["error"]["code"] == "INVALID_DURATION"

    # 3. Document không tồn tại -> 404
    res_404 = await client.patch(
        "/api/v1/documents/non_existent_doc/duration",
        json={"durationSeconds": 100},
        headers=CSRF_HEADERS,
    )
    assert res_404.status_code == 404
