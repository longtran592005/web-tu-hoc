"""Seed dữ liệu cho hệ thống Lộ trình Khóa học theo Lĩnh vực (Curriculum Catalog).

Chạy: python scripts/seed_curriculum_catalog.py
Idempotent: Chạy lại an toàn, cập nhật hoặc bỏ qua nếu đã tồn tại.
"""

from __future__ import annotations

import asyncio
import json
import math
import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import yaml
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models.curriculum import (
    CurriculumContentSource,
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumTrack,
    CurriculumTrackModule,
    CurriculumUserEnrollment,
    CurriculumUserItemProgress,
    CurriculumWeekConcept,
    CurriculumWeekItem,
)
from app.models.models import (
    CodeProblemRecord,
    CodeTestCaseRecord,
    Document,
    Flashcard,
    FlashcardDeck,
    LectureNote,
    QuizQuestion,
    StudentProfile,
    User,
)

YAML_PATH = ROOT / "seed_data" / "curriculum" / "tracks.yaml"


async def seed_curriculum_from_yaml(session: AsyncSession) -> None:
    print(f"Loading YAML from {YAML_PATH}...")
    if not YAML_PATH.exists():
        print(f"Error: {YAML_PATH} does not exist.")
        return

    with YAML_PATH.open("r", encoding="utf-8") as f:
        data = yaml.safe_load(f)

    modules_data = data.get("modules", [])
    tracks_data = data.get("tracks", [])

    print(f"Seeding {len(modules_data)} modules...")
    module_week_map: dict[str, list[CurriculumModuleWeek]] = {}

    for mod in modules_data:
        m_code = mod["code"]
        m_id = f"mod_{m_code.lower().replace('-', '_')}"
        m_title = mod["title"]
        m_desc = mod.get("description", "")
        m_is_shared = bool(mod.get("isShared", False))
        m_weeks = mod.get("weeks", [])
        total_weeks = len(m_weeks)

        db_mod = await session.scalar(select(CurriculumModule).where(CurriculumModule.code == m_code))
        if not db_mod:
            db_mod = CurriculumModule(
                id=m_id,
                code=m_code,
                title=m_title,
                description=m_desc,
                is_shared=m_is_shared,
                total_weeks=total_weeks,
                is_sample=True,
            )
            session.add(db_mod)
            await session.flush()
        else:
            db_mod.title = m_title
            db_mod.description = m_desc
            db_mod.is_shared = m_is_shared
            db_mod.total_weeks = total_weeks
            await session.flush()

        module_week_map[m_code] = []

        # Seed weeks for this module
        for w_data in m_weeks:
            w_no = int(w_data["weekNo"])
            w_title = w_data["title"]
            w_objs = list(w_data.get("objectives", []))
            w_cpts = list(w_data.get("conceptIds", []))

            db_week = await session.scalar(
                select(CurriculumModuleWeek).where(
                    CurriculumModuleWeek.module_id == db_mod.id,
                    CurriculumModuleWeek.week_no == w_no,
                )
            )
            if not db_week:
                db_week = CurriculumModuleWeek(
                    id=uuid.uuid4(),
                    module_id=db_mod.id,
                    week_no=w_no,
                    title=w_title,
                    objectives=w_objs,
                    estimated_hours=8,
                    is_sample=True,
                )
                session.add(db_week)
                await session.flush()
            else:
                db_week.title = w_title
                db_week.objectives = w_objs
                await session.flush()

            module_week_map[m_code].append(db_week)

            # Week concepts
            for c_idx, c_id in enumerate(w_cpts):
                existing_cpt = await session.scalar(
                    select(CurriculumWeekConcept).where(
                        CurriculumWeekConcept.week_id == db_week.id,
                        CurriculumWeekConcept.concept_id == c_id,
                    )
                )
                if not existing_cpt:
                    session.add(
                        CurriculumWeekConcept(
                            id=uuid.uuid4(),
                            week_id=db_week.id,
                            concept_id=c_id,
                            order_index=c_idx,
                        )
                    )

            # Seed 5 items per week in standard order:
            # 1. BÀI GIẢNG -> 2. FLASHCARD -> 3. TRẮC NGHIỆM -> 4. LUYỆN CODE / LAB -> 5. TỰ LUẬN
            item_defs = [
                (1, "lecture", f"Bài giảng: {w_title}", "Tài liệu lý thuyết trọng tâm kèm ví dụ mã nguồn minh họa.", "document"),
                (2, "flashcard_deck", f"Bộ thẻ ôn tập: {w_title}", "Hệ thống flashcard ghi nhớ các khái niệm cốt lõi theo phương pháp lặp lại ngắt quãng.", "flashcard_deck"),
                (3, "quiz", f"Trắc nghiệm củng cố: {w_title}", "Bài kiểm tra trắc nghiệm đánh giá mức độ hiểu biết tuần học (đạt >= 60% để hoàn thành).", "quiz"),
                (4, "code" if ("C/C++" in m_title or "Python" in m_title or "JavaScript" in m_title or "SQL" in m_title or "Thuật toán" in m_title) else "lab",
                 f"{'Luyện code thực hành' if ('C/C++' in m_title or 'Python' in m_title or 'JavaScript' in m_title or 'SQL' in m_title or 'Thuật toán' in m_title) else 'Bài thực hành Lab'}: {w_title}",
                 "Bài thực hành viết mã chấm điểm sandbox tự động hoặc checklist các bước kiểm chứng.",
                 "code_problem" if ("C/C++" in m_title or "Python" in m_title or "JavaScript" in m_title or "SQL" in m_title or "Thuật toán" in m_title) else "lab"),
            ]
            # Nếu là tuần cuối cùng của học phần, thêm bài TỰ LUẬN
            if w_no == total_weeks:
                item_defs.append(
                    (5, "essay", f"Bài tập tự luận & Dự án mini: {m_title}", "Đề bài tự luận tổng hợp kiến thức toàn bộ học phần theo rubric 4 tiêu chí chuẩn.", "essay")
                )

            for order_idx, item_type, i_title, i_desc, ref_type in item_defs:
                existing_item = await session.scalar(
                    select(CurriculumWeekItem).where(
                        CurriculumWeekItem.week_id == db_week.id,
                        CurriculumWeekItem.order_index == order_idx,
                    )
                )
                if not existing_item:
                    ref_id = f"ref_{m_code.lower()}_w{w_no}_{item_type}"
                    item_payload = {
                        "moduleCode": m_code,
                        "weekNo": w_no,
                        "checklist": [
                            "Đọc kỹ yêu cầu và thực hiện theo các bước hướng dẫn",
                            "Tự kiểm tra kết quả trên môi trường thực hành",
                            "Đối chiếu kết quả với tiêu chí đánh giá",
                        ] if item_type == "lab" else [],
                        "minReadSeconds": 180 if item_type == "lecture" else 0,
                    }
                    new_item = CurriculumWeekItem(
                        id=uuid.uuid4(),
                        week_id=db_week.id,
                        order_index=order_idx,
                        item_type=item_type,
                        title=i_title,
                        description=i_desc,
                        ref_type=ref_type,
                        ref_id=ref_id,
                        payload=item_payload,
                        is_sample=True,
                    )
                    session.add(new_item)
                    await session.flush()

                    # Nguồn tài liệu học tập được quản lý chuyên sâu qua scripts/reseed_diverse_sources.py
                    pass

    await session.commit()
    print("Modules and weeks seeded successfully.")

    # Seed 12 Tracks
    print(f"Seeding {len(tracks_data)} tracks...")
    for t_data in tracks_data:
        t_code = t_data["code"]
        t_id = f"trk_{t_code.lower()}"
        t_title = t_data["title"]
        t_desc = t_data["description"]
        t_diff = int(t_data.get("difficulty", 3))
        t_weeks = int(t_data.get("standardWeeks", 40))
        t_roles = list(t_data.get("roles", []))
        t_outcomes = list(t_data.get("learningOutcomes", []))
        t_prereqs = str(t_data.get("prerequisites", ""))
        t_project = dict(t_data.get("finalProject", {}))
        t_modules = list(t_data.get("modules", []))

        db_track = await session.scalar(select(CurriculumTrack).where(CurriculumTrack.code == t_code))
        if not db_track:
            db_track = CurriculumTrack(
                id=t_id,
                code=t_code,
                title=t_title,
                description=t_desc,
                roles=t_roles,
                learning_outcomes=t_outcomes,
                difficulty=t_diff,
                prerequisites=t_prereqs,
                final_project=t_project,
                standard_weeks=t_weeks,
                is_sample=True,
            )
            session.add(db_track)
            await session.flush()
        else:
            db_track.title = t_title
            db_track.description = t_desc
            db_track.roles = t_roles
            db_track.learning_outcomes = t_outcomes
            db_track.difficulty = t_diff
            db_track.prerequisites = t_prereqs
            db_track.final_project = t_project
            db_track.standard_weeks = t_weeks
            await session.flush()

        # Track modules mapping
        for tm in t_modules:
            mod_code = tm["code"]
            order_idx = int(tm["orderIndex"])
            is_req = bool(tm.get("isRequired", True))
            mod_id = f"mod_{mod_code.lower().replace('-', '_')}"

            existing_tm = await session.scalar(
                select(CurriculumTrackModule).where(
                    CurriculumTrackModule.track_id == db_track.id,
                    CurriculumTrackModule.module_id == mod_id,
                )
            )
            if not existing_tm:
                session.add(
                    CurriculumTrackModule(
                        id=uuid.uuid4(),
                        track_id=db_track.id,
                        module_id=mod_id,
                        order_index=order_idx,
                        is_required=is_req,
                        is_sample=True,
                    )
                )

    await session.commit()
    print("Tracks seeded successfully.")

    # Nạp tài liệu học phần chuẩn (Module Resources) và quan hệ tiên quyết (Prerequisites DAG)
    try:
        from scripts.match_curriculum_resources import step_b2_and_b4_seed_resources_and_prerequisites
        await step_b2_and_b4_seed_resources_and_prerequisites(session)
        await session.commit()
        print("Module resources and prerequisites seeded successfully.")
    except Exception as e:
        print(f"Lưu ý: Không thể nạp module resources: {e}")


async def seed_students_and_enrollments(session: AsyncSession) -> None:
    print("Seeding seed students (3 without roadmap, 6 with roadmap)...")
    demo_pass = hash_password("123456")

    # 1. Ba sinh viên CHƯA có lộ trình (để người dùng thử onboarding)
    newbie_students = [
        ("2600501", "Nguyễn Văn Khởi Đầu", "2600501@sv.hcmunre.edu.vn"),
        ("2600502", "Trần Thị Tân Binh", "2600502@sv.hcmunre.edu.vn"),
        ("2600503", "Lê Hoàng Nhập Môn", "2600503@sv.hcmunre.edu.vn"),
    ]
    for code, full_name, email in newbie_students:
        user = await session.scalar(select(User).where(User.student_code == code))
        if not user:
            user = User(
                id=uuid.uuid4(),
                student_code=code,
                full_name=full_name,
                email=email,
                role="student",
                status="active",
                password=demo_pass,
            )
            session.add(user)
            await session.flush()
            session.add(
                StudentProfile(
                    user_id=user.id,
                    class_name="DH15-CNTT",
                    cohort="DH15",
                    department="CNTT",
                    major="Công nghệ thông tin",
                )
            )

    # 2. Sáu sinh viên ĐÃ CÓ lộ trình ở các tuần khác nhau
    active_students_config = [
        ("2600601", "Phạm Tiến Độ 1", "2600601@sv.hcmunre.edu.vn", ["trk_web"], 8, 3, ["FND-01"]),
        ("2600602", "Vũ Rút Ngắn 2", "2600602@sv.hcmunre.edu.vn", ["trk_web"], 8, 5, ["FND-01", "FND-02"]),
        ("2600603", "Đặng Máy Học 3", "2600603@sv.hcmunre.edu.vn", ["trk_aiml"], 8, 2, ["FND-09"]),
        ("2600604", "Hoàng Song Hành 4", "2600604@sv.hcmunre.edu.vn", ["trk_web", "trk_aiml"], 12, 4, ["FND-01", "FND-06"]),
        ("2600605", "Bùi Dữ Liệu 5", "2600605@sv.hcmunre.edu.vn", ["trk_data"], 16, 6, ["FND-09", "FND-05"]),
        ("2600606", "Đỗ Đám Mây 6", "2600606@sv.hcmunre.edu.vn", ["trk_devops"], 8, 2, ["FND-06"]),
    ]

    for code, full_name, email, track_ids, hours, current_week, skipped_mods in active_students_config:
        user = await session.scalar(select(User).where(User.student_code == code))
        if not user:
            user = User(
                id=uuid.uuid4(),
                student_code=code,
                full_name=full_name,
                email=email,
                role="student",
                status="active",
                password=demo_pass,
            )
            session.add(user)
            await session.flush()
            session.add(
                StudentProfile(
                    user_id=user.id,
                    class_name="DH15-CNTT",
                    cohort="DH15",
                    department="CNTT",
                    major="Công nghệ thông tin",
                )
            )

        # Enrollments
        for t_id in track_ids:
            existing_enrollment = await session.scalar(
                select(CurriculumUserEnrollment).where(
                    CurriculumUserEnrollment.user_id == user.id,
                    CurriculumUserEnrollment.track_id == t_id,
                )
            )
            if not existing_enrollment:
                enrollment = CurriculumUserEnrollment(
                    id=uuid.uuid4(),
                    user_id=user.id,
                    track_id=t_id,
                    status="active",
                    weekly_hours=hours,
                    start_date=datetime.now(UTC) - timedelta(weeks=current_week),
                    skipped_module_ids=skipped_mods,
                    condensed_module_ids=[],
                    saved_weeks=len(skipped_mods) * 3,
                    is_sample=True,
                )
                session.add(enrollment)
                await session.flush()

                # Mark some item progress as completed for current_week items
                weeks = (
                    await session.scalars(
                        select(CurriculumModuleWeek)
                        .join(CurriculumModule)
                        .join(CurriculumTrackModule)
                        .where(CurriculumTrackModule.track_id == t_id)
                        .order_by(CurriculumTrackModule.order_index, CurriculumModuleWeek.week_no)
                        .limit(current_week)
                    )
                ).all()

                for w in weeks:
                    items = (
                        await session.scalars(
                            select(CurriculumWeekItem).where(CurriculumWeekItem.week_id == w.id)
                        )
                    ).all()
                    for item in items:
                        prog = CurriculumUserItemProgress(
                            id=uuid.uuid4(),
                            enrollment_id=enrollment.id,
                            user_id=user.id,
                            item_id=item.id,
                            status="completed",
                            completed_at=datetime.now(UTC) - timedelta(days=2),
                            score=90.0,
                            time_spent_seconds=1200,
                            payload={"verified": True},
                        )
                        session.add(prog)

    await session.commit()
    print("Seed students and enrollments created successfully.")


async def main():
    async with SessionLocal() as session:
        await seed_curriculum_from_yaml(session)
        await seed_students_and_enrollments(session)
    print("=== SEED CURRICULUM CATALOG COMPLETE! ===")


if __name__ == "__main__":
    asyncio.run(main())
