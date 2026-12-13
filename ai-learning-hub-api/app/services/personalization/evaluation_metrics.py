"""Wave 6: Thước đo khoa học (ROC-AUC, Brier Score, Log-Loss, Pre/Post, A/B) — không trộn dữ liệu giả."""

from __future__ import annotations

import math
from typing import Any


def compute_roc_auc(y_true: list[int], y_prob: list[float]) -> float | None:
    """Tính ROC-AUC bằng Mann-Whitney U (thuần Python, không cần sklearn)."""
    if len(y_true) != len(y_prob) or not y_true:
        return None
    pos = [p for y, p in zip(y_true, y_prob, strict=True) if y == 1]
    neg = [p for y, p in zip(y_true, y_prob, strict=True) if y == 0]
    if not pos or not neg:
        return None
    wins = 0.0
    for pp in pos:
        for pn in neg:
            if pp > pn:
                wins += 1.0
            elif pp == pn:
                wins += 0.5
    return round(wins / (len(pos) * len(neg)), 4)


def compute_brier_and_logloss(y_true: list[int], y_prob: list[float]) -> dict[str, float | None]:
    if len(y_true) != len(y_prob) or not y_true:
        return {"brierScore": None, "logLoss": None}
    n = len(y_true)
    brier = sum((y - p) ** 2 for y, p in zip(y_true, y_prob, strict=True)) / n
    ll = 0.0
    for y, p in zip(y_true, y_prob, strict=True):
        pc = max(1e-6, min(1.0 - 1e-6, p))
        ll -= y * math.log(pc) + (1 - y) * math.log(1.0 - pc)
    return {"brierScore": round(brier, 4), "logLoss": round(ll / n, 4)}


def summarize_pre_post(
    pre_scores: list[float],
    post_scores: list[float],
) -> dict[str, Any]:
    n = min(len(pre_scores), len(post_scores))
    if n == 0:
        return {"sampleSize": 0, "avgPre": None, "avgPost": None, "avgGain": None}
    avg_pre = sum(pre_scores[:n]) / n
    avg_post = sum(post_scores[:n]) / n
    return {
        "sampleSize": n,
        "avgPre": round(avg_pre, 2),
        "avgPost": round(avg_post, 2),
        "avgGain": round(avg_post - avg_pre, 2),
    }
