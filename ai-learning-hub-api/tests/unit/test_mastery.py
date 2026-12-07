"""Kiểm thử thuần cho mastery (ca vàng từ frontend)."""

from datetime import datetime

from app.services.mastery import (
    MASTERY_STRONG_SCORE,
    MASTERY_WEAK_SCORE,
    MasteryEvidence,
    classify_mastery,
    compute_mastery_for_concept,
    decay_factor,
    has_activity,
    raw_mastery_score,
)

NOW = datetime.fromisoformat("2026-03-14T01:00:00.000+00:00")
RECENT = "2026-03-13T01:00:00.000Z"
OLD = "2025-09-01T01:00:00.000Z"


def test_decay_factor_grace_period() -> None:
    assert decay_factor(RECENT, NOW) == 1.0
    assert decay_factor(None, NOW) == 1.0


def test_decay_factor_old_capped_at_max_decay() -> None:
    factor = decay_factor(OLD, NOW)
    assert factor < 1.0
    assert factor >= 1.0 - 0.35  # maxDecay is 0.35


def test_no_evidence_is_not_started() -> None:
    state = MasteryEvidence()
    assert has_activity(state) is False
    assert classify_mastery(0, state) == "not-started"


def test_high_quiz_accuracy_is_strong() -> None:
    state = MasteryEvidence(
        quiz_accuracy=0.95,
        quiz_attempts=10,
        last_activity_at=RECENT,
    )
    score = raw_mastery_score(state, NOW)
    assert score >= MASTERY_STRONG_SCORE
    assert classify_mastery(score, state) == "strong"


def test_conflicting_evidence_is_learning() -> None:
    state = MasteryEvidence(
        quiz_accuracy=0.9,
        quiz_attempts=4,
        coverage_ratio=0.2,
        last_activity_at=RECENT,
    )
    score = raw_mastery_score(state, NOW)
    assert score > MASTERY_WEAK_SCORE
    assert score < MASTERY_STRONG_SCORE
    assert classify_mastery(score, state) == "learning"


def test_very_weak_activity_is_weak() -> None:
    state = MasteryEvidence(
        quiz_accuracy=0.1,
        quiz_attempts=3,
        last_activity_at=RECENT,
    )
    score = raw_mastery_score(state, NOW)
    assert classify_mastery(score, state) == "weak"


def test_old_score_decays_compared_to_fresh() -> None:
    fresh = raw_mastery_score(
        MasteryEvidence(quiz_accuracy=1.0, quiz_attempts=5, last_activity_at=RECENT),
        NOW,
    )
    aged = raw_mastery_score(
        MasteryEvidence(quiz_accuracy=1.0, quiz_attempts=5, last_activity_at=OLD),
        NOW,
    )
    assert fresh == 100
    assert aged < fresh
    assert aged == 65  # 100 * (1 - 0.35)


def test_compute_mastery_for_concept_full_pipeline() -> None:
    quiz_rows = [{"occurred_at": RECENT, "correct": 9, "total": 10}]
    cm = compute_mastery_for_concept(
        concept_id="cpt_test",
        quiz_rows=quiz_rows,
        card_rows=[],
        coverage_rows=[],
        placement_rows=[],
        code_rows=[],
        now=NOW,
    )
    assert cm.concept_id == "cpt_test"
    assert cm.score >= 75
    assert cm.level == "strong"
