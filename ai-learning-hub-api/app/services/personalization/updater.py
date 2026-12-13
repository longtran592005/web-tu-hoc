"""Bộ cập nhật Learner Model idempotent (BKT + Elo + Confidence + Behavior Profile)."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import (
    CodeSubmissionRecord,
    Concept,
    ConceptMastery,
    FlashcardReview,
    QuizAttempt,
    QuizQuestion,
    StudySession,
)
from app.models.personalization import (
    LearnerBehaviorProfile,
    LearnerConceptHistory,
    LearnerConceptState,
)
from app.services.personalization.behavior import (
    BehaviorInput,
    compute_behavior_profile,
    extract_hour_vn,
)
from app.services.personalization.bkt import BktParams, update_bkt
from app.services.personalization.confidence import compute_confidence
from app.services.personalization.elo import DEFAULT_RATING, DEFAULT_RD, difficulty_to_elo, update_elo

logger = logging.getLogger("alh.personalization")


def _level_from_pknow(p_know: float, obs_count: int) -> str:
    if obs_count <= 0:
        return "not-started"
    if p_know >= 0.75:
        return "strong"
    if p_know < 0.45:
        return "weak"
    return "learning"


async def ingest_learning_observation(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    concept_id: str,
    event_type: str,
    source_id: str,
    observed_correct: float,
    item_difficulty: str | None = None,
    delta_reason: str | None = None,
    occurred_at: datetime | None = None,
    is_synthetic: bool = False,
    commit: bool = False,
) -> LearnerConceptState | None:
    """Cập nhật BKT + Elo + Confidence cho 1 quan sát (idempotent theo source_id).

    Nếu `concept_id` không tồn tại trong bảng `concepts`, bỏ qua an toàn (return None).
    """
    if not concept_id:
        return None
    exists = await db.scalar(select(Concept.id).where(Concept.id == concept_id))
    if exists is None:
        return None

    dup = await db.scalar(
        select(LearnerConceptHistory.id).where(
            LearnerConceptHistory.user_id == user_id,
            LearnerConceptHistory.concept_id == concept_id,
            LearnerConceptHistory.event_type == event_type,
            LearnerConceptHistory.source_id == source_id,
        )
    )
    if dup is not None:
        return await db.scalar(
            select(LearnerConceptState).where(
                LearnerConceptState.user_id == user_id,
                LearnerConceptState.concept_id == concept_id,
            )
        )

    now = occurred_at or datetime.now(UTC)
    if now.tzinfo is None:
        now = now.replace(tzinfo=UTC)

    state = await db.scalar(
        select(LearnerConceptState).where(
            LearnerConceptState.user_id == user_id,
            LearnerConceptState.concept_id == concept_id,
        )
    )
    if state is None:
        state = LearnerConceptState(
            user_id=user_id,
            concept_id=concept_id,
            p_know=0.20,
            p_learn=0.15,
            p_slip=0.10,
            p_guess=0.20,
            elo_rating=DEFAULT_RATING,
            elo_rd=DEFAULT_RD,
            confidence=0.10,
            confidence_label="low",
            observation_count=0,
            source_types=[],
            stability_days=7.0,
            last_practiced_at=None,
            model_version="bkt-elo-v1",
        )
        db.add(state)

    elapsed_days = 0.0
    if state.last_practiced_at is not None:
        last_dt = state.last_practiced_at
        if last_dt.tzinfo is None:
            last_dt = last_dt.replace(tzinfo=UTC)
        elapsed_days = max(0.0, (now - last_dt).total_seconds() / 86400.0)

    params = BktParams(
        p_init=0.20,
        p_learn=state.p_learn,
        p_slip=state.p_slip,
        p_guess=state.p_guess,
    )
    bkt_res = update_bkt(
        state.p_know,
        observed_correct,
        params=params,
        elapsed_days=elapsed_days,
        stability_days=state.stability_days,
    )

    elo_before = state.elo_rating
    item_elo = difficulty_to_elo(item_difficulty)
    elo_res = update_elo(
        state.elo_rating,
        state.elo_rd,
        item_elo,
        observed_correct,
        elapsed_days=elapsed_days,
    )

    sources = list(state.source_types or [])
    if event_type not in sources:
        sources.append(event_type)

    new_obs = state.observation_count + 1
    conf_score, conf_label = compute_confidence(
        new_obs,
        elo_res.rd_after,
        source_diversity=len(sources),
        days_since_last=0.0,
    )

    state.p_know = bkt_res.p_know_after
    state.elo_rating = elo_res.rating_after
    state.elo_rd = elo_res.rd_after
    state.stability_days = bkt_res.stability_days_after
    state.observation_count = new_obs
    state.source_types = sources
    state.confidence = conf_score
    state.confidence_label = conf_label
    state.last_practiced_at = now

    history = LearnerConceptHistory(
        user_id=user_id,
        concept_id=concept_id,
        event_type=event_type,
        source_id=source_id,
        observed_correct=round(max(0.0, min(1.0, float(observed_correct))), 4),
        predicted_p_know=bkt_res.predicted_correct,
        p_know_after=bkt_res.p_know_after,
        elo_before=round(elo_before, 2),
        elo_after=elo_res.rating_after,
        delta_reason=delta_reason or f"{event_type}: {round(observed_correct * 100)}%",
        is_synthetic=is_synthetic,
        created_at=now,
    )
    db.add(history)

    # Đồng bộ ngược về bảng concept_mastery cũ để mọi màn hình cũ hoạt động mượt
    legacy = await db.scalar(
        select(ConceptMastery).where(
            ConceptMastery.user_id == user_id,
            ConceptMastery.concept_id == concept_id,
        )
    )
    score_100 = round(bkt_res.p_know_after * 100)
    level = _level_from_pknow(bkt_res.p_know_after, new_obs)
    if legacy is None:
        legacy = ConceptMastery(
            user_id=user_id,
            concept_id=concept_id,
            level=level,
            score=score_100,
            last_activity_at=now,
            computed_at=now,
            is_sample=is_synthetic,
        )
        db.add(legacy)
    else:
        legacy.level = level
        legacy.score = score_100
        legacy.last_activity_at = now
        legacy.computed_at = now

    if commit:
        await db.commit()
    return state


async def refresh_behavior_profile(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    commit: bool = False,
) -> LearnerBehaviorProfile:
    """Tính lại hồ sơ hành vi học tập từ dữ liệu thật 30 ngày gần nhất."""
    since = datetime.now(UTC) - timedelta(days=30)

    sessions = (
        await db.scalars(
            select(StudySession).where(
                StudySession.user_id == user_id,
                StudySession.started_at >= since,
            )
        )
    ).all()

    start_hours: list[int] = []
    session_mins: list[float] = []
    completed_flags: list[bool] = []
    active_dates: set[str] = set()
    modality_counts: dict[str, int] = {}

    for s in sessions:
        hr = extract_hour_vn(s.started_at)
        if hr is not None:
            start_hours.append(hr)
        if s.started_at is not None:
            active_dates.add(s.started_at.date().isoformat())
        mins = max(0.0, (getattr(s, "covered_seconds", 0) or 0) / 60.0)
        if mins > 0:
            session_mins.append(mins)
        completed_flags.append(bool(getattr(s, "completed", False)))
        mod = getattr(s, "media_type", None) or "reading"
        modality_counts[mod] = modality_counts.get(mod, 0) + 1

    quiz_attempts = (
        await db.scalars(
            select(QuizAttempt).where(
                QuizAttempt.user_id == user_id,
                QuizAttempt.started_at >= since,
            )
        )
    ).all()
    if quiz_attempts:
        modality_counts["quiz"] = len(quiz_attempts)
    abandoned_quiz = sum(1 for qa in quiz_attempts if getattr(qa, "status", "") == "in-progress")
    total_quiz = len(quiz_attempts)

    resp_seconds: list[float] = []
    for qa in quiz_attempts:
        elapsed = getattr(qa, "elapsed_seconds", None) or 0
        ans = getattr(qa, "answers", None) or []
        if elapsed > 0 and isinstance(ans, list) and len(ans) > 0:
            resp_seconds.append(elapsed / len(ans))

    fc_reviews = await db.scalar(
        select(func.count(FlashcardReview.id)).where(
            FlashcardReview.user_id == user_id,
            FlashcardReview.reviewed_at >= since,
        )
    )
    if fc_reviews:
        modality_counts["flashcard"] = int(fc_reviews)

    code_subs = await db.scalar(
        select(func.count(CodeSubmissionRecord.id)).where(
            CodeSubmissionRecord.user_id == user_id,
            CodeSubmissionRecord.created_at >= since,
        )
    )
    if code_subs:
        modality_counts["code"] = int(code_subs)

    computed = compute_behavior_profile(
        BehaviorInput(
            session_start_hours=start_hours,
            session_minutes=session_mins,
            session_completed_flags=completed_flags,
            response_seconds=resp_seconds,
            modality_counts=modality_counts,
            active_days_30d=len(active_dates),
            abandoned_attempts=abandoned_quiz,
            total_attempts=total_quiz,
        )
    )

    prof = await db.get(LearnerBehaviorProfile, user_id)
    if prof is None:
        prof = LearnerBehaviorProfile(user_id=user_id, **computed)
        db.add(prof)
    else:
        for k, v in computed.items():
            setattr(prof, k, v)

    if commit:
        await db.commit()
    return prof


async def ingest_quiz_attempt_safe(
    db: AsyncSession,
    user_id: uuid.UUID,
    attempt_id: str,
    answers: list[dict[str, Any]] | dict[str, Any] | None,
) -> int:
    """Cập nhật Learner Model từ 1 lượt làm quiz (không bao giờ làm fail submit quiz)."""
    if not answers:
        return 0
    try:
        items: list[dict[str, Any]] = []
        if isinstance(answers, dict):
            for qid, val in answers.items():
                if isinstance(val, dict):
                    items.append({"questionId": qid, **val})
        elif isinstance(answers, list):
            items = [a for a in answers if isinstance(a, dict)]

        qids = [str(a.get("questionId") or a.get("question_id") or "") for a in items]
        qids = [q for q in qids if q]
        if not qids:
            return 0

        q_rows = (
            await db.scalars(select(QuizQuestion).where(QuizQuestion.id.in_(qids)))
        ).all()
        q_map = {q.id: q for q in q_rows}

        updated = 0
        for a in items:
            qid = str(a.get("questionId") or a.get("question_id") or "")
            q = q_map.get(qid)
            if not q or not q.concept_id:
                continue
            is_corr = a.get("isCorrect")
            if is_corr is None:
                is_corr = a.get("is_correct")
            if is_corr is None:
                continue
            obs = 1.0 if bool(is_corr) else 0.0
            res = await ingest_learning_observation(
                db,
                user_id=user_id,
                concept_id=q.concept_id,
                event_type="quiz",
                source_id=f"{attempt_id}:{qid}",
                observed_correct=obs,
                item_difficulty=q.difficulty,
                delta_reason=f"Quiz {'đúng' if obs >= 0.5 else 'sai'} ({q.difficulty})",
            )
            if res is not None:
                updated += 1
        return updated
    except Exception as exc:
        logger.warning("Personalization hook failed for quiz attempt %s: %s", attempt_id, exc)
        return 0
