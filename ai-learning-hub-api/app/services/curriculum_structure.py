"""Hàm thuần (Pure functions) kiểm soát quy tắc cấu trúc tuần học chuẩn của CURRICULUM-3.

Quy tắc bất biến:
A. HỌC (trục chính, >= 60% thời lượng ước tính):
   1. >= 2 bài giảng (lecture_notes/documents)
   2. >= 1 học liệu ngoài đã xác minh (video YouTube / giáo trình chính thức)
   3. Phần đọc thêm tùy chọn
B. ÔN TẬP & THỰC HÀNH (xen kẽ, <= 40% thời lượng, sau phần học):
   4. Flashcard (1 bộ)
   5. Trắc nghiệm (1 bài, 15-20 phút, KHÔNG phải 30)
   6. Luyện code hoặc lab
   7. Tự luận (chỉ tuần cuối học phần)
- Không tuần nào được chỉ toàn trắc nghiệm.
- Tiêu đề tuần = tiêu đề học phần/tuần thật, KHÔNG chứa "Bạn còn yếu ở khái niệm này".
- "Bù điểm yếu" tối đa 2 mục/tuần và đặt ở cuối tuần.
- Hoàn thành tuần: hoàn thành các mục HỌC bắt buộc + quiz tuần >= 60%.
"""

from __future__ import annotations

from typing import Any

# Thời lượng ước tính mặc định (phút)
DEFAULT_ITEM_DURATIONS: dict[str, int] = {
    "lecture": 30,          # 20 - 40 phút
    "video": 25,            # video học liệu ngoài
    "reading": 20,          # tài liệu đọc thêm
    "flashcard_deck": 15,   # ôn 12 thẻ
    "quiz": 15,             # 10 câu, 15 - 20 phút (KHÔNG phải 30 phút)
    "code": 25,             # thực hành code sandbox
    "lab": 25,              # bài lab thực hành
    "essay": 60,            # tự luận cuối học phần
    "weakness_remedy": 15,  # mục ôn điểm yếu tùy chọn
}


def compute_week_durations(items: list[dict[str, Any]]) -> dict[str, int]:
    """Tính tổng thời lượng phần HỌC và phần ÔN TẬP & THỰC HÀNH."""
    learning_minutes = 0
    practice_minutes = 0

    for item in items:
        itype = item.get("itemType") or item.get("item_type", "")
        duration = item.get("durationMinutes") or item.get("duration_minutes") or DEFAULT_ITEM_DURATIONS.get(itype, 20)

        if itype in ("lecture", "video", "reading"):
            learning_minutes += duration
        else:
            practice_minutes += duration

    total = learning_minutes + practice_minutes
    return {
        "learningMinutes": learning_minutes,
        "practiceMinutes": practice_minutes,
        "totalMinutes": total,
        "learningPercent": round((learning_minutes / total * 100), 1) if total > 0 else 0,
        "practicePercent": round((practice_minutes / total * 100), 1) if total > 0 else 0,
    }


def validate_week_structure(  # noqa: PLR0911
    week_title: str,
    items: list[dict[str, Any]],
    min_learning_percent: float = 60.0,
) -> tuple[bool, str, dict[str, Any]]:
    """Kiểm tra tuần học có thỏa mãn cấu trúc chuẩn của CURRICULUM-3 không."""
    # 1. Tiêu đề không được chứa chuỗi cấm
    if "bạn còn yếu" in week_title.lower() or "bù điểm yếu" in week_title.lower():
        return False, "Tiêu đề tuần không được dùng câu 'Bạn còn yếu ở khái niệm này'.", {}

    if not items:
        return False, "Tuần học không có mục nào.", {}

    # 2. Không được toàn là trắc nghiệm
    non_quiz_items = [
        it for it in items
        if (it.get("itemType") or it.get("item_type")) not in ("quiz", "weakness_remedy")
    ]
    if not non_quiz_items:
        return False, "Không tuần nào được chỉ toàn trắc nghiệm.", {}

    # 3. Phải có ít nhất 1 bài giảng hoặc học liệu
    learning_items = [
        it for it in items
        if (it.get("itemType") or it.get("item_type")) in ("lecture", "video", "reading")
    ]
    if not learning_items:
        return False, "Tuần học phải có bài giảng hoặc học liệu (HỌC làm trục chính).", {}

    # 4. Kiểm tra thứ tự: mục HỌC phải đứng trước mục ÔN TẬP
    first_practice_idx = -1
    for idx, it in enumerate(items):
        itype = it.get("itemType") or it.get("item_type", "")
        if itype in ("flashcard_deck", "quiz", "code", "lab", "essay", "weakness_remedy"):
            if first_practice_idx == -1:
                first_practice_idx = idx
        elif itype in ("lecture", "video", "reading") and first_practice_idx != -1 and idx > first_practice_idx:
            return False, f"Mục HỌC ({itype}) xuất hiện sau mục ÔN TẬP ({items[first_practice_idx].get('itemType')}). Thứ tự phải là HỌC trước, ÔN sau.", {}

    # 5. Mục bù điểm yếu tối đa 2 mục và phải nằm ở cuối tuần
    weakness_items = [
        (idx, it) for idx, it in enumerate(items)
        if it.get("isWeaknessRemedy") or (it.get("itemType") or it.get("item_type")) == "weakness_remedy"
    ]
    if len(weakness_items) > 2:
        return False, f"Mục 'Bù điểm yếu' vượt quá giới hạn tối đa 2 mục/tuần (hiện có {len(weakness_items)} mục).", {}

    if weakness_items:
        for w_idx, _ in weakness_items:
            # Phải nằm ở các vị trí cuối cùng
            if w_idx < len(items) - len(weakness_items):
                return False, "Mục 'Bù điểm yếu' phải đặt ở cuối tuần học, không được chiếm chỗ bài học chính.", {}

    # 6. Kiểm tra thời lượng học >= 60%
    durations = compute_week_durations(items)
    if durations["totalMinutes"] > 0 and durations["learningPercent"] < min_learning_percent:
        return (
            False,
            f"Thời lượng HỌC ({durations['learningPercent']}%) chưa đạt ngưỡng tối thiểu {min_learning_percent}%.",
            durations,
        )

    return True, "Hợp lệ", durations


def is_week_completed(items_progress: list[dict[str, Any]], quiz_min_score: float = 60.0) -> bool:
    """Kiểm tra điều kiện hoàn thành tuần:
    Hoàn thành tất cả các mục HỌC bắt buộc (lecture, video) + ít nhất quiz tuần >= quiz_min_score.
    """
    if not items_progress:
        return False

    has_quiz = False
    quiz_passed = False

    for item in items_progress:
        itype = item.get("itemType") or item.get("item_type", "")
        status = item.get("status", "not_started")
        score = item.get("score")

        # Mục HỌC bắt buộc phải completed
        if itype in ("lecture", "video") and status != "completed":
            return False

        if itype == "quiz":
            has_quiz = True
            if status == "completed" and (score is None or score >= quiz_min_score):
                quiz_passed = True

    # Nếu tuần có quiz, phải đạt >= quiz_min_score
    return not (has_quiz and not quiz_passed)


def apply_acceleration_to_module_weeks(
    module_code: str,
    module_weeks: list[dict[str, Any]],
    placement_status: str,
    weak_concept_ids: set[str],
) -> list[dict[str, Any]]:
    """Rút ngắn học phần dựa trên kết quả kiểm tra đầu vào:
    - BỎ QUA ('skip'): chỉ còn 1 quiz xác nhận duy nhất.
    - RÚT GỌN ('accelerate'): chỉ giữ các tuần có khái niệm còn yếu NHƯNG vẫn giữ đủ phần HỌC của các tuần đó.
    - ĐẦY ĐỦ ('full'): giữ nguyên toàn bộ các tuần.
    """
    if placement_status == "skip":
        # Tạo 1 tuần xác nhận duy nhất với 1 quiz tổng hợp
        return [
            {
                "weekNo": 1,
                "title": f"Kiểm tra xác nhận hoàn thành: {module_code}",
                "objectives": [f"Bài kiểm tra xác nhận chuẩn kiến thức học phần {module_code} (Bỏ qua qua Placement Test)"],
                "isConfirmationWeek": True,
                "items": [
                    {
                        "orderIndex": 1,
                        "itemType": "quiz",
                        "title": f"Trắc nghiệm xác nhận học phần: {module_code}",
                        "description": "Đạt >= 60% để chính thức hoàn thành học phần này.",
                        "durationMinutes": 20,
                        "refType": "quiz",
                        "refId": f"ref_{module_code.lower()}_confirmation_quiz",
                    }
                ],
            }
        ]

    if placement_status == "accelerate":
        # Giữ các tuần có chứa ít nhất 1 khái niệm còn yếu
        kept_weeks = []
        for w in module_weeks:
            cpts = set(w.get("conceptIds") or w.get("concepts") or [])
            if cpts.intersection(weak_concept_ids):
                kept_weeks.append(w)

        # Nếu không có tuần nào khớp, giữ lại tuần cuối của học phần
        if not kept_weeks and module_weeks:
            kept_weeks = [module_weeks[-1]]

        return kept_weeks

    # Mặc định: giữ nguyên toàn bộ các tuần
    return module_weeks
