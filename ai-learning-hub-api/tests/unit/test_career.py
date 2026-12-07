"""Kiểm thử thuần cho career (ca vàng từ frontend)."""

from typing import Any

from app.services.career import (
    CareerTrack,
    build_career_matches,
    compute_interest_scores,
    compute_mastery_scores,
    confidence_label,
    missing_skills_for,
    top_match,
)

TRACKS = [
    CareerTrack(
        id="frontend", name="Frontend", description="Mô tả hướng nghề", demand_level="very-high"
    ),
    CareerTrack(
        id="ai-ml", name="AI / Học máy", description="Mô tả hướng nghề", demand_level="high"
    ),
    CareerTrack(id="devops", name="DevOps", description="Mô tả hướng nghề", demand_level="high"),
    CareerTrack(id="testing", name="Kiểm thử", description="Mô tả hướng nghề", demand_level="high"),
]

QUESTIONS: list[dict[str, Any]] = [
    {
        "id": "q1",
        "question": "Bạn thích làm gì nhất?",
        "type": "single",
        "options": [
            {"value": "ui", "label": "Làm giao diện", "weight": {"frontend": 3}},
            {"value": "infra", "label": "Vận hành hệ thống", "weight": {"devops": 3}},
        ],
    },
    {
        "id": "q2",
        "question": "Chủ đề nào khiến bạn hứng thú?",
        "type": "single",
        "options": [
            {"value": "design", "label": "Thiết kế trải nghiệm", "weight": {"frontend": 2}},
            {"value": "model", "label": "Huấn luyện mô hình", "weight": {"ai-ml": 5}},
        ],
    },
    {
        "id": "q3",
        "question": "Bạn có kiên nhẫn kiểm tra lỗi?",
        "type": "scale",
        "options": [{"value": "patience", "label": "Kiểm thử", "weight": {"testing": 2}}],
    },
]

ANSWERS = [
    {"questionId": "q1", "values": ["ui"]},
    {"questionId": "q2", "values": ["model"]},
    {"questionId": "q3", "values": [], "scale": 5},
]

CONCEPTS = [
    {"id": "cpt_web_js", "name": "JavaScript"},
    {"id": "cpt_web_react", "name": "React"},
    {"id": "cpt_ai_ml", "name": "Học có giám sát"},
    {"id": "cpt_os_filesystem", "name": "Hệ thống tập tin"},
]

REQUIRED = {
    "frontend": ["cpt_web_js", "cpt_web_react"],
    "ai-ml": ["cpt_ai_ml"],
    "devops": ["cpt_os_filesystem"],
    "testing": [],
}


def mastery_of(entries: dict[str, int]) -> dict[str, Any]:
    return {cid: {"score": score} for cid, score in entries.items()}


def test_compute_interest_scores_golden_vector() -> None:
    interest = compute_interest_scores(QUESTIONS, ANSWERS)
    assert interest["ai-ml"] == 100
    assert interest["frontend"] == 60
    assert interest["testing"] == 67  # 2 * (5/3) / 5 * 100 = 66.67 -> 67
    assert interest["devops"] == 0


def test_compute_interest_scores_empty_answers() -> None:
    interest = compute_interest_scores(QUESTIONS, [])
    assert all(val == 0 for val in interest.values())


def test_compute_mastery_scores_golden_vector() -> None:
    scores = compute_mastery_scores(REQUIRED, mastery_of({"cpt_web_js": 90, "cpt_web_react": 60}))
    assert scores["frontend"] == 75
    assert scores["ai-ml"] == 0


def test_compute_mastery_scores_with_metrics() -> None:
    scores = compute_mastery_scores(
        REQUIRED,
        mastery_of({"cpt_web_js": 90, "cpt_web_react": 60}),
        metrics={"studyMinutes": 600, "codeSolved": 50},
    )
    assert scores["frontend"] == 79  # 75 * 0.85 + 100 * 0.15 = 63.75 + 15 = 78.75 -> 79
    assert scores["testing"] == 100


def test_build_career_matches_ranking() -> None:
    matches = build_career_matches(
        questions=QUESTIONS,
        answers=ANSWERS,
        tracks=TRACKS,
        concepts=CONCEPTS,
        required_concepts_by_track=REQUIRED,
        mastery=mastery_of({"cpt_web_js": 90, "cpt_web_react": 60}),
    )
    assert matches[0].track_id == "frontend"
    assert matches[0].fit_score == 68  # 60 * 0.45 + 75 * 0.55 = 27 + 41.25 = 68.25 -> 68
    assert matches[1].track_id == "ai-ml"
    assert matches[1].fit_score == 45  # 100 * 0.45 + 0 = 45

    frontend = next(m for m in matches if m.track_id == "frontend")
    assert any("Nhu cầu tuyển dụng" in r for r in frontend.reasons)

    devops = next(m for m in matches if m.track_id == "devops")
    assert len(devops.missing_skills) == 1
    assert devops.missing_skills[0].skill == "Hệ thống tập tin"
    assert devops.missing_skills[0].gap_level == "high"


def test_missing_skills_for_skips_strong_concepts() -> None:
    missing = missing_skills_for(
        ["cpt_web_js", "cpt_web_react", "cpt_ai_ml"],
        CONCEPTS,
        mastery_of({"cpt_web_js": 90, "cpt_web_react": 30, "cpt_ai_ml": 10}),
    )
    assert [m.concept_ids[0] for m in missing] == ["cpt_ai_ml", "cpt_web_react"]
    assert missing[0].gap_level == "high"


def test_top_match_and_confidence_label() -> None:
    matches = build_career_matches(
        questions=QUESTIONS,
        answers=ANSWERS,
        tracks=TRACKS,
        concepts=CONCEPTS,
        required_concepts_by_track=REQUIRED,
        mastery=mastery_of({"cpt_web_js": 90, "cpt_web_react": 60}),
    )
    assert top_match(matches) is not None
    assert top_match(matches).track_id == "frontend"  # type: ignore[union-attr]
    assert confidence_label(matches) == "high"
    assert confidence_label([]) == "low"
