"""Phân tích đồ thị khái niệm và tìm lỗ hổng kiến thức (mốc 4, mục 5) — logic thuần, không AI.

Chuyển đổi từ src/lib/knowledge-gaps.ts.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

MasteryLevel = Literal["not-started", "learning", "strong", "weak"]


@dataclass
class ConceptRelation:
    source: str
    target: str
    kind: Literal["prerequisite", "related", "contains"] = "prerequisite"
    label: str | None = None


@dataclass
class GraphAnalysis:
    order: list[str]
    cycles: list[list[str]]
    prerequisite_map: dict[str, list[str]]
    dependent_map: dict[str, list[str]]


def prerequisite_edges(
    relations: Sequence[ConceptRelation | dict[str, Any]],
) -> list[tuple[str, str]]:
    edges: list[tuple[str, str]] = []
    for r in relations:
        if isinstance(r, dict):
            kind = r.get("kind", "prerequisite")
            src = r.get("source")
            dst = r.get("target")
        else:
            kind = r.kind
            src = r.source
            dst = r.target
        if kind == "prerequisite" and src and dst:
            edges.append((src, dst))
    return edges


def analyze_graph(
    relations: Sequence[ConceptRelation | dict[str, Any]],
) -> GraphAnalysis:
    """Phân tích đồ thị: dựng bản đồ tiên quyết, phát hiện chu trình (DFS ba màu) và sinh thứ tự tô-pô."""
    edges = prerequisite_edges(relations)
    prereq_map: dict[str, list[str]] = {}
    dep_map: dict[str, list[str]] = {}

    for src, dst in edges:
        prereq_map.setdefault(dst, []).append(src)
        dep_map.setdefault(src, []).append(dst)

    all_nodes = sorted(set(list(prereq_map.keys()) + list(dep_map.keys())))

    # DFS ba màu: 0=chưa thăm (trắng), 1=đang thăm (xám), 2=hoàn thành (đen)
    state: dict[str, int] = {}
    order: list[str] = []
    cycles: list[list[str]] = []
    stack: list[str] = []

    def visit(node: str) -> None:
        state[node] = 1
        stack.append(node)
        for nxt in dep_map.get(node, []):
            nxt_state = state.get(nxt, 0)
            if nxt_state == 1:
                try:
                    start = stack.index(nxt)
                    cycles.append([*stack[start:], nxt])
                except ValueError:
                    cycles.append([*list(stack), nxt])
            elif nxt_state == 0:
                visit(nxt)
        stack.pop()
        state[node] = 2
        order.append(node)

    for node in all_nodes:
        if state.get(node, 0) == 0:
            visit(node)

    topo_order = list(reversed(order))
    return GraphAnalysis(
        order=topo_order,
        cycles=cycles,
        prerequisite_map=prereq_map,
        dependent_map=dep_map,
    )


def descendant_counts(
    relations: Sequence[ConceptRelation | dict[str, Any]],
) -> dict[str, int]:
    """Đếm tổng số khái niệm phụ thuộc (hậu duệ) xuôi dòng cho mỗi đỉnh."""
    edges = prerequisite_edges(relations)
    dep_map: dict[str, list[str]] = {}
    for s, t in edges:
        dep_map.setdefault(s, []).append(t)

    memo: dict[str, set[str]] = {}

    def collect(node: str, visited: set[str]) -> set[str]:
        if node in memo:
            return memo[node]
        res: set[str] = set()
        for dep in dep_map.get(node, []):
            if dep not in visited:
                res.add(dep)
                visited.add(dep)
                res.update(collect(dep, visited))
        memo[node] = res
        return res

    result: dict[str, int] = {}
    for node in dep_map:
        result[node] = len(collect(node, set()))
    return result


def prerequisite_ancestors(
    target_id: str,
    relations: Sequence[ConceptRelation | dict[str, Any]],
) -> list[str]:
    """Lấy danh sách tất cả tổ tiên tiên quyết dẫn đến target_id, sắp xếp theo tô-pô."""
    analysis = analyze_graph(relations)
    visited: set[str] = set()

    def walk(curr: str) -> None:
        for p in analysis.prerequisite_map.get(curr, []):
            if p not in visited:
                visited.add(p)
                walk(p)

    walk(target_id)
    order_idx = {nid: idx for idx, nid in enumerate(analysis.order)}
    return sorted(visited, key=lambda nid: order_idx.get(nid, 999999))


def assert_acyclic(relations: Sequence[ConceptRelation | dict[str, Any]]) -> None:
    """Ném lỗi ValueError nếu đồ thị chứa chu trình tiên quyết."""
    analysis = analyze_graph(relations)
    if analysis.cycles:
        cycle_str = " -> ".join(analysis.cycles[0])
        raise ValueError(f"Đồ thị kiến thức chứa chu trình tiên quyết: {cycle_str}")


@dataclass
class KnowledgeGap:
    concept_id: str
    name: str
    course_id: str
    course_name: str
    current_level: MasteryLevel
    current_score: float
    dependents: int
    prerequisites: list[str]
    unlocks: list[str]
    urgency: Literal["high", "medium", "low"]
    estimated_minutes: int
    gap_type: Literal["critical_blocker", "stale", "untouched", "in_progress"]
    on_target_path: bool = False

    @property
    def node_id(self) -> str:
        return self.concept_id

    @property
    def concept_name(self) -> str:
        return self.name

    @property
    def blocked_count(self) -> int:
        return self.dependents

    @property
    def score(self) -> float:
        return self.current_score


@dataclass
class KnowledgeGapPath:
    target_id: str
    node_ids: list[str]
    blocked_node_ids: list[str]


@dataclass
class KnowledgeGapSummary:
    total_nodes: int
    strong_count: int
    learning_count: int
    weak_count: int
    not_started_count: int
    gaps: list[KnowledgeGap]
    recommended_order: list[str]
    path: KnowledgeGapPath | None = None


def level_from_score(score: float) -> MasteryLevel:
    if score >= 80:
        return "strong"
    if score >= 50:
        return "learning"
    if score > 0:
        return "weak"
    return "not-started"


def analyze_gaps(
    concepts: Sequence[dict[str, Any]],
    relations: Sequence[ConceptRelation | dict[str, Any]],
    mastery: Mapping[str, dict[str, Any] | str],
    target_concept_id: str | None = None,
) -> KnowledgeGapSummary:
    """Xếp hạng các lỗ hổng kiến thức cần vá."""
    concept_map = {c.get("id", ""): c for c in concepts}
    desc_counts = descendant_counts(relations)

    def get_level(cid: str) -> MasteryLevel:
        val = mastery.get(cid)
        lvl = (
            val.get("level", "not-started")
            if isinstance(val, dict)
            else (val if isinstance(val, str) else "not-started")
        )
        if lvl in ("not-started", "learning", "strong", "weak"):
            return lvl  # type: ignore[return-value]
        return "not-started"

    def get_score(cid: str) -> float:
        val = mastery.get(cid)
        if isinstance(val, dict):
            return float(val.get("score", 0.0))
        return 0.0

    if target_concept_id:
        ancestors = prerequisite_ancestors(target_concept_id, relations)
        path_node_ids = [target_concept_id, *list(reversed(ancestors))]
        blocked_nodes: list[str] = []
        gaps: list[KnowledgeGap] = []

        for cid in ancestors:
            lvl = get_level(cid)
            if lvl in ("weak", "not-started"):
                blocked_nodes.append(cid)
                c_data = concept_map.get(cid, {})
                gaps.append(
                    KnowledgeGap(
                        concept_id=cid,
                        name=c_data.get("name", cid),
                        course_id=c_data.get("course_id") or c_data.get("courseId", ""),
                        course_name=c_data.get("course_name") or c_data.get("courseName", ""),
                        current_level=lvl,
                        current_score=get_score(cid),
                        dependents=desc_counts.get(cid, 0),
                        prerequisites=[],
                        unlocks=[],
                        urgency="high",
                        estimated_minutes=int(
                            c_data.get("estimated_minutes") or c_data.get("estimatedMinutes") or 60
                        ),
                        gap_type="critical_blocker",
                        on_target_path=True,
                    )
                )

        return KnowledgeGapSummary(
            total_nodes=len(path_node_ids),
            strong_count=sum(1 for nid in path_node_ids if get_level(nid) == "strong"),
            learning_count=sum(1 for nid in path_node_ids if get_level(nid) == "learning"),
            weak_count=sum(1 for nid in path_node_ids if get_level(nid) == "weak"),
            not_started_count=sum(1 for nid in path_node_ids if get_level(nid) == "not-started"),
            gaps=gaps,
            recommended_order=[g.concept_id for g in gaps],
            path=KnowledgeGapPath(
                target_id=target_concept_id,
                node_ids=path_node_ids,
                blocked_node_ids=blocked_nodes,
            ),
        )

    # Toàn bộ đồ thị
    analysis = analyze_graph(relations)
    all_gaps: list[KnowledgeGap] = []

    for c in concepts:
        cid = c.get("id", "")
        lvl = get_level(cid)
        if lvl in ("weak", "not-started"):
            deps = desc_counts.get(cid, 0)
            score = get_score(cid)
            urgency: Literal["high", "medium", "low"] = (
                "high" if deps >= 3 else ("medium" if deps >= 1 else "low")
            )
            gap_type: Literal["critical_blocker", "stale", "untouched", "in_progress"] = (
                "critical_blocker" if deps >= 2 else ("in_progress" if score > 0 else "untouched")
            )
            all_gaps.append(
                KnowledgeGap(
                    concept_id=cid,
                    name=c.get("name", cid),
                    course_id=c.get("course_id") or c.get("courseId", ""),
                    course_name=c.get("course_name") or c.get("courseName", ""),
                    current_level=lvl,
                    current_score=score,
                    dependents=deps,
                    prerequisites=analysis.prerequisite_map.get(cid, []),
                    unlocks=analysis.dependent_map.get(cid, []),
                    urgency=urgency,
                    estimated_minutes=int(
                        c.get("estimated_minutes") or c.get("estimatedMinutes") or 60
                    ),
                    gap_type=gap_type,
                )
            )

    order_idx = {nid: idx for idx, nid in enumerate(analysis.order)}
    urgency_rank = {"high": 0, "medium": 1, "low": 2}
    all_gaps.sort(key=lambda g: (urgency_rank[g.urgency], order_idx.get(g.concept_id, 999999)))

    recommended_order = [g.concept_id for g in all_gaps]

    return KnowledgeGapSummary(
        total_nodes=len(concepts),
        strong_count=sum(1 for c in concepts if get_level(c.get("id", "")) == "strong"),
        learning_count=sum(1 for c in concepts if get_level(c.get("id", "")) == "learning"),
        weak_count=sum(1 for c in concepts if get_level(c.get("id", "")) == "weak"),
        not_started_count=sum(1 for c in concepts if get_level(c.get("id", "")) == "not-started"),
        gaps=all_gaps,
        recommended_order=recommended_order,
    )


@dataclass
class GapSummary:
    total_nodes: int
    strong_count: int
    learning_count: int
    weak_count: int
    not_started_count: int


def summarize_gaps(
    concepts: Sequence[dict[str, Any]],
    mastery: Mapping[str, dict[str, Any] | str],
    analysis: KnowledgeGapSummary,
) -> GapSummary:
    _ = (concepts, mastery)
    return GapSummary(
        total_nodes=analysis.total_nodes,
        strong_count=analysis.strong_count,
        learning_count=analysis.learning_count,
        weak_count=analysis.weak_count,
        not_started_count=analysis.not_started_count,
    )
