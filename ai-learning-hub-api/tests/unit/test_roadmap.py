"""Kiểm thử thuần cho roadmap (ca vàng từ frontend)."""

from typing import Any

from app.services.knowledge_gaps import ConceptRelation
from app.services.roadmap import (
    ROADMAP_MAX_CONCEPTS,
    find_prerequisite_violations,
    generate_roadmap,
    prerequisite_safe_order,
)


def concept(cid: str, course_id: str, **kwargs: Any) -> dict[str, Any]:
    c_name = "Web" if course_id == "crs_web" else "AI"
    return {
        "id": cid,
        "slug": cid,
        "course_id": course_id,
        "course_name": "Lập trình Web" if course_id == "crs_web" else "Trí tuệ nhân tạo",
        "course_short_name": c_name,
        "name": f"Khái niệm {cid}",
        "difficulty": "medium",
        "estimated_minutes": 60,
        "document_ids": [f"doc_{cid}"],
        "deck_ids": [f"deck_{cid}"],
        "tags": ["Kỹ năng"],
        **kwargs,
    }


def prereq(source: str, target: str) -> ConceptRelation:
    return ConceptRelation(source=source, target=target, kind="prerequisite")


WEB_CONCEPTS = [
    concept("cpt_web_html", "crs_web"),
    concept("cpt_web_css", "crs_web"),
    concept("cpt_web_js", "crs_web"),
    concept("cpt_web_react", "crs_web"),
    concept("cpt_web_hooks", "crs_web"),
    concept("cpt_web_rest_api", "crs_web"),
    concept("cpt_web_auth", "crs_web"),
    concept("cpt_web_deploy", "crs_web"),
]

WEB_RELATIONS = [
    prereq("cpt_web_html", "cpt_web_css"),
    prereq("cpt_web_css", "cpt_web_js"),
    prereq("cpt_web_js", "cpt_web_react"),
    prereq("cpt_web_react", "cpt_web_hooks"),
    prereq("cpt_web_js", "cpt_web_rest_api"),
    prereq("cpt_web_rest_api", "cpt_web_auth"),
    prereq("cpt_web_react", "cpt_web_deploy"),
]

AI_CONCEPTS = [
    concept("cpt_py_numpy", "crs_py", course_short_name="Python"),
    concept("cpt_py_pandas", "crs_py", course_short_name="Python"),
    concept("cpt_ai_ml", "crs_ai"),
]

AI_RELATIONS = [
    prereq("cpt_py_numpy", "cpt_py_pandas"),
    prereq("cpt_py_pandas", "cpt_ai_ml"),
]


def mastery_of(entries: dict[str, str]) -> dict[str, Any]:
    res: dict[str, Any] = {}
    for cid, lvl in entries.items():
        score = 90 if lvl == "strong" else 60 if lvl == "learning" else 20 if lvl == "weak" else 0
        res[cid] = {"conceptId": cid, "level": lvl, "score": score}
    return res


def test_prerequisite_safe_order() -> None:
    ordered = prerequisite_safe_order(
        ["cpt_web_react", "cpt_web_html", "cpt_web_js"],
        WEB_RELATIONS,
    )
    assert ordered == ["cpt_web_html", "cpt_web_js", "cpt_web_react"]


def test_find_prerequisite_violations() -> None:
    valid_items = [
        {"id": "1", "concept_id": "cpt_web_html"},
        {"id": "2", "concept_id": "cpt_web_js"},
        {"id": "3", "concept_id": "cpt_web_react"},
    ]
    assert find_prerequisite_violations(valid_items, WEB_RELATIONS) == []

    inverted = [
        {"id": "1", "concept_id": "cpt_web_react"},
        {"id": "2", "concept_id": "cpt_web_js"},
    ]
    violations = find_prerequisite_violations(inverted, WEB_RELATIONS)
    assert len(violations) > 0
    assert violations[0]["prerequisiteId"] == "cpt_web_js"
    assert violations[0]["dependentId"] == "cpt_web_react"


def test_generate_roadmap_respects_prerequisites_and_budget() -> None:
    plan = generate_roadmap(
        path_id="path_test",
        goal="web-internship",
        weekly_minutes=300,
        start_date="2026-03-16",
        concepts=WEB_CONCEPTS,
        relations=WEB_RELATIONS,
        mastery=mastery_of({}),
    )
    violations = find_prerequisite_violations(plan.items, WEB_RELATIONS)
    assert violations == []
    for m in plan.milestones:
        assert m.total_minutes <= 300 + 120  # clamped to budget


def test_generate_roadmap_different_goals() -> None:
    web = generate_roadmap(
        path_id="path_web",
        goal="web-internship",
        weekly_minutes=300,
        start_date="2026-03-16",
        concepts=WEB_CONCEPTS + AI_CONCEPTS,
        relations=WEB_RELATIONS + AI_RELATIONS,
        mastery=mastery_of({}),
    )
    ai = generate_roadmap(
        path_id="path_ai",
        goal="ai-data",
        weekly_minutes=300,
        start_date="2026-03-16",
        concepts=WEB_CONCEPTS + AI_CONCEPTS,
        relations=WEB_RELATIONS + AI_RELATIONS,
        mastery=mastery_of({}),
    )
    web_cids = {it.concept_id for it in web.items}
    ai_cids = {it.concept_id for it in ai.items}
    assert "cpt_web_react" in web_cids
    assert "cpt_web_react" not in ai_cids
    assert "cpt_ai_ml" in ai_cids
    assert web.skills != ai.skills


def test_generate_roadmap_skips_strong_concepts() -> None:
    plan = generate_roadmap(
        path_id="path_test",
        goal="web-internship",
        weekly_minutes=300,
        start_date="2026-03-16",
        concepts=WEB_CONCEPTS,
        relations=WEB_RELATIONS,
        mastery=mastery_of({"cpt_web_html": "strong", "cpt_web_css": "strong"}),
    )
    assert plan.skipped_strong_count >= 2
    assert not any(it.concept_id == "cpt_web_html" for it in plan.items)
    assert not any(it.concept_id == "cpt_web_css" for it in plan.items)


def test_generate_roadmap_empty_input_handled_cleanly() -> None:
    plan = generate_roadmap(
        path_id="path_empty",
        goal="improve-gpa",
        weekly_minutes=300,
        start_date="2026-03-16",
        concepts=[],
        relations=[],
        mastery={},
    )
    assert plan.items == []
    assert plan.milestones == []
    assert plan.total_minutes == 0


def test_generate_roadmap_max_concepts_cap() -> None:
    many = [concept(f"cpt_many_{i}", "crs_web") for i in range(40)]
    plan = generate_roadmap(
        path_id="path_many",
        goal="web-internship",
        weekly_minutes=900,
        start_date="2026-03-16",
        weeks=12,
        concepts=many,
        relations=[],
        mastery=mastery_of({}),
    )
    unique_cids = {it.concept_id for it in plan.items}
    assert len(unique_cids) <= ROADMAP_MAX_CONCEPTS
