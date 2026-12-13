"""Bayesian Knowledge Tracing (BKT) thuần Python — có suy giảm theo thời gian."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class BktParams:
    p_init: float = 0.20
    p_learn: float = 0.15
    p_slip: float = 0.10
    p_guess: float = 0.20
    min_prob: float = 0.01
    max_prob: float = 0.99


@dataclass(frozen=True)
class BktUpdateResult:
    prior_after_decay: float
    predicted_correct: float
    posterior: float
    p_know_after: float
    stability_days_after: float


def _clamp(val: float, lo: float = 0.01, hi: float = 0.99) -> float:
    return max(lo, min(hi, val))


def apply_time_decay(
    p_know: float,
    elapsed_days: float,
    stability_days: float = 7.0,
    floor: float = 0.08,
) -> float:
    """Suy giảm xác suất nắm vững theo hàm mũ khi lâu không ôn.

    R(t) = exp(-t / S) — kết hợp với nền tối thiểu để không bao giờ xóa sạch kiến thức.
    """
    p = _clamp(p_know)
    if elapsed_days <= 0.0:
        return p
    s = max(1.0, stability_days)
    retention = math.exp(-elapsed_days / (s * 3.0))
    decayed = floor + (p - floor) * retention
    return _clamp(decayed)


def predict_correct_prob(p_know: float, params: BktParams | None = None) -> float:
    """Xác suất dự đoán trả lời đúng TRƯỚC khi quan sát kết quả (dùng đo AUC / Brier)."""
    cfg = params or BktParams()
    p = _clamp(p_know, cfg.min_prob, cfg.max_prob)
    pred = p * (1.0 - cfg.p_slip) + (1.0 - p) * cfg.p_guess
    return _clamp(pred, cfg.min_prob, cfg.max_prob)


def update_bkt(
    p_know: float,
    observed_correct: float,
    *,
    params: BktParams | None = None,
    elapsed_days: float = 0.0,
    stability_days: float = 7.0,
) -> BktUpdateResult:
    """Cập nhật BKT sau một quan sát (hỗ trợ điểm liên tục 0..1 qua nội suy tuyến tính).

    Trả về `predicted_correct` TRƯỚC khi cập nhật để log đánh giá AUC không bị rò rỉ dữ liệu.
    """
    cfg = params or BktParams()
    obs = max(0.0, min(1.0, float(observed_correct)))
    prior = apply_time_decay(p_know, elapsed_days, stability_days)
    pred_correct = predict_correct_prob(prior, cfg)

    # Posterior nếu đúng
    denom_c = prior * (1.0 - cfg.p_slip) + (1.0 - prior) * cfg.p_guess
    post_c = (prior * (1.0 - cfg.p_slip)) / max(denom_c, 1e-9)

    # Posterior nếu sai
    denom_w = prior * cfg.p_slip + (1.0 - prior) * (1.0 - cfg.p_guess)
    post_w = (prior * cfg.p_slip) / max(denom_w, 1e-9)

    # Nội suy mượt cho bài code/tự luận có điểm từng phần (0..1)
    posterior = obs * post_c + (1.0 - obs) * post_w
    posterior = _clamp(posterior, cfg.min_prob, cfg.max_prob)

    # Transition learning step
    p_after = posterior + (1.0 - posterior) * cfg.p_learn
    p_after = _clamp(p_after, cfg.min_prob, cfg.max_prob)

    # Cập nhật chu kỳ quên stability_days
    if obs >= 0.7:
        next_stability = min(90.0, max(3.0, stability_days * 1.45))
    elif obs >= 0.4:
        next_stability = max(2.0, stability_days * 1.05)
    else:
        next_stability = max(2.0, stability_days * 0.70)

    return BktUpdateResult(
        prior_after_decay=round(prior, 6),
        predicted_correct=round(pred_correct, 6),
        posterior=round(posterior, 6),
        p_know_after=round(p_after, 6),
        stability_days_after=round(next_stability, 2),
    )
