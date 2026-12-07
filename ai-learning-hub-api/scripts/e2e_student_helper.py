"""Helper script for Playwright E2E test to create and clean up test student accounts."""

import argparse
import asyncio
import uuid
from sqlalchemy import select, delete
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models.models import User
from app.models.curriculum import (
    CurriculumTrack,
    CurriculumUserEnrollment,
    CurriculumUserItemProgress,
)


async def create_student(code: str, password: str, full_name: str | None = None):
    async with SessionLocal() as db:
        # Xóa nếu đã có trước đó
        existing = await db.scalar(select(User).where(User.student_code == code))
        if existing:
            await db.execute(delete(CurriculumUserItemProgress).where(CurriculumUserItemProgress.user_id == existing.id))
            await db.execute(delete(CurriculumUserEnrollment).where(CurriculumUserEnrollment.user_id == existing.id))
            await db.execute(delete(User).where(User.id == existing.id))
            await db.commit()

        user = User(
            id=uuid.uuid4(),
            student_code=code,
            full_name=full_name or f"Sinh Viên E2E {code}",
            email=f"{code}@student.alh.edu.vn",
            role="student",
            status="active",
            password=hash_password(password),
        )
        db.add(user)
        await db.commit()
        print(f"CREATED_STUDENT:{code}")


async def delete_student(code: str):
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == code))
        if user:
            await db.execute(delete(CurriculumUserItemProgress).where(CurriculumUserItemProgress.user_id == user.id))
            await db.execute(delete(CurriculumUserEnrollment).where(CurriculumUserEnrollment.user_id == user.id))
            await db.execute(delete(User).where(User.id == user.id))
            await db.commit()
            print(f"DELETED_STUDENT:{code}")


async def enroll_track(code: str, track_code: str, skipped_modules: list[str] | None = None):
    async with SessionLocal() as db:
        user = await db.scalar(select(User).where(User.student_code == code))
        if not user:
            print(f"USER_NOT_FOUND:{code}")
            return
        track = await db.scalar(select(CurriculumTrack).where(CurriculumTrack.code == track_code))
        if not track:
            print(f"TRACK_NOT_FOUND:{track_code}")
            return

        enr = CurriculumUserEnrollment(
            id=uuid.uuid4(),
            user_id=user.id,
            track_id=track.id,
            status="active",
            weekly_hours=8,
            skipped_module_ids=skipped_modules or [],
        )
        db.add(enr)
        await db.commit()
        print(f"ENROLLED:{code}:{track_code}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--action", required=True, choices=["create", "delete", "enroll"])
    parser.add_argument("--code", required=True)
    parser.add_argument("--password", default="123456")
    parser.add_argument("--track", default="AIML")
    parser.add_argument("--skip-modules", default="FND-01")
    args = parser.parse_args()

    if args.action == "create":
        asyncio.run(create_student(args.code, args.password))
    elif args.action == "delete":
        asyncio.run(delete_student(args.code))
    elif args.action == "enroll":
        skips = [s.strip() for s in args.skip_modules.split(",") if s.strip()]
        asyncio.run(enroll_track(args.code, args.track, skips))


if __name__ == "__main__":
    main()
