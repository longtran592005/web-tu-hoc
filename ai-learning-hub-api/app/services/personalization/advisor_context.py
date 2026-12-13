"""D1–D4: Ngữ cảnh cá nhân hóa cho AI Cố vấn, giải thích theo mức, gợi ý code bậc thang."""

from __future__ import annotations

from typing import Any


def build_learner_context_snapshot(
    *,
    weak_concepts: list[dict[str, Any]],
    error_patterns: list[dict[str, Any]],
    active_goal: dict[str, Any] | None,
    next_actions: list[dict[str, Any]],
) -> dict[str, Any]:
    """Đóng gói ngữ cảnh người học gọn nhẹ (~300 tokens) cho cả Tier-0 và LLM."""
    weak_summary = [
        {
            "name": c.get("conceptName") or c.get("conceptId"),
            "masteryPercent": c.get("masteryPercent", 0),
            "confidenceLabel": c.get("confidenceLabel", "low"),
        }
        for c in weak_concepts[:3]
    ]
    err_summary = [
        {"errorCode": e.get("errorCode"), "label": e.get("label"), "count": e.get("count", 1)}
        for e in error_patterns[:3]
    ]
    action_summary = [a.get("title") for a in next_actions[:3]]

    # Trả lời xác định (0 LLM) cho câu hỏi "hôm nay/tuần này em nên học gì?"
    lines: list[str] = []
    if active_goal:
        lines.append(
            f"Mục tiêu hiện tại: {active_goal.get('goalType')} ({active_goal.get('weeklyHours', 6)} giờ/tuần)."
        )
    if weak_summary:
        weak_str = ", ".join(
            f"{w['name']} ({w['masteryPercent']}%, {w['confidenceLabel']})" for w in weak_summary
        )
        lines.append(f"Khái niệm cần ưu tiên: {weak_str}.")
    if err_summary:
        lines.append(f"Mẫu lỗi hay gặp: {err_summary[0]['label']} (×{err_summary[0]['count']}).")
    if action_summary:
        lines.append("Đề xuất hôm nay: " + " → ".join(str(x) for x in action_summary if x) + ".")

    return {
        "goal": active_goal,
        "weakConcepts": weak_summary,
        "errorPatterns": err_summary,
        "nextActions": action_summary,
        "tier0Summary": " ".join(lines) if lines else "Chưa đủ dữ liệu học tập — hãy làm 1 bài trắc nghiệm ngắn để bắt đầu.",
    }


def explain_concept_by_level(
    *,
    concept_name: str,
    p_know: float,
    confidence_label: str,
    recent_error: str | None = None,
) -> dict[str, Any]:
    """D2: Điều chỉnh cách giải thích theo mức thành thạo hiện tại."""
    if confidence_label == "low" or p_know < 0.40:
        level = "beginner"
        guidance = (
            f"Giải thích '{concept_name}' bằng ví dụ trực quan đời thường, từng bước nhỏ, "
            "tránh thuật ngữ hàn lâm."
        )
    elif p_know < 0.75:
        level = "intermediate"
        guidance = (
            f"Giải thích '{concept_name}' tập trung vào cơ chế hoạt động và các lỗi dễ nhầm."
        )
    else:
        level = "advanced"
        guidance = (
            f"Giải thích '{concept_name}' ở mức tối ưu, phân tích độ phức tạp và trường hợp biên."
        )
    if recent_error:
        guidance += f" Nhấn mạnh cách tránh lỗi: {recent_error}."
    return {"level": level, "guidance": guidance}


def personalized_code_hint(
    error_patterns: list[dict[str, Any]],
    *,
    step: int = 1,
) -> dict[str, Any]:
    """D3: Gợi ý code 3 bậc khớp với mẫu lỗi người đó vừa mắc."""
    top = error_patterns[0] if error_patterns else None
    if step <= 1:
        hint = (
            f"Bậc 1 (Định hướng): Chú ý kiểm tra lại phần logic liên quan tới '{top['label']}'."
            if top
            else "Bậc 1 (Định hướng): Đọc lại đề bài và kiểm tra điều kiện đầu vào/đầu ra."
        )
    elif step == 2:
        hint = (
            f"Bậc 2 (Gợi ý sửa lỗi): {top.get('remediationTip') or top.get('label')}"
            if top
            else "Bậc 2 (Gợi ý sửa lỗi): Thử chạy tay với bộ test nhỏ nhất (n=0, n=1)."
        )
    else:
        hint = (
            "Bậc 3 (Khung giả mã): Khởi tạo biến kết quả → kiểm tra điều kiện biên → lặp đúng phạm vi → trả kết quả."
        )
    return {"step": min(3, max(1, step)), "hint": hint, "matchedErrorCode": top.get("errorCode") if top else None}
