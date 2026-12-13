"""B4: Lập kế hoạch ngược từ hạn chót (kiểm tra tính khả thi & đề xuất phương án)."""

from __future__ import annotations

import math
from datetime import date, timedelta
from typing import Any


def build_backward_plan(
    *,
    total_hours_needed: float,
    weekly_hours: float,
    deadline_date: date,
    today: date | None = None,
    optional_hours: float = 0.0,
) -> dict[str, Any]:
    """Tính lịch học ngược từ `deadline_date`, cảnh báo nếu không kịp và đề xuất 3 phương án."""
    now = today or date.today()
    days_left = max(1, (deadline_date - now).days)
    weeks_available = max(1, math.ceil(days_left / 7.0))

    needed = max(0.0, float(total_hours_needed))
    wk_hrs = max(1.0, float(weekly_hours))
    opt_hrs = max(0.0, min(needed, float(optional_hours)))

    capacity = weeks_available * wk_hrs
    feasible = capacity >= needed
    required_weekly = round(needed / weeks_available, 1)
    shortfall = round(max(0.0, needed - capacity), 1)

    # Phân bổ theo tuần
    schedule: list[dict[str, Any]] = []
    remaining = needed
    for w in range(weeks_available):
        alloc = round(min(remaining, wk_hrs if feasible else required_weekly), 1)
        start = now + timedelta(days=w * 7)
        end = min(deadline_date, start + timedelta(days=6))
        schedule.append({
            "weekIndex": w + 1,
            "startDate": start.isoformat(),
            "endDate": end.isoformat(),
            "plannedHours": alloc,
        })
        remaining = max(0.0, remaining - alloc)
        if remaining <= 0:
            break

    options: list[dict[str, Any]] = []
    if not feasible:
        options.append({
            "code": "increase_hours",
            "label": f"Tăng thời gian học lên {required_weekly} giờ/tuần",
            "recommendedWeeklyHours": required_weekly,
        })
        if opt_hrs > 0:
            core_hrs = round(needed - opt_hrs, 1)
            options.append({
                "code": "skip_optional",
                "label": f"Bỏ phần tùy chọn ({round(opt_hrs, 1)} giờ), còn {core_hrs} giờ cốt lõi",
                "coreHoursNeeded": core_hrs,
                "feasibleWithoutOptional": capacity >= core_hrs,
            })
        extra_weeks = math.ceil(needed / wk_hrs)
        suggested_deadline = now + timedelta(days=extra_weeks * 7)
        options.append({
            "code": "extend_deadline",
            "label": f"Nới hạn chót đến {suggested_deadline.isoformat()} (giữ {wk_hrs} giờ/tuần)",
            "suggestedDeadline": suggested_deadline.isoformat(),
        })

    return {
        "feasible": feasible,
        "daysLeft": days_left,
        "weeksAvailable": weeks_available,
        "totalHoursNeeded": round(needed, 1),
        "weeklyHours": round(wk_hrs, 1),
        "capacityHours": round(capacity, 1),
        "shortfallHours": shortfall,
        "requiredWeeklyHours": required_weekly,
        "warning": (
            None
            if feasible
            else f"Thiếu {shortfall} giờ so với hạn chót {deadline_date.isoformat()}."
        ),
        "options": options,
        "schedule": schedule,
    }
