"""Service audit logs (cả auth và admin dùng chung)."""

from typing import Any

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import client_ip, client_ua
from app.models import AuditLog, User


async def write_audit(
    db: AsyncSession,
    *,
    request: Request | None = None,
    actor: User | None = None,
    action: str,
    description: str | None = None,
    level: str = "info",
    target_type: str = "user",
    target_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Ghi nhật ký nhạy cảm vào DB (actor, action, level, ip, ua)."""
    row = AuditLog(
        actor_id=actor.id if actor else None,
        action=action,
        description=description or "",
        level=level,
        target_type=target_type,
        target_id=target_id,
        details=details or {},
        ip=client_ip(request) if request is not None else None,
        user_agent=client_ua(request) if request is not None else None,
    )
    db.add(row)
    await db.flush()
    return row
