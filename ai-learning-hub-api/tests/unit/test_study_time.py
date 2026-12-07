from datetime import UTC, datetime, timedelta
from itertools import pairwise

from hypothesis import given
from hypothesis import strategies as st

from app.services.study_time import (
    counted_heartbeat_seconds,
    covered_seconds,
    merge_segments,
    server_now,
    study_day_start,
)


def test_merge_segments_clamps_and_merges() -> None:
    assert merge_segments([(-5, 5), (3, 10), (12, 14)], 12) == [(0, 10)]


def test_server_clock_is_injectable() -> None:
    fixed = datetime(2026, 11, 2, 16, 0, tzinfo=UTC)
    assert server_now(lambda: fixed) == fixed
    assert counted_heartbeat_seconds(600, fixed, fixed + timedelta(seconds=5)) == 5


def test_study_day_uses_utc_plus_seven_boundary() -> None:
    before_midnight = datetime(2026, 11, 2, 16, 59, tzinfo=UTC)
    after_midnight = datetime(2026, 11, 2, 17, 1, tzinfo=UTC)
    assert study_day_start(before_midnight).isoformat() == "2026-11-01T17:00:00+00:00"
    assert study_day_start(after_midnight).isoformat() == "2026-11-02T17:00:00+00:00"


@given(
    st.lists(
        st.tuples(
            st.floats(min_value=-100, max_value=200, allow_nan=False, allow_infinity=False),
            st.floats(min_value=-100, max_value=200, allow_nan=False, allow_infinity=False),
        ),
        max_size=30,
    )
)
def test_covered_seconds_never_exceeds_duration(segments: list[tuple[float, float]]) -> None:
    merged = merge_segments(segments, 100)
    assert 0 <= covered_seconds(segments, 100) <= 100
    assert all(start <= end for start, end in merged)
    assert all(left[1] < right[0] for left, right in pairwise(merged))
    assert merge_segments(merged, 100) == merged
