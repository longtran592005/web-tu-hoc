"""SM-2 Spaced Repetition Algorithm (server-side, UTC+7 aligned).

Pure functions for spaced repetition calculation:
- Quality 0..5:
  0: Complete blackout
  1: Incorrect response; the correct one remembered
  2: Incorrect response; where the correct one seemed easy to recall
  3: Correct response recalled with serious difficulty
  4: Correct response after a hesitation
  5: Perfect response
- Quality mapping from 4-button UI (rating 0..3):
  0 (Quên) -> quality 1
  1 (Khó)  -> quality 3
  2 (Được) -> quality 4
  3 (Dễ)   -> quality 5
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

INITIAL_EASE_FACTOR = 2.5
MIN_EASE_FACTOR = 1.3
FIRST_INTERVAL_DAYS = 1
SECOND_INTERVAL_DAYS = 6
EASY_BONUS = 1.3
LAPSE_INTERVAL_DAYS = 1
PASS_QUALITY_THRESHOLD = 3

VN_TZ_OFFSET = timedelta(hours=7)


def to_vn_datetime(dt: datetime) -> datetime:
    """Chuyển datetime sang múi giờ Việt Nam (UTC+7)."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC) + VN_TZ_OFFSET


def vn_date_key(dt: datetime) -> str:
    """Trả về khóa ngày YYYY-MM-DD theo giờ Việt Nam."""
    vn_dt = to_vn_datetime(dt)
    return vn_dt.strftime("%Y-%m-%d")


def vn_date_key_plus(dt: datetime, days: int) -> str:
    """Trả về khóa ngày sau `days` ngày theo giờ Việt Nam."""
    vn_dt = to_vn_datetime(dt) + timedelta(days=days)
    return vn_dt.strftime("%Y-%m-%d")


@dataclass(frozen=True)
class Sm2Result:
    ease_factor: float
    repetitions: int
    interval_days: int
    due_date: str
    passed: bool
    lapses_delta: int


def calculate_sm2(
    current_ef: float,
    current_reps: int,
    current_interval: int,
    rating_or_quality: int,
    now: datetime | None = None,
    is_4button_rating: bool = False,
) -> Sm2Result:
    """Tính toán trạng thái SM-2 kế tiếp (hàm thuần, không side-effect).

    Hỗ trợ cả chuẩn SM-2 (quality 0..5, pass khi quality >= 3) và giao diện 4 nút:
    0-Quên (quality 1), 1-Khó (quality 3), 2-Được (quality 4), 3-Dễ (quality 5).
    """
    if now is None:
        now = datetime.now(UTC)

    if is_4button_rating or rating_or_quality not in (0, 1, 2, 3, 4, 5):
        # 4-button UI rating: 0..3
        mapping = {0: 1, 1: 3, 2: 4, 3: 5}
        quality = mapping.get(rating_or_quality, 1)
        is_easy_bonus = rating_or_quality == 3
    else:
        # Standard SM-2 quality 0..5
        quality = rating_or_quality
        is_easy_bonus = quality == 5

    passed = quality >= PASS_QUALITY_THRESHOLD

    # 1. Tính hệ số dễ (Ease Factor) mới: EF' = EF + (0.1 - (5-q)*(0.08 + (5-q)*0.02))
    diff = 5 - quality
    delta_ef = 0.1 - diff * (0.08 + diff * 0.02)
    next_ef = max(MIN_EASE_FACTOR, round(current_ef + delta_ef, 4))

    # 2. Tính khoảng cách ôn kế tiếp (interval_days) & repetitions
    if not passed:
        next_reps = 0
        next_interval = LAPSE_INTERVAL_DAYS
        lapses_delta = 1
    else:
        if current_reps == 0:
            base_interval = FIRST_INTERVAL_DAYS
        elif current_reps == 1:
            base_interval = SECOND_INTERVAL_DAYS
        else:
            base_interval = round(current_interval * current_ef)

        if is_easy_bonus:
            next_interval = max(1, round(base_interval * EASY_BONUS))
        else:
            next_interval = max(1, base_interval)

        next_reps = current_reps + 1
        lapses_delta = 0

    next_due_date = vn_date_key_plus(now, next_interval)

    return Sm2Result(
        ease_factor=next_ef,
        repetitions=next_reps,
        interval_days=next_interval,
        due_date=next_due_date,
        passed=passed,
        lapses_delta=lapses_delta,
    )
