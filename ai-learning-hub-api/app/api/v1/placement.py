"""Bộ định tuyến Bài kiểm tra đầu vào thích ứng (mốc 4, mục 3) — API thật."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import DB, CurrentUser
from app.models.models import (
    Concept,
    ConceptMastery,
    Course,
    LearningEventRecord,
    PlacementAttempt,
    PlacementResult,
    PlacementTest,
    QuizQuestion,
)
from app.services.mastery import MasteryEvidence, classify_mastery
from app.services.placement import (
    PlacementConfig,
    compute_placement_outcome,
    decide_track_placement,
    select_next_question,
)

router = APIRouter(prefix="/placement", tags=["placement"])

ROOT = Path(__file__).resolve().parents[3]
SEED_DIR = ROOT / "seed_data"


def _deduct_start_level(percentage: float) -> str:
    if percentage >= 80:
        return "advanced"
    if percentage >= 45:
        return "intermediate"
    return "basic"


async def _get_question_pool(
    db: AsyncSession, course_id: str, test_id: str | None = None
) -> list[dict[str, Any]]:
    # Ưu tiên bộ câu hỏi theo test_id (pt_web, pt_aiml, ...), fallback theo course_id
    db_questions: list[QuizQuestion] = []
    if test_id:
        res_t = await db.execute(
            select(QuizQuestion).where(
                QuizQuestion.is_sample.is_(False),
                QuizQuestion.quiz_id == test_id,
            )
        )
        db_questions = list(res_t.scalars().all())
    if len(db_questions) < 5:
        res = await db.execute(
            select(QuizQuestion).where(
                QuizQuestion.is_sample.is_(False),
                (QuizQuestion.course_id == course_id) | (QuizQuestion.quiz_id == f"bank_{course_id}"),
            )
        )
        db_questions = list(res.scalars().all())
    if db_questions and len(db_questions) >= 5:
        return [
            {
                "id": q.id,
                "quizId": q.quiz_id,
                "courseId": q.course_id or course_id,
                "content": q.content,
                "codeSnippet": q.code_snippet,
                "codeLanguage": q.code_language or ("python" if q.code_snippet else None),
                "moduleCode": q.topic.split(":", 1)[1] if q.topic and ":" in q.topic else None,
                "type": q.type,
                "options": q.options,
                "explanation": q.explanation,
                "difficulty": q.difficulty,
                "topic": q.topic or "Chủ đề chung",
                "conceptId": q.concept_id,
                "points": q.points,
                "suggestedSeconds": q.suggested_seconds,
            }
            for q in db_questions
        ]

    # Fallback to seed_data/quiz_questions.json
    path = SEED_DIR / "quiz_questions.json"
    if path.exists():
        data = json.loads(path.read_text(encoding="utf-8"))
        questions = data.get("questions", [])
        pool = [
            q
            for q in questions
            if q.get("quizId") == f"bank_{course_id}" or q.get("courseId") == course_id
        ]
        if pool:
            return pool
    return []


def _format_test(
    test: PlacementTest,
    course_name: str,
    result: PlacementResult | None,
    draft: PlacementAttempt | None,
) -> dict[str, Any]:
    stat = "not-started"
    last_score = None
    last_completed = None
    start_level = "basic"

    if result:
        stat = "completed"
        last_score = result.percentage
        last_completed = result.completed_at.isoformat() if result.completed_at else None
        start_level = _deduct_start_level(result.percentage)
    elif draft and draft.status == "in-progress":
        stat = "in-progress"

    return {
        "id": test.id,
        "courseId": test.course_id,
        "courseName": course_name,
        "title": test.title,
        "description": test.description or "",
        "questionCount": test.total_questions,
        "durationMinutes": test.estimated_minutes,
        "topics": [],
        "status": stat,
        "lastScore": last_score,
        "lastCompletedAt": last_completed,
        "suggestedStartLevel": start_level,
    }


def _format_result(res: PlacementResult, course_name: str) -> dict[str, Any]:
    return {
        "id": str(res.id),
        "testId": res.test_id,
        "courseId": getattr(res, "course_id", None) or "crs_dsa",
        "courseName": course_name,
        "score": res.score,
        "maxScore": res.max_score,
        "percentage": res.percentage,
        "level": res.level,
        "completedAt": res.completed_at.isoformat()
        if res.completed_at
        else datetime.now(UTC).isoformat(),
        "topicScores": res.topic_scores or [],
        "weakTopics": res.weak_topics or [],
        "strongTopics": res.strong_topics or [],
        "weaknesses": res.weaknesses or [],
        "estimatedTotalMinutes": res.estimated_total_minutes,
        "recommendedWeeklyMinutes": res.recommended_weekly_minutes,
    }


@router.get("/tests")
async def list_tests(db: DB, current_user: CurrentUser) -> list[dict[str, Any]]:
    stmt = select(PlacementTest, Course).outerjoin(Course, PlacementTest.course_id == Course.id)
    res = await db.execute(stmt)
    tests = res.all()

    out: list[dict[str, Any]] = []
    for test, course in tests:
        # Check result
        r_res = await db.execute(
            select(PlacementResult)
            .where(
                PlacementResult.test_id == test.id,
                PlacementResult.user_id == current_user.id,
            )
            .order_by(desc(PlacementResult.completed_at))
        )
        result = r_res.scalars().first()

        # Check in-progress draft
        d_res = await db.execute(
            select(PlacementAttempt)
            .where(
                PlacementAttempt.test_id == test.id,
                PlacementAttempt.user_id == current_user.id,
                PlacementAttempt.status == "in-progress",
            )
            .order_by(desc(PlacementAttempt.started_at))
        )
        draft = d_res.scalars().first()

        cname = course.name if course else "Môn học"
        out.append(_format_test(test, cname, result, draft))
    return out


@router.get("/tests/{test_id}")
async def get_test(test_id: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    stmt = (
        select(PlacementTest, Course)
        .outerjoin(Course, PlacementTest.course_id == Course.id)
        .where(PlacementTest.id == test_id)
    )
    res = await db.execute(stmt)
    row = res.first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài kiểm tra."
        )
    test, course = row

    r_res = await db.execute(
        select(PlacementResult)
        .where(
            PlacementResult.test_id == test.id,
            PlacementResult.user_id == current_user.id,
        )
        .order_by(desc(PlacementResult.completed_at))
    )
    result = r_res.scalars().first()

    d_res = await db.execute(
        select(PlacementAttempt)
        .where(
            PlacementAttempt.test_id == test.id,
            PlacementAttempt.user_id == current_user.id,
            PlacementAttempt.status == "in-progress",
        )
        .order_by(desc(PlacementAttempt.started_at))
    )
    draft = d_res.scalars().first()

    cname = course.name if course else "Môn học"
    return _format_test(test, cname, result, draft)


class StartSessionPayload(BaseModel):
    testId: str | None = None
    test_id: str | None = None


@router.post("/sessions")
async def create_session(
    payload: StartSessionPayload, db: DB, current_user: CurrentUser
) -> dict[str, Any]:
    tid = payload.testId or payload.test_id or "test_c_01"
    return await start_test(tid, db, current_user)


@router.post("/tests/{test_id}/start")
async def start_test(test_id: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    stmt = (
        select(PlacementTest, Course)
        .outerjoin(Course, PlacementTest.course_id == Course.id)
        .where(PlacementTest.id == test_id)
    )
    res = await db.execute(stmt)
    row = res.first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài kiểm tra."
        )
    test, course = row

    # Tìm attempt đang dở
    d_res = await db.execute(
        select(PlacementAttempt)
        .where(
            PlacementAttempt.test_id == test_id,
            PlacementAttempt.user_id == current_user.id,
            PlacementAttempt.status == "in-progress",
        )
        .order_by(desc(PlacementAttempt.started_at))
    )
    attempt = d_res.scalars().first()

    now = datetime.now(UTC)
    if not attempt:
        attempt_id = f"att_{uuid.uuid4().hex[:12]}"
        attempt = PlacementAttempt(
            id=attempt_id,
            test_id=test_id,
            user_id=current_user.id,
            status="in-progress",
            current_question_id=None,
            answers=[],
            remaining_seconds=test.estimated_minutes * 60,
            started_at=now,
            is_sample=False,
        )
        db.add(attempt)
        await db.commit()
        await db.refresh(attempt)

    pool = await _get_question_pool(db, test.course_id)
    cname = course.name if course else "Môn học"

    return {
        "attemptId": attempt.id,
        "test": _format_test(test, cname, None, attempt),
        "questions": pool,
        "startedAt": attempt.started_at.isoformat() if attempt.started_at else now.isoformat(),
        "remainingSeconds": attempt.remaining_seconds,
        "history": attempt.answers or [],
    }


class NextQuestionPayload(BaseModel):
    answers: list[dict[str, Any]] = []


@router.post("/attempts/{attempt_id}/next")
async def next_question(
    attempt_id: str,
    payload: NextQuestionPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any] | None:
    att_res = await db.execute(
        select(PlacementAttempt).where(
            PlacementAttempt.id == attempt_id,
            PlacementAttempt.user_id == current_user.id,
        )
    )
    attempt = att_res.scalar_one_or_none()
    if not attempt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phiên làm bài."
        )

    test = await db.get(PlacementTest, attempt.test_id)
    if not test:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài kiểm tra."
        )

    pool = await _get_question_pool(db, test.course_id, test_id=test.id)
    target = min(len(pool), max(int(test.total_questions or 20), 20)) if pool else 10
    all_topics = {q.get("topic") for q in pool if q.get("topic")}
    cfg = PlacementConfig(
        max_questions=target,
        min_questions=target,
        topic_coverage_target=max(1, len(all_topics)),
    )
    return select_next_question(pool, payload.answers, config=cfg)


class SaveProgressPayload(BaseModel):
    answers: list[dict[str, Any]]
    remainingSeconds: int


@router.put("/attempts/{attempt_id}/progress")
async def save_progress(
    attempt_id: str,
    payload: SaveProgressPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    att_res = await db.execute(
        select(PlacementAttempt).where(
            PlacementAttempt.id == attempt_id,
            PlacementAttempt.user_id == current_user.id,
        )
    )
    attempt = att_res.scalar_one_or_none()
    if not attempt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phiên làm bài."
        )

    attempt.answers = payload.answers
    attempt.remaining_seconds = payload.remainingSeconds
    await db.commit()
    return {"success": True}


class SubmitPayload(BaseModel):
    answers: list[dict[str, Any]]
    durationSeconds: int


@router.post("/sessions/{attempt_id}/submit")
@router.post("/attempts/{attempt_id}/submit")
async def submit_attempt(
    attempt_id: str,
    payload: SubmitPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    att_res = await db.execute(
        select(PlacementAttempt).where(
            PlacementAttempt.id == attempt_id,
            PlacementAttempt.user_id == current_user.id,
        )
    )
    attempt = att_res.scalar_one_or_none()
    if not attempt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phiên làm bài."
        )

    test = await db.get(PlacementTest, attempt.test_id)
    if not test:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài kiểm tra."
        )

    course = await db.get(Course, test.course_id)
    cname = course.name if course else "Môn học"

    pool = await _get_question_pool(db, test.course_id, test_id=test.id)

    # Lấy estimated minutes theo concept để tính outcome
    c_res = await db.execute(select(Concept).where(Concept.course_id == test.course_id))
    concepts = c_res.scalars().all()
    minutes_map = {c.id: getattr(c, "estimated_minutes", 60) or 60 for c in concepts}

    outcome = compute_placement_outcome(pool, payload.answers, {"minutesByConcept": minutes_map})

    # Cập nhật attempt
    now = datetime.now(UTC)
    attempt.status = "submitted"
    attempt.completed_at = now
    attempt.answers = payload.answers
    attempt.remaining_seconds = 0

    # Lưu PlacementResult
    pres = PlacementResult(
        test_id=test.id,
        user_id=current_user.id,
        attempt_id=attempt.id,
        score=float(outcome.score),
        max_score=float(outcome.max_score),
        percentage=outcome.percentage,
        level=outcome.level,
        topic_scores=[
            {
                "topic": ts.topic,
                "correct": ts.correct,
                "total": ts.total,
                "percentage": ts.percentage,
            }
            for ts in outcome.topic_scores
        ],
        weak_topics=outcome.weak_topics,
        strong_topics=outcome.strong_topics,
        weaknesses=[
            {
                "topic": w.topic,
                "percentage": round(w.accuracy * 100, 1),
                "reason": f"Đúng {round(w.accuracy * w.total)}/{w.total} câu về '{w.topic}'.",
                "suggestedDocuments": [],
                "conceptIds": w.concept_ids,
            }
            for w in outcome.weaknesses
        ],
        estimated_total_minutes=outcome.estimated_total_minutes,
        recommended_weekly_minutes=outcome.recommended_weekly_minutes,
        completed_at=now,
        is_sample=False,
    )
    db.add(pres)

    # Cập nhật Mastery cho các concept liên quan (chỉ các concept tồn tại trong bảng concepts)
    valid_concept_ids = {c.id for c in concepts}
    for w in outcome.weaknesses:
        for cid in w.concept_ids:
            if cid not in valid_concept_ids:
                continue
            cm_res = await db.execute(
                select(ConceptMastery).where(
                    ConceptMastery.user_id == current_user.id,
                    ConceptMastery.concept_id == cid,
                )
            )
            cm = cm_res.scalar_one_or_none()
            score_val = round(w.accuracy * 100)
            if cm:
                cm.placement_score = score_val / 100.0
                cm.score = int((cm.score + score_val) / 2)
                cm.level = classify_mastery(
                    cm.score, MasteryEvidence(placement_score=score_val / 100.0)
                )
            else:
                cm = ConceptMastery(
                    user_id=current_user.id,
                    concept_id=cid,
                    level=classify_mastery(
                        score_val, MasteryEvidence(placement_score=score_val / 100.0)
                    ),
                    score=score_val,
                    placement_score=score_val / 100.0,
                    last_activity_at=now,
                    is_sample=False,
                )
                db.add(cm)

    # Ghi nhận learning event
    all_concept_ids = list({cid for w in outcome.weaknesses for cid in w.concept_ids})
    lev = LearningEventRecord(
        id=f"lev_{uuid.uuid4().hex[:12]}",
        user_id=current_user.id,
        type="placement-complete",
        course_id=test.course_id,
        concept_ids=all_concept_ids,
        minutes=max(1, payload.durationSeconds // 60),
        payload={"percentage": outcome.percentage, "level": outcome.level},
        occurred_at=now,
        is_sample=False,
    )
    db.add(lev)

    await db.commit()
    await db.refresh(pres)

    res_payload = _format_result(pres, cname)
    if test.id.startswith("pt_"):
        from sqlalchemy.orm import selectinload  # noqa: PLC0415
        from app.models.curriculum import (  # noqa: PLC0415
            CurriculumModulePrerequisite,
            CurriculumTrack,
            CurriculumTrackModule,
        )
        from app.models.models import AppSetting  # noqa: PLC0415

        tcode = test.id.removeprefix("pt_").upper()
        trk = await db.scalar(
            select(CurriculumTrack)
            .where(CurriculumTrack.code == tcode)
            .options(selectinload(CurriculumTrack.track_modules).selectinload(CurriculumTrackModule.module))
        )
        if trk:
            ordered = [
                {"code": tm.module.code, "title": tm.module.title}
                for tm in sorted(trk.track_modules, key=lambda x: x.order_index)
                if tm.module
            ]
            mod_ids = [tm.module.id for tm in trk.track_modules if tm.module]
            id_to_code = {tm.module.id: tm.module.code for tm in trk.track_modules if tm.module}
            prereqs = (
                await db.scalars(
                    select(CurriculumModulePrerequisite).where(
                        CurriculumModulePrerequisite.from_module_id.in_(mod_ids),
                        CurriculumModulePrerequisite.to_module_id.in_(mod_ids),
                    )
                )
            ).all() if mod_ids else []
            edges = [(id_to_code[p.from_module_id], id_to_code[p.to_module_id]) for p in prereqs if p.from_module_id in id_to_code and p.to_module_id in id_to_code]
            q_by_id = {q["id"]: q for q in pool}
            mod_counts: dict[str, dict[str, float]] = {}
            for ans in payload.answers:
                qid = ans.get("questionId") or ans.get("question_id")
                q = q_by_id.get(str(qid))
                if not q or not q.get("moduleCode"):
                    continue
                mc = str(q["moduleCode"])
                rec = mod_counts.setdefault(mc, {"correct": 0.0, "total": 0.0, "percentage": 0.0})
                rec["total"] += 1.0
                correct_ids = {str(o["id"]) for o in (q.get("options") or []) if o.get("isCorrect")}
                chosen = {str(x) for x in (ans.get("selectedOptionIds") or [])}
                if chosen and chosen == correct_ids:
                    rec["correct"] += 1.0
            for rec in mod_counts.values():
                rec["percentage"] = round(rec["correct"] / rec["total"] * 100.0, 1) if rec["total"] > 0 else 0.0
            ob_row = await db.scalar(select(AppSetting).where(AppSetting.key == "onboarding_defaults"))
            skip_thr = float((ob_row.value or {}).get("placementSkipThresholdPct", 75)) if ob_row and isinstance(ob_row.value, dict) else 75.0
            res_payload["trackDecision"] = decide_track_placement(ordered, edges, mod_counts, skip_threshold=skip_thr)

    return {
        "result": res_payload,
        "generatedBy": "rules",
    }


@router.get("/tests/{test_id}/result")
async def get_test_result(
    test_id: str,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any] | None:
    test = await db.get(PlacementTest, test_id)
    if not test:
        return None
    course = await db.get(Course, test.course_id)
    cname = course.name if course else "Môn học"

    r_res = await db.execute(
        select(PlacementResult)
        .where(
            PlacementResult.test_id == test_id,
            PlacementResult.user_id == current_user.id,
        )
        .order_by(desc(PlacementResult.completed_at))
    )
    res = r_res.scalars().first()
    if not res:
        return None
    return _format_result(res, cname)


@router.get("/results")
async def list_results(db: DB, current_user: CurrentUser) -> list[dict[str, Any]]:
    r_res = await db.execute(
        select(PlacementResult)
        .where(PlacementResult.user_id == current_user.id)
        .order_by(desc(PlacementResult.completed_at))
    )
    results = r_res.scalars().all()
    out: list[dict[str, Any]] = []
    for r in results:
        test = await db.get(PlacementTest, r.test_id)
        cname = "Môn học"
        if test:
            course = await db.get(Course, test.course_id)
            if course:
                cname = course.name
        out.append(_format_result(r, cname))
    return out
