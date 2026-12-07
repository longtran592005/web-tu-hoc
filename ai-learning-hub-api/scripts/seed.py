"""Seed dữ liệu demo (idempotent) — đọc seed_data/*.json xuất từ frontend.

Chạy:  python scripts/seed.py
- Idempotent: bỏ qua mã đã tồn tại (SELECT trước, không upsert dữ liệu cũ).
- Mật khẩu chung lấy từ biến môi trường SEED_PASSWORD; mặc định là "123456"
  (chỉ dành cho môi trường demo/nhà trường, giống tài khoản mock bên frontend).
"""

import asyncio
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import select

from app.core.config import settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models import (
    AdminProfile,
    Concept,
    Course,
    Faculty,
    Major,
    Semester,
    StudentProfile,
    TeacherProfile,
    User,
)

SEED_DIR = ROOT / "seed_data"
SEED_FILES = ("students.json", "teachers.json", "admin.json")
COURSE_SEED_FILES = ("courses.json", "concepts.json")


async def seed_courses() -> str:
    """Seed ngành/học kỳ/học phần/khái niệm từ courses.json + concepts.json.

    Dữ liệu là bản export từ mock frontend (mã `$id` khớp). Idempotent:
    bỏ qua từng dòng đã tồn tại. `credits=3` là mặc định chương trình —
    skema học phần đầy đủ là scope B2.
    """
    courses_raw = json.loads((SEED_DIR / "courses.json").read_text(encoding="utf-8"))
    majors = [r for r in courses_raw if str(r.get("id", "")).startswith("maj_")]
    semesters = [r for r in courses_raw if str(r.get("id", "")).startswith("sem_")]
    courses = [r for r in courses_raw if str(r.get("id", "")).startswith("crs_")]
    concepts = json.loads((SEED_DIR / "concepts.json").read_text(encoding="utf-8"))

    faculties_data = [
        {
            "id": "fac_tech",
            "code": "CNKT",
            "name": "Khoa Công nghệ và Kỹ thuật",
            "name_en": "Faculty of Technology and Engineering",
            "short_name": "CN&KT",
        },
        {
            "id": "fac_econ_law",
            "code": "KTLQHQT",
            "name": "Khoa Kinh tế, Luật và Quan hệ quốc tế",
            "name_en": "Faculty of Economics, Law and International Relations",
            "short_name": "KT-Luật-QHQT",
        },
        {
            "id": "fac_edu",
            "code": "SPGD",
            "name": "Khoa Sư phạm và Giáo dục",
            "name_en": "Faculty of Education and Pedagogy",
            "short_name": "SP&GD",
        },
    ]

    created = 0
    async with SessionLocal() as session:
        for f_row in faculties_data:
            f_exists = (
                await session.execute(select(Faculty).where(Faculty.id == f_row["id"]))
            ).scalar_one_or_none()
            if f_exists is not None:
                f_exists.code = f_row["code"]
                f_exists.name = f_row["name"]
                f_exists.name_en = f_row.get("name_en")
                f_exists.short_name = f_row.get("short_name")
            else:
                session.add(
                    Faculty(
                        id=f_row["id"],
                        code=f_row["code"],
                        name=f_row["name"],
                        name_en=f_row.get("name_en"),
                        short_name=f_row.get("short_name"),
                    )
                )
                created += 1
        await session.flush()

        for row in majors:
            exists = (
                await session.execute(select(Major).where(Major.id == row["id"]))
            ).scalar_one_or_none()
            if exists is not None:
                exists.code = row["code"]
                exists.name = row["name"]
                exists.faculty = row.get("faculty", "Khoa Công nghệ và Kỹ thuật")
                exists.faculty_id = row.get("faculty_id", "fac_tech")
                continue
            session.add(
                Major(
                    id=row["id"],
                    code=row["code"],
                    name=row["name"],
                    faculty=row.get("faculty", "Khoa Công nghệ và Kỹ thuật"),
                    faculty_id=row.get("faculty_id", "fac_tech"),
                )
            )
            created += 1
        # autoflush=False ở SessionLocal + Course không khai báo relationship
        # tới Major/Semester → phải flush tường minh để ép thứ tự FK (majors
        # phải INSERT trước courses).
        await session.flush()
        for row in semesters:
            exists_sem = (
                await session.execute(select(Semester).where(Semester.code == row["code"]))
            ).scalar_one_or_none()
            if exists_sem is not None:
                continue
            session.add(
                Semester(
                    code=row["code"],
                    name=row["name"],
                    # Học kỳ "hiện tại" = kỳ có mã mới nhất (HK1-2026).
                    is_current=False,
                )
            )
            created += 1
        await session.flush()  # semesters trước courses (FK semester_id)
        current = (
            (await session.execute(select(Semester).order_by(Semester.code.desc())))
            .scalars()
            .first()
        )
        if current is not None:
            current.is_current = True
        for row in courses:
            exists_course = (
                await session.execute(select(Course).where(Course.id == row["id"]))
            ).scalar_one_or_none()
            if exists_course is not None:
                exists_course.major_id = "maj_cntt"
                continue
            session.add(
                Course(
                    id=row["id"],
                    code=row["code"],
                    name=row["name"],
                    semester_id=current.id if current is not None else None,
                    major_id="maj_cntt",
                    credits=3,
                )
            )
            created += 1
        await session.flush()  # courses trước concepts (FK course_id)
        for order, row in enumerate(concepts, start=1):
            exists_concept = (
                await session.execute(select(Concept).where(Concept.id == row["id"]))
            ).scalar_one_or_none()
            if exists_concept is not None:
                continue
            session.add(
                Concept(
                    id=row["id"],
                    course_id=row["courseId"],
                    code=row.get("slug") or row["id"],
                    name=row["name"],
                    name_en=row.get("nameEn"),
                    order_index=order,
                )
            )
            created += 1
        await session.commit()
        created_note = (
            f"[seed] courses: faculties=3 majors={len(majors)} "
            f"semesters=3 courses=11 concepts={len(concepts)}"
        )
        return f"{created_note} (created={created})"


async def seed_accounts() -> None:
    """Chèn tài khoản demo nếu chưa tồn tại; in thống kê ra stdout."""
    if settings.environment == "production":
        # Yêu cầu B1c.2 item 6: seed tuyệt đối KHÔNG chạy trong production
        # (tránh mật khẩu demo 123456 sống sót môi trường thật).
        print("[seed] Từ chối chạy seed trong môi trường production.", file=sys.stderr)
        print(
            "[seed] Nếu thật sự cần tài khoản khởi tạo: tạo thủ công với mật khẩu "
            "ngẫu nhiên in một lần (không đặt trong repo).",
            file=sys.stderr,
        )
        raise SystemExit(2)

    password_env = os.environ.get("SEED_PASSWORD")
    password = hash_password(password_env or "123456")
    created, skipped = 0, 0

    async with SessionLocal() as session:
        for fname in SEED_FILES:
            records = json.loads((SEED_DIR / fname).read_text(encoding="utf-8"))
            for raw in records:
                code = str(raw["code"]).strip()
                exists = (
                    await session.execute(select(User).where(User.student_code == code))
                ).scalar_one_or_none()
                if exists is not None:
                    skipped += 1
                    continue
                user = User(
                    student_code=code,
                    email=str(raw["email"]).strip(),
                    full_name=str(raw["fullName"]).strip(),
                    phone=raw.get("phone") or None,
                    role=str(raw["role"]),
                    status="active",
                    password=password,
                )
                session.add(user)
                await session.flush()

                if user.role == "student":
                    session.add(
                        StudentProfile(
                            user_id=user.id,
                            class_name=str(raw["className"]).strip(),
                            cohort=str(raw["cohort"]).strip(),
                            department="CNTT",
                            major=str(raw.get("majorName") or "Công nghệ thông tin"),
                        ),
                    )
                elif user.role == "teacher":
                    session.add(
                        TeacherProfile(
                            user_id=user.id,
                            department_name=str(raw.get("departmentName") or "Bộ môn CNTT"),
                            assigned_class_names=list(raw.get("assignedClasses") or []),
                        ),
                    )
                else:
                    session.add(
                        AdminProfile(
                            user_id=user.id,
                            permissions=list(raw.get("permissions") or ["all"]),
                        ),
                    )
                created += 1
        await session.commit()

    print(
        f"[seed] created={created} skipped={skipped} "
        f"password={'SEED_PASSWORD env' if password_env else 'mặc định (123456)'}",
    )
    print("[seed] Tài khoản demo đã sẵn sàng (xem seed_data/*.json).")


async def main() -> None:
    """Seed tài khoản + dữ liệu học phần rồi in thống kê."""
    if settings.is_production:
        print(
            "[seed] TỪ CHỐI: seed bị vô hiệu hóa trên môi trường production để bảo vệ dữ liệu.",
            file=sys.stderr,
        )
        sys.exit(1)
    try:
        from scripts.unlock_demo_accounts import unlock_demo_accounts  # noqa: PLC0415

        await unlock_demo_accounts()
    except Exception as exc:
        print(f"[seed] Cảnh báo không thể xóa lockout cache: {exc}")
    await seed_accounts()
    print(await seed_courses())


if __name__ == "__main__":
    asyncio.run(main())
