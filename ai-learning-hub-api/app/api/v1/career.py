"""Bộ định tuyến Cố vấn nghề nghiệp (mốc 4, mục 6) — API thật."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any, cast

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import desc, select

from app.api.deps import DB, CurrentUser
from app.api.v1.roadmap import _format_milestones_and_path
from app.core.errors import APIError
from app.models.models import (
    CareerMatchRecord,
    CareerSurveyQuestionRecord,
    CareerSurveyRecord,
    CareerTrackRecord,
    Concept,
    ConceptMastery,
    LearningEventRecord,
    RoadmapItemRecord,
    RoadmapPath,
)
from app.services.career import (
    build_career_matches,
    confidence_label,
)

router = APIRouter(prefix="/career", tags=["career"])

ROOT = Path(__file__).resolve().parents[3]
SEED_DIR = ROOT / "seed_data"


def _format_track(tr: CareerTrackRecord) -> dict[str, Any]:
    return {
        "id": tr.id,
        "name": tr.name,
        "description": tr.description or "",
        "icon": tr.icon or "briefcase",
        "colorHex": tr.color_hex or "#2563eb",
        "coreSkills": tr.core_skills or [],
        "salaryRange": tr.salary_range or "",
        "demandLevel": tr.demand_level or "high",
        "typicalRoles": tr.typical_roles or [],
    }


def _format_match(m: Any, track: CareerTrackRecord | None = None) -> dict[str, Any]:
    if isinstance(m, CareerMatchRecord):
        t_name = track.name if track else m.track_id
        t_desc = (track.description or "") if track else ""
        t_color = (track.color_hex or "#2563eb") if track else "#2563eb"
        t_icon = (track.icon or "briefcase") if track else "briefcase"
        t_demand = (track.demand_level or "high") if track else "high"
        t_skills = (track.core_skills or []) if track else []

        missing_out = []
        for ms in (m.missing_skills or []):
            if isinstance(ms, str):
                missing_out.append({"skill": ms, "gapLevel": "medium", "conceptIds": []})
            elif isinstance(ms, dict):
                missing_out.append(ms)
            else:
                missing_out.append({
                    "skill": getattr(ms, "skill", str(ms)),
                    "gapLevel": getattr(ms, "gap_level", "medium"),
                    "conceptIds": getattr(ms, "concept_ids", []),
                })

        track_dict = {
            "id": m.track_id,
            "name": t_name,
            "description": t_desc,
            "icon": t_icon,
            "colorHex": t_color,
            "coreSkills": t_skills,
            "demandLevel": t_demand,
        }
        return {
            "trackId": m.track_id,
            "trackName": t_name,
            "description": t_desc,
            "colorHex": t_color,
            "icon": t_icon,
            "demandLevel": t_demand,
            "track": track_dict,
            "fitScore": m.fit_score,
            "interestScore": m.interest_score,
            "masteryScore": m.mastery_score,
            "reasons": m.reasons or [],
            "missingSkills": missing_out,
        }

    track_dict = {
        "id": m.track_id,
        "name": m.track_name,
        "description": m.description,
        "icon": m.icon,
        "colorHex": m.color_hex,
        "coreSkills": getattr(m, "core_skills", []),
        "demandLevel": m.demand_level,
    }
    return {
        "trackId": m.track_id,
        "trackName": m.track_name,
        "description": m.description,
        "colorHex": m.color_hex,
        "icon": m.icon,
        "demandLevel": m.demand_level,
        "track": track_dict,
        "fitScore": m.fit_score,
        "interestScore": m.interest_score,
        "masteryScore": m.mastery_score,
        "reasons": m.reasons,
        "missingSkills": [
            {
                "skill": ms.skill,
                "gapLevel": ms.gap_level,
                "conceptIds": ms.concept_ids,
            }
            for ms in m.missing_skills
        ],
    }


@router.get("/tracks")
async def list_tracks(db: DB) -> list[dict[str, Any]]:
    res = await db.execute(select(CareerTrackRecord).order_by(CareerTrackRecord.order_index))
    tracks = res.scalars().all()
    if tracks:
        return [_format_track(t) for t in tracks]

    path = SEED_DIR / "career_tracks.json"
    if path.exists():
        return cast(list[dict[str, Any]], json.loads(path.read_text(encoding="utf-8")))
    return []


@router.get("/tracks/{track_id}")
async def get_track_detail(
    track_id: str,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    tr = await db.get(CareerTrackRecord, track_id)
    if not tr:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hướng nghề nghiệp."
        )

    # Get match for this user
    m_res = await db.execute(
        select(CareerMatchRecord).where(
            CareerMatchRecord.user_id == current_user.id,
            CareerMatchRecord.track_id == track_id,
        )
    )
    match_rec = m_res.scalar_one_or_none()

    # Get required concepts
    req_ids = tr.required_concept_ids or []
    c_res = await db.execute(select(Concept).where(Concept.id.in_(req_ids))) if req_ids else None
    concepts = c_res.scalars().all() if c_res else []

    m_res2 = (
        await db.execute(
            select(ConceptMastery).where(
                ConceptMastery.user_id == current_user.id,
                ConceptMastery.concept_id.in_(req_ids),
            )
        )
        if req_ids
        else None
    )
    mastery_map = {m.concept_id: m for m in (m_res2.scalars().all() if m_res2 else [])}

    req_concepts_out = []
    study_plan_minutes = 0
    missing_skills = []

    for c in concepts:
        m_entry = mastery_map.get(c.id)
        score = m_entry.score if m_entry else 0
        lvl = m_entry.level if m_entry else "not-started"
        mins = getattr(c, "estimated_minutes", 60) or 60
        req_concepts_out.append(
            {
                "conceptId": c.id,
                "name": c.name,
                "courseName": "Môn học",
                "level": lvl,
                "masteryScore": score,
                "estimatedMinutes": mins,
            }
        )
        if score < 75:
            study_plan_minutes += mins
            gap_lvl = "high" if score < 25 else ("medium" if score < 55 else "low")
            missing_skills.append(
                {
                    "skill": c.name,
                    "gapLevel": gap_lvl,
                    "conceptIds": [c.id],
                }
            )

    return {
        "track": _format_track(tr),
        "match": _format_match(match_rec) if match_rec else None,
        "requiredConcepts": req_concepts_out,
        "missingSkills": missing_skills,
        "studyPlanMinutes": study_plan_minutes,
    }


class TrackRoadmapPayload(BaseModel):
    trackId: str
    weeklyMinutes: int = 360


@router.post("/tracks/{track_id}/roadmap")
async def create_roadmap_for_track(
    track_id: str,
    payload: TrackRoadmapPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    tr = await db.get(CareerTrackRecord, track_id)
    if not tr:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hướng nghề nghiệp."
        )

    # Create learning path
    path_id = f"path_track_{track_id}_{uuid.uuid4().hex[:8]}"
    now = datetime.now(UTC)
    start_date = now.strftime("%Y-%m-%d")
    target_date = (now + timedelta(days=60)).strftime("%Y-%m-%d")

    rp = RoadmapPath(
        id=path_id,
        user_id=current_user.id,
        goal="web-internship"
        if "frontend" in track_id or "fullstack" in track_id
        else "pass-course",
        title=f"Lộ trình định hướng: {tr.name}",
        description=f"Kế hoạch nâng cao năng lực cho vị trí {tr.name}",
        status="active",
        weekly_minutes=payload.weeklyMinutes,
        start_date=start_date,
        target_date=target_date,
        total_minutes=480,
        completed_minutes=0,
        progress_percent=0.0,
        skills=tr.core_skills or [],
        is_sample=False,
    )
    db.add(rp)
    await db.flush()

    # Seed items from required concepts
    req_ids = tr.required_concept_ids or []
    c_res = await db.execute(select(Concept).where(Concept.id.in_(req_ids))) if req_ids else None
    concepts = c_res.scalars().all() if c_res else []

    db_items: list[RoadmapItemRecord] = []
    for idx, c in enumerate(concepts[:6]):
        week_num = (idx // 2) + 1
        item = RoadmapItemRecord(
            id=f"{path_id}_i{idx + 1}",
            path_id=path_id,
            milestone_week=week_num,
            milestone_title="Trọng tâm",
            concept_id=c.id,
            type="concept",
            title=f"Học: {c.name}",
            description=f"Làm chủ kiến thức về {c.name}",
            estimated_minutes=getattr(c, "estimated_minutes", 60) or 60,
            status="not_started",
            order_index=idx + 1,
            target_url=f"/library?concept={c.id}",
            course_id=c.course_id,
            course_name="Môn học",
            reason=f"Kỹ năng cốt lõi của hướng {tr.name}",
            completed=False,
            required=True,
            is_sample=False,
        )
        db.add(item)
        db_items.append(item)

    await db.commit()
    await db.refresh(rp)

    # Format output learning path
    return _format_milestones_and_path(rp, db_items)


@router.get("/survey/questions")
async def get_survey_questions(db: DB) -> list[dict[str, Any]]:
    res = await db.execute(
        select(CareerSurveyQuestionRecord).order_by(CareerSurveyQuestionRecord.order_index)
    )
    questions = res.scalars().all()
    if questions:
        return [
            {
                "id": q.id,
                "question": q.question,
                "type": q.type,
                "options": q.options,
                "orderIndex": q.order_index,
            }
            for q in questions
        ]

    path = SEED_DIR / "career_questions.json"
    if path.exists():
        return cast(list[dict[str, Any]], json.loads(path.read_text(encoding="utf-8")))
    return []


@router.get("/survey")
async def get_survey(db: DB, current_user: CurrentUser) -> dict[str, Any] | None:
    # BẢO VỆ RIÊNG TƯ: Chỉ sinh viên được xem khảo sát của mình. Giảng viên/Admin bị từ chối 403.
    if current_user.role != "student":
        raise APIError(
            status=status.HTTP_403_FORBIDDEN,
            code="PERMISSION_DENIED",
            message="Khảo sát nghề nghiệp là dữ liệu riêng tư của người học.",
        )

    res = await db.execute(
        select(CareerSurveyRecord)
        .where(CareerSurveyRecord.user_id == current_user.id)
        .order_by(
            desc(
                CareerSurveyRecord.updated_at
                if hasattr(CareerSurveyRecord, "updated_at")
                else CareerSurveyRecord.id
            )
        )
    )
    survey = res.scalars().first()
    if not survey:
        return None

    return {
        "id": str(survey.id),
        "userId": str(survey.user_id),
        "status": survey.status,
        "answers": survey.answers or [],
        "currentQuestionIndex": len(survey.answers or []),
        "updatedAt": survey.completed_at.isoformat()
        if survey.completed_at
        else datetime.now(UTC).isoformat(),
    }


class SaveSurveyPayload(BaseModel):
    answers: list[dict[str, Any]]
    currentQuestionIndex: int = 0


@router.put("/survey")
async def save_survey(
    payload: SaveSurveyPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    if current_user.role != "student":
        raise APIError(
            status=status.HTTP_403_FORBIDDEN,
            code="PERMISSION_DENIED",
            message="Khảo sát nghề nghiệp là dữ liệu riêng tư của người học.",
        )

    res = await db.execute(
        select(CareerSurveyRecord).where(CareerSurveyRecord.user_id == current_user.id)
    )
    survey = res.scalars().first()
    now = datetime.now(UTC)
    if not survey:
        survey = CareerSurveyRecord(
            user_id=current_user.id,
            status="in-progress",
            answers=payload.answers,
            is_sample=False,
        )
        db.add(survey)
    else:
        survey.answers = payload.answers
        survey.status = "in-progress"

    await db.commit()
    await db.refresh(survey)

    return {
        "id": str(survey.id),
        "userId": str(survey.user_id),
        "status": survey.status,
        "answers": survey.answers or [],
        "currentQuestionIndex": payload.currentQuestionIndex,
        "updatedAt": now.isoformat(),
    }


class SubmitSurveyPayload(BaseModel):
    surveyId: str | None = None
    answers: list[dict[str, Any]] | dict[str, Any] = []


@router.post("/survey/submit")
async def submit_survey(
    payload: SubmitSurveyPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    if current_user.role != "student":
        raise APIError(
            status=status.HTTP_403_FORBIDDEN,
            code="PERMISSION_DENIED",
            message="Khảo sát nghề nghiệp là dữ liệu riêng tư của người học.",
        )

    norm_answers: list[dict[str, Any]] = (
        [{"questionId": k, "selectedOption": v} for k, v in payload.answers.items()]
        if isinstance(payload.answers, dict)
        else payload.answers
    )

    now = datetime.now(UTC)

    # Load questions, tracks, concepts, mastery
    q_res = await db.execute(
        select(CareerSurveyQuestionRecord).order_by(CareerSurveyQuestionRecord.order_index)
    )
    questions = [
        {"id": q.id, "question": q.question, "options": q.options} for q in q_res.scalars().all()
    ]
    if not questions:
        q_path = SEED_DIR / "career_questions.json"
        if q_path.exists():
            questions = json.loads(q_path.read_text(encoding="utf-8"))

    t_res = await db.execute(select(CareerTrackRecord).order_by(CareerTrackRecord.order_index))
    tracks = t_res.scalars().all()
    tracks_raw: list[dict[str, Any]] = [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "demand_level": t.demand_level,
            "color_hex": t.color_hex,
            "icon": t.icon,
        }
        for t in tracks
    ]
    req_map = {t.id: (t.required_concept_ids or []) for t in tracks}

    if not tracks_raw:
        path = SEED_DIR / "career_tracks.json"
        if path.exists():
            tracks_raw = json.loads(path.read_text(encoding="utf-8"))
        req_path = SEED_DIR / "career_required_concepts.json"
        if req_path.exists():
            req_data = json.loads(req_path.read_text(encoding="utf-8"))
            req_map = {item["trackId"]: item.get("requiredConceptIds", []) for item in req_data}

    c_res = await db.execute(select(Concept))
    concepts = [{"id": c.id, "name": c.name} for c in c_res.scalars().all()]

    m_res = await db.execute(
        select(ConceptMastery).where(ConceptMastery.user_id == current_user.id)
    )
    mastery_dict = {
        m.concept_id: {"level": m.level, "score": m.score} for m in m_res.scalars().all()
    }

    matches = build_career_matches(
        questions=questions,
        answers=norm_answers,
        tracks=tracks_raw,
        concepts=concepts,
        required_concepts_by_track=req_map,
        mastery=mastery_dict,
    )
    conf = confidence_label(matches)

    # Update survey record
    res = await db.execute(
        select(CareerSurveyRecord).where(CareerSurveyRecord.user_id == current_user.id)
    )
    survey = res.scalars().first()
    if not survey:
        survey = CareerSurveyRecord(
            user_id=current_user.id,
            status="completed",
            answers=norm_answers,
            completed_at=now,
            is_sample=False,
        )
        db.add(survey)
    else:
        survey.status = "completed"
        survey.answers = norm_answers
        survey.completed_at = now

    # Upsert match records
    for m in matches:
        existing_m = await db.scalar(
            select(CareerMatchRecord).where(
                CareerMatchRecord.user_id == current_user.id,
                CareerMatchRecord.track_id == m.track_id,
            )
        )
        if existing_m:
            existing_m.fit_score = m.fit_score
            existing_m.interest_score = m.interest_score
            existing_m.mastery_score = m.mastery_score
            existing_m.reasons = m.reasons
            existing_m.missing_skills = [ms.skill for ms in m.missing_skills]
            existing_m.is_sample = False
        else:
            rec = CareerMatchRecord(
                user_id=current_user.id,
                track_id=m.track_id,
                fit_score=m.fit_score,
                interest_score=m.interest_score,
                mastery_score=m.mastery_score,
                reasons=m.reasons,
                missing_skills=[ms.skill for ms in m.missing_skills],
                is_sample=False,
            )
            db.add(rec)

    # Emit learning event
    lev = LearningEventRecord(
        id=f"lev_{uuid.uuid4().hex[:12]}",
        user_id=current_user.id,
        type="career-survey-complete",
        concept_ids=[],
        minutes=10,
        payload={
            "answers": len(payload.answers),
            "topTrack": matches[0].track_id if matches else "",
        },
        occurred_at=now,
        is_sample=False,
    )
    db.add(lev)

    await db.commit()
    await db.refresh(survey)

    bundle = {
        "matches": [_format_match(m) for m in matches],
        "confidence": conf,
        "surveyCompletedAt": now.isoformat(),
    }

    return {
        "survey": {
            "id": str(survey.id),
            "userId": str(survey.user_id),
            "status": survey.status,
            "answers": survey.answers or [],
            "currentQuestionIndex": len(payload.answers),
            "updatedAt": now.isoformat(),
        },
        "bundle": bundle,
    }


@router.delete("/survey", status_code=status.HTTP_204_NO_CONTENT)
async def reset_survey(db: DB, current_user: CurrentUser) -> None:
    if current_user.role != "student":
        raise APIError(
            status=status.HTTP_403_FORBIDDEN,
            code="PERMISSION_DENIED",
            message="Khảo sát nghề nghiệp là dữ liệu riêng tư của người học.",
        )

    res = await db.execute(
        select(CareerSurveyRecord).where(CareerSurveyRecord.user_id == current_user.id)
    )
    survey = res.scalars().first()
    if survey:
        await db.delete(survey)

    await db.commit()


@router.get("/matches")
async def get_matches(db: DB, current_user: CurrentUser) -> dict[str, Any]:
    # Check if survey completed
    s_res = await db.execute(
        select(CareerSurveyRecord).where(
            CareerSurveyRecord.user_id == current_user.id,
            CareerSurveyRecord.status == "completed",
        )
    )
    survey = s_res.scalars().first()

    m_res = await db.execute(
        select(CareerMatchRecord)
        .where(CareerMatchRecord.user_id == current_user.id)
        .order_by(desc(CareerMatchRecord.fit_score))
    )
    db_matches = m_res.scalars().all()

    if not db_matches:
        # Build default matches based on tracks and current mastery
        t_res = await db.execute(select(CareerTrackRecord).order_by(CareerTrackRecord.order_index))
        tracks = t_res.scalars().all()
        tracks_raw: list[dict[str, Any]] = [
            {
                "id": t.id,
                "name": t.name,
                "description": t.description,
                "demand_level": t.demand_level,
                "color_hex": t.color_hex,
                "icon": t.icon,
            }
            for t in tracks
        ]
        req_map = {t.id: (t.required_concept_ids or []) for t in tracks}
        if not tracks_raw:
            path = SEED_DIR / "career_tracks.json"
            if path.exists():
                tracks_raw = json.loads(path.read_text(encoding="utf-8"))
            req_path = SEED_DIR / "career_required_concepts.json"
            if req_path.exists():
                req_data = json.loads(req_path.read_text(encoding="utf-8"))
                req_map = {item["trackId"]: item.get("requiredConceptIds", []) for item in req_data}
        c_res = await db.execute(select(Concept))
        concepts = [{"id": c.id, "name": c.name} for c in c_res.scalars().all()]
        m_res2 = await db.execute(
            select(ConceptMastery).where(ConceptMastery.user_id == current_user.id)
        )
        mastery_dict = {
            m.concept_id: {"level": m.level, "score": m.score} for m in m_res2.scalars().all()
        }

        computed = build_career_matches(
            questions=[],
            answers=[],
            tracks=tracks_raw,
            concepts=concepts,
            required_concepts_by_track=req_map,
            mastery=mastery_dict,
        )
        conf = confidence_label(computed)
        return {
            "matches": [_format_match(m) for m in computed],
            "confidence": conf,
            "surveyCompletedAt": survey.completed_at.isoformat()
            if survey and survey.completed_at
            else None,
        }

    t_res_all = await db.execute(select(CareerTrackRecord))
    tracks_map = {t.id: t for t in t_res_all.scalars().all()}
    formatted = [_format_match(m, tracks_map.get(m.track_id)) for m in db_matches]
    fit_scores = [m.fit_score for m in db_matches]
    first = fit_scores[0] if fit_scores else 0
    second = fit_scores[1] if len(fit_scores) > 1 else 0
    conf = "high" if first - second >= 15 else ("medium" if first >= 50 else "low")

    return {
        "matches": formatted,
        "confidence": conf,
        "surveyCompletedAt": survey.completed_at.isoformat()
        if survey and survey.completed_at
        else None,
    }


@router.get("/advisor-summary")
async def get_advisor_summary(db: DB, current_user: CurrentUser) -> str:
    m_res = await db.execute(
        select(CareerMatchRecord)
        .where(CareerMatchRecord.user_id == current_user.id)
        .order_by(desc(CareerMatchRecord.fit_score))
        .limit(3)
    )
    top_matches = m_res.scalars().all()

    lines = ["Tóm tắt định hướng nghề nghiệp của người học:"]
    if top_matches:
        for idx, tm in enumerate(top_matches):
            lines.append(
                f"{idx + 1}. Hướng {tm.track_id}: Phù hợp {tm.fit_score}% (Sở thích {tm.interest_score}%, Năng lực {tm.mastery_score}%)"
            )
    else:
        lines.append("- Chưa hoàn thành khảo sát nghề nghiệp.")

    # Top weak concepts
    cm_res = await db.execute(
        select(ConceptMastery)
        .where(ConceptMastery.user_id == current_user.id, ConceptMastery.level == "weak")
        .limit(3)
    )
    weak_cm = cm_res.scalars().all()
    if weak_cm:
        lines.append(
            f"- Khái niệm đang yếu cần khắc phục: {', '.join(w.concept_id for w in weak_cm)}"
        )

    return "\n".join(lines)
