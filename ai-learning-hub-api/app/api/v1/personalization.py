"""CUR-16 Wave 1 API Router: Learner Model, Behavior Profile, Goals, Data Control (F3)."""

from __future__ import annotations

import datetime
from typing import Any

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select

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


# ==============================================================================
# CUR-16 WAVE 2: B1 (NBA), B2 (Living Roadmap), B3 (Resource Ranker), B4 (Planner), F2
# ==============================================================================


class RecommendationRespondPayload(BaseModel):
    decision: str = Field(pattern="^(accepted|dismissed|snoozed)$")
    note: str | None = Field(default=None, max_length=500)


class ProposalRespondPayload(BaseModel):
    decision: str = Field(pattern="^(applied|rejected)$")


class BackwardPlanPayload(BaseModel):
    totalHoursNeeded: float = Field(gt=0, le=2000)
    weeklyHours: float = Field(gt=0, le=80)
    deadlineDate: datetime.date
    optionalHours: float = Field(default=0.0, ge=0, le=1000)


@router.get("/next-actions")
async def get_next_best_actions(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """B1 + F2: Trả về 1–3 việc nên làm tiếp theo kèm trọng số giải thích lý do."""
    import uuid as _uuid  # noqa: PLC0415

    from app.models.curriculum import CurriculumUserEnrollment  # noqa: PLC0415
    from app.models.models import ConceptEdge, Flashcard  # noqa: PLC0415
    from app.models.personalization import AdaptiveRecommendation  # noqa: PLC0415
    from app.services.knowledge_gaps import descendant_counts  # noqa: PLC0415
    from app.services.personalization.next_best_action import (  # noqa: PLC0415
        ActionCandidate,
        rank_next_best_actions,
    )

    now = datetime.datetime.now(datetime.UTC)

    # Bỏ qua các đề xuất user đã từ chối gần đây
    dismissed_rows = (
        await db.scalars(
            select(AdaptiveRecommendation.target_id).where(
                AdaptiveRecommendation.user_id == current_user.id,
                AdaptiveRecommendation.status == "dismissed",
            )
        )
    ).all()
    dismissed_ids = set(dismissed_rows)

    states = (
        await db.scalars(
            select(LearnerConceptState).where(LearnerConceptState.user_id == current_user.id)
        )
    ).all()
    concepts = (await db.scalars(select(Concept))).all()
    concept_map = {c.id: c for c in concepts}

    edges = (await db.scalars(select(ConceptEdge))).all()
    desc_map = descendant_counts(
        [
            {"source": e.source_concept_id, "target": e.target_concept_id, "kind": e.kind}
            for e in edges
        ]
    )

    candidates: list[ActionCandidate] = []
    for st in states:
        c = concept_map.get(st.concept_id)
        if not c:
            continue
        days_since = 0.0
        if st.last_practiced_at is not None:
            dt = st.last_practiced_at
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=datetime.UTC)
            days_since = max(0.0, (now - dt).total_seconds() / 86400.0)
        urgency = min(1.0, days_since / max(3.0, st.stability_days))
        candidates.append(
            ActionCandidate(
                target_type="concept",
                target_id=st.concept_id,
                title=f"Ôn khái niệm: {c.name}",
                href="/mastery",
                p_know=st.p_know,
                confidence_label=st.confidence_label,
                descendant_count=desc_map.get(st.concept_id, 0),
                urgency=urgency,
                kind="next_best_action",
            )
        )

    # Thêm thẻ flashcard đến hạn nếu có (due_date lưu dạng chuỗi YYYY-MM-DD)
    today_iso = now.date().isoformat()
    due_fc = await db.scalar(
        select(func.count(Flashcard.id)).where(
            Flashcard.due_date <= today_iso
        )
    )
    if due_fc and int(due_fc) > 0:
        count_val = int(due_fc)
        candidates.append(
            ActionCandidate(
                target_type="flashcard_deck",
                target_id="flashcards_due_today",
                title=f"Ôn {min(count_val, 20)} thẻ ghi nhớ sắp quên",
                href="/flashcards",
                p_know=0.45,
                confidence_label="medium",
                descendant_count=2,
                urgency=0.85,
                kind="review_due",
                custom_reason=f"Có {count_val} thẻ đến hạn ôn theo lịch SM-2 — ôn ngay giúp giữ trí nhớ dài hạn.",
            )
        )

    # Nếu sinh viên chưa có lộ trình hoặc chưa đặt mục tiêu, gợi ý khởi động
    enr_count = await db.scalar(
        select(func.count(CurriculumUserEnrollment.id)).where(
            CurriculumUserEnrollment.user_id == current_user.id,
            CurriculumUserEnrollment.status == "active",
        )
    )
    if not states:
        candidates.append(
            ActionCandidate(
                target_type="quiz",
                target_id="cold_start_quiz",
                title="Làm 1 bài trắc nghiệm ngắn để khởi tạo hồ sơ năng lực",
                href="/quiz",
                p_know=0.20,
                confidence_label="low",
                descendant_count=4,
                urgency=0.75,
                kind="next_best_action",
                custom_reason="Hệ thống chưa có đủ dữ liệu về bạn. Một bài trắc nghiệm ngắn giúp ước lượng chính xác hơn (thay vì đoán).",
            )
        )
    if not enr_count:
        candidates.append(
            ActionCandidate(
                target_type="goal_setup",
                target_id="setup_goal",
                title="Thiết lập mục tiêu & hạn chót học tập",
                href="/mastery",
                p_know=0.50,
                confidence_label="low",
                descendant_count=3,
                urgency=0.60,
                kind="next_best_action",
                custom_reason="Đặt mục tiêu và hạn chót giúp hệ thống lập kế hoạch học ngược từng tuần cho bạn.",
            )
        )

    ranked = rank_next_best_actions(candidates, limit=3, dismissed_targets=dismissed_ids)

    # Lưu snapshot các đề xuất pending để ghi nhận phản hồi accept/dismiss
    results: list[dict[str, Any]] = []
    for item in ranked:
        existing = await db.scalar(
            select(AdaptiveRecommendation).where(
                AdaptiveRecommendation.user_id == current_user.id,
                AdaptiveRecommendation.kind == item.kind,
                AdaptiveRecommendation.target_id == item.target_id,
                AdaptiveRecommendation.status == "pending",
            )
        )
        if existing is None:
            existing = AdaptiveRecommendation(
                id=_uuid.uuid4(),
                user_id=current_user.id,
                kind=item.kind,
                target_type=item.target_type,
                target_id=item.target_id,
                title=item.title,
                reason_text=item.reason_text,
                reason_factors=item.reason_factors,
                priority_score=item.priority_score,
                action_payload={"href": item.href, **item.action_payload},
                status="pending",
            )
            db.add(existing)
        else:
            existing.title = item.title
            existing.reason_text = item.reason_text
            existing.reason_factors = item.reason_factors
            existing.priority_score = item.priority_score
            existing.action_payload = {"href": item.href, **item.action_payload}
        results.append({
            "id": str(existing.id),
            "kind": item.kind,
            "targetType": item.target_type,
            "targetId": item.target_id,
            "title": item.title,
            "href": item.href,
            "priorityScore": item.priority_score,
            "reasonText": item.reason_text,
            "reasonFactors": item.reason_factors,
        })

    await db.commit()
    return {"actions": results}


@router.post("/recommendations/{rec_id}/respond")
async def respond_to_recommendation(
    rec_id: str,
    payload: RecommendationRespondPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """F2: Người dùng chấp nhận / từ chối / tạm ẩn một gợi ý."""
    import uuid as _uuid  # noqa: PLC0415

    from app.models.personalization import AdaptiveRecommendation  # noqa: PLC0415

    try:
        rid = _uuid.UUID(rec_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail="Mã đề xuất không hợp lệ.") from err

    rec = await db.scalar(
        select(AdaptiveRecommendation).where(
            AdaptiveRecommendation.id == rid,
            AdaptiveRecommendation.user_id == current_user.id,
        )
    )
    if rec is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề xuất.")

    now = datetime.datetime.now(datetime.UTC)
    rec.status = payload.decision
    rec.user_feedback_note = payload.note
    rec.decided_at = now
    if payload.decision == "snoozed":
        rec.snoozed_until = now + datetime.timedelta(days=3)
    await db.commit()
    return {"id": str(rec.id), "status": rec.status}


@router.get("/roadmap/{enrollment_id}/proposals")
async def get_roadmap_proposals(
    enrollment_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """B2: Sinh & trả về đề xuất Lộ trình sống cho 1 enrollment."""
    import uuid as _uuid  # noqa: PLC0415

    from app.models.curriculum import CurriculumTrack, CurriculumUserEnrollment  # noqa: PLC0415
    from app.models.personalization import RoadmapAdaptation  # noqa: PLC0415
    from app.services.personalization.living_roadmap import (  # noqa: PLC0415
        generate_living_roadmap_proposals,
    )

    try:
        eid = _uuid.UUID(enrollment_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail="Mã lộ trình không hợp lệ.") from err

    enr = await db.scalar(
        select(CurriculumUserEnrollment).where(
            CurriculumUserEnrollment.id == eid,
            CurriculumUserEnrollment.user_id == current_user.id,
        )
    )
    if enr is None:
        return {"proposals": []}

    states = (
        await db.scalars(
            select(LearnerConceptState).where(LearnerConceptState.user_id == current_user.id)
        )
    ).all()
    concepts = {c.id: c.name for c in (await db.scalars(select(Concept))).all()}

    high_mastery = sum(
        1 for s in states if s.p_know >= 0.85 and s.confidence_label != "low"
    )
    weak_prereqs = [
        {"conceptId": s.concept_id, "name": concepts.get(s.concept_id, s.concept_id), "pKnow": s.p_know}
        for s in states
        if s.p_know < 0.50 and s.observation_count >= 2
    ]

    track = await db.get(CurriculumTrack, enr.track_id)
    standard_weeks = (track.standard_weeks if track and track.standard_weeks else 12)
    current_week = max(1, (enr.saved_weeks or 0) + 1)

    now = datetime.datetime.now(datetime.UTC)
    start_dt = enr.start_date
    expected_week = current_week
    if start_dt is not None:
        if start_dt.tzinfo is None:
            start_dt = start_dt.replace(tzinfo=datetime.UTC)
        expected_week = max(1, int((now - start_dt).total_seconds() / (7 * 86400)) + 1)

    drafts = generate_living_roadmap_proposals(
        current_week=current_week,
        standard_weeks=standard_weeks,
        expected_week=expected_week,
        recent_high_mastery_count=high_mastery,
        weak_prerequisites=weak_prereqs,
        skipped_module_codes=list(enr.skipped_module_ids or []),
    )

    existing_rows = (
        await db.scalars(
            select(RoadmapAdaptation).where(
                RoadmapAdaptation.user_id == current_user.id,
                RoadmapAdaptation.enrollment_id == eid,
            )
        )
    ).all()
    rejected_types = {r.adaptation_type for r in existing_rows if r.status == "rejected"}
    proposed_by_type = {r.adaptation_type: r for r in existing_rows if r.status == "proposed"}

    out: list[dict[str, Any]] = []
    for d in drafts:
        if d.adaptation_type in rejected_types:
            continue
        row = proposed_by_type.get(d.adaptation_type)
        if row is None:
            row = RoadmapAdaptation(
                id=_uuid.uuid4(),
                user_id=current_user.id,
                enrollment_id=eid,
                adaptation_type=d.adaptation_type,
                before_snapshot=d.before_snapshot,
                after_snapshot=d.after_snapshot,
                reason_text=d.reason_text,
                status="proposed",
            )
            db.add(row)
        out.append({
            "id": str(row.id),
            "adaptationType": row.adaptation_type,
            "reasonText": row.reason_text,
            "beforeSnapshot": row.before_snapshot,
            "afterSnapshot": row.after_snapshot,
            "status": row.status,
        })

    await db.commit()
    return {"proposals": out}


@router.post("/roadmap/proposals/{proposal_id}/respond")
async def respond_to_roadmap_proposal(
    proposal_id: str,
    payload: ProposalRespondPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """B2: Chấp nhận hoặc từ chối một đề xuất thay đổi lộ trình sống."""
    import uuid as _uuid  # noqa: PLC0415

    from app.models.curriculum import CurriculumUserEnrollment  # noqa: PLC0415
    from app.models.personalization import RoadmapAdaptation  # noqa: PLC0415

    try:
        pid = _uuid.UUID(proposal_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail="Mã đề xuất không hợp lệ.") from err

    prop = await db.scalar(
        select(RoadmapAdaptation).where(
            RoadmapAdaptation.id == pid,
            RoadmapAdaptation.user_id == current_user.id,
        )
    )
    if prop is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề xuất lộ trình.")

    prop.status = payload.decision
    prop.decided_at = datetime.datetime.now(datetime.UTC)

    if payload.decision == "applied" and prop.adaptation_type == "dynamic_skip":
        enr = await db.get(CurriculumUserEnrollment, prop.enrollment_id)
        if enr and enr.user_id == current_user.id:
            enr.saved_weeks = (enr.saved_weeks or 0) + 1

    await db.commit()
    return {"id": str(prop.id), "status": prop.status}


@router.get("/modules/{module_code}/recommended-resources")
async def get_recommended_resources(
    module_code: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """B3: Xếp hạng học liệu theo hiệu quả quan sát được (không dùng VARK)."""
    from app.models.curriculum import CurriculumResourceSet  # noqa: PLC0415
    from app.models.personalization import ResourceEffectivenessStat  # noqa: PLC0415
    from app.services.personalization.resource_ranker import (  # noqa: PLC0415
        ResourceCandidate,
        rank_resources,
    )

    sets = (
        await db.scalars(
            select(CurriculumResourceSet).where(CurriculumResourceSet.module_code == module_code)
        )
    ).all()
    if not sets:
        return {"moduleCode": module_code, "resources": []}

    stats_rows = (
        await db.scalars(
            select(ResourceEffectivenessStat).where(
                ResourceEffectivenessStat.module_code == module_code
            )
        )
    ).all()
    stats_map = {r.resource_set_id: r for r in stats_rows}

    goal = await db.scalar(
        select(LearnerGoal)
        .where(LearnerGoal.user_id == current_user.id, LearnerGoal.is_active.is_(True))
        .limit(1)
    )
    behavior = await db.get(LearnerBehaviorProfile, current_user.id)

    candidates = []
    for rs in sets:
        st = stats_map.get(str(rs.id))
        candidates.append(
            ResourceCandidate(
                resource_set_id=str(rs.id),
                title=rs.title,
                kind=rs.kind or "video_series",
                language=rs.language or "vi",
                avg_duration_minutes=st.avg_duration_minutes if st else 30.0,
                sample_size=st.sample_size if st else 0,
                avg_quiz_gain=st.avg_quiz_gain if st else 0.0,
                completion_rate=st.completion_rate if st else 0.5,
            )
        )

    ranked = rank_resources(
        candidates,
        preferred_language=goal.preferred_language if goal else "vi",
        preferred_session_minutes=(
            behavior.avg_session_minutes if behavior and behavior.avg_session_minutes > 0 else 30.0
        ),
    )
    return {"moduleCode": module_code, "resources": ranked}


@router.post("/plan/backward")
async def preview_backward_plan(
    payload: BackwardPlanPayload,
    _current_user: CurrentUser,
) -> dict[str, Any]:
    """B4: Lập kế hoạch ngược từ hạn chót (dry-run preview & đề xuất phương án)."""
    from app.services.personalization.backward_planner import build_backward_plan  # noqa: PLC0415

    return build_backward_plan(
        total_hours_needed=payload.totalHoursNeeded,
        weekly_hours=payload.weeklyHours,
        deadline_date=payload.deadlineDate,
        optional_hours=payload.optionalHours,
    )


# ==============================================================================
# CUR-16 WAVE 3: C1 (CAT IRT 2PL), C2 (ZPD), C3 (Interleaved), C4 (Errors), C5 (Variants)
# ==============================================================================


class CatResponseItemPayload(BaseModel):
    itemId: str
    correct: bool
    difficulty: str = "medium"
    discriminationA: float = 1.0


class CatNextPayload(BaseModel):
    courseId: str | None = None
    responses: list[CatResponseItemPayload] = Field(default_factory=list)
    minQuestions: int = Field(default=5, ge=1, le=20)
    maxQuestions: int = Field(default=12, ge=1, le=30)
    seThreshold: float = Field(default=0.35, gt=0.05, le=1.5)


class AnalyzeCodeErrorPayload(BaseModel):
    code: str
    verdict: str = "WA"
    conceptId: str | None = None


class GenerateVariantPayload(BaseModel):
    baseItemType: str = Field(default="quiz", max_length=24)
    baseItemId: str = Field(default="template_algo", max_length=128)
    conceptId: str | None = None
    targetDifficulty: str = Field(default="medium", pattern="^(easy|medium|hard)$")


@router.post("/cat/next-question")
async def get_next_cat_question(
    payload: CatNextPayload,
    _current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """C1: Chọn câu hỏi kiểm tra đầu vào thích ứng tiếp theo bằng IRT 2PL (không treo khi hết câu)."""
    from app.models.models import QuizQuestion  # noqa: PLC0415
    from app.models.personalization import ItemIrtParams  # noqa: PLC0415
    from app.services.personalization.cat_engine import (  # noqa: PLC0415
        CatItem,
        CatResponse,
        difficulty_label_to_b,
        estimate_theta_and_se,
        select_next_cat_item,
        should_stop_cat,
    )

    irt_rows = (
        await db.scalars(select(ItemIrtParams).where(ItemIrtParams.item_type == "quiz"))
    ).all()
    irt_map = {r.item_id: r for r in irt_rows}

    q_stmt = select(QuizQuestion).where(QuizQuestion.approved.is_(True)).limit(200)
    if payload.courseId:
        q_stmt = q_stmt.where(QuizQuestion.course_id == payload.courseId)
    questions = (await db.scalars(q_stmt)).all()
    q_map = {q.id: q for q in questions}

    cat_responses = [
        CatResponse(
            item_id=r.itemId,
            difficulty_b=(
                irt_map[r.itemId].difficulty_b
                if r.itemId in irt_map
                else difficulty_label_to_b(r.difficulty)
            ),
            discrimination_a=(
                irt_map[r.itemId].discrimination_a
                if r.itemId in irt_map
                else r.discriminationA
            ),
            correct=r.correct,
        )
        for r in payload.responses
    ]
    theta, se = estimate_theta_and_se(cat_responses)

    asked_ids = {r.itemId for r in payload.responses}
    covered = {q_map[qid].concept_id for qid in asked_ids if qid in q_map and q_map[qid].concept_id}

    pool = [
        CatItem(
            item_id=q.id,
            concept_id=q.concept_id,
            difficulty_b=(
                irt_map[q.id].difficulty_b if q.id in irt_map else difficulty_label_to_b(q.difficulty)
            ),
            discrimination_a=irt_map[q.id].discrimination_a if q.id in irt_map else 1.0,
        )
        for q in questions
    ]
    nxt = select_next_cat_item(pool, asked_ids, theta, covered_concepts=covered)
    stop, stop_reason = should_stop_cat(
        num_answered=len(cat_responses),
        se=se,
        bank_exhausted=nxt is None,
        min_questions=payload.minQuestions,
        max_questions=payload.maxQuestions,
        se_threshold=payload.seThreshold,
    )

    next_q_dto = None
    if not stop and nxt is not None:
        q = q_map[nxt.item_id]
        next_q_dto = {
            "id": q.id,
            "content": q.content,
            "difficulty": q.difficulty,
            "conceptId": q.concept_id,
            "options": q.options,
            "difficultyB": nxt.difficulty_b,
            "discriminationA": nxt.discrimination_a,
        }

    return {
        "theta": theta,
        "se": se,
        "answeredCount": len(cat_responses),
        "shouldStop": stop,
        "stopReason": stop_reason,
        "nextQuestion": next_q_dto,
    }


@router.get("/zpd-questions")
async def get_zpd_recommended_questions(
    current_user: CurrentUser,
    db: DB,
    limit: int = 5,
) -> dict[str, Any]:
    """C2: Trả về câu hỏi trắc nghiệm nằm trong vùng phát triển gần nhất (60–80%)."""
    from app.models.models import QuizQuestion  # noqa: PLC0415
    from app.services.personalization.elo import difficulty_to_elo  # noqa: PLC0415
    from app.services.personalization.zpd_selector import (  # noqa: PLC0415
        ZpdCandidate,
        select_zpd_items,
    )

    states = (
        await db.scalars(
            select(LearnerConceptState).where(LearnerConceptState.user_id == current_user.id)
        )
    ).all()
    user_elo = (
        sum(s.elo_rating for s in states) / len(states) if states else 1000.0
    )

    questions = (
        await db.scalars(select(QuizQuestion).where(QuizQuestion.approved.is_(True)).limit(100))
    ).all()
    cands = [
        ZpdCandidate(
            item_id=q.id,
            title=q.content[:120],
            concept_id=q.concept_id,
            difficulty=q.difficulty,
            item_elo=difficulty_to_elo(q.difficulty),
        )
        for q in questions
    ]
    return {
        "userElo": round(user_elo, 1),
        "items": select_zpd_items(cands, user_elo, limit=max(1, min(20, limit))),
    }


@router.get("/interleaved-review")
async def get_interleaved_review_session(
    current_user: CurrentUser,
    db: DB,
    max_items: int = 6,
) -> dict[str, Any]:
    """C3: Phiên ôn tập trộn thông minh: flashcard + câu quiz + bài code ngắn."""
    from app.models.models import CodeProblemRecord, Flashcard, QuizQuestion  # noqa: PLC0415
    from app.services.personalization.concept_review_scheduler import (  # noqa: PLC0415
        ReviewUnit,
        build_interleaved_review,
    )

    today_iso = datetime.datetime.now(datetime.UTC).date().isoformat()
    fcs = (
        await db.scalars(
            select(Flashcard).where(Flashcard.due_date <= today_iso).limit(4)
        )
    ).all()
    qz = (
        await db.scalars(select(QuizQuestion).where(QuizQuestion.approved.is_(True)).limit(4))
    ).all()
    cds = (
        await db.scalars(
            select(CodeProblemRecord).where(CodeProblemRecord.status == "published").limit(4)
        )
    ).all()

    fc_units = [
        ReviewUnit(
            modality="flashcard",
            item_id=str(f.id),
            title=(f.front or "Thẻ ôn tập")[:80],
            concept_id=None,
            priority=0.90,
            href="/flashcards",
        )
        for f in fcs
    ]
    qz_units = [
        ReviewUnit(
            modality="quiz",
            item_id=str(q.id),
            title=q.content[:80],
            concept_id=q.concept_id,
            priority=0.80,
            href="/quiz",
        )
        for q in qz
    ]
    cd_units = [
        ReviewUnit(
            modality="code",
            item_id=str(p.id),
            title=p.title[:80],
            concept_id=None,
            priority=0.75,
            href=f"/code/{p.slug}",
        )
        for p in cds
    ]
    return {
        "items": build_interleaved_review(
            fc_units, qz_units, cd_units, max_items=max(1, min(15, max_items))
        )
    }


@router.get("/error-patterns")
async def get_my_error_patterns(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """C4: Danh sách mẫu lỗi / hiểu nhầm lặp lại của sinh viên."""
    from app.models.personalization import LearnerErrorPattern  # noqa: PLC0415

    rows = (
        await db.scalars(
            select(LearnerErrorPattern)
            .where(
                LearnerErrorPattern.user_id == current_user.id,
                LearnerErrorPattern.resolved.is_(False),
            )
            .order_by(LearnerErrorPattern.count.desc(), LearnerErrorPattern.last_seen_at.desc())
        )
    ).all()
    return {
        "patterns": [
            {
                "id": str(r.id),
                "domain": r.domain,
                "errorCode": r.error_code,
                "label": r.label,
                "remediationTip": r.remediation_tip,
                "count": r.count,
                "conceptId": r.concept_id,
                "lastSeenAt": r.last_seen_at.isoformat() if r.last_seen_at else None,
            }
            for r in rows
        ]
    }


@router.post("/errors/analyze-code")
async def analyze_and_record_code_errors(
    payload: AnalyzeCodeErrorPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """C4: Phân tích mẫu lỗi lập trình và ghi nhận vào `learner_error_patterns`."""
    from app.models.personalization import LearnerErrorPattern  # noqa: PLC0415
    from app.services.personalization.error_analyzer import analyze_code_errors  # noqa: PLC0415

    detected = analyze_code_errors(payload.code, payload.verdict)
    now = datetime.datetime.now(datetime.UTC)
    recorded: list[dict[str, Any]] = []
    for d in detected:
        existing = await db.scalar(
            select(LearnerErrorPattern).where(
                LearnerErrorPattern.user_id == current_user.id,
                LearnerErrorPattern.domain == "code",
                LearnerErrorPattern.error_code == d.error_code,
            )
        )
        if existing is None:
            existing = LearnerErrorPattern(
                user_id=current_user.id,
                concept_id=payload.conceptId,
                domain="code",
                error_code=d.error_code,
                label=d.label,
                remediation_tip=d.remediation_tip,
                count=1,
                last_seen_at=now,
                resolved=False,
            )
            db.add(existing)
        else:
            existing.count += 1
            existing.last_seen_at = now
            existing.resolved = False
        recorded.append({
            "errorCode": d.error_code,
            "label": d.label,
            "remediationTip": d.remediation_tip,
        })
    await db.commit()
    return {"detected": recorded}


@router.post("/variants/generate")
async def generate_verified_practice_variant(
    payload: GenerateVariantPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """C5: Sinh bài tập biến thể theo độ khó người dùng & tự kiểm chứng đáp án."""
    from app.models.personalization import GeneratedVariantItem  # noqa: PLC0415
    from app.services.personalization.variant_generator import (  # noqa: PLC0415
        generate_verified_variant,
    )

    gen = generate_verified_variant(
        concept_id=payload.conceptId,
        target_difficulty=payload.targetDifficulty,
    )
    row = GeneratedVariantItem(
        base_item_type=payload.baseItemType,
        base_item_id=payload.baseItemId,
        user_id=current_user.id,
        concept_id=payload.conceptId,
        target_difficulty=gen["targetDifficulty"],
        content_json=gen["content"],
        verifier_status=gen["verifierStatus"],
        verifier_log=gen["verifierLog"],
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return {
        "id": str(row.id),
        "targetDifficulty": row.target_difficulty,
        "verifierStatus": row.verifier_status,
        "verifierLog": row.verifier_log,
        "content": row.content_json,
    }


# ==============================================================================
# CUR-16 WAVES 4–6: D1–D4 (Advisor & Reflection), E1–E4 (Motivation/Peer), Eval
# ==============================================================================


class ReflectionNotePayload(BaseModel):
    userNote: str = Field(min_length=1, max_length=2000)


@router.get("/advisor-context")
async def get_advisor_learner_context(
    current_user: CurrentUser,
    db: DB,
    codeStep: int = 1,
) -> dict[str, Any]:
    """D1–D3: Ngữ cảnh Learner Model gọn nhẹ cho AI Cố vấn + gợi ý code 3 bậc."""
    from app.models.personalization import (  # noqa: PLC0415
        AdaptiveRecommendation,
        LearnerErrorPattern,
    )
    from app.services.personalization.advisor_context import (  # noqa: PLC0415
        build_learner_context_snapshot,
        personalized_code_hint,
    )

    states = (
        await db.scalars(
            select(LearnerConceptState)
            .where(LearnerConceptState.user_id == current_user.id)
            .order_by(LearnerConceptState.p_know.asc())
            .limit(5)
        )
    ).all()
    concepts = {c.id: c.name for c in (await db.scalars(select(Concept))).all()}
    weak_list = [
        {
            "conceptId": s.concept_id,
            "conceptName": concepts.get(s.concept_id, s.concept_id),
            "masteryPercent": round(s.p_know * 100),
            "confidenceLabel": s.confidence_label,
        }
        for s in states
    ]

    err_rows = (
        await db.scalars(
            select(LearnerErrorPattern)
            .where(
                LearnerErrorPattern.user_id == current_user.id,
                LearnerErrorPattern.resolved.is_(False),
            )
            .order_by(LearnerErrorPattern.count.desc())
            .limit(3)
        )
    ).all()
    err_list = [
        {
            "errorCode": e.error_code,
            "label": e.label,
            "remediationTip": e.remediation_tip,
            "count": e.count,
        }
        for e in err_rows
    ]

    goal = await db.scalar(
        select(LearnerGoal)
        .where(LearnerGoal.user_id == current_user.id, LearnerGoal.is_active.is_(True))
        .limit(1)
    )
    recs = (
        await db.scalars(
            select(AdaptiveRecommendation)
            .where(
                AdaptiveRecommendation.user_id == current_user.id,
                AdaptiveRecommendation.status == "pending",
            )
            .order_by(AdaptiveRecommendation.priority_score.desc())
            .limit(3)
        )
    ).all()

    snapshot = build_learner_context_snapshot(
        weak_concepts=weak_list,
        error_patterns=err_list,
        active_goal=_serialize_goal(goal) if goal else None,
        next_actions=[{"title": r.title} for r in recs],
    )
    snapshot["codeHint"] = personalized_code_hint(err_list, step=codeStep)
    return snapshot


@router.get("/weekly-reflection")
async def get_weekly_reflection(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """D4: Tổng hợp đối thoại phản tư hàng tuần từ dữ liệu thật."""
    from app.models.personalization import WeeklyReflection  # noqa: PLC0415

    today = datetime.datetime.now(datetime.UTC).date()
    week_start = today - datetime.timedelta(days=today.weekday())

    row = await db.scalar(
        select(WeeklyReflection).where(
            WeeklyReflection.user_id == current_user.id,
            WeeklyReflection.week_start == week_start,
        )
    )

    since = datetime.datetime.now(datetime.UTC) - datetime.timedelta(days=7)
    hist = (
        await db.scalars(
            select(LearnerConceptHistory)
            .where(
                LearnerConceptHistory.user_id == current_user.id,
                LearnerConceptHistory.created_at >= since,
                LearnerConceptHistory.is_synthetic.is_(False),
            )
        )
    ).all()
    states = (
        await db.scalars(
            select(LearnerConceptState)
            .where(LearnerConceptState.user_id == current_user.id)
            .order_by(LearnerConceptState.p_know.asc())
            .limit(3)
        )
    ).all()
    concepts = {c.id: c.name for c in (await db.scalars(select(Concept))).all()}

    summary = {
        "weekStart": week_start.isoformat(),
        "eventsThisWeek": len(hist),
        "accuracyPercent": (
            round(sum(h.observed_correct for h in hist) / len(hist) * 100) if hist else 0
        ),
        "focusNextWeek": [
            {
                "conceptId": s.concept_id,
                "name": concepts.get(s.concept_id, s.concept_id),
                "masteryPercent": round(s.p_know * 100),
            }
            for s in states
        ],
    }
    return {
        "weekStart": week_start.isoformat(),
        "summary": summary,
        "userNote": row.user_note if row else None,
    }


@router.post("/weekly-reflection")
async def save_weekly_reflection(
    payload: ReflectionNotePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """D4: Lưu phản hồi / điều chỉnh mục tiêu tuần tới của sinh viên."""
    from app.models.personalization import WeeklyReflection  # noqa: PLC0415

    today = datetime.datetime.now(datetime.UTC).date()
    week_start = today - datetime.timedelta(days=today.weekday())

    row = await db.scalar(
        select(WeeklyReflection).where(
            WeeklyReflection.user_id == current_user.id,
            WeeklyReflection.week_start == week_start,
        )
    )
    if row is None:
        row = WeeklyReflection(
            user_id=current_user.id,
            week_start=week_start,
            summary_json={},
            user_note=payload.userNote.strip(),
        )
        db.add(row)
    else:
        row.user_note = payload.userNote.strip()
    await db.commit()
    return {"weekStart": week_start.isoformat(), "userNote": row.user_note}


@router.get("/daily-quests")
async def get_personalized_daily_quests(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """E1 + E2: Nhiệm vụ hằng ngày cá nhân hóa & khung giờ nhắc tối ưu."""
    from app.models.models import Flashcard  # noqa: PLC0415
    from app.services.personalization.social_motivation import (  # noqa: PLC0415
        compute_smart_reminder_hour,
        generate_personalized_quests,
    )

    states = (
        await db.scalars(
            select(LearnerConceptState)
            .where(LearnerConceptState.user_id == current_user.id)
            .order_by(LearnerConceptState.p_know.asc())
            .limit(3)
        )
    ).all()
    concepts = {c.id: c.name for c in (await db.scalars(select(Concept))).all()}
    weak_list = [
        {
            "conceptId": s.concept_id,
            "conceptName": concepts.get(s.concept_id, s.concept_id),
            "masteryPercent": round(s.p_know * 100),
        }
        for s in states
    ]

    today_iso = datetime.datetime.now(datetime.UTC).date().isoformat()
    due_fc = int(
        await db.scalar(select(func.count(Flashcard.id)).where(Flashcard.due_date <= today_iso))
        or 0
    )
    goal = await db.scalar(
        select(LearnerGoal)
        .where(LearnerGoal.user_id == current_user.id, LearnerGoal.is_active.is_(True))
        .limit(1)
    )
    behavior = await db.get(LearnerBehaviorProfile, current_user.id)
    reminder = compute_smart_reminder_hour(
        list(behavior.preferred_hours_hist or []) if behavior else []
    )
    return {
        "quests": generate_personalized_quests(
            weak_concepts=weak_list,
            due_flashcards=due_fc,
            weekly_hours=goal.weekly_hours if goal else 6,
        ),
        "smartReminder": reminder,
    }


@router.get("/peer-benchmark")
async def get_anonymous_peer_benchmark(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """E3: So sánh ẩn danh với nhóm tương đồng (k-anonymity bắt buộc n >= 10)."""
    from app.services.personalization.social_motivation import compute_peer_comparison  # noqa: PLC0415

    rows = (
        await db.execute(
            select(
                LearnerConceptState.user_id,
                func.avg(LearnerConceptState.p_know).label("avg_p"),
            ).group_by(LearnerConceptState.user_id)
        )
    ).all()

    user_avg = 0.0
    peers: list[float] = []
    for uid, avg_p in rows:
        pct = float(avg_p or 0.0) * 100.0
        if uid == current_user.id:
            user_avg = pct
        else:
            peers.append(pct)

    return compute_peer_comparison(user_avg, peers, min_k=10)


@router.get("/evaluation/summary")
async def get_personalization_eval_summary(
    _current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Wave 6: Thước đo khoa học (ROC-AUC, Brier, Log-Loss, Pre/Post) — lọc cứng is_synthetic=False."""
    from app.models.personalization import EvalTestSnapshot, ExperimentAssignment  # noqa: PLC0415
    from app.services.personalization.evaluation_metrics import (  # noqa: PLC0415
        compute_brier_and_logloss,
        compute_roc_auc,
        summarize_pre_post,
    )

    hist = (
        await db.scalars(
            select(LearnerConceptHistory)
            .where(LearnerConceptHistory.is_synthetic.is_(False))
            .order_by(LearnerConceptHistory.created_at.desc())
            .limit(5000)
        )
    ).all()
    y_true = [1 if h.observed_correct >= 0.5 else 0 for h in hist]
    y_prob = [float(h.predicted_p_know) for h in hist]

    auc = compute_roc_auc(y_true, y_prob)
    calib = compute_brier_and_logloss(y_true, y_prob)

    snaps = (
        await db.scalars(
            select(EvalTestSnapshot).where(EvalTestSnapshot.is_synthetic.is_(False))
        )
    ).all()
    pre_scores = [s.score_percent for s in snaps if s.phase == "pre"]
    post_scores = [s.score_percent for s in snaps if s.phase == "post"]

    arms = (
        await db.execute(
            select(ExperimentAssignment.arm, func.count(ExperimentAssignment.id))
            .where(ExperimentAssignment.is_synthetic.is_(False))
            .group_by(ExperimentAssignment.arm)
        )
    ).all()

    return {
        "realObservationsCount": len(hist),
        "offlineMetrics": {
            "rocAuc": auc,
            **calib,
        },
        "prePost": summarize_pre_post(pre_scores, post_scores),
        "experimentArms": {str(arm): int(cnt) for arm, cnt in arms},
        "syntheticExcluded": True,
    }
