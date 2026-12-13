"""Mô hình Elo có độ bất định (RD kiểu Glicko đơn giản) cho từng khái niệm."""

from __future__ import annotations

import math
from dataclasses import dataclass

DEFAULT_RATING = 1000.0
DEFAULT_RD = 350.0
MIN_RD = 50.0
MAX_RD = 350.0


@dataclass(frozen=True)
class EloUpdateResult:
    expected_score: float
    rating_after: float
    rd_after: float


def difficulty_to_elo(difficulty: str | None) -> float:
    """Ánh xạ nhãn độ khó phổ biến sang rating Elo khởi tạo của câu hỏi/bài tập."""
    d = (difficulty or "medium").strip().lower()
    if d in {"easy", "basic", "beginner"}:
        return 850.0
    if d in {"hard", "advanced"}:
        return 1180.0
    return 1000.0


def grow_rd_with_time(rd: float, elapsed_days: float) -> float:
    """Nới rộng độ bất định RD khi lâu không luyện tập."""
    if elapsed_days <= 0.0:
        return max(MIN_RD, min(MAX_RD, rd))
    c_sq = 12.0  # mỗi ngày không ôn tăng nhẹ độ bất định
    next_rd = math.sqrt(rd * rd + c_sq * elapsed_days)
    return max(MIN_RD, min(MAX_RD, next_rd))


def update_elo(
    user_rating: float,
    user_rd: float,
    item_rating: float,
    observed_score: float,
    *,
    elapsed_days: float = 0.0,
) -> EloUpdateResult:
    """Cập nhật rating Elo và RD của người học cho một khái niệm."""
    score = max(0.0, min(1.0, float(observed_score)))
    rd = grow_rd_with_time(user_rd, elapsed_days)

    expected = 1.0 / (1.0 + math.pow(10.0, (item_rating - user_rating) / 400.0))

    # K thích ứng theo RD: người mới (RD lớn) dịch chuyển nhanh hơn
    k = max(16.0, min(64.0, 16.0 + (rd - MIN_RD) / (MAX_RD - MIN_RD) * 48.0))
    rating_after = max(400.0, min(2000.0, user_rating + k * (score - expected)))

    # Thu hẹp RD sau khi có thêm bằng chứng
    rd_after = max(MIN_RD, rd * 0.90)

    return EloUpdateResult(
        expected_score=round(expected, 6),
        rating_after=round(rating_after, 2),
        rd_after=round(rd_after, 2),
    )
