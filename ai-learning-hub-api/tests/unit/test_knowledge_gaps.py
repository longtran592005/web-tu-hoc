"""Kiểm thử thuần cho knowledge_gaps (ca vàng từ frontend)."""

import pytest

from app.services.knowledge_gaps import (
    ConceptRelation,
    analyze_gaps,
    analyze_graph,
    assert_acyclic,
    descendant_counts,
    prerequisite_ancestors,
    summarize_gaps,
)


def prereq(source: str, target: str) -> ConceptRelation:
    return ConceptRelation(source=source, target=target, kind="prerequisite")


def relation(source: str, target: str, kind: str) -> ConceptRelation:
    return ConceptRelation(source=source, target=target, kind=kind)  # type: ignore[arg-type]


def concept(cid: str) -> dict[str, str]:
    return {"id": cid, "name": f"Khái niệm {cid}", "courseId": "crs_test"}


DIAMOND = [prereq("A", "B"), prereq("A", "C"), prereq("B", "D"), prereq("C", "D")]
CONCEPTS = [concept(x) for x in ["A", "B", "C", "D", "E"]]


def test_analyze_graph_topological_order() -> None:
    analysis = analyze_graph(DIAMOND)
    assert analysis.cycles == []
    order = analysis.order
    assert order.index("A") < order.index("B")
    assert order.index("A") < order.index("C")
    assert order.index("B") < order.index("D")
    assert order.index("C") < order.index("D")


def test_assert_acyclic_rejects_cycles() -> None:
    cyclic = [prereq("A", "B"), prereq("B", "C"), prereq("C", "A")]
    analysis = analyze_graph(cyclic)
    assert len(analysis.cycles) > 0
    with pytest.raises(ValueError, match="chu trình"):
        assert_acyclic(cyclic)


def test_assert_acyclic_passes_valid_graph() -> None:
    assert_acyclic(DIAMOND)
    assert_acyclic([])


def test_prerequisite_ancestors_returns_all_in_order() -> None:
    ancestors = prerequisite_ancestors("D", DIAMOND)
    assert sorted(ancestors) == ["A", "B", "C"]
    assert len(set(ancestors)) == len(ancestors)
    # E is independent
    assert prerequisite_ancestors("E", DIAMOND) == []


def test_descendant_counts() -> None:
    counts = descendant_counts(DIAMOND)
    assert counts.get("A") == 3  # B, C, D
    assert counts.get("B") == 1  # D
    assert counts.get("D") is None


def test_analyze_gaps_no_target() -> None:
    mastery = {"A": "weak", "B": "not-started", "C": "strong", "D": "strong", "E": "weak"}
    analysis = analyze_gaps(concepts=CONCEPTS, relations=DIAMOND, mastery=mastery)
    gaps_nodes = [g.node_id for g in analysis.gaps[:2]]
    assert gaps_nodes == ["A", "B"]
    a_gap = next(g for g in analysis.gaps if g.node_id == "A")
    assert a_gap.blocked_count == 3
    assert analysis.path is None


def test_analyze_gaps_with_target() -> None:
    mastery = {"A": "weak", "B": "weak", "C": "strong", "D": "learning", "E": "strong"}
    analysis = analyze_gaps(
        concepts=CONCEPTS,
        relations=DIAMOND,
        mastery=mastery,
        target_concept_id="D",
    )
    assert [g.node_id for g in analysis.gaps] == ["A", "B"]
    assert all(g.on_target_path for g in analysis.gaps)
    assert analysis.path is not None
    assert analysis.path.target_id == "D"
    assert analysis.path.blocked_node_ids == ["A", "B"]


def test_analyze_gaps_with_target_all_strong() -> None:
    mastery = {"A": "strong", "B": "strong", "C": "strong", "D": "learning", "E": "strong"}
    analysis = analyze_gaps(
        concepts=CONCEPTS,
        relations=DIAMOND,
        mastery=mastery,
        target_concept_id="D",
    )
    assert analysis.gaps == []
    assert analysis.recommended_order == []


def test_summarize_gaps() -> None:
    mastery = {"A": "weak", "B": "not-started", "C": "strong", "D": "learning", "E": "strong"}
    analysis = analyze_gaps(concepts=CONCEPTS, relations=DIAMOND, mastery=mastery)
    summary = summarize_gaps(CONCEPTS, mastery, analysis)
    assert summary.total_nodes == 5
    assert summary.strong_count == 2
    assert summary.learning_count == 1
    assert summary.weak_count == 1
    assert summary.not_started_count == 1
