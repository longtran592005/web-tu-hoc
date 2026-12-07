"""Seed dữ liệu mốc 4: ADAPT (học thích ứng, sơ đồ kiến thức, placement, roadmap, career).

Idempotent: chạy lại an toàn, mọi bản ghi đều gắn `is_sample=True`.
Chạy: python scripts/seed_adapt_data.py
"""

from __future__ import annotations

import asyncio
import json
import random
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.models import (
    CareerMatchRecord,
    CareerSurveyQuestionRecord,
    CareerSurveyRecord,
    CareerTrackRecord,
    ConceptEdge,
    ConceptMastery,
    LearningEventRecord,
    PlacementAttempt,
    PlacementResult,
    PlacementTest,
    RoadmapGoal,
    RoadmapItemRecord,
    RoadmapPath,
    User,
)
from app.services.knowledge_gaps import assert_acyclic
from app.services.mastery import MasteryEvidence, classify_mastery

SEED_DIR = ROOT / "seed_data"


async def seed_concept_edges(db: AsyncSession) -> int:
    path = SEED_DIR / "concept_relations.json"
    if not path.exists():
        return 0
    relations: list[dict[str, str]] = json.loads(path.read_text(encoding="utf-8"))
    assert_acyclic(relations)

    created = 0
    for rel in relations:
        src = rel.get("source") or rel.get("sourceId", "")
        tgt = rel.get("target") or rel.get("targetId", "")
        kind = rel.get("kind") or rel.get("type", "prerequisite")
        label = rel.get("label", "tiên quyết của")
        existing = await db.scalar(
            select(ConceptEdge).where(
                ConceptEdge.source_concept_id == src,
                ConceptEdge.target_concept_id == tgt,
                ConceptEdge.kind == kind,
            )
        )
        if not existing:
            edge = ConceptEdge(
                source_concept_id=src,
                target_concept_id=tgt,
                kind=kind,
                label=label,
                is_sample=True,
            )
            db.add(edge)
            created += 1
    return created


async def seed_placement_tests(db: AsyncSession) -> int:
    tests = [
        {
            "id": "plt_crs_c",
            "course_id": "crs_c",
            "title": "Kiểm tra đầu vào: Lập trình C",
            "description": "Đánh giá kiến thức nền tảng về C, cú pháp, con trỏ và bộ nhớ.",
            "total_questions": 10,
            "estimated_minutes": 20,
        },
        {
            "id": "plt_crs_dsa",
            "course_id": "crs_dsa",
            "title": "Kiểm tra đầu vào: Cấu trúc dữ liệu & Giải thuật",
            "description": "Đánh giá năng lực về cấu trúc dữ liệu, độ phức tạp và thuật toán sắp xếp, đồ thị.",
            "total_questions": 10,
            "estimated_minutes": 20,
        },
        {
            "id": "plt_crs_db",
            "course_id": "crs_db",
            "title": "Kiểm tra đầu vào: Cơ sở dữ liệu",
            "description": "Đánh giá kiến thức về SQL, thiết kế lược đồ, chuẩn hoá và giao dịch.",
            "total_questions": 10,
            "estimated_minutes": 20,
        },
    ]
    created = 0
    for t in tests:
        existing = await db.get(PlacementTest, t["id"])
        if not existing:
            pt = PlacementTest(
                id=t["id"],
                course_id=t["course_id"],
                title=t["title"],
                description=t["description"],
                total_questions=t["total_questions"],
                estimated_minutes=t["estimated_minutes"],
                is_sample=True,
            )
            db.add(pt)
            created += 1
    return created


async def seed_roadmap_goals(db: AsyncSession) -> int:
    path = SEED_DIR / "roadmap_goals.json"
    if not path.exists():
        return 0
    goals = json.loads(path.read_text(encoding="utf-8"))
    created = 0
    for g in goals:
        gid = g.get("id") or g.get("goal")
        existing = await db.get(RoadmapGoal, gid)
        if not existing:
            rg = RoadmapGoal(
                id=gid,
                label=g.get("label", gid),
                description=g.get("description", ""),
                course_ids=g.get("courseIds", []),
                concept_ids=g.get("conceptIds", []),
                skills=g.get("skills", []),
                suggested_weekly_minutes=g.get("suggestedWeeklyMinutes", 360),
                is_sample=True,
            )
            db.add(rg)
            created += 1
    return created


async def seed_career_tracks(db: AsyncSession) -> int:
    tracks_path = SEED_DIR / "career_tracks.json"
    req_path = SEED_DIR / "career_required_concepts.json"
    if not tracks_path.exists():
        return 0
    tracks = json.loads(tracks_path.read_text(encoding="utf-8"))
    req_map = json.loads(req_path.read_text(encoding="utf-8")) if req_path.exists() else {}

    created = 0
    for idx, t in enumerate(tracks):
        tid = t["id"]
        existing = await db.get(CareerTrackRecord, tid)
        if not existing:
            rec = CareerTrackRecord(
                id=tid,
                name=t.get("name", tid),
                description=t.get("description", ""),
                icon=t.get("icon", "briefcase"),
                color_hex=t.get("colorHex", "#2563eb"),
                core_skills=t.get("coreSkills", []),
                salary_range=t.get("salaryRange", ""),
                demand_level=t.get("demandLevel", "high"),
                typical_roles=t.get("typicalRoles", []),
                required_concept_ids=req_map.get(tid, []),
                order_index=idx,
                is_sample=True,
            )
            db.add(rec)
            created += 1
    return created


async def seed_career_questions(db: AsyncSession) -> int:
    path = SEED_DIR / "career_questions.json"
    if not path.exists():
        return 0
    questions = json.loads(path.read_text(encoding="utf-8"))
    created = 0
    for idx, q in enumerate(questions):
        qid = q["id"]
        existing = await db.get(CareerSurveyQuestionRecord, qid)
        if not existing:
            rec = CareerSurveyQuestionRecord(
                id=qid,
                question=q.get("question", ""),
                type=q.get("type", "multiple"),
                options=q.get("options", []),
                order_index=q.get("orderIndex", idx),
                is_sample=True,
            )
            db.add(rec)
            created += 1
    return created


async def seed_mastery_and_student_data(db: AsyncSession) -> None:
    concepts_path = SEED_DIR / "concepts_full.json"
    if not concepts_path.exists():
        return
    concepts = json.loads(concepts_path.read_text(encoding="utf-8"))
    concept_ids = [c["id"] for c in concepts]

    res = await db.execute(select(User).where(User.role == "student"))
    students = res.scalars().all()
    if not students:
        return

    now = datetime.now(UTC)
    rng = random.Random(42)

    mastery_count = 0
    for s_idx, student in enumerate(students):
        num_cpts = 35 + (s_idx % 25)
        chosen_cpts = rng.sample(concept_ids, min(num_cpts, len(concept_ids)))

        for c_idx, cid in enumerate(chosen_cpts):
            existing = await db.scalar(
                select(ConceptMastery).where(
                    ConceptMastery.user_id == student.id,
                    ConceptMastery.concept_id == cid,
                )
            )
            if existing:
                continue

            seed_val = (s_idx * 17 + c_idx * 23) % 100
            if seed_val < 35:
                score = 80.0 + (seed_val % 20)
            elif seed_val < 75:
                score = 45.0 + (seed_val % 35)
            else:
                score = 15.0 + (seed_val % 30)

            days_ago = (s_idx + c_idx) % 30
            act_date = now - timedelta(days=days_ago)

            evidence = MasteryEvidence(
                quiz_accuracy=score / 100.0,
                quiz_attempts=1 + (seed_val % 4),
                flashcard_retention=min(1.0, score / 100.0 + 0.05),
                flashcard_reviews=5 + (seed_val % 15),
                coverage_ratio=min(1.0, (score + 10) / 100.0),
                placement_score=score / 100.0 if seed_val % 3 == 0 else None,
                last_activity_at=act_date.isoformat(),
            )
            level = classify_mastery(int(score), evidence)

            cm = ConceptMastery(
                user_id=student.id,
                concept_id=cid,
                level=level,
                score=int(score),
                quiz_accuracy=score / 100.0,
                quiz_attempts=1 + (seed_val % 4),
                flashcard_retention=min(1.0, score / 100.0 + 0.05),
                flashcard_reviews=5 + (seed_val % 15),
                coverage_ratio=min(1.0, (score + 10) / 100.0),
                placement_score=score if seed_val % 3 == 0 else None,
                last_activity_at=act_date,
                weak_signals=["slow_response"] if score < 45 else [],
                computed_at=now,
                is_sample=True,
            )
            db.add(cm)
            mastery_count += 1

    target_students = [s for s in students if s.student_code in ("2300001", "2300273")]
    for student in target_students:
        for tid, _cid in [
            ("plt_crs_dsa", "crs_dsa"),
            ("plt_crs_db", "crs_db"),
        ]:
            att_id = f"att_{tid}_{student.student_code}"
            existing_att = await db.get(PlacementAttempt, att_id)
            if not existing_att:
                att = PlacementAttempt(
                    id=att_id,
                    test_id=tid,
                    user_id=student.id,
                    status="submitted",
                    current_question_id=None,
                    answers=[
                        {
                            "questionId": "q1",
                            "selectedOptionIds": ["opt_1"],
                            "timeSpentSeconds": 25,
                            "flagged": False,
                        },
                        {
                            "questionId": "q2",
                            "selectedOptionIds": ["opt_2"],
                            "timeSpentSeconds": 30,
                            "flagged": False,
                        },
                    ],
                    remaining_seconds=120,
                    started_at=now - timedelta(days=10),
                    completed_at=now - timedelta(days=10, minutes=-18),
                    is_sample=True,
                )
                db.add(att)

            pres = await db.scalar(
                select(PlacementResult).where(
                    PlacementResult.test_id == tid,
                    PlacementResult.user_id == student.id,
                )
            )
            if not pres:
                pres = PlacementResult(
                    test_id=tid,
                    user_id=student.id,
                    attempt_id=att_id,
                    score=7.0,
                    max_score=10.0,
                    percentage=70.0,
                    level="intermediate",
                    topic_scores=[
                        {"topic": "Cây nhị phân", "correct": 2, "total": 2, "percentage": 100.0},
                        {"topic": "Đồ thị", "correct": 1, "total": 3, "percentage": 33.3},
                    ],
                    weak_topics=["Đồ thị"],
                    strong_topics=["Cây nhị phân"],
                    weaknesses=[
                        {
                            "topic": "Đồ thị",
                            "percentage": 33.3,
                            "reason": "Đúng 1/3 câu về Đồ thị.",
                            "suggestedDocuments": [],
                            "conceptIds": ["cpt_dsa_graph"],
                        }
                    ],
                    estimated_total_minutes=240,
                    recommended_weekly_minutes=60,
                    completed_at=now - timedelta(days=10, minutes=-18),
                    is_sample=True,
                )
                db.add(pres)

        r_id = f"path_demo_{student.student_code}"
        existing_path = await db.get(RoadmapPath, r_id)
        if not existing_path:
            rp = RoadmapPath(
                id=r_id,
                user_id=student.id,
                goal="pass-course",
                title="Lộ trình cá nhân hoá: CTDL & GT",
                description="Lộ trình tập trung củng cố kiến thức trọng tâm CTDL & GT",
                status="in_progress",
                weekly_minutes=360,
                start_date=(now - timedelta(days=8)).strftime("%Y-%m-%d"),
                target_date=(now + timedelta(days=60)).strftime("%Y-%m-%d"),
                total_minutes=530,
                completed_minutes=170,
                progress_percent=32.0,
                skills=["Cấu trúc dữ liệu", "Giải thuật"],
                placement_test_id="plt_crs_dsa",
                is_sample=True,
            )
            db.add(rp)
            await db.flush()

            items = [
                ("cpt_dsa_complexity", "Độ phức tạp thuật toán", 1, 1, 90, True),
                ("cpt_dsa_list", "Danh sách liên kết", 1, 2, 80, True),
                ("cpt_dsa_stack_queue", "Ngăn xếp & Hàng đợi", 2, 3, 100, False),
                ("cpt_dsa_bst", "Cây tìm kiếm nhị phân", 2, 4, 120, False),
                ("cpt_dsa_graph", "Đồ thị cơ bản (điểm yếu cần vá)", 3, 5, 150, False),
            ]
            for idx, (c_id, title, week, order, mins, comp) in enumerate(items):
                item = RoadmapItemRecord(
                    id=f"item_{student.student_code}_{idx + 1}",
                    path_id=r_id,
                    milestone_week=week,
                    milestone_title=f"Tuần {week}: Nền tảng",
                    concept_id=c_id,
                    type="concept",
                    title=title,
                    description=f"Học và ôn tập {title}",
                    estimated_minutes=mins,
                    status="completed" if comp else "not_started",
                    order_index=order,
                    target_url=f"/library?concept={c_id}",
                    course_id="crs_dsa",
                    course_name="Cấu trúc dữ liệu & Giải thuật",
                    addresses_weakness="Đồ thị" if c_id == "cpt_dsa_graph" else None,
                    completed=comp,
                    required=True,
                    completed_at=now - timedelta(days=5) if comp else None,
                    is_sample=True,
                )
                db.add(item)

        existing_survey = await db.scalar(
            select(CareerSurveyRecord).where(CareerSurveyRecord.user_id == student.id)
        )
        if not existing_survey:
            cs = CareerSurveyRecord(
                user_id=student.id,
                status="completed",
                answers=[
                    {"questionId": "cq_01", "selectedOptionId": "cq_01_a"},
                    {"questionId": "cq_02", "selectedOptionId": "cq_02_b"},
                    {"questionId": "cq_03", "selectedOptionId": "cq_03_a"},
                ],
                completed_at=now - timedelta(days=5),
                is_sample=True,
            )
            db.add(cs)

        existing_match = await db.scalar(
            select(CareerMatchRecord).where(
                CareerMatchRecord.user_id == student.id,
                CareerMatchRecord.track_id == "frontend",
            )
        )
        if not existing_match:
            cmatch = CareerMatchRecord(
                user_id=student.id,
                track_id="frontend",
                fit_score=85,
                interest_score=90,
                mastery_score=80,
                reasons=[
                    "Sở thích phù hợp với lập trình giao diện Web",
                    "Năng lực HTML/CSS/JS tốt",
                ],
                missing_skills=["React nâng cao"],
                is_sample=True,
            )
            db.add(cmatch)

        for lev_idx in range(3):
            lev_id = f"lev_sample_{student.student_code}_{lev_idx}"
            existing_lev = await db.get(LearningEventRecord, lev_id)
            if not existing_lev:
                lev = LearningEventRecord(
                    id=lev_id,
                    user_id=student.id,
                    type="quiz-submit"
                    if lev_idx == 0
                    else ("placement-complete" if lev_idx == 1 else "roadmap-item-complete"),
                    course_id="crs_dsa",
                    concept_ids=["cpt_dsa_graph"],
                    minutes=15 + lev_idx * 5,
                    payload={"percentage": 75},
                    occurred_at=now - timedelta(days=lev_idx + 1),
                    processed=False,
                    is_sample=True,
                )
                db.add(lev)


async def seed_adapt_data() -> None:
    async with SessionLocal() as db:
        edges_count = await seed_concept_edges(db)
        tests_count = await seed_placement_tests(db)
        goals_count = await seed_roadmap_goals(db)
        tracks_count = await seed_career_tracks(db)
        questions_count = await seed_career_questions(db)
        await db.commit()

        await seed_mastery_and_student_data(db)
        await db.commit()

        print(
            f"[seed_adapt_data] edges={edges_count}, tests={tests_count}, goals={goals_count}, tracks={tracks_count}, questions={questions_count}"
        )
        print("[seed_adapt_data] Hoàn tất.")


def main() -> None:
    if settings.is_production:
        print("[seed_adapt_data] TỪ CHỐI chạy trong production.", file=sys.stderr)
        sys.exit(2)
    asyncio.run(seed_adapt_data())


if __name__ == "__main__":
    main()
