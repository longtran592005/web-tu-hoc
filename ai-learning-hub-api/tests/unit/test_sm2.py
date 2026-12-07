"""Unit tests for SM-2 Spaced Repetition."""

from datetime import UTC, datetime

from app.services.sm2 import (
    calculate_sm2,
    vn_date_key,
    vn_date_key_plus,
)


def test_vn_date_key_utc_plus_seven() -> None:
    # 2026-11-08 18:00:00 UTC -> 2026-11-09 01:00:00 UTC+7
    utc_dt = datetime(2026, 11, 8, 18, 0, 0, tzinfo=UTC)
    assert vn_date_key(utc_dt) == "2026-11-09"
    assert vn_date_key_plus(utc_dt, 1) == "2026-11-10"


def test_sm2_first_review_correct_and_forgotten() -> None:
    now = datetime(2026, 11, 8, 10, 0, 0, tzinfo=UTC)

    # 1. Quên (rating 0 / quality 1): reps = 0, interval = 1, lapses = 1
    res_forgot = calculate_sm2(2.5, 0, 0, 0, now=now, is_4button_rating=True)
    assert not res_forgot.passed
    assert res_forgot.repetitions == 0
    assert res_forgot.interval_days == 1
    assert res_forgot.lapses_delta == 1
    assert res_forgot.due_date == "2026-11-09"
    assert res_forgot.ease_factor < 2.5

    # 2. Được (rating 2 / quality 4): lần đầu tiên pass -> interval = 1, reps = 1
    res_pass1 = calculate_sm2(2.5, 0, 0, 2, now=now, is_4button_rating=True)
    assert res_pass1.passed
    assert res_pass1.repetitions == 1
    assert res_pass1.interval_days == 1
    assert res_pass1.lapses_delta == 0
    assert res_pass1.due_date == "2026-11-09"

    # 3. Lần thứ hai pass (rating 2 / quality 4): reps = 1 -> reps = 2, interval = 6
    res_pass2 = calculate_sm2(res_pass1.ease_factor, 1, 1, 2, now=now, is_4button_rating=True)
    assert res_pass2.repetitions == 2
    assert res_pass2.interval_days == 6
    assert res_pass2.due_date == "2026-11-14"

    # 4. Lần thứ ba pass (rating 2 / quality 4): reps = 2 -> reps = 3, interval ~ 15 ngày
    res_pass3 = calculate_sm2(res_pass2.ease_factor, 2, 6, 2, now=now, is_4button_rating=True)
    assert res_pass3.repetitions == 3
    expected_interval = round(6 * res_pass2.ease_factor)
    assert expected_interval == 15
    assert res_pass3.interval_days == 15


def test_sm2_sequence_ratings_0_to_5() -> None:
    now = datetime(2026, 11, 8, 8, 0, 0, tzinfo=UTC)

    # Test all quality ratings 0..5
    for q in range(6):
        res = calculate_sm2(2.5, 0, 0, q, now=now, is_4button_rating=False)
        if q < 3:
            assert not res.passed
            assert res.repetitions == 0
            assert res.interval_days == 1
        else:
            assert res.passed
            assert res.repetitions == 1
            assert res.interval_days >= 1
        assert res.ease_factor >= 1.3
