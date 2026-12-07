"""Kiểm thử đơn vị thuần Python cho hệ thống cảnh báo sớm (Early Warning).

Dùng lại nguyên vẹn vector kiểm thử vàng từ frontend (src/lib/__tests__/early-warning.test.ts).
"""

from app.services.early_warning import (
    EarlyWarningConfig,
    StudentRiskMetrics,
    analyze_data_quality,
    assess_student_risk,
)


def make_metrics(**kwargs: object) -> StudentRiskMetrics:
    base: dict[str, object] = {
        "active_days_14": 8,
        "total_events": 40,
        "days_since_last_active": 1,
        "minutes_7d": 120,
        "minutes_7d_before": 130,
        "quiz_avg_5": 74.0,
        "quiz_avg_5_before": 76.0,
        "quiz_attempts_14": 2,
        "code_submissions_14": 2,
        "overdue_count": 0,
    }
    base.update(kwargs)
    return StudentRiskMetrics(**base)  # type: ignore[arg-type]


def test_new_student_no_activity_not_at_risk() -> None:
    assessment = assess_student_risk(
        make_metrics(active_days_14=0, total_events=0, quiz_attempts_14=0)
    )
    assert assessment.risk_level == "none"
    assert assessment.reasons == []
    assert not assessment.data_quality.sufficient
    assert "no-metrics" in assessment.data_quality.missing


def test_new_student_few_events_not_at_risk() -> None:
    assessment = assess_student_risk(
        make_metrics(
            active_days_14=2,
            total_events=4,
            minutes_7d=40,
            minutes_7d_before=0,
            quiz_avg_5=64.0,
            quiz_avg_5_before=None,
        )
    )
    assert assessment.risk_level == "none"
    assert assessment.reasons == []
    assert not assessment.data_quality.sufficient
    assert "active-days-loose" in assessment.data_quality.missing
    assert "events-loose" in assessment.data_quality.missing
    assert len(assessment.data_quality.note) > 0


def test_data_quality_sufficient_for_established_student() -> None:
    quality = analyze_data_quality(make_metrics())
    assert quality.sufficient
    assert quality.missing == []


def test_high_risk_multiple_severe_reasons() -> None:
    assessment = assess_student_risk(
        make_metrics(
            active_days_14=0,
            days_since_last_active=9,
            minutes_7d=0,
            minutes_7d_before=150,
            quiz_avg_5=42.0,
            quiz_avg_5_before=63.0,
            quiz_attempts_14=0,
            code_submissions_14=0,
            overdue_count=2,
        )
    )
    assert assessment.risk_level == "high"
    codes = [r.code for r in assessment.reasons]
    assert "inactive-7d-plus" in codes
    assert "study-minutes-dropped" in codes
    assert "quiz-average-low" in codes
    assert "no-quiz-activity" in codes
    assert "no-code-activity" in codes
    assert "overdue-deadlines" in codes
    for r in assessment.reasons:
        assert len(r.label) > 0
        assert len(r.detail) > 0


def test_medium_risk_two_reasons() -> None:
    assessment = assess_student_risk(
        make_metrics(
            days_since_last_active=8,
            minutes_7d=140,
            minutes_7d_before=100,
            code_submissions_14=0,
        )
    )
    assert assessment.risk_level == "medium"
    assert [r.code for r in assessment.reasons] == ["inactive-7d-plus", "no-code-activity"]


def test_low_risk_single_inactive_reason() -> None:
    assessment = assess_student_risk(
        make_metrics(days_since_last_active=7, minutes_7d=220, minutes_7d_before=120)
    )
    assert assessment.risk_level == "low"
    assert [r.code for r in assessment.reasons] == ["inactive-7d-plus"]


def test_high_risk_severe_combination_low_quiz_and_overdue() -> None:
    assessment = assess_student_risk(
        make_metrics(
            days_since_last_active=1,
            quiz_avg_5=40.0,
            quiz_avg_5_before=42.0,
            overdue_count=2,
        )
    )
    assert assessment.risk_level == "high"
    assert len(assessment.reasons) == 2


def test_no_issue_none_risk() -> None:
    assessment = assess_student_risk(make_metrics())
    assert assessment.risk_level == "none"
    assert assessment.reasons == []
    assert assessment.data_quality.sufficient


def test_single_heavy_reason_inactive_14d_reaches_high() -> None:
    assessment = assess_student_risk(
        make_metrics(days_since_last_active=15, minutes_7d=200, minutes_7d_before=200)
    )
    assert len(assessment.reasons) == 1
    assert assessment.reasons[0].code == "inactive-7d-plus"
    assert assessment.reasons[0].weight == 5
    assert assessment.risk_level == "high"


def test_single_heavy_reason_overdue_3_reaches_high() -> None:
    assessment = assess_student_risk(make_metrics(overdue_count=3))
    assert len(assessment.reasons) == 1
    assert assessment.reasons[0].code == "overdue-deadlines"
    assert assessment.reasons[0].weight == 5
    assert assessment.risk_level == "high"


def test_single_moderate_reason_quiz_below_50_reaches_medium() -> None:
    assessment = assess_student_risk(make_metrics(quiz_avg_5=42.0, quiz_avg_5_before=45.0))
    assert len(assessment.reasons) == 1
    assert assessment.reasons[0].code == "quiz-average-low"
    assert assessment.reasons[0].weight == 3
    assert assessment.risk_level == "medium"


def test_configurable_threshold_inactive_days() -> None:
    default_check = assess_student_risk(make_metrics(days_since_last_active=5))
    assert not any(r.code == "inactive-7d-plus" for r in default_check.reasons)

    cfg = EarlyWarningConfig(inactive_days_threshold=4)
    custom_check = assess_student_risk(make_metrics(days_since_last_active=5), config=cfg)
    assert any(r.code == "inactive-7d-plus" for r in custom_check.reasons)
