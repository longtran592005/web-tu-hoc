"""Helpers dùng chung cho test integration: tạo user, đăng nhập, xóa lockout."""

import redis.asyncio as aioredis
from httpx import AsyncClient, Response
from sqlalchemy import select

from app.api.deps import class_from_code, cohort_from_code
from app.core.config import settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models import AdminProfile, StudentProfile, TeacherProfile, User

CSRF_HEADERS = {"X-Requested-With": "XMLHttpRequest"}


async def create_user(
    code: str,
    role: str,
    *,
    email: str | None = None,
    full_name: str = "Người Dùng Test",
    password: str = "123456",
) -> str:
    """Tạo user + hồ sơ theo vai trò trực tiếp trong DB; trả về user_id (str UUID)."""
    async with SessionLocal() as db:
        existing = (
            await db.execute(select(User).where(User.student_code == code))
        ).scalar_one_or_none()
        if existing is not None:
            existing.role = role
            existing.password = hash_password(password)
            await db.commit()
            return str(existing.id)
        user = User(
            student_code=code,
            email=email or f"{code}@student.alh.edu.vn",
            full_name=full_name,
            role=role,
            password=hash_password(password),
        )
        db.add(user)
        await db.flush()
        if role == "student":
            user.student_profile = StudentProfile(
                user_id=user.id,
                class_name=class_from_code(code) or "DH12-CNTT",
                cohort=cohort_from_code(code) or "DH12",
            )
        elif role == "teacher":
            user.teacher_profile = TeacherProfile(user_id=user.id, department_name="CNTT")
        else:
            user.admin_profile = AdminProfile(user_id=user.id)
        await db.commit()
        return str(user.id)


async def login(
    client: AsyncClient,
    code: str,
    password: str = "123456",
) -> Response:
    """Đăng nhập qua API thật; cookies phiên nằm trên `client`."""
    return await client.post(
        "/api/v1/auth/login",
        json={"code": code, "password": password},
        headers=CSRF_HEADERS,
    )


async def flush_lockout(code: str) -> None:
    """Xóa bộ đếm sai + cờ khóa + rate-limit của mã trong Redis (phục vụ test)."""
    client = aioredis.from_url(settings.redis_url, decode_responses=True)  # type: ignore[no-untyped-call]
    try:
        await client.delete(
            f"alh:lockout:{code.lower()}",
            f"alh:locked:{code.lower()}",
            f"alh:rl:login:{code.lower()}",
        )
    finally:
        await client.aclose()
