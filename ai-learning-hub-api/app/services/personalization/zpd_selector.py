"""C2: Chọn câu hỏi & bài code theo vùng phát triển gần nhất (ZPD: P đúng 60%–80%)."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ZpdCandidate:
    item_id: str
    title: str
    concept_id: str | None
    difficulty: str
    item_elo: float
    recently_seen: bool = False
    extra: dict[str, Any] | None = None


def elo_expected_prob(user_elo: float, item_elo: float) -> float:
    return 1.0 / (1.0 + math.pow(10.0, (item_elo - user_elo) / 400.0))


def select_zpd_items(
    candidates: list[ZpdCandidate],
    user_elo: float,
    *,
    limit: int = 5,
    target_low: float = 0.60,
    target_high: float = 0.80,
) -> list[dict[str, Any]]:
    """Chấm điểm theo khoảng cách tới dải ZPD [60%, 80%], tránh câu vừa làm."""
    target_mid = (target_low + target_high) / 2.0
    scored: list[dict[str, Any]] = []
    for c in candidates:
        p_ok = elo_expected_prob(user_elo, c.item_elo)
        in_zpd = target_low <= p_ok <= target_high
        dist = abs(p_ok - target_mid)
        fit = max(0.0, 1.0 - dist / 0.5)
        if c.recently_seen:
            fit *= 0.45
        scored.append({
            "itemId": c.item_id,
            "title": c.title,
            "conceptId": c.concept_id,
            "difficulty": c.difficulty,
            "itemElo": round(c.item_elo, 1),
            "predictedSuccess": round(p_ok, 3),
            "inZpd": in_zpd,
            "fitScore": round(fit, 4),
            "extra": c.extra or {},
        })
    scored.sort(key=lambda x: (x["inZpd"], x["fitScore"]), reverse=True)
    return scored[: max(1, limit)]
