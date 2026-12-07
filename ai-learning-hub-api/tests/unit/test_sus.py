"""Kiểm thử đơn vị thuần Python cho hệ thống đánh giá SUS Brooke 1986 (AI-1)."""

import pytest

from app.services.sus import (
    grade_sus,
    is_valid_sus_responses,
    score_sus,
    summarize_sus_scores,
)


def test_sus_golden_case_100() -> None:
    """Ca vàng: toàn 5 ở câu lẻ (1, 3, 5, 7, 9) và 1 ở câu chẵn (2, 4, 6, 8, 10) = 100.0."""
    responses = [5, 1, 5, 1, 5, 1, 5, 1, 5, 1]
    score = score_sus(responses)
    assert score == 100.0
    assert grade_sus(score) == "A"


def test_sus_golden_case_50() -> None:
    """Ca vàng: toàn 3 ở cả 10 câu = 50.0."""
    responses = [3] * 10
    score = score_sus(responses)
    assert score == 50.0
    assert grade_sus(score) == "C"


def test_sus_all_minimum() -> None:
    """Toàn 1 ở câu lẻ và 5 ở câu chẵn = 0.0."""
    responses = [1, 5, 1, 5, 1, 5, 1, 5, 1, 5]
    assert score_sus(responses) == 0.0
    assert grade_sus(0.0) == "F"


def test_sus_validations() -> None:
    """Kiểm tra hợp lệ mảng 10 câu trả lời."""
    assert is_valid_sus_responses([3] * 10) is True
    assert is_valid_sus_responses([3] * 9) is False
    assert is_valid_sus_responses([0] * 10) is False
    assert is_valid_sus_responses([6] * 10) is False

    with pytest.raises(ValueError):
        score_sus([1, 2, 3])

    with pytest.raises(ValueError):
        score_sus([1, 2, 3, 4, 5, 6, 1, 2, 3, 4])


def test_sus_summary_distribution() -> None:
    """Kiểm tra tổng hợp phân bố điểm SUS."""
    scores = [100.0, 90.0, 75.0, 50.0, 40.0]
    summary = summarize_sus_scores(scores)
    assert summary["count"] == 5
    assert summary["average_score"] == 71.0
    assert summary["grade"] == "B"
    assert summary["distribution"]["A"] == 2
    assert summary["distribution"]["B"] == 1
    assert summary["distribution"]["C"] == 1
    assert summary["distribution"]["F"] == 1
