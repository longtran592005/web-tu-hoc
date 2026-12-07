"""Endpoints thông báo (B1c.2 — port từ B1b.2, khớp khuôn frontend).

Khuôn phản hồi bám theo `src/types/tools.ts` + mock:
- NotificationSummary      { unread, byType: [{type, count}], latest }
- AppNotification          { id, userId, type, title, body, href?, read,
                             priority, readAt?, createdAt, deepLink? }
- NotificationPreferences  { userId, channels, rules, quietHours,
                             dailyDigest, reminderMinutesBefore }
- DELETE trả `null` (frontend `http.delete<void>` chỉ đọc `data`).

Chỉ có dữ liệu thật trong bảng `notifications`; KHÔNG sinh thông báo giả.
"""

import datetime
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Query
from sqlalchemy import func, select, update

from app.api.deps import CSRF, DB, CurrentUser
from app.core.errors import APIError
from app.models import Notification, NotificationPreference

router = APIRouter(dependencies=[CSRF], tags=["notifications"])

LATEST_LIMIT = 5

PREFS_DEFAULT_CHANNELS = {"inApp": True, "email": True, "browserPush": False}
PREFS_DEFAULT_QUIET = {"from": "22:00", "to": "06:00", "enabled": False}


def notification_payload(row: Notification) -> dict[str, Any]:
    """Khuôn AppNotification của frontend (camelCase)."""
    payload: dict[str, Any] = {
        "id": row.id,
        "userId": str(row.user_id),
        "type": row.type,
        "title": row.title,
        "body": row.body,
        "read": row.read,
        "priority": row.priority,
        "createdAt": row.created_at.isoformat() if row.created_at else "",
    }
    if row.href:
        payload["href"] = row.href
    if row.read_at:
        payload["readAt"] = row.read_at.isoformat()
    if row.deep_link:
        payload["deepLink"] = dict(row.deep_link)
    return payload


def _prefs_payload(user_id: uuid.UUID, prefs: NotificationPreference) -> dict[str, Any]:
    """Khuôn NotificationPreferences của frontend."""
    channels = dict(PREFS_DEFAULT_CHANNELS)
    if prefs.channels:
        channels.update(dict(prefs.channels))
    quiet = dict(PREFS_DEFAULT_QUIET)
    if prefs.quiet_hours:
        quiet.update(dict(prefs.quiet_hours))
    return {
        "userId": str(user_id),
        "channels": channels,
        "rules": list(prefs.rules or []),
        "quietHours": quiet,
        "dailyDigest": prefs.daily_digest,
        "reminderMinutesBefore": prefs.reminder_minutes_before,
    }


async def _prefs_or_default(db: DB, user_id: uuid.UUID) -> NotificationPreference:
    """Nạp cấu hình thông báo; nếu chưa có thì trả về cấu hình mặc định (chưa ghi)."""
    prefs = (
        await db.execute(
            select(NotificationPreference).where(NotificationPreference.user_id == user_id)
        )
    ).scalar_one_or_none()
    if prefs is None:
        prefs = NotificationPreference(user_id=user_id, channels=dict(PREFS_DEFAULT_CHANNELS))
    return prefs


@router.get("/notifications/summary")
async def get_notifications_summary(user: CurrentUser, db: DB) -> dict[str, Any]:
    """Tổng số chưa đọc + phân bố theo loại + 5 mới nhất."""
    unread = (
        await db.execute(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user.id, Notification.read.is_(False))
        )
    ).scalar() or 0

    by_type_rows = (
        await db.execute(
            select(Notification.type, func.count())
            .where(Notification.user_id == user.id)
            .group_by(Notification.type)
        )
    ).all()

    latest_rows = (
        (
            await db.execute(
                select(Notification)
                .where(Notification.user_id == user.id)
                .order_by(Notification.created_at.desc())
                .limit(LATEST_LIMIT)
            )
        )
        .scalars()
        .all()
    )

    return {
        "unread": int(unread),
        "byType": [{"type": type_, "count": int(count)} for type_, count in by_type_rows],
        "latest": [notification_payload(row) for row in latest_rows],
    }


@router.get("/notifications")
async def list_notifications(
    user: CurrentUser,
    db: DB,
    unread_only: Annotated[bool | None, Query(alias="unreadOnly")] = None,
    types: Annotated[list[str] | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 20,
) -> dict[str, Any]:
    """Danh sách thông báo, mới nhất trước, có phân trang."""
    query = select(Notification).where(Notification.user_id == user.id)
    count_query = (
        select(func.count()).select_from(Notification).where(Notification.user_id == user.id)
    )
    if unread_only:
        query = query.where(Notification.read.is_(False))
        count_query = count_query.where(Notification.read.is_(False))
    if types:
        query = query.where(Notification.type.in_(types))
        count_query = count_query.where(Notification.type.in_(types))

    total = (await db.execute(count_query)).scalar() or 0
    rows = (
        (
            await db.execute(
                query.order_by(Notification.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        )
        .scalars()
        .all()
    )
    return {
        "items": [notification_payload(row) for row in rows],
        "page": page,
        "pageSize": page_size,
        "total": int(total),
        "totalPages": (int(total) + page_size - 1) // page_size,
    }


async def _owned_notification(db: DB, user: CurrentUser, notification_id: str) -> Notification:
    """Nạp thông báo thuộc về người dùng hiện tại; 404 nếu không thấy."""
    row = (
        await db.execute(
            select(Notification).where(
                Notification.id == notification_id, Notification.user_id == user.id
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy thông báo.")
    return row


@router.patch("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, user: CurrentUser, db: DB) -> dict[str, Any]:
    """Đánh dấu một thông báo đã đọc (PATCH theo hợp đồng)."""
    row = await _owned_notification(db, user, notification_id)
    if not row.read:
        row.read = True
        row.read_at = datetime.datetime.now(datetime.UTC)
        await db.commit()
    return notification_payload(row)


@router.post("/notifications/read-all")
async def mark_all_notifications_read(user: CurrentUser, db: DB) -> dict[str, Any]:
    """Đánh dấu tất cả thông báo đã đọc; trả số dòng cập nhật."""
    result = await db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read.is_(False))
        .values(read=True, read_at=datetime.datetime.now(datetime.UTC))
    )
    await db.commit()
    updated = int(getattr(result, "rowcount", 0) or 0)
    return {"updated": updated}


@router.delete("/notifications/{notification_id}")
async def delete_notification(notification_id: str, user: CurrentUser, db: DB) -> dict[str, Any]:
    """Xóa một thông báo của chính tài khoản."""
    row = await _owned_notification(db, user, notification_id)
    await db.delete(row)
    await db.commit()
    return {}


@router.get("/notifications/preferences")
async def get_notification_preferences(user: CurrentUser, db: DB) -> dict[str, Any]:
    """Cấu hình nhận thông báo của tài khoản."""
    prefs = await _prefs_or_default(db, user.id)
    return _prefs_payload(user.id, prefs)


@router.patch("/notifications/preferences")
async def update_notification_preferences(
    prefs_in: dict[str, Any], user: CurrentUser, db: DB
) -> dict[str, Any]:
    """Cập nhật cấu hình nhận thông báo (merge từng phần)."""
    prefs = (
        await db.execute(
            select(NotificationPreference).where(NotificationPreference.user_id == user.id)
        )
    ).scalar_one_or_none()

    channels = dict(PREFS_DEFAULT_CHANNELS)
    quiet = dict(PREFS_DEFAULT_QUIET)
    rules: list[dict[str, Any]] = []
    daily_digest = True
    reminder = 30

    if prefs is not None:
        channels.update(dict(prefs.channels or {}))
        quiet.update(dict(prefs.quiet_hours or {}))
        rules = list(prefs.rules or [])
        daily_digest = prefs.daily_digest
        reminder = prefs.reminder_minutes_before

    if "channels" in prefs_in and isinstance(prefs_in["channels"], dict):
        channels.update({k: bool(v) for k, v in prefs_in["channels"].items() if k in channels})
    if "quietHours" in prefs_in and isinstance(prefs_in["quietHours"], dict):
        quiet.update(prefs_in["quietHours"])
        quiet["enabled"] = bool(quiet.get("enabled", False))
    if "rules" in prefs_in and isinstance(prefs_in["rules"], list):
        rules = list(prefs_in["rules"])
    if "dailyDigest" in prefs_in:
        daily_digest = bool(prefs_in["dailyDigest"])
    if "reminderMinutesBefore" in prefs_in:
        try:
            reminder = int(prefs_in["reminderMinutesBefore"])
        except (TypeError, ValueError) as exc:
            raise APIError(400, "BAD_REQUEST", "reminderMinutesBefore phải là số nguyên.") from exc

    if prefs is None:
        prefs = NotificationPreference(user_id=user.id)
        db.add(prefs)
    prefs.channels = channels
    prefs.quiet_hours = quiet
    prefs.rules = rules
    prefs.daily_digest = daily_digest
    prefs.reminder_minutes_before = reminder
    await db.commit()
    return _prefs_payload(user.id, prefs)
