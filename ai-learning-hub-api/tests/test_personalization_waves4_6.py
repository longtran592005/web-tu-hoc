"""Unit tests thuần logic cho CUR-16 Waves 4-6 (Advisor Context, Social/E1-E4, Eval Metrics)."""

from app.services.personalization.advisor_context import (
    build_learner_context_snapshot,
    explain_concept_by_level,
    personalized_code_hint,
)
from app.services.personalization.evaluation_metrics import (
    compute_brier_and_logloss,
    compute_roc_auc,
    summarize_pre_post,
)
from app.services.personalization.social_motivation import (
    compute_peer_comparison,
    compute_smart_reminder_hour,
    generate_personalized_quests,
    upgrade_early_warning_signals,
)


def test_advisor_context_and_level_adaptation():
    snap = build_learner_context_snapshot(
        weak_concepts=[{"conceptName": "Con trỏ", "masteryPercent": 32, "confidenceLabel": "medium"}],
        error_patterns=[{"errorCode": "off_by_one", "label": "Lỗi biên vòng lặp", "count": 3}],
        active_goal={"goalType": "internship", "weeklyHours": 8},
        next_actions=[{"title": "Ôn khái niệm: Con trỏ"}],
    )
    assert "Con trỏ" in snap["tier0Summary"]
    assert explain_concept_by_level(concept_name="Con trỏ", p_know=0.25, confidence_label="low")["level"] == "beginner"
    assert explain_concept_by_level(concept_name="Con trỏ", p_know=0.85, confidence_label="high")["level"] == "advanced"
    hint = personalized_code_hint([{"errorCode": "off_by_one", "label": "Lỗi biên", "remediationTip": "Dùng < len"}], step=2)
    assert hint["matchedErrorCode"] == "off_by_one"


def test_social_motivation_and_k_anonymity():
    quests = generate_personalized_quests(
        weak_concepts=[{"conceptName": "Con trỏ", "masteryPercent": 30}],
        due_flashcards=12,
        weekly_hours=6,
    )
    assert len(quests) == 3

    rem = compute_smart_reminder_hour([0] * 21 + [5, 1, 0], consecutive_ignored=3)
    assert rem["recommendedHour"] == 21
    assert rem["intervalDays"] == 2

    # Privacy guard: < 10 peers -> unavailable
    small = compute_peer_comparison(70.0, [50.0, 60.0, 80.0], min_k=10)
    assert small["available"] is False

    large = compute_peer_comparison(75.0, [float(i * 5) for i in range(1, 15)], min_k=10)
    assert large["available"] is True and large["sampleSize"] == 14

    ew = upgrade_early_warning_signals(avg_p_know=0.3, abandon_rate=0.5, dismissed_proposals=3)
    assert len(ew) == 3


def test_eval_metrics_auc_brier_and_pre_post():
    auc = compute_roc_auc([1, 1, 0, 0], [0.9, 0.8, 0.2, 0.1])
    assert auc == 1.0
    bl = compute_brier_and_logloss([1, 0], [0.9, 0.1])
    assert bl["brierScore"] == 0.01
    pp = summarize_pre_post([50.0, 60.0], [75.0, 80.0])
    assert pp["avgGain"] == 22.5
