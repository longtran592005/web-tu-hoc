"""Dịch vụ tính toán kiểm tra đầu vào và quy tắc rút ngắn lộ trình học tập."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any


@dataclass
class ModuleEvaluation:
    module_code: str
    mastery_percentage: float
    status: str  # "skipped" | "condensed" | "full"
    standard_weeks: int
    active_weeks: list[int]
    saved_weeks: int
    concept_scores: dict[str, float] = field(default_factory=dict)


@dataclass
class TrackTimelineResult:
    track_code: str
    weekly_hours: int
    standard_weeks_8h: int
    standard_calendar_weeks: int
    effective_calendar_weeks: int
    saved_calendar_weeks: int
    module_evaluations: dict[str, ModuleEvaluation]
    skipped_module_codes: list[str]
    condensed_module_codes: list[str]
    full_module_codes: list[str]


def evaluate_module_mastery(
    module_code: str,
    correct_count: int,
    total_count: int,
    standard_weeks: int,
    already_completed_in_other_track: bool = False,
    concept_accuracies: dict[str, float] | None = None,
) -> ModuleEvaluation:
    """Tính toán kết quả xếp lớp cho một học phần theo quy tắc chuẩn:
    - Nếu đã hoàn thành ở lộ trình khác -> BỎ QUA (skipped), saved_weeks = standard_weeks
    - mastery >= 80% -> BỎ QUA (skipped), chỉ giữ 1 tuần xác nhận, saved_weeks = standard_weeks - 1
    - 50% <= mastery < 80% -> RÚT GỌN (condensed), giữ tối thiểu 50% số tuần (làm tròn lên)
    - mastery < 50% -> ĐẦY ĐỦ (full), giữ nguyên 100% số tuần
    """
    if already_completed_in_other_track:
        return ModuleEvaluation(
            module_code=module_code,
            mastery_percentage=100.0,
            status="skipped",
            standard_weeks=standard_weeks,
            active_weeks=[standard_weeks] if standard_weeks > 0 else [1],
            saved_weeks=standard_weeks,
            concept_scores=concept_accuracies or {},
        )

    percentage = (correct_count / total_count * 100.0) if total_count > 0 else 0.0

    if percentage >= 80.0:
        # BỎ QUA: Chỉ giữ 1 tuần kiểm tra/xác nhận cuối học phần
        active = [standard_weeks] if standard_weeks > 0 else [1]
        saved = max(0, standard_weeks - 1)
        status = "skipped"
    elif percentage >= 50.0:
        # RÚT GỌN: Giữ tối thiểu 50% số tuần
        keep_count = max(1, math.ceil(standard_weeks * 0.5))
        # Chọn các tuần nửa sau hoặc phân bổ đều
        active = list(range(1, keep_count + 1))
        saved = max(0, standard_weeks - keep_count)
        status = "condensed"
    else:
        # HỌC ĐẦY ĐỦ
        active = list(range(1, standard_weeks + 1))
        saved = 0
        status = "full"

    return ModuleEvaluation(
        module_code=module_code,
        mastery_percentage=round(percentage, 1),
        status=status,
        standard_weeks=standard_weeks,
        active_weeks=active,
        saved_weeks=saved,
        concept_scores=concept_accuracies or {},
    )


def calculate_track_shortening(
    track_code: str,
    track_modules: list[dict[str, Any]],  # list of {"code": str, "weeks": int, "isShared": bool}
    module_scores: dict[str, dict[str, int]],  # code -> {"correct": int, "total": int}
    weekly_hours: int = 8,
    shared_completed_modules: set[str] | None = None,
) -> TrackTimelineResult:
    """Tính toán thời gian biểu và số tuần tiết kiệm cho toàn bộ lộ trình lĩnh vực."""
    shared_completed = shared_completed_modules or set()
    evaluations: dict[str, ModuleEvaluation] = {}
    skipped_codes: list[str] = []
    condensed_codes: list[str] = []
    full_codes: list[str] = []

    total_standard_weeks_8h = sum(int(m.get("weeks", 1)) for m in track_modules)
    total_effective_weeks_8h = 0

    for m in track_modules:
        m_code = m["code"]
        m_weeks = int(m.get("weeks", 1))
        is_shared = bool(m.get("isShared", False))

        is_already_done = is_shared and (m_code in shared_completed)
        score_data = module_scores.get(m_code, {"correct": 0, "total": 0})
        correct = score_data.get("correct", 0)
        total = score_data.get("total", 0)

        ev = evaluate_module_mastery(
            module_code=m_code,
            correct_count=correct,
            total_count=total,
            standard_weeks=m_weeks,
            already_completed_in_other_track=is_already_done,
        )
        evaluations[m_code] = ev

        if ev.status == "skipped":
            skipped_codes.append(m_code)
            total_effective_weeks_8h += len(ev.active_weeks)
        elif ev.status == "condensed":
            condensed_codes.append(m_code)
            total_effective_weeks_8h += len(ev.active_weeks)
        else:
            full_codes.append(m_code)
            total_effective_weeks_8h += m_weeks

    # Giả định chuẩn 8h/tuần
    hours_per_week = max(1, weekly_hours)
    standard_total_hours = total_standard_weeks_8h * 8
    standard_cal_weeks = math.ceil(standard_total_hours / hours_per_week)

    effective_total_hours = total_effective_weeks_8h * 8
    effective_cal_weeks = math.ceil(effective_total_hours / hours_per_week)

    saved_cal_weeks = max(0, standard_cal_weeks - effective_cal_weeks)

    return TrackTimelineResult(
        track_code=track_code,
        weekly_hours=hours_per_week,
        standard_weeks_8h=total_standard_weeks_8h,
        standard_calendar_weeks=standard_cal_weeks,
        effective_calendar_weeks=effective_cal_weeks,
        saved_calendar_weeks=saved_cal_weeks,
        module_evaluations=evaluations,
        skipped_module_codes=skipped_codes,
        condensed_module_codes=condensed_codes,
        full_module_codes=full_codes,
    )
