"""Tính hồ sơ hành vi học tập (thuần Python, không dán nhãn người dùng)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


@dataclass(frozen=True)
class BehaviorInput:
    session_start_hours: list[int] = field(default_factory=list)
    session_minutes: list[float] = field(default_factory=list)
    session_completed_flags: list[bool] = field(default_factory=list)
    response_seconds: list[float] = field(default_factory=list)
    modality_counts: dict[str, int] = field(default_factory=dict)
    active_days_30d: int = 0
    abandoned_attempts: int = 0
    total_attempts: int = 0


def compute_behavior_profile(data: BehaviorInput) -> dict[str, Any]:
    """Trả về dict khớp schema bảng `learner_behavior_profiles`."""
    hist = [0] * 24
    for h in data.session_start_hours:
        if 0 <= h <= 23:
            hist[h] += 1

    avg_session = (
        round(sum(data.session_minutes) / len(data.session_minutes), 1)
        if data.session_minutes
        else 0.0
    )
    completion_rate = (
        round(sum(1 for ok in data.session_completed_flags if ok) / len(data.session_completed_flags), 3)
        if data.session_completed_flags
        else 0.0
    )
    avg_resp = (
        round(sum(data.response_seconds) / len(data.response_seconds), 1)
        if data.response_seconds
        else 0.0
    )
    abandon_rate = (
        round(min(1.0, max(0.0, data.abandoned_attempts / data.total_attempts)), 3)
        if data.total_attempts > 0
        else 0.0
    )

    total_mod = sum(max(0, v) for v in data.modality_counts.values())
    modality_pct: dict[str, float] = {}
    if total_mod > 0:
        for k, v in data.modality_counts.items():
            modality_pct[k] = round(max(0, v) / total_mod, 3)

    return {
        "preferred_hours_hist": hist,
        "avg_session_minutes": avg_session,
        "completion_rate": completion_rate,
        "avg_response_seconds": avg_resp,
        "abandon_rate": abandon_rate,
        "modality_completion": modality_pct,
        "active_days_30d": max(0, int(data.active_days_30d)),
    }


def extract_hour_vn(dt: datetime | None) -> int | None:
    """Chuyển timestamp UTC sang giờ địa phương VN (UTC+7) để vẽ histogram giờ học."""
    if dt is None:
        return None
    return (dt.hour + 7) % 24
