"""B2: Lộ trình sống — đề xuất bỏ qua động, chèn bài bù tiên quyết, dời lịch giữ hạn chót."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class RoadmapProposalDraft:
    adaptation_type: str  # dynamic_skip | insert_prerequisite | deadline_shift
    reason_text: str
    before_snapshot: dict[str, Any]
    after_snapshot: dict[str, Any]


def generate_living_roadmap_proposals(
    *,
    current_week: int,
    standard_weeks: int,
    expected_week: int,
    recent_high_mastery_count: int,
    weak_prerequisites: list[dict[str, Any]],
    skipped_module_codes: list[str] | None = None,
) -> list[RoadmapProposalDraft]:
    """Sinh danh sách đề xuất thích ứng lộ trình (mọi thay đổi phải do người dùng xác nhận)."""
    proposals: list[RoadmapProposalDraft] = []
    skipped = set(skipped_module_codes or [])

    # 1. Bỏ qua động: làm tốt liên tiếp >= 3 bài gần đây
    if recent_high_mastery_count >= 3 and current_week < standard_weeks:
        next_week = min(standard_weeks, current_week + 1)
        proposals.append(
            RoadmapProposalDraft(
                adaptation_type="dynamic_skip",
                reason_text=(
                    f"Bạn đạt mức nắm vững cao (≥ 85%) ở {recent_high_mastery_count} khái niệm liên tiếp. "
                    f"Đề xuất bỏ phần còn lại của tuần {current_week} và chuyển sang tuần {next_week}."
                ),
                before_snapshot={"currentWeek": current_week},
                after_snapshot={"currentWeek": next_week, "savedWeeksDelta": 1},
            )
        )

    # 2. Chèn bài bù tiên quyết khi khái niệm nền < 50%
    for wp in weak_prerequisites[:2]:
        code = str(wp.get("conceptId") or wp.get("moduleCode") or "")
        if not code or code in skipped:
            continue
        name = str(wp.get("name") or code)
        pct = round(float(wp.get("pKnow", 0.0)) * 100)
        proposals.append(
            RoadmapProposalDraft(
                adaptation_type="insert_prerequisite",
                reason_text=(
                    f"Khái niệm nền “{name}” hiện chỉ đạt khoảng {pct}%. "
                    f"Đề xuất chèn 1 buổi ôn bổ sung trước khi sang bài tiếp theo."
                ),
                before_snapshot={"currentWeek": current_week, "hasRemedy": False},
                after_snapshot={
                    "currentWeek": current_week,
                    "hasRemedy": True,
                    "remedyTargetId": code,
                    "remedyTitle": name,
                },
            )
        )

    # 3. Dời lịch giữ hạn chót khi đi chậm > 15%
    if standard_weeks > 0 and expected_week > current_week:
        lag_weeks = expected_week - current_week
        lag_ratio = lag_weeks / standard_weeks
        if lag_ratio >= 0.15:
            remaining = max(1, standard_weeks - current_week)
            proposals.append(
                RoadmapProposalDraft(
                    adaptation_type="deadline_shift",
                    reason_text=(
                        f"Tiến độ hiện chậm {lag_weeks} tuần so với lịch gốc "
                        f"({round(lag_ratio * 100)}%). Đề xuất co dãn lại {remaining} tuần còn lại "
                        f"để giữ hạn chót mà không dồn bài quá tải."
                    ),
                    before_snapshot={"currentWeek": current_week, "expectedWeek": expected_week},
                    after_snapshot={"rebalancedWeeks": remaining, "keepDeadline": True},
                )
            )

    return proposals
