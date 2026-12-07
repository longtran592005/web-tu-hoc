"""Pure server-side rules for study time and segment coverage."""

import math
from collections.abc import Callable, Iterable
from datetime import UTC, datetime, timedelta, timezone

VIETNAM_TZ = timezone(timedelta(hours=7))


def clamp_position(position: float, duration: int) -> int:
    """Clamp a client position to the media bounds."""
    return max(0, min(int(position), max(0, duration)))


def merge_segments(segments: Iterable[tuple[float, float]], duration: int) -> list[tuple[int, int]]:
    """Normalize, clamp and merge overlapping media segments."""
    normalized: list[tuple[int, int]] = []
    for start, end in segments:
        clamped = (clamp_position(start, duration), clamp_position(end, duration))
        if clamped[1] > clamped[0]:
            normalized.append(clamped)
    normalized.sort()
    merged: list[tuple[int, int]] = []
    for start, end in normalized:
        if not merged or start > merged[-1][1]:
            merged.append((start, end))
        else:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
    return merged


def covered_seconds(segments: Iterable[tuple[float, float]], duration: int) -> int:
    """Return unique covered seconds, never exceeding media duration."""
    return sum(end - start for start, end in merge_segments(segments, duration))


def counted_heartbeat_seconds(
    active_seconds: float,
    previous_at: datetime | None,
    received_at: datetime,
    *,
    max_interval_seconds: int = 15,
) -> int:
    """Trust neither client duration nor clock: cap by server receive interval."""
    if previous_at is None:
        return 0
    if not math.isfinite(active_seconds):
        return 0
    elapsed = max(0, int((received_at - previous_at).total_seconds()))
    return max(0, min(int(active_seconds), elapsed, max_interval_seconds))


def server_now(clock: Callable[[], datetime] | None = None) -> datetime:
    """Injectable server clock used by tests and deterministic boundaries."""
    return (clock or (lambda: datetime.now(UTC)))().astimezone(UTC)


def study_day_start(value: datetime) -> datetime:
    """Return the UTC instant at midnight for the Vietnam study day."""
    local = value.astimezone(VIETNAM_TZ)
    return datetime.combine(local.date(), datetime.min.time(), tzinfo=VIETNAM_TZ).astimezone(UTC)
