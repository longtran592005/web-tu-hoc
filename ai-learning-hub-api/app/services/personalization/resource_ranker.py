"""B3: Xếp hạng học liệu theo hiệu quả quan sát được (không dùng VARK)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ResourceCandidate:
    resource_set_id: str
    title: str
    kind: str  # video_series | textbook | article
    language: str
    avg_duration_minutes: float
    sample_size: int
    avg_quiz_gain: float  # -1..+1 (điểm quiz sau trừ trước)
    completion_rate: float  # 0..1


def rank_resources(
    candidates: list[ResourceCandidate],
    *,
    preferred_language: str = "vi",
    preferred_session_minutes: float = 30.0,
    prior_gain: float = 0.08,
    prior_weight: int = 5,
) -> list[dict[str, Any]]:
    """Xếp hạng nguồn học liệu bằng Bayesian shrinkage gain + ngôn ngữ + độ dài phiên."""
    if not candidates:
        return []

    ranked: list[dict[str, Any]] = []
    for c in candidates:
        # Bayesian shrinkage để nguồn ít mẫu không bị thổi phồng quá mức
        shrunk_gain = (c.sample_size * c.avg_quiz_gain + prior_weight * prior_gain) / (
            c.sample_size + prior_weight
        )
        lang_bonus = 0.15 if (preferred_language == "any" or c.language == preferred_language) else 0.0

        dur_diff = abs(c.avg_duration_minutes - max(10.0, preferred_session_minutes))
        dur_fit = max(0.0, 1.0 - dur_diff / 60.0) if c.avg_duration_minutes > 0 else 0.5

        score = 0.50 * max(0.0, shrunk_gain + 0.2) + 0.25 * c.completion_rate + 0.15 * dur_fit + lang_bonus

        reasons: list[str] = []
        if c.sample_size >= 5 and c.avg_quiz_gain > 0:
            reasons.append(f"Tăng TB +{round(c.avg_quiz_gain * 100)}% điểm quiz (n={c.sample_size})")
        if c.language == preferred_language and preferred_language != "any":
            reasons.append(f"Đúng ngôn ngữ ưu tiên ({c.language.upper()})")
        if c.avg_duration_minutes > 0 and dur_fit >= 0.65:
            reasons.append(f"Thời lượng ~{round(c.avg_duration_minutes)}p vừa với phiên học")
        if not reasons:
            reasons.append("Chưa đủ dữ liệu hiệu quả — xếp theo độ hoàn thành mặc định")

        ranked.append({
            "resourceSetId": c.resource_set_id,
            "title": c.title,
            "kind": c.kind,
            "language": c.language,
            "avgDurationMinutes": round(c.avg_duration_minutes, 1),
            "sampleSize": c.sample_size,
            "avgQuizGain": round(c.avg_quiz_gain, 3),
            "completionRate": round(c.completion_rate, 3),
            "score": round(score, 4),
            "reasonText": "; ".join(reasons),
        })

    ranked.sort(key=lambda x: x["score"], reverse=True)
    return ranked
