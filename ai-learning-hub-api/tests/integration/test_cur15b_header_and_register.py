"""CUR-15B: Tests for /me/header-stats (role gating & ledger reconciliation) and 6-char password registration."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.models import User, XpLedgerEntry
from tests.integration.helpers import CSRF_HEADERS, create_user, login


@pytest.mark.asyncio
async def test_header_stats_student_and_teacher_gating(client: AsyncClient) -> None:
    await create_user("2500971", "student", full_name="SV Header", password="Password123!")
    await create_user("GV00971", "teacher", full_name="GV Header", password="Password123!")

    async with SessionLocal() as db:
        stu = await db.scalar(select(User).where(User.student_code == "2500971"))
        assert stu is not None
        db.add(
            XpLedgerEntry(
                id=uuid.uuid4(),
                user_id=stu.id,
                event_type="quiz",
                event_key=f"test_hdr_{stu.id}",
                points=150,
            )
        )
        await db.commit()

    await login(client, "2500971", "Password123!")
    r_stu = await client.get("/api/v1/me/header-stats")
    assert r_stu.status_code == 200
    d_stu = r_stu.json()["data"]
    assert d_stu["showGamification"] is True
    assert d_stu["xp"] == 150
    assert d_stu["level"] >= 2
    assert d_stu["dueFlashcardsToday"] == 0

    await login(client, "GV00971", "Password123!")
    r_gv = await client.get("/api/v1/me/header-stats")
    assert r_gv.status_code == 200
    d_gv = r_gv.json()["data"]
    assert d_gv["showGamification"] is False
    assert d_gv["xp"] is None
    assert d_gv["level"] is None


@pytest.mark.asyncio
async def test_register_allows_6char_password_and_empty_email(client: AsyncClient) -> None:
    r = await client.post(
        "/api/v1/auth/register",
        json={
            "fullName": "Nguyễn Văn Mới",
            "code": "2599971",
            "email": "",
            "role": "student",
            "className": "DH14-CNTT",
            "password": "123456",
            "confirmPassword": "123456",
            "agreeTerms": True,
        },
        headers=CSRF_HEADERS,
    )
    assert r.status_code == 200
    assert r.json()["data"]["pendingApproval"] is True
