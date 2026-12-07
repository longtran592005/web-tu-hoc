"""Test tích hợp module thông báo (notifications — 6/7 endpoints)."""

import pytest
from httpx import AsyncClient

from app.core.db import SessionLocal
from app.models import Notification
from tests.integration.helpers import CSRF_HEADERS, create_user, login


async def seed_notification(user_id: str, title: str = "Thông báo test") -> str:
    """Tạo 1 thông báo cho user."""
    async with SessionLocal() as db:
        notif = Notification(
            user_id=user_id,
            type="system",
            title=title,
            body="Nội dung thông báo chi tiết...",
            priority="normal",
            read=False,
        )
        db.add(notif)
        await db.commit()
        return notif.id


@pytest.mark.integration
async def test_notifications_summary_and_list(client: AsyncClient) -> None:
    """Kiểm tra GET /notifications/summary và GET /notifications."""
    uid = await create_user("2300273", "student")
    nid = await seed_notification(uid, "Bài tập mới")
    await login(client, "2300273")

    summary = await client.get("/api/v1/notifications/summary")
    assert summary.status_code == 200
    s_data = summary.json()["data"]
    assert s_data["unread"] >= 1
    assert any(n["id"] == nid for n in s_data["latest"])

    notifs = await client.get("/api/v1/notifications")
    assert notifs.status_code == 200
    items = notifs.json()["data"]["items"]
    assert any(n["id"] == nid for n in items)


@pytest.mark.integration
async def test_notifications_read_and_read_all(client: AsyncClient) -> None:
    """Kiểm tra PATCH /notifications/{id}/read và POST /notifications/read-all."""
    uid = await create_user("2300273", "student")
    nid1 = await seed_notification(uid, "Tin 1")
    _ = await seed_notification(uid, "Tin 2")
    await login(client, "2300273")

    mark_read = await client.patch(f"/api/v1/notifications/{nid1}/read", headers=CSRF_HEADERS)
    assert mark_read.status_code == 200
    assert mark_read.json()["data"]["read"] is True

    read_all = await client.post("/api/v1/notifications/read-all", headers=CSRF_HEADERS)
    assert read_all.status_code == 200
    assert read_all.json()["data"]["updated"] >= 1

    summary = await client.get("/api/v1/notifications/summary")
    assert summary.json()["data"]["unread"] == 0


@pytest.mark.integration
async def test_notifications_delete(client: AsyncClient) -> None:
    """Kiểm tra DELETE /notifications/{id}."""
    uid = await create_user("2300273", "student")
    nid = await seed_notification(uid, "Sẽ bị xóa")
    await login(client, "2300273")

    del_resp = await client.delete(f"/api/v1/notifications/{nid}", headers=CSRF_HEADERS)
    assert del_resp.status_code == 200

    notifs = await client.get("/api/v1/notifications")
    assert not any(n["id"] == nid for n in notifs.json()["data"]["items"])


@pytest.mark.integration
async def test_notifications_preferences(client: AsyncClient) -> None:
    """Kiểm tra GET và PATCH /notifications/preferences."""
    await create_user("2300273", "student")
    await login(client, "2300273")

    get_pref = await client.get("/api/v1/notifications/preferences")
    assert get_pref.status_code == 200
    data = get_pref.json()["data"]
    assert "channels" in data

    patch_pref = await client.patch(
        "/api/v1/notifications/preferences",
        json={"channels": {"inApp": True, "email": False, "browserPush": True}},
        headers=CSRF_HEADERS,
    )
    assert patch_pref.status_code == 200
    assert patch_pref.json()["data"]["channels"]["email"] is False
