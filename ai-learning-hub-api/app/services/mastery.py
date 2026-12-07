"""Tính mức thành thạo cho từng khái niệm (mốc 4, mục 5) — logic thuần, không AI.

Chuyển đổi từ src/lib/mastery.ts.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal

MasteryLevel = Literal["not-started", "learning", "strong", "weak"]

# Cấu hình MASTERY
MASTERY_STRONG_SCORE = 75
MASTERY_WEAK_SCORE = 45
MASTERY_MIN_ACTIVITY_FOR_LEARNING = 1
MASTERY_DECAY_PER_WEEK = 0.06
MASTERY_MAX_DECAY = 0.35
MASTERY_DECAY_AFTER_DAYS = 14
CODE_SOLUTION_VIEWED_PENALTY = 0.5
QUIZ_RECENCY_BASE = 0.98

WEIGHT_QUIZ = 0.4
WEIGHT_PLACEMENT = 0.15
WEIGHT_FLASHCARD = 0.25
WEIGHT_COVERAGE = 0.2
WEIGHT_CODE = 0.2


@dataclass
class MasteryEvidence:
    quiz_accuracy: float = 0.0
    quiz_attempts: int = 0
    placement_score: float | None = None  # 0.0 - 1.0
    flashcard_retention: float = 0.0
    flashcard_reviews: int = 0
    coverage_ratio: float = 0.0
    code_solved_ratio: float = 0.0
    code_attempts: int = 0
    code_solution_viewed: bool = False
    last_activity_at: str | None = None


@dataclass
class WeakSignal:
    type: Literal["low-quiz", "low-retention", "decayed", "stalled", "failed-code"]
    label: str
    detail: str


@dataclass
class ConceptMastery:
    concept_id: str
    level: MasteryLevel
    score: int
    evidence: MasteryEvidence
    weak_signals: list[WeakSignal] = field(default_factory=list)
    computed_at: str = ""


def parse_datetime(dt_str: str | datetime | None) -> datetime | None:
    if not dt_str:
        return None
    if isinstance(dt_str, datetime):
        if dt_str.tzinfo is None:
            return dt_str.replace(tzinfo=UTC)
        return dt_str
    try:
        # replace Z with +00:00
        clean = dt_str.replace("Z", "+00:00")
        return datetime.fromisoformat(clean)
    except Exception:
        return None


def days_between(from_str: str | datetime | None, now: datetime) -> float:
    if not from_str:
        return 0.0
    dt = parse_datetime(from_str)
    if not dt:
        return 0.0
    if now.tzinfo is None:
        now = now.replace(tzinfo=UTC)
    diff = (now - dt).total_seconds()
    return max(0.0, diff / 86400.0)


def decay_factor(last_activity_at: str | datetime | None, now: datetime) -> float:
    """Hệ số suy giảm theo thời gian (1 = không suy giảm)."""
    if not last_activity_at:
        return 1.0
    days = days_between(last_activity_at, now)
    if days <= MASTERY_DECAY_AFTER_DAYS:
        return 1.0
    weeks = (days - MASTERY_DECAY_AFTER_DAYS) / 7.0
    return max(1.0 - MASTERY_MAX_DECAY, 1.0 - weeks * MASTERY_DECAY_PER_WEEK)


def raw_mastery_score(evidence: MasteryEvidence, now: datetime) -> int:
    """Điểm thành thạo 0-100 từ bằng chứng (chưa áp suy giảm/hoặc áp suy giảm)."""
    parts: list[tuple[float, float]] = []

    if evidence.quiz_attempts > 0:
        parts.append((evidence.quiz_accuracy, WEIGHT_QUIZ))
    if evidence.placement_score is not None:
        parts.append((evidence.placement_score, WEIGHT_PLACEMENT))
    if evidence.flashcard_reviews > 0:
        parts.append((evidence.flashcard_retention, WEIGHT_FLASHCARD))
    if evidence.coverage_ratio > 0:
        parts.append((evidence.coverage_ratio, WEIGHT_COVERAGE))
    if evidence.code_attempts > 0:
        penalty = CODE_SOLUTION_VIEWED_PENALTY if evidence.code_solution_viewed else 1.0
        parts.append((evidence.code_solved_ratio * penalty, WEIGHT_CODE))

    if not parts:
        return 0

    weight_sum = sum(p[1] for p in parts)
    weighted = sum(p[0] * p[1] for p in parts) / weight_sum
    decayed = weighted * decay_factor(evidence.last_activity_at, now)
    return round(min(1.0, max(0.0, decayed)) * 100)


def has_activity(evidence: MasteryEvidence) -> bool:
    """Có bằng chứng hoạt động nào chưa."""
    return (
        evidence.quiz_attempts >= MASTERY_MIN_ACTIVITY_FOR_LEARNING
        or evidence.flashcard_reviews >= MASTERY_MIN_ACTIVITY_FOR_LEARNING
        or evidence.coverage_ratio > 0
        or evidence.code_attempts >= MASTERY_MIN_ACTIVITY_FOR_LEARNING
        or evidence.placement_score is not None
    )


def classify_mastery(score: int, evidence: MasteryEvidence) -> MasteryLevel:
    """Xếp mức thành thạo từ điểm và bằng chứng."""
    if not has_activity(evidence):
        return "not-started"
    if score >= MASTERY_STRONG_SCORE:
        return "strong"
    if score < MASTERY_WEAK_SCORE:
        return "weak"
    return "learning"


def weak_signals_of(
    evidence: MasteryEvidence,
    level: MasteryLevel,
    now: datetime,
) -> list[WeakSignal]:
    signals: list[WeakSignal] = []

    if evidence.quiz_attempts >= 3 and evidence.quiz_accuracy < 0.6:
        signals.append(
            WeakSignal(
                type="low-quiz",
                label="Độ chính xác trắc nghiệm thấp",
                detail=f"Đạt {round(evidence.quiz_accuracy * 100)}% qua {evidence.quiz_attempts} câu gần đây.",
            )
        )

    if evidence.flashcard_reviews >= 5 and evidence.flashcard_retention < 0.65:
        signals.append(
            WeakSignal(
                type="low-retention",
                label="Tỉ lệ nhớ thẻ thấp",
                detail=f"Nhớ đúng {round(evidence.flashcard_retention * 100)}% sau {evidence.flashcard_reviews} lượt ôn.",
            )
        )

    decay = decay_factor(evidence.last_activity_at, now)
    if decay < 0.95 and level != "not-started":
        lost = round((1.0 - decay) * 100)
        days = round(days_between(evidence.last_activity_at, now))
        signals.append(
            WeakSignal(
                type="decayed",
                label="Kiến thức có thể đã suy giảm",
                detail=f"Đã {days} ngày chưa ôn lại (điểm giảm ~{lost}%).",
            )
        )

    if evidence.code_attempts >= 3 and evidence.code_solved_ratio < 0.5:
        signals.append(
            WeakSignal(
                type="failed-code",
                label="Chưa đạt bài code",
                detail=f"Mới giải được {round(evidence.code_solved_ratio * 100)}% số bài code gắn với khái niệm.",
            )
        )

    return signals


def compute_mastery_for_concept(
    concept_id: str,
    quiz_rows: list[dict[str, Any]],
    card_rows: list[dict[str, Any]],
    coverage_rows: list[dict[str, Any]],
    placement_rows: list[dict[str, Any]],
    code_rows: list[dict[str, Any]],
    now: datetime | None = None,
) -> ConceptMastery:
    if now is None:
        now = datetime.now(UTC)
    elif now.tzinfo is None:
        now = now.replace(tzinfo=UTC)

    # Quiz weighted accuracy
    weighted_correct = 0.0
    weighted_total = 0.0
    quiz_attempts = 0
    for row in quiz_rows:
        age = days_between(row.get("occurred_at") or row.get("occurredAt"), now)
        recency = QUIZ_RECENCY_BASE**age
        correct = float(row.get("correct", 0))
        total = float(row.get("total", 0))
        weighted_correct += correct * recency
        weighted_total += total * recency
        quiz_attempts += int(total)

    reviews = sum(int(r.get("reviews", 0)) for r in card_rows)
    review_correct = sum(int(r.get("correct", 0)) for r in card_rows)
    coverage_ratio = max(
        [float(r.get("coverage_ratio") or r.get("coverageRatio", 0.0)) for r in coverage_rows]
        or [0.0]
    )

    code_attempts = sum(int(r.get("attempts", 0)) for r in code_rows)
    code_solved = sum(int(r.get("solved", 0)) for r in code_rows)
    code_total = max(
        [int(r.get("total_problems") or r.get("totalProblems", 0)) for r in code_rows] or [0]
    )
    code_solved_ratio = min(1.0, code_solved / code_total) if code_total > 0 else 0.0
    code_solution_viewed = any(
        bool(r.get("solution_viewed") or r.get("solutionViewed")) for r in code_rows
    )

    # placement
    placement_score: float | None = None
    if placement_rows:
        # sort by occurredAt descending
        sorted_p = sorted(
            placement_rows,
            key=lambda r: str(r.get("occurred_at") or r.get("occurredAt", "")),
            reverse=True,
        )
        pct = float(sorted_p[0].get("percentage", 0.0))
        placement_score = pct / 100.0

    # find latest activity
    all_dates: list[str] = []
    for r in quiz_rows:
        d = r.get("occurred_at") or r.get("occurredAt")
        if d:
            all_dates.append(str(d))
    for r in card_rows:
        d = r.get("last_reviewed_at") or r.get("lastReviewedAt")
        if d:
            all_dates.append(str(d))
    for r in coverage_rows:
        d = r.get("last_activity_at") or r.get("lastActivityAt")
        if d:
            all_dates.append(str(d))
    for r in code_rows:
        d = r.get("last_activity_at") or r.get("lastActivityAt")
        if d:
            all_dates.append(str(d))
    for r in placement_rows:
        d = r.get("occurred_at") or r.get("occurredAt")
        if d:
            all_dates.append(str(d))

    last_activity_at = max(all_dates) if all_dates else None

    evidence = MasteryEvidence(
        quiz_accuracy=weighted_correct / weighted_total if weighted_total > 0 else 0.0,
        quiz_attempts=quiz_attempts,
        placement_score=placement_score,
        flashcard_retention=review_correct / reviews if reviews > 0 else 0.0,
        flashcard_reviews=reviews,
        coverage_ratio=coverage_ratio,
        code_solved_ratio=code_solved_ratio,
        code_attempts=code_attempts,
        code_solution_viewed=code_solution_viewed,
        last_activity_at=last_activity_at,
    )

    score = raw_mastery_score(evidence, now)
    level = classify_mastery(score, evidence)

    return ConceptMastery(
        concept_id=concept_id,
        level=level,
        score=0 if level == "not-started" else score,
        evidence=evidence,
        weak_signals=[] if level == "not-started" else weak_signals_of(evidence, level, now),
        computed_at=now.isoformat(),
    )


def aggregate_mastery(masteries: list[ConceptMastery]) -> dict[str, Any]:
    """Mức thành thạo tổng hợp của một tập khái niệm (ví dụ theo môn)."""
    counts = {"strong": 0, "learning": 0, "weak": 0, "not-started": 0}
    for item in masteries:
        counts[item.level] = counts.get(item.level, 0) + 1

    tracked = [item for item in masteries if item.level != "not-started"]
    score = round(sum(item.score for item in tracked) / len(tracked)) if tracked else 0

    if counts["not-started"] == len(masteries):
        level: MasteryLevel = "not-started"
    elif score >= MASTERY_STRONG_SCORE:
        level = "strong"
    elif score < MASTERY_WEAK_SCORE:
        level = "weak"
    else:
        level = "learning"

    return {
        "score": score,
        "level": level,
        "strongCount": counts["strong"],
        "learningCount": counts["learning"],
        "weakCount": counts["weak"],
        "notStartedCount": counts["not-started"],
    }
