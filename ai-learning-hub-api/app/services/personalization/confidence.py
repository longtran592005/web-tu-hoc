"""Tính độ tin cậy (confidence) cho ước lượng thành thạo của từng khái niệm."""

from __future__ import annotations

import math
from typing import Literal

ConfidenceLabel = Literal["low", "medium", "high"]


def compute_confidence(
    observation_count: int,
    elo_rd: float,
    source_diversity: int = 1,
    days_since_last: float = 0.0,
) -> tuple[float, ConfidenceLabel]:
    """Trả về `(score 0..1, label)` — ít hơn 3 quan sát luôn gắn `low` ("chưa chắc")."""
    obs = max(0, int(observation_count))
    if obs == 0:
        return 0.05, "low"

    obs_factor = 1.0 - math.exp(-obs / 5.0)
    rd_factor = max(0.0, min(1.0, (350.0 - max(50.0, min(350.0, elo_rd))) / 300.0))
    div_factor = min(1.0, max(0.25, source_diversity / 3.0))
    recency_factor = math.exp(-max(0.0, days_since_last) / 60.0)

    raw = 0.45 * obs_factor + 0.25 * rd_factor + 0.15 * div_factor + 0.15 * recency_factor
    score = round(max(0.05, min(0.99, raw)), 3)

    if obs < 3 or score < 0.40:
        return score, "low"
    if obs < 7 or score < 0.72:
        return score, "medium"
    return score, "high"
