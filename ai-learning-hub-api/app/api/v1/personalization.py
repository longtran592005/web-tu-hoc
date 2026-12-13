"""CUR-16 Wave 1 API Router: Learner Model, Behavior Profile, Goals, Data Control (F3)."""

from __future__ import annotations

import datetime
from typing import Any

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select

from app.api.deps import DB, CurrentUser
from app.models.models import AuditLog, Concept, ConceptMastery
from app.models.personalization import (
    LearnerBehaviorProfile,
    LearnerConceptHistory,
    LearnerConceptState,
    LearnerGoal,
)
from app.services.personalization.updater import (
    ingest_quiz_attempt_safe,
    refresh_behavior_profile,
)

router = APIRouter(prefix="/personalization", tags=["personalization"])


class GoalUpsertPayload(BaseModel):
    goalType: str = Field(
        default="pass_course",
        pattern="^(pass_course|internship|job_role|certificate|custom)$",
    )
    targetRole: str | None = Field(default=None, max_length=120)
    targetTrackCode: str | None = Field(default=None, max_length=32)
    targetCourseId: str | None = Field(default=None, max_length=64)
    weeklyHours: int = Field(default=6, ge=1, le=60)
    deadlineDate: datetime.date | None = None
    selfLevel: str = Field(default="beginner", pattern="^(beginner|intermediate|advanced)$")
    preferredLanguage: str = Field(default="vi", pattern="^(vi|en|any)$")


class ResetConfirmPayload(BaseModel):
    confirm: bool = Field(default=False)


def _serialize_goal(g: LearnerGoal) -> dict[str, Any]:
    return {
        "id": str(g.id),
        "goalType": g.goal_type,
        "targetRole": g.target_role,
        "targetTrackCode": g.target_track_code,
        "targetCourseId": g.target_course_id,
        "weeklyHours": g.weekly_hours,
        "deadlineDate": g.deadline_date.isoformat() if g.deadline_date else None,
        "selfLevel": g.self_level,
        "preferredLanguage": g.preferred_language,
        "isActive": g.is_active,
        "updatedAt": g.updated_at.isoformat() if g.updated_at else None,
    }


def _serialize_behavior(p: LearnerBehaviorProfile | None) -> dict[str, Any]:
    if p is None:
        return {
            "preferredHoursHist": [0] * 24,
            "avgSessionMinutes": 0.0,
            "completionRate": 0.0,
            "avgResponseSeconds": 0.0,
            "abandonRate": 0.0,
            "modalityCompletion": {},
            "activeDays30d": 0,
            "updatedAt": None,
        }
    return {
        "preferredHoursHist": list(p.preferred_hours_hist or ([0] * 24)),
        "avgSessionMinutes": p.avg_session_minutes,
        "completionRate": p.completion_rate,
        "avgResponseSeconds": p.avg_response_seconds,
        "abandonRate": p.abandon_rate,
        "modalityCompletion": dict(p.modality_completion or {}),
        "activeDays30d": p.active_days_30d,
        "updatedAt": p.updated_at.isoformat() if p.updated_at else None,
    }


@router.get("/profile")
async def get_personalization_profile(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """Trả về toàn bộ Learner Model (BKT + Elo + confidence + behavior + active goal)."""
    states = (
        await db.scalars(
            select(LearnerConceptState)
            .where(LearnerConceptState.user_id == current_user.id)
            .order_by(LearnerConceptState.p_know.asc())
        )
    ).all()

    concepts = (await db.scalars(select(Concept))).all()
    concept_map = {c.id: c for c in concepts}

    serialized_states: list[dict[str, Any]] = []
    for st in states:
        c = concept_map.get(st.concept_id)
        serialized_states.append({
            "conceptId": st.concept_id,
            "conceptName": c.name if c else st.concept_id,
            "courseId": c.course_id if c else None,
            "pKnow": round(st.p_know, 4),
            "masteryPercent": round(st.p_know * 100),
            "eloRating": round(st.elo_rating, 1),
            "eloRd": round(st.elo_rd, 1),
            "confidence": round(st.confidence, 3),
            "confidenceLabel": st.confidence_label,
            "observationCount": st.observation_count,
            "sourceTypes": list(st.source_types or []),
            "stabilityDays": round(st.stability_days, 1),
            "lastPracticedAt": st.last_practiced_at.isoformat() if st.last_practiced_at else None,
            "modelVersion": st.model_version,
        })

    behavior = await db.get(LearnerBehaviorProfile, current_user.id)
    if behavior is None:
        behavior = await refresh_behavior_profile(db, current_user.id, commit=True)

    active_goal = await db.scalar(
        select(LearnerGoal)
        .where(LearnerGoal.user_id == current_user.id, LearnerGoal.is_active.is_(True))
        .order_by(LearnerGoal.updated_at.desc())
        .limit(1)
    )

    confident_states = [s for s in serialized_states if s["confidenceLabel"] != "low"]
    avg_mastery = (
        round(sum(s["masteryPercent"] for s in serialized_states) / len(serialized_states))
        if serialized_states
        else 0
    )

    return {
        "modelVersion": "bkt-elo-v1",
        "totalTrackedConcepts": len(serialized_states),
        "totalCatalogConcepts": len(concepts),
        "confidentConceptsCount": len(confident_states),
        "averageMasteryPercent": avg_mastery,
        "concepts": serialized_states,
        "behavior": _serialize_behavior(behavior),
        "activeGoal": _serialize_goal(active_goal) if active_goal else None,
    }


@router.get("/profile/concepts/{concept_id}/history")
async def get_concept_history(
    concept_id: str,
    current_user: CurrentUser,
    db: DB,
) -> list[dict[str, Any]]:
    """Lịch sử thay đổi thành thạo của 1 khái niệm (dùng vẽ biểu đồ tiến bộ)."""
    rows = (
        await db.scalars(
            select(LearnerConceptHistory)
            .where(
                LearnerConceptHistory.user_id == current_user.id,
                LearnerConceptHistory.concept_id == concept_id,
            )
            .order_by(LearnerConceptHistory.created_at.asc())
            .limit(200)
        )
    ).all()
    return [
        {
            "id": str(r.id),
            "eventType": r.event_type,
            "sourceId": r.source_id,
            "observedCorrect": r.observed_correct,
            "predictedPKnow": r.predicted_p_know,
            "pKnowAfter": r.p_know_after,
            "eloBefore": r.elo_before,
            "eloAfter": r.elo_after,
            "deltaReason": r.delta_reason,
            "createdAt": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.get("/goals")
async def get_my_goals(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """Lấy mục tiêu học tập đang hoạt động của sinh viên."""
    goal = await db.scalar(
        select(LearnerGoal)
        .where(LearnerGoal.user_id == current_user.id, LearnerGoal.is_active.is_(True))
        .order_by(LearnerGoal.updated_at.desc())
        .limit(1)
    )
    return {"activeGoal": _serialize_goal(goal) if goal else None}


@router.put("/goals")
async def upsert_my_goal(
    payload: GoalUpsertPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Tạo hoặc cập nhật mục tiêu & ràng buộc học tập (A3)."""
    goal = await db.scalar(
        select(LearnerGoal)
        .where(LearnerGoal.user_id == current_user.id, LearnerGoal.is_active.is_(True))
        .order_by(LearnerGoal.updated_at.desc())
        .limit(1)
    )
    if goal is None:
        goal = LearnerGoal(
            user_id=current_user.id,
            goal_type=payload.goalType,
            target_role=payload.targetRole,
            target_track_code=payload.targetTrackCode,
            target_course_id=payload.targetCourseId,
            weekly_hours=payload.weeklyHours,
            deadline_date=payload.deadlineDate,
            self_level=payload.selfLevel,
            preferred_language=payload.preferredLanguage,
            is_active=True,
        )
        db.add(goal)
    else:
        goal.goal_type = payload.goalType
        goal.target_role = payload.targetRole
        goal.target_track_code = payload.targetTrackCode
        goal.target_course_id = payload.targetCourseId
        goal.weekly_hours = payload.weeklyHours
        goal.deadline_date = payload.deadlineDate
        goal.self_level = payload.selfLevel
        goal.preferred_language = payload.preferredLanguage
    await db.commit()
    await db.refresh(goal)
    return {"activeGoal": _serialize_goal(goal)}


@router.post("/recompute")
async def recompute_my_profile(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """Tính lại hồ sơ hành vi và nạp lại dữ liệu quiz gần đây vào Learner Model."""
    from app.models.models import QuizAttempt  # noqa: PLC0415

    attempts = (
        await db.scalars(
            select(QuizAttempt)
            .where(
                QuizAttempt.user_id == current_user.id,
                QuizAttempt.status == "submitted",
            )
            .order_by(QuizAttempt.submitted_at.asc().nullslast())
            .limit(50)
        )
    ).all()

    ingested = 0
    for qa in attempts:
        ingested += await ingest_quiz_attempt_safe(db, current_user.id, qa.id, qa.answers)

    behavior = await refresh_behavior_profile(db, current_user.id, commit=False)
    await db.commit()
    return {
        "recomputed": True,
        "quizObservationsIngested": ingested,
        "behavior": _serialize_behavior(behavior),
    }


@router.get("/data/export")
async def export_my_personalization_data(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """Xuất toàn bộ dữ liệu cá nhân hóa của người dùng (F3 — Data Control)."""
    states = (
        await db.scalars(
            select(LearnerConceptState).where(LearnerConceptState.user_id == current_user.id)
        )
    ).all()
    history = (
        await db.scalars(
            select(LearnerConceptHistory)
            .where(LearnerConceptHistory.user_id == current_user.id)
            .order_by(LearnerConceptHistory.created_at.asc())
        )
    ).all()
    goals = (
        await db.scalars(select(LearnerGoal).where(LearnerGoal.user_id == current_user.id))
    ).all()
    behavior = await db.get(LearnerBehaviorProfile, current_user.id)

    return {
        "exportedAt": datetime.datetime.now(datetime.UTC).isoformat(),
        "userId": str(current_user.id),
        "conceptStates": [
            {
                "conceptId": s.concept_id,
                "pKnow": s.p_know,
                "eloRating": s.elo_rating,
                "eloRd": s.elo_rd,
                "confidence": s.confidence,
                "confidenceLabel": s.confidence_label,
                "observationCount": s.observation_count,
                "lastPracticedAt": s.last_practiced_at.isoformat() if s.last_practiced_at else None,
            }
            for s in states
        ],
        "history": [
            {
                "conceptId": h.concept_id,
                "eventType": h.event_type,
                "sourceId": h.source_id,
                "observedCorrect": h.observed_correct,
                "predictedPKnow": h.predicted_p_know,
                "pKnowAfter": h.p_know_after,
                "createdAt": h.created_at.isoformat() if h.created_at else None,
            }
            for h in history
        ],
        "behavior": _serialize_behavior(behavior),
        "goals": [_serialize_goal(g) for g in goals],
    }


@router.delete("/data/reset")
async def reset_my_personalization_data(
    payload: ResetConfirmPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Xóa/đặt lại dữ liệu mô hình người học cá nhân (F3 — yêu cầu confirm=true)."""
    if not payload.confirm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cần xác nhận confirm=true để đặt lại dữ liệu cá nhân hóa.",
        )

    await db.execute(
        delete(LearnerConceptHistory).where(LearnerConceptHistory.user_id == current_user.id)
    )
    await db.execute(
        delete(LearnerConceptState).where(LearnerConceptState.user_id == current_user.id)
    )
    await db.execute(
        delete(LearnerBehaviorProfile).where(LearnerBehaviorProfile.user_id == current_user.id)
    )
    await db.execute(delete(ConceptMastery).where(ConceptMastery.user_id == current_user.id))

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="personalization.reset",
            target_type="user",
            target_id=str(current_user.id),
            metadata_json={"scope": "learner_model"},
        )
    )
    await db.commit()
    return {"reset": True}
