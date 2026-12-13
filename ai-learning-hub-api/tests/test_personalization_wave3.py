"""Unit tests thuần logic cho CUR-16 Wave 3 (CAT, ZPD, Interleaved Review, Error Analyzer, Variant)."""

from app.services.personalization.cat_engine import (
    CatItem,
    CatResponse,
    estimate_theta_and_se,
    select_next_cat_item,
    should_stop_cat,
)
from app.services.personalization.concept_review_scheduler import (
    ReviewUnit,
    build_interleaved_review,
)
from app.services.personalization.error_analyzer import analyze_code_errors
from app.services.personalization.variant_generator import generate_verified_variant
from app.services.personalization.zpd_selector import ZpdCandidate, select_zpd_items


def test_cat_engine_updates_theta_and_never_hangs_when_exhausted():
    res_high = estimate_theta_and_se([
        CatResponse("q1", 0.0, 1.0, True),
        CatResponse("q2", 1.0, 1.2, True),
    ])
    res_low = estimate_theta_and_se([
        CatResponse("q1", 0.0, 1.0, False),
        CatResponse("q2", -1.0, 1.2, False),
    ])
    assert res_high[0] > 0.0
    assert res_low[0] < 0.0

    pool = [CatItem("q1", "c1", 0.0, 1.0), CatItem("q2", "c2", 0.5, 1.5)]
    nxt = select_next_cat_item(pool, {"q1"}, theta=0.4, covered_concepts={"c1"})
    assert nxt is not None and nxt.item_id == "q2"
    assert select_next_cat_item(pool, {"q1", "q2"}, theta=0.4) is None

    stop, reason = should_stop_cat(num_answered=2, se=0.8, bank_exhausted=True)
    assert stop is True and reason == "bank_exhausted"


def test_zpd_selector_prefers_60_to_80_percent_items():
    res = select_zpd_items(
        [
            ZpdCandidate("too_easy", "Easy", "c1", "easy", 600.0),
            ZpdCandidate("sweet_spot", "Medium", "c1", "medium", 860.0),
            ZpdCandidate("too_hard", "Hard", "c1", "hard", 1400.0),
        ],
        user_elo=1000.0,
        limit=3,
    )
    assert res[0]["itemId"] == "sweet_spot"
    assert res[0]["inZpd"] is True


def test_interleaved_review_mixes_modalities():
    fc = [ReviewUnit("flashcard", "f1", "FC1", "c1", 0.9, "/flashcards")]
    qz = [ReviewUnit("quiz", "q1", "Q1", "c1", 0.8, "/quiz")]
    cd = [ReviewUnit("code", "p1", "P1", "c2", 0.7, "/code")]
    mixed = build_interleaved_review(fc, qz, cd, max_items=3)
    assert [m["modality"] for m in mixed] == ["flashcard", "quiz", "code"]


def test_error_analyzer_detects_assign_and_off_by_one():
    errs = analyze_code_errors("if (x = 5) { for (int i = 0; i <= arr.length; i++) {} }", "WA")
    codes = {e.error_code for e in errs}
    assert "assign_vs_eq" in codes
    assert "off_by_one" in codes


def test_variant_generator_verifies_ground_truth_and_unique_options():
    for diff in ("easy", "medium", "hard"):
        v = generate_verified_variant(concept_id="c_algo", target_difficulty=diff, seed=42)
        assert v["verifierStatus"] == "verified"
        opts = v["content"]["options"]
        assert len(opts) == 4
        assert len({o["text"] for o in opts}) == 4
