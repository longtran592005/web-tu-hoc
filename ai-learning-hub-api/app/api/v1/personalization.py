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
