"""Phụ thuộc dùng chung: CSRF, phiên người dùng, suy lớp từ mã SV, phân quyền."""

import uuid
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Annotated

import jwt
from fastapi import Cookie, Depends, Header, Request
from jwt import InvalidTokenError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.csrf import csrf_guard
from app.core.db import get_db
from app.core.errors import APIError
from app.models import Session, User

DB = Annotated[AsyncSession, Depends(get_db)]
CSRF = Depends(csrf_guard)


def class_from_code(code: str) -> str | None:
    """Suy ra tên lớp từ mã sinh viên: 23→DH12-CNTT, 24→DH13, 25→DH14, 26→DH15."""
    prefix = {"23": "DH12", "24": "DH13", "25": "DH14", "26": "DH15"}
    year = code[:2]
    return f"{prefix[year]}-CNTT" if year in prefix else None


def cohort_from_code(code: str) -> str | None:
    """Suy ra cohort (DH12..DH15) từ mã sinh viên."""
    prefix = {"23": "DH12", "24": "DH13", "25": "DH14", "26": "DH15"}
    return prefix.get(code[:2])


def is_valid_student_code(code: str) -> bool:
    """Mã sinh viên: đúng 7 chữ số và hai chữ số đầu thuộc 23-26."""
    return len(code) == 7 and code.isdigit() and cohort_from_code(code) is not None


def normalize_email_default(code: str) -> str:
    """Email mặc định cho sinh viên (khớp src/lib/school.ts bên frontend)."""
    return f"{code}@student.alh.edu.vn"


def client_ip(request: Request) -> str:
    """IP thật của client (ưu tiên proxy header)."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "local"


def client_ua(request: Request) -> str:
    """User-Agent gửi lên (rút gọn để lưu DB không quá dài)."""
    return (request.headers.get("user-agent") or "")[:250]


async def get_current_user(
    request: Request,
    db: DB,
    alh_session: Annotated[str | None, Cookie(alias=settings.cookie_session_name)] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    """Đọc token từ cookie (hoặc Authorization Bearer) → kiểm phiên → trả User.

    Không nuốt exception: InvalidTokenError được re-raise thành APIError 401.
    Profiles eager-load vì async session không hỗ trợ lazy load.
    """
    _ = request
    token: str | None = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", maxsplit=1)[1].strip() or None
    elif alh_session:
        token = alh_session
    if not token:
        raise APIError(401, "UNAUTHORIZED", "Bạn chưa đăng nhập hoặc phiên đã hết hạn.")

    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except InvalidTokenError as exc:
        raise APIError(401, "UNAUTHORIZED", "Phiên không hợp lệ hoặc đã hết hạn.") from exc

    user_id, session_id = payload.get("sub"), payload.get("sid")
    if not isinstance(user_id, str) or not isinstance(session_id, str) or not session_id:
        raise APIError(401, "UNAUTHORIZED", "Phiên không hợp lệ.")

    try:
        user_uuid = uuid.UUID(user_id)
        session_uuid = uuid.UUID(session_id)
    except ValueError as exc:
        raise APIError(401, "UNAUTHORIZED", "Phiên không hợp lệ.") from exc

    row = (
        await db.execute(
            select(Session).where(
                Session.id == session_uuid,
                Session.revoked_at.is_(None),
                Session.expires_at > datetime.now(UTC),
            ),
        )
    ).scalar_one_or_none()
    if row is None or row.user_id != user_uuid:
        raise APIError(401, "UNAUTHORIZED", "Phiên đã hết hạn hoặc bị thu hồi.")

    user = (
        await db.execute(
            select(User)
            .options(
                selectinload(User.student_profile),
                selectinload(User.teacher_profile),
                selectinload(User.admin_profile),
            )
            .where(User.id == user_uuid),
        )
    ).scalar_one_or_none()
    if user is None:
        raise APIError(401, "UNAUTHORIZED", "Tài khoản đã bị xóa.")
    if user.status == "locked":
        raise APIError(403, "ACCOUNT_LOCKED", "Tài khoản bị khóa bởi quản trị viên.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*roles: str) -> Callable[..., Awaitable[User]]:
    """Tạo dependency đòi vai trò; trả 403 PERMISSION_DENIED nếu sai vai trò."""

    async def _checker(request: Request, user: CurrentUser) -> User:
        if user.role not in roles:
            raise APIError(
                status=403,
                code="PERMISSION_DENIED",
                message="Tài khoản không đủ quyền truy cập.",
                details={"requiredRoles": list(roles), "path": request.url.path},
            )
        return user

    return _checker
