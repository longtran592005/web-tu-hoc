"""B1: Next Best Action — xếp hạng 1–3 việc nên làm tiếp theo có giải thích từng trọng số."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class ActionCandidate:
    target_type: str  # concept | flashcard_deck | roadmap_week | goal_setup
    target_id: str
    title: str
    href: str
    p_know: float  # 0..1
    confidence_label: str  # low | medium | high
    descendant_count: int = 0
    urgency: float = 0.0  # 0..1 (sắp quên / gần deadline / thẻ đến hạn)
    kind: str = "next_best_action"
    custom_reason: str | None = None
    action_payload: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class ScoredAction:
    kind: str
    target_type: str
    target_id: str
    title: str
    href: str
    priority_score: float
    reason_text: str
    reason_factors: dict[str, float]
    action_payload: dict[str, Any]


def rank_next_best_actions(
    candidates: list[ActionCandidate],
    *,
    limit: int = 3,
    w_weakness: float = 0.40,
    w_importance: float = 0.25,
    w_urgency: float = 0.20,
    w_zpd: float = 0.15,
    dismissed_targets: set[str] | None = None,
) -> list[ScoredAction]:
    """Chấm điểm ưu tiên minh bạch: yếu × quan trọng × gấp × vừa sức (ZPD)."""
    if not candidates:
        return []
    dismissed = dismissed_targets or set()
    max_desc = max(1, *(c.descendant_count for c in candidates))

    scored: list[ScoredAction] = []
    for c in candidates:
        if c.target_id in dismissed:
            continue
        weakness = max(0.0, min(1.0, 1.0 - c.p_know))
        importance = max(0.0, min(1.0, c.descendant_count / max_desc))
        urgency = max(0.0, min(1.0, c.urgency))
        # ZPD fit: cao nhất khi p_know quanh 0.45..0.70 (vừa sức, không quá dễ/quá khó)
        zpd_fit = max(0.0, min(1.0, 1.0 - abs(c.p_know - 0.55) / 0.55))

        total = (
            w_weakness * weakness
            + w_importance * importance
            + w_urgency * urgency
            + w_zpd * zpd_fit
        )

        # Tạo giải thích ngắn gọn, trung thực về độ tin cậy
        if c.custom_reason:
            reason = c.custom_reason
        else:
            parts: list[str] = []
            if c.confidence_label == "low":
                parts.append(f"Mức nắm vững ước lượng {round(c.p_know * 100)}% (cần thêm dữ liệu để chắc chắn)")
            else:
                parts.append(f"Mức nắm vững hiện tại {round(c.p_know * 100)}%")
            if c.descendant_count > 0:
                parts.append(f"là nền tảng cho {c.descendant_count} khái niệm khác")
            if urgency >= 0.5:
                parts.append("đang sắp quên / cần ôn sớm")
            reason = "; ".join(parts) + "."

        scored.append(
            ScoredAction(
                kind=c.kind,
                target_type=c.target_type,
                target_id=c.target_id,
                title=c.title,
                href=c.href,
                priority_score=round(total, 4),
                reason_text=reason,
                reason_factors={
                    "weakness": round(weakness, 3),
                    "importance": round(importance, 3),
                    "urgency": round(urgency, 3),
                    "zpdFit": round(zpd_fit, 3),
                },
                action_payload=c.action_payload,
            )
        )

    scored.sort(key=lambda x: x.priority_score, reverse=True)
    return scored[: max(1, limit)]
