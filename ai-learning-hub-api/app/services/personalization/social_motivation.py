"""E1–E4: Nhiệm vụ cá nhân hóa, nhắc đúng khung giờ, so sánh ẩn danh k>=10, cảnh báo sớm."""

from __future__ import annotations

from typing import Any


def generate_personalized_quests(
    *,
    weak_concepts: list[dict[str, Any]],
    due_flashcards: int,
    weekly_hours: int = 6,
) -> list[dict[str, Any]]:
    """E1: Sinh 3 nhiệm vụ hằng ngày riêng cho từng người thay vì danh sách cứng."""
    quests: list[dict[str, Any]] = []

    if due_flashcards > 0:
        target = min(20, max(5, due_flashcards))
        quests.append({
            "id": "quest_review_due",
            "title": f"Ôn {target} thẻ sắp quên theo SM-2",
            "reason": f"Bạn đang có {due_flashcards} thẻ đến hạn ôn.",
            "xpReward": 25,
            "href": "/flashcards",
        })
    else:
        quests.append({
            "id": "quest_quiz_warmup",
            "title": "Làm 1 bài trắc nghiệm 5 câu đúng vùng vừa sức",
            "reason": "Giúp cập nhật độ tin cậy cho hồ sơ năng lực.",
            "xpReward": 25,
            "href": "/quiz",
        })

    if weak_concepts:
        top = weak_concepts[0]
        quests.append({
            "id": "quest_weak_concept",
            "title": f"Củng cố khái niệm: {top.get('conceptName') or top.get('conceptId')}",
            "reason": f"Mức nắm vững hiện tại {top.get('masteryPercent', 0)}%.",
            "xpReward": 35,
            "href": "/mastery",
        })

    daily_mins = max(20, round((weekly_hours * 60) / 6))
    quests.append({
        "id": "quest_daily_time",
        "title": f"Hoàn thành tối thiểu {daily_mins} phút học tập trung hôm nay",
        "reason": f"Khớp với mục tiêu {weekly_hours} giờ/tuần bạn đã đặt.",
        "xpReward": 20,
        "href": "/tools/pomodoro",
    })
    return quests[:3]


def compute_smart_reminder_hour(
    preferred_hours_hist: list[int],
    *,
    consecutive_ignored: int = 0,
) -> dict[str, Any]:
    """E2: Chọn khung giờ hay học nhất và giãn tần suất khi bị bỏ qua nhiều."""
    peak_hour = 20
    if preferred_hours_hist and len(preferred_hours_hist) == 24 and max(preferred_hours_hist) > 0:
        peak_hour = preferred_hours_hist.index(max(preferred_hours_hist))
    backoff_days = min(7, 2 ** max(0, consecutive_ignored - 2)) if consecutive_ignored >= 3 else 1
    return {
        "recommendedHour": peak_hour,
        "intervalDays": backoff_days,
        "suppressed": consecutive_ignored >= 5,
    }


def compute_peer_comparison(
    user_avg_mastery: float,
    peer_avg_masteries: list[float],
    *,
    min_k: int = 10,
) -> dict[str, Any]:
    """E3: So sánh ẩn danh với nhóm tương đồng — bắt buộc k-anonymity n >= 10."""
    n = len(peer_avg_masteries)
    if n < min_k:
        return {
            "available": False,
            "sampleSize": n,
            "minRequired": min_k,
            "percentile": None,
            "message": f"Chưa đủ dữ liệu nhóm tương đồng (cần tối thiểu {min_k} bạn học cùng giai đoạn, hiện có {n}).",
        }
    below = sum(1 for x in peer_avg_masteries if x <= user_avg_mastery)
    pct = round((below / n) * 100)
    return {
        "available": True,
        "sampleSize": n,
        "minRequired": min_k,
        "percentile": pct,
        "message": f"Bạn đang ở nhóm {pct}% tiến bộ hơn các bạn cùng lĩnh vực (n={n}, ẩn danh).",
    }


def upgrade_early_warning_signals(
    *,
    avg_p_know: float,
    abandon_rate: float,
    dismissed_proposals: int,
) -> list[dict[str, str]]:
    """E4: Bổ sung tín hiệu hành vi & thành thạo cho cảnh báo sớm giảng viên."""
    extra_reasons: list[dict[str, str]] = []
    if avg_p_know < 0.40:
        extra_reasons.append({
            "code": "low-bkt-mastery",
            "label": "Thành thạo BKT trung bình thấp",
            "detail": f"Trung bình nắm vững chỉ đạt {round(avg_p_know * 100)}% — gợi ý giao bài ôn nền.",
        })
    if abandon_rate >= 0.40:
        extra_reasons.append({
            "code": "high-abandon-rate",
            "label": "Tỉ lệ bỏ dở bài làm cao",
            "detail": f"Tỉ lệ bỏ dở 30 ngày là {round(abandon_rate * 100)}% — cần kiểm tra độ khó bài tập.",
        })
    if dismissed_proposals >= 3:
        extra_reasons.append({
            "code": "repeated-dismiss",
            "label": "Từ chối nhiều gợi ý thích ứng",
            "detail": f"Đã từ chối {dismissed_proposals} đề xuất — giảng viên nên trao đổi 1-1.",
        })
    return extra_reasons
