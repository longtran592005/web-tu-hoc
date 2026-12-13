"""Unit tests thuần logic cho CUR-16 Wave 2 (NBA, Living Roadmap, Resource Ranker, Planner)."""

from datetime import date

from app.services.personalization.backward_planner import build_backward_plan
from app.services.personalization.living_roadmap import generate_living_roadmap_proposals
from app.services.personalization.next_best_action import ActionCandidate, rank_next_best_actions
from app.services.personalization.resource_ranker import ResourceCandidate, rank_resources


def test_nba_prioritizes_weak_high_impact_concepts_and_skips_dismissed():
    cands = [
        ActionCandidate(
            target_type="concept",
            target_id="c_strong",
            title="Biến & Kiểu dữ liệu",
            href="/mastery",
            p_know=0.92,
            confidence_label="high",
            descendant_count=1,
            urgency=0.1,
        ),
        ActionCandidate(
            target_type="concept",
            target_id="c_weak_core",
            title="Con trỏ",
            href="/mastery",
            p_know=0.30,
            confidence_label="medium",
            descendant_count=6,
            urgency=0.8,
        ),
        ActionCandidate(
            target_type="concept",
            target_id="c_dismissed",
            title="Bị bỏ qua",
            href="/mastery",
            p_know=0.10,
            confidence_label="medium",
            descendant_count=10,
            urgency=1.0,
        ),
    ]
    ranked = rank_next_best_actions(cands, limit=3, dismissed_targets={"c_dismissed"})
    assert len(ranked) == 2
    assert ranked[0].target_id == "c_weak_core"
    assert "weakness" in ranked[0].reason_factors
    assert "importance" in ranked[0].reason_factors


def test_living_roadmap_generates_skip_remedy_and_shift():
    props = generate_living_roadmap_proposals(
        current_week=2,
        standard_weeks=10,
        expected_week=5,
        recent_high_mastery_count=3,
        weak_prerequisites=[{"conceptId": "c_ptr", "name": "Con trỏ", "pKnow": 0.35}],
    )
    types = {p.adaptation_type for p in props}
    assert "dynamic_skip" in types
    assert "insert_prerequisite" in types
    assert "deadline_shift" in types


def test_resource_ranker_prefers_gain_and_language_without_vark():
    res = rank_resources(
        [
            ResourceCandidate("r1", "Video EN", "video_series", "en", 25, 20, 0.05, 0.6),
            ResourceCandidate("r2", "Video VI", "video_series", "vi", 30, 20, 0.25, 0.9),
        ],
        preferred_language="vi",
        preferred_session_minutes=30,
    )
    assert res[0]["resourceSetId"] == "r2"
    assert "Tăng TB" in res[0]["reasonText"]


def test_backward_planner_detects_infeasible_and_offers_options():
    plan = build_backward_plan(
        total_hours_needed=40,
        weekly_hours=5,
        deadline_date=date(2027, 1, 10),
        today=date(2026, 12, 13),  # 28 days = 4 weeks -> capacity 20h < 40h
        optional_hours=10,
    )
    assert plan["feasible"] is False
    assert plan["shortfallHours"] == 20.0
    assert len(plan["options"]) == 3
    assert plan["requiredWeeklyHours"] == 10.0

    feasible_plan = build_backward_plan(
        total_hours_needed=16,
        weekly_hours=5,
        deadline_date=date(2027, 1, 10),
        today=date(2026, 12, 13),
    )
    assert feasible_plan["feasible"] is True
    assert feasible_plan["warning"] is None
