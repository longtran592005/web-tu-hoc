"""C1: Computerized Adaptive Testing (IRT 2PL) — ước lượng θ, SE, chọn câu tối ưu Fisher Info."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class CatItem:
    item_id: str
    concept_id: str | None
    difficulty_b: float  # -3..+3 (easy=-1.0, medium=0.0, hard=+1.0)
    discrimination_a: float = 1.0  # > 0


@dataclass(frozen=True)
class CatResponse:
    item_id: str
    difficulty_b: float
    discrimination_a: float
    correct: bool


def difficulty_label_to_b(difficulty: str | None) -> float:
    d = (difficulty or "medium").strip().lower()
    if d in {"easy", "basic", "beginner"}:
        return -1.0
    if d in {"hard", "advanced"}:
        return 1.0
    return 0.0


def irt_2pl_prob(theta: float, b: float, a: float = 1.0) -> float:
    """P(correct | theta, a, b) theo mô hình IRT 2PL."""
    z = max(-10.0, min(10.0, a * (theta - b)))
    return 1.0 / (1.0 + math.exp(-z))


def fisher_information(theta: float, b: float, a: float = 1.0) -> float:
    """Thông tin Fisher tại θ: I(θ) = a^2 * P * (1 - P)."""
    p = irt_2pl_prob(theta, b, a)
    return (a * a) * p * (1.0 - p)


def estimate_theta_and_se(responses: list[CatResponse]) -> tuple[float, float]:
    """Ước lượng năng lực θ và sai số chuẩn SE(θ) bằng EAP (grid quadrature) ổn định số học.

    EAP luôn hội tụ kể cả khi người dùng trả lời đúng 100% hoặc sai 100% (không bị treo).
    """
    if not responses:
        return 0.0, 1.0

    # Grid 61 điểm từ -3.0 đến +3.0 với prior N(0, 1)
    grid = [-3.0 + i * 0.1 for i in range(61)]
    log_weights: list[float] = []
    for th in grid:
        lp = -0.5 * th * th  # Gaussian prior N(0, 1)
        for r in responses:
            p = max(1e-6, min(1.0 - 1e-6, irt_2pl_prob(th, r.difficulty_b, r.discrimination_a)))
            lp += math.log(p) if r.correct else math.log(1.0 - p)
        log_weights.append(lp)

    max_lw = max(log_weights)
    weights = [math.exp(lw - max_lw) for lw in log_weights]
    w_sum = sum(weights) or 1.0
    probs = [w / w_sum for w in weights]

    theta = sum(th * pr for th, pr in zip(grid, probs, strict=True))
    var = sum(((th - theta) ** 2) * pr for th, pr in zip(grid, probs, strict=True))
    se = math.sqrt(max(1e-6, var))
    return round(theta, 4), round(se, 4)


def select_next_cat_item(
    pool: list[CatItem],
    asked_ids: set[str],
    theta: float,
    covered_concepts: set[str] | None = None,
) -> CatItem | None:
    """Chọn câu kế tiếp tối đa Fisher Info (ưu tiên nhẹ khái niệm chưa hỏi). Trả None nếu hết câu."""
    remaining = [it for it in pool if it.item_id not in asked_ids]
    if not remaining:
        return None
    covered = covered_concepts or set()

    def score_item(it: CatItem) -> float:
        info = fisher_information(theta, it.difficulty_b, it.discrimination_a)
        cov_bonus = 0.08 if (it.concept_id and it.concept_id not in covered) else 0.0
        return info + cov_bonus

    return max(remaining, key=score_item)


def should_stop_cat(
    *,
    num_answered: int,
    se: float,
    bank_exhausted: bool,
    min_questions: int = 5,
    max_questions: int = 12,
    se_threshold: float = 0.35,
) -> tuple[bool, str | None]:
    """Quyết định dừng kiểm tra thích ứng (không bao giờ treo khi hết câu)."""
    if bank_exhausted:
        return True, "bank_exhausted"
    if num_answered >= max_questions:
        return True, "max_questions_reached"
    if num_answered >= min_questions and se <= se_threshold:
        return True, "precision_reached"
    return False, None
