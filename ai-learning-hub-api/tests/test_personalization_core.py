"""Unit tests thuần logic cho CUR-16 Wave 1 (BKT, Elo, Confidence, Behavior)."""

from datetime import UTC, datetime

from app.services.personalization.behavior import (
    BehaviorInput,
    compute_behavior_profile,
    extract_hour_vn,
)
from app.services.personalization.bkt import BktParams, apply_time_decay, update_bkt
from app.services.personalization.confidence import compute_confidence
from app.services.personalization.elo import difficulty_to_elo, update_elo


def test_bkt_increases_on_correct_and_decreases_on_wrong():
    params = BktParams(p_init=0.2, p_learn=0.15, p_slip=0.1, p_guess=0.2)
    r_ok = update_bkt(0.3, 1.0, params=params)
    assert 0.0 < r_ok.predicted_correct < 1.0
    assert r_ok.p_know_after > 0.3

    r_bad = update_bkt(0.7, 0.0, params=params)
    assert r_bad.p_know_after < 0.7


def test_bkt_time_decay_reduces_stale_mastery():
    fresh = apply_time_decay(0.85, elapsed_days=0.0, stability_days=7.0)
    stale = apply_time_decay(0.85, elapsed_days=30.0, stability_days=7.0)
    assert fresh == 0.85
    assert stale < fresh
    assert stale >= 0.08


def test_bkt_logs_pre_update_prediction_without_leakage():
    params = BktParams(p_init=0.2, p_learn=0.15, p_slip=0.1, p_guess=0.2)
    r1 = update_bkt(0.5, 1.0, params=params)
    r2 = update_bkt(0.5, 0.0, params=params)
    # Prediction BEFORE observing answer must be identical regardless of outcome
    assert r1.predicted_correct == r2.predicted_correct


def test_elo_updates_rating_and_shrinks_rd():
    res_win = update_elo(1000.0, 350.0, difficulty_to_elo("hard"), 1.0)
    assert res_win.rating_after > 1000.0
    assert res_win.rd_after < 350.0

    res_loss = update_elo(1000.0, 350.0, difficulty_to_elo("easy"), 0.0)
    assert res_loss.rating_after < 1000.0
    assert res_loss.rd_after < 350.0


def test_confidence_low_when_few_observations():
    s0, lbl0 = compute_confidence(0, 350.0)
    assert lbl0 == "low"
    assert s0 <= 0.1

    _s2, lbl2 = compute_confidence(2, 200.0, source_diversity=2)
    assert lbl2 == "low"

    s10, lbl10 = compute_confidence(12, 90.0, source_diversity=3, days_since_last=1.0)
    assert lbl10 == "high"
    assert s10 >= 0.72


def test_behavior_profile_computes_histogram_and_rates():
    inp = BehaviorInput(
        session_start_hours=[20, 20, 21, 9],
        session_minutes=[30.0, 50.0],
        session_completed_flags=[True, False],
        response_seconds=[12.0, 18.0],
        modality_counts={"video": 2, "quiz": 2},
        active_days_30d=4,
        abandoned_attempts=1,
        total_attempts=4,
    )
    prof = compute_behavior_profile(inp)
    assert len(prof["preferred_hours_hist"]) == 24
    assert prof["preferred_hours_hist"][20] == 2
    assert prof["avg_session_minutes"] == 40.0
    assert prof["completion_rate"] == 0.5
    assert prof["abandon_rate"] == 0.25
    assert prof["modality_completion"] == {"video": 0.5, "quiz": 0.5}
    assert extract_hour_vn(datetime(2026, 12, 13, 13, 0, tzinfo=UTC)) == 20
