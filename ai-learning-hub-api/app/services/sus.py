"""Dịch vụ tính điểm và đánh giá trải nghiệm khảo sát SUS (AI-1).

Chuẩn Brooke (1986) - System Usability Scale:
- 10 câu hỏi trắc nghiệm thang điểm 1-5.
- Câu lẻ (1, 3, 5, 7, 9): điểm = câu_trả_lời - 1
- Câu chẵn (2, 4, 6, 8, 10): điểm = 5 - câu_trả_lời
- Tổng điểm = (tổng điểm 10 câu) * 2.5 (thang 0 - 100)
"""

from __future__ import annotations

from typing import Any

SUS_QUESTION_COUNT: int = 10


def score_sus(responses: list[int]) -> float:
    """Tính điểm SUS theo chuẩn Brooke 1986.

    Ca vàng:
    - Toàn 5 ở câu lẻ và 1 ở câu chẵn -> 100.0
    - Toàn 3 ở cả 10 câu -> 50.0
    """
    if len(responses) != SUS_QUESTION_COUNT:
        raise ValueError(f"Khảo sát SUS bắt buộc đủ {SUS_QUESTION_COUNT} câu trả lời.")

    total_contribution = 0
    for idx, val in enumerate(responses):
        item_num = idx + 1
        if not (1 <= val <= 5):
            raise ValueError(f"Giá trị câu {item_num} ({val}) ngoài phạm vi 1-5.")
        if item_num % 2 == 1:
            total_contribution += val - 1
        else:
            total_contribution += 5 - val

    return float(round(total_contribution * 2.5, 1))


def grade_sus(score: float) -> str:
    """Xếp hạng chữ theo chuẩn Bangor et al. (2009)."""
    if score >= 85.0:
        return "A"  # Xuất sắc (Excellent)
    if score >= 70.0:
        return "B"  # Tốt (Good)
    if score >= 50.0:
        return "C"  # Đạt (OK / Acceptable)
    return "F"  # Kém (Poor)


def is_valid_sus_responses(responses: list[int]) -> bool:
    """Kiểm tra tính hợp lệ của mảng 10 câu trả lời SUS."""
    if not isinstance(responses, list) or len(responses) != SUS_QUESTION_COUNT:
        return False
    return all(isinstance(v, int) and 1 <= v <= 5 for v in responses)


def summarize_sus_scores(scores: list[float]) -> dict[str, Any]:
    """Tổng hợp phân bố và điểm trung bình khảo sát SUS."""
    if not scores:
        return {
            "count": 0,
            "average_score": 0.0,
            "mean": 0.0,
            "grade": "N/A",
            "distribution": {"A": 0, "B": 0, "C": 0, "F": 0},
        }

    avg = round(sum(scores) / len(scores), 1)
    dist = {"A": 0, "B": 0, "C": 0, "F": 0}
    for s in scores:
        g = grade_sus(s)
        dist[g] = dist.get(g, 0) + 1

    return {
        "count": len(scores),
        "average_score": avg,
        "mean": avg,
        "grade": grade_sus(avg),
        "distribution": dist,
    }
