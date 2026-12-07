"""Dịch vụ cảnh báo sớm học tập (Early Warning System) - Mốc 7a / TEACH-1.

Hàm thuần không phụ thuộc cơ sở dữ liệu, dùng chung vector kiểm thử với frontend
(src/lib/early-warning.ts).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

RiskLevel = Literal["none", "low", "medium", "high"]

MIN_ACTIVE_DAYS = 3
MIN_TOTAL_EVENTS = 10
DEFAULT_INACTIVE_DAYS = 7
DROP_MINUTES_RECENT = 30
DROP_MINUTES_BASE = 60


@dataclass
class EarlyWarningConfig:
    inactive_days_threshold: int = DEFAULT_INACTIVE_DAYS
    min_active_days: int = MIN_ACTIVE_DAYS
    min_total_events: int = MIN_TOTAL_EVENTS


@dataclass
class RiskReasonDetail:
    code: str
    label: str
    detail: str
    weight: int


@dataclass
class RiskDataQuality:
    sufficient: bool
    missing: list[str] = field(default_factory=list)
    note: str = ""


@dataclass
class StudentRiskMetrics:
    active_days_14: int = 0
    total_events: int = 0
    days_since_last_active: int | None = None
    minutes_7d: int = 0
    minutes_7d_before: int = 0
    quiz_avg_5: float | None = None
    quiz_avg_5_before: float | None = None
    quiz_attempts_14: int = 0
    code_submissions_14: int = 0
    overdue_count: int = 0

    # Alias getters for camelCase compatibility with frontend types
    @property
    def activeDays14(self) -> int:
        return self.active_days_14

    @property
    def totalEvents(self) -> int:
        return self.total_events

    @property
    def daysSinceLastActive(self) -> int | None:
        return self.days_since_last_active

    @property
    def minutes7d(self) -> int:
        return self.minutes_7d

    @property
    def minutes7dBefore(self) -> int:
        return self.minutes_7d_before

    @property
    def quizAvg5(self) -> float | None:
        return self.quiz_avg_5

    @property
    def quizAvg5Before(self) -> float | None:
        return self.quiz_avg_5_before

    @property
    def quizAttempts14(self) -> int:
        return self.quiz_attempts_14

    @property
    def codeSubmissions14(self) -> int:
        return self.code_submissions_14

    @property
    def overdueCount(self) -> int:
        return self.overdue_count


@dataclass
class RiskAssessment:
    risk_level: RiskLevel
    reasons: list[RiskReasonDetail]
    data_quality: RiskDataQuality


def analyze_data_quality(
    metrics: StudentRiskMetrics, config: EarlyWarningConfig | None = None
) -> RiskDataQuality:
    min_active_days = config.min_active_days if config else MIN_ACTIVE_DAYS
    min_total_events = config.min_total_events if config else MIN_TOTAL_EVENTS
    inactive_days_threshold = config.inactive_days_threshold if config else DEFAULT_INACTIVE_DAYS

    active_days_14 = metrics.active_days_14
    total_events = metrics.total_events
    missing: list[str] = []

    if active_days_14 == 0 and total_events == 0:
        missing.append("no-metrics")
        return RiskDataQuality(
            sufficient=False,
            missing=missing,
            note="Chưa có hoạt động học nào được ghi nhận.",
        )

    is_established_student = total_events >= min_total_events and (
        metrics.minutes_7d_before > 0
        or (
            metrics.days_since_last_active is not None
            and metrics.days_since_last_active >= inactive_days_threshold
        )
    )

    if active_days_14 < min_active_days and not is_established_student:
        missing.append("active-days-loose")
    if total_events < min_total_events:
        missing.append("events-loose")

    if missing:
        return RiskDataQuality(
            sufficient=False,
            missing=missing,
            note="Sinh viên mới vào — chưa đủ dữ liệu để cảnh báo (không suy đoán).",
        )
    return RiskDataQuality(sufficient=True, missing=[], note="")


def _inactive_reason(
    metrics: StudentRiskMetrics, threshold: int = DEFAULT_INACTIVE_DAYS
) -> RiskReasonDetail | None:
    days = metrics.days_since_last_active
    if days is not None and days >= threshold:
        weight = 5 if days >= threshold * 2 else (3 if days > threshold else 2)
        return RiskReasonDetail(
            code="inactive-7d-plus",
            label=f"Không hoạt động ≥ {threshold} ngày",
            detail=f"Hoạt động gần nhất cách đây {days} ngày.",
            weight=weight,
        )
    return None


def _minutes_drop_reason(metrics: StudentRiskMetrics) -> RiskReasonDetail | None:
    if metrics.minutes_7d <= DROP_MINUTES_RECENT and metrics.minutes_7d_before >= DROP_MINUTES_BASE:
        drop_pct = round((1 - metrics.minutes_7d / metrics.minutes_7d_before) * 100)
        return RiskReasonDetail(
            code="study-minutes-dropped",
            label="Thời gian học giảm mạnh",
            detail=f"7 ngày gần nhất {metrics.minutes_7d} phút, so với {metrics.minutes_7d_before} phút của 7 ngày trước (-{drop_pct}%).",
            weight=2,
        )
    return None


def _quiz_average_reason(metrics: StudentRiskMetrics) -> RiskReasonDetail | None:
    avg_score = metrics.quiz_avg_5
    if avg_score is not None and avg_score < 50:
        weight = 4 if avg_score < 30 else 3
        return RiskReasonDetail(
            code="quiz-average-low",
            label="Điểm trắc nghiệm trung bình thấp",
            detail=f"Trung bình 5 bài gần nhất {round(avg_score)}% (< 50%).",
            weight=weight,
        )
    return None


def _quiz_declining_reason(metrics: StudentRiskMetrics) -> RiskReasonDetail | None:
    current = metrics.quiz_avg_5
    previous = metrics.quiz_avg_5_before
    if current is not None and previous is not None and current < previous - 15:
        delta = round(current - previous)
        return RiskReasonDetail(
            code="quiz-scores-declining",
            label="Điểm trắc nghiệm giảm liên tục",
            detail=f"Trung bình 5 bài gần nhất {round(current)}% so với {round(previous)}% của đoạn trước ({delta}%).",
            weight=2,
        )
    return None


def _no_quiz_activity_reason(metrics: StudentRiskMetrics) -> RiskReasonDetail | None:
    if metrics.quiz_attempts_14 == 0:
        return RiskReasonDetail(
            code="no-quiz-activity",
            label="Không làm bài trắc nghiệm nào",
            detail="14 ngày gần nhất không có lượt làm trắc nghiệm.",
            weight=1,
        )
    return None


def _no_code_activity_reason(metrics: StudentRiskMetrics) -> RiskReasonDetail | None:
    if metrics.code_submissions_14 == 0:
        return RiskReasonDetail(
            code="no-code-activity",
            label="Không luyện code nào",
            detail="14 ngày gần nhất không có bài nộp luyện code.",
            weight=1,
        )
    return None


def _overdue_reason(metrics: StudentRiskMetrics) -> RiskReasonDetail | None:
    if metrics.overdue_count > 0:
        weight = 5 if metrics.overdue_count >= 3 else (3 if metrics.overdue_count >= 2 else 2)
        return RiskReasonDetail(
            code="overdue-deadlines",
            label="Có deadline đã trễ",
            detail=f"{metrics.overdue_count} hạng mục quá hạn chưa hoàn thành.",
            weight=weight,
        )
    return None


def _level_from_reasons(reasons: list[RiskReasonDetail]) -> RiskLevel:
    if not reasons:
        return "none"
    total_weight = sum(r.weight for r in reasons)
    max_weight = max(r.weight for r in reasons)

    if total_weight >= 5 or max_weight >= 5:
        return "high"
    if total_weight >= 3 or max_weight >= 3:
        return "medium"
    return "low"


def assess_student_risk(
    metrics: StudentRiskMetrics, config: EarlyWarningConfig | None = None
) -> RiskAssessment:
    """Đánh giá rủi ro một sinh viên từ metrics.

    Không đủ dữ liệu -> mức 'none', lý do rỗng (KHÔNG suy đoán).
    """
    data_quality = analyze_data_quality(metrics, config)
    if not data_quality.sufficient:
        return RiskAssessment(risk_level="none", reasons=[], data_quality=data_quality)

    inactive_threshold = config.inactive_days_threshold if config else DEFAULT_INACTIVE_DAYS
    available_minutes = metrics.minutes_7d >= 0 or metrics.minutes_7d_before >= 0

    checks = [
        _inactive_reason(metrics, inactive_threshold),
        _minutes_drop_reason(metrics),
        _quiz_average_reason(metrics),
        _quiz_declining_reason(metrics),
        _no_quiz_activity_reason(metrics),
        _no_code_activity_reason(metrics),
        _overdue_reason(metrics),
    ]

    reasons: list[RiskReasonDetail] = []
    for reason in checks:
        if reason is None:
            continue
        if reason.code == "study-minutes-dropped" and not available_minutes:
            continue
        if (
            reason.code in ("quiz-average-low", "quiz-scores-declining")
            and metrics.quiz_avg_5 is None
        ):
            continue
        reasons.append(reason)

    risk_level = _level_from_reasons(reasons)
    return RiskAssessment(risk_level=risk_level, reasons=reasons, data_quality=data_quality)
