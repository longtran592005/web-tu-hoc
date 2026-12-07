"""Sinh lộ trình cá nhân hoá theo luật (mốc 4, mục 4) — hoàn toàn thuần, không AI.

Chuyển đổi từ src/lib/roadmap.ts.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from typing import Any, Literal

from app.services.knowledge_gaps import (
    ConceptRelation,
    analyze_graph,
    prerequisite_ancestors,
)

RoadmapGoal = Literal[
    "pass-course",
    "web-internship",
    "ai-data",
    "devops",
    "security",
    "mobile",
    "improve-gpa",
]

RoadmapItemType = Literal[
    "document", "video", "quiz", "flashcard", "code", "essay", "project", "revision"
]

ROADMAP_MAX_WEEKS = 12
ROADMAP_MAX_ITEMS_PER_MILESTONE = 6
ROADMAP_MAX_CONCEPTS = 18

MINUTES_BY_TYPE: dict[str, int] = {
    "document": 60,
    "video": 45,
    "quiz": 25,
    "flashcard": 30,
    "code": 50,
    "essay": 45,
    "project": 180,
    "revision": 40,
}


@dataclass
class RoadmapGoalDefinition:
    goal: RoadmapGoal
    label: str
    description: str
    course_ids: list[str]
    concept_ids: list[str]
    skills: list[str]
    suggested_weekly_minutes: int


ROADMAP_GOALS: list[RoadmapGoalDefinition] = [
    RoadmapGoalDefinition(
        goal="pass-course",
        label="Qua môn",
        description="Củng cố kiến thức trọng tâm các môn đang học để đạt điểm qua môn an toàn.",
        course_ids=["crs_c", "crs_dsa", "crs_db", "crs_os", "crs_net"],
        concept_ids=[
            "cpt_dsa_complexity",
            "cpt_db_sql_basic",
            "cpt_os_process",
            "cpt_net_osi",
            "cpt_c_pointer",
        ],
        skills=["Nền tảng CNTT", "Ôn thi"],
        suggested_weekly_minutes=420,
    ),
    RoadmapGoalDefinition(
        goal="web-internship",
        label="Thực tập Web",
        description="Chuẩn bị kỹ năng thực tập: JavaScript/TypeScript, React, REST API, xác thực và triển khai.",
        course_ids=["crs_web", "crs_db"],
        concept_ids=[
            "cpt_web_js",
            "cpt_web_react",
            "cpt_web_hooks",
            "cpt_web_rest_api",
            "cpt_web_auth",
            "cpt_web_deploy",
        ],
        skills=["JavaScript", "React", "REST API", "Bảo mật web"],
        suggested_weekly_minutes=600,
    ),
    RoadmapGoalDefinition(
        goal="ai-data",
        label="AI / Dữ liệu",
        description="Xây nền Python, numpy/pandas và học máy để làm đồ án AI hoặc thực tập phân tích dữ liệu.",
        course_ids=["crs_ai", "crs_py"],
        concept_ids=["cpt_py_numpy", "cpt_py_pandas", "cpt_ai_ml", "cpt_ai_eval", "cpt_ai_neural"],
        skills=["Python", "Học máy", "Phân tích dữ liệu"],
        suggested_weekly_minutes=600,
    ),
    RoadmapGoalDefinition(
        goal="devops",
        label="DevOps",
        description="Nắm hệ điều hành, mạng, triển khai và tự động hoá để vận hành hệ thống.",
        course_ids=["crs_os", "crs_net"],
        concept_ids=["cpt_os_filesystem", "cpt_net_security", "cpt_web_deploy", "cpt_py_scripting"],
        skills=["Linux", "Mạng", "CI/CD", "Tự động hoá"],
        suggested_weekly_minutes=480,
    ),
    RoadmapGoalDefinition(
        goal="security",
        label="Bảo mật",
        description="Đi từ nền mạng, hệ điều hành tới bảo mật ứng dụng web và phòng chống tấn công.",
        course_ids=["crs_net", "crs_os"],
        concept_ids=["cpt_net_security", "cpt_web_auth", "cpt_c_malloc", "cpt_os_sync"],
        skills=["An toàn mạng", "Bảo mật ứng dụng"],
        suggested_weekly_minutes=480,
    ),
    RoadmapGoalDefinition(
        goal="mobile",
        label="Lập trình di động",
        description="Vững OOP Java, cấu trúc dữ liệu và API để phát triển ứng dụng di động.",
        course_ids=["crs_java"],
        concept_ids=[
            "cpt_java_class",
            "cpt_java_collection",
            "cpt_java_thread",
            "cpt_web_rest_api",
        ],
        skills=["OOP", "Java", "API"],
        suggested_weekly_minutes=480,
    ),
    RoadmapGoalDefinition(
        goal="improve-gpa",
        label="Củng cố nền tảng",
        description="Vá các lỗ hổng kiến thức đang kéo điểm trung bình xuống.",
        course_ids=[],
        concept_ids=[],
        skills=["Nền tảng CNTT"],
        suggested_weekly_minutes=300,
    ),
]


def goal_definition_of(goal: str) -> RoadmapGoalDefinition:
    for g in ROADMAP_GOALS:
        if g.goal == goal:
            return g
    return ROADMAP_GOALS[0]


@dataclass
class RoadmapItem:
    id: str
    milestone_id: str
    order: int
    type: str
    title: str
    description: str
    course_id: str
    course_name: str
    resource_id: str | None
    estimated_minutes: int
    completed: bool
    required: bool
    difficulty: str
    skills: list[str]
    concept_id: str
    addresses_weakness: str | None = None
    reason: str | None = None


@dataclass
class RoadmapMilestone:
    id: str
    week: int
    title: str
    description: str
    target_date: str
    item_ids: list[str]
    total_minutes: int


@dataclass
class GeneratedRoadmap:
    milestones: list[RoadmapMilestone]
    items: list[RoadmapItem]
    course_ids: list[str]
    total_minutes: int
    skills: list[str]
    skipped_strong_count: int
    start_date: str
    target_date: str


def prerequisite_safe_order(
    concept_ids: list[str],
    relations: Sequence[ConceptRelation | dict[str, Any]],
) -> list[str]:
    analysis = analyze_graph(relations)
    order_index = {node: idx for idx, node in enumerate(analysis.order)}
    return sorted(concept_ids, key=lambda cid: order_index.get(cid, 999999))


def item_type_for(concept: dict[str, Any], weak: bool, index: int) -> str:
    # 0 -> document, 1 -> flashcard or quiz, 2 -> quiz
    docs = concept.get("document_ids") or concept.get("documentIds") or []
    decks = concept.get("deck_ids") or concept.get("deckIds") or []

    if index == 0:
        return "document" if docs else "quiz"
    if index == 1:
        if weak and decks:
            return "flashcard"
        return "quiz"
    return "quiz"


def item_type_minutes(type_: str, concept: dict[str, Any], weak: bool) -> int:
    base = MINUTES_BY_TYPE.get(type_, 45)
    est = int(concept.get("estimated_minutes") or concept.get("estimatedMinutes") or base)
    if type_ == "document":
        return round(est * (1.3 if weak else 1.0))
    if weak:
        return round(base * 1.2)
    return base


def build_items_for_concept(
    concept: dict[str, Any],
    weak: bool,
    path_id: str,
    course_name_of: Any,
    items: list[RoadmapItem],
) -> None:
    docs = concept.get("document_ids") or concept.get("documentIds") or []
    decks = concept.get("deck_ids") or concept.get("deckIds") or []
    parts = 2 if len(docs) > 0 else 1
    types: list[str] = []
    for i in range(min(parts, 3)):
        types.append(item_type_for(concept, weak, i))

    cid = concept.get("id", "")
    cname = concept.get("name", cid)
    course_id = concept.get("course_id") or concept.get("courseId", "")
    tags = concept.get("tags", [])
    short_name = concept.get("course_short_name") or concept.get("courseShortName") or "Môn"
    diff = concept.get("difficulty", "medium")

    for i, t in enumerate(types):
        minutes = item_type_minutes(t, concept, weak)
        order = len(items) + 1
        res_id: str | None = None
        if t == "document" and docs:
            res_id = docs[i] if i < len(docs) else docs[0]
        elif t == "flashcard" and decks:
            res_id = decks[0]

        title = (
            f"Học: {cname}"
            if t == "document"
            else f"Ôn thẻ: {cname}"
            if t == "flashcard"
            else f"Luyện trắc nghiệm: {cname}"
            if t == "quiz"
            else f"Ôn nhanh: {cname}"
        )

        items.append(
            RoadmapItem(
                id=f"{path_id}_i{order}",
                milestone_id=f"{path_id}_m1",
                order=order,
                type=t,
                title=title,
                description=concept.get("description", ""),
                course_id=course_id,
                course_name=course_name_of(course_id),
                resource_id=res_id,
                estimated_minutes=minutes,
                completed=False,
                required=(i == 0),
                difficulty=diff,
                skills=tags if tags else [short_name],
                concept_id=cid,
                addresses_weakness=cname if weak else None,
                reason="Bạn còn yếu ở khái niệm này (theo bài kiểm tra đầu vào hoặc trắc nghiệm gần đây)."
                if weak
                else "Khái niệm này là tiên quyết hoặc kiến thức trọng tâm của lộ trình.",
            )
        )


def distribute_across_weeks(
    items: list[RoadmapItem],
    weekly_minutes: int,
    weeks: int,
    path_id: str,
    start_date_str: str,
) -> tuple[list[RoadmapItem], list[RoadmapMilestone]]:
    safe_weekly = max(60, weekly_minutes)
    budget = safe_weekly * max(1, weeks)

    kept: list[RoadmapItem] = []
    spent = 0
    for item in items:
        if spent + item.estimated_minutes > budget:
            continue
        spent += item.estimated_minutes
        kept.append(item)

    week = 1
    minutes_in_week = 0
    grouped: dict[int, list[RoadmapItem]] = {}

    for index, item in enumerate(kept):
        if minutes_in_week > 0 and (minutes_in_week + item.estimated_minutes > safe_weekly):
            if week + 1 > weeks:
                continue
            week += 1
            minutes_in_week = 0

        minutes_in_week += item.estimated_minutes
        bucket = grouped.setdefault(week, [])
        item.milestone_id = f"{path_id}_m{week}"
        item.order = len(bucket) + 1
        item.id = f"{path_id}_i{index + 1}"
        bucket.append(item)

    milestones: list[RoadmapMilestone] = []
    all_final_items: list[RoadmapItem] = []

    try:
        base_dt = datetime.fromisoformat(start_date_str.replace("Z", "+00:00"))
    except Exception:
        base_dt = datetime.now(UTC)

    for w_idx in sorted(grouped.keys()):
        w_items = grouped[w_idx]
        all_final_items.extend(w_items)
        t_minutes = sum(it.estimated_minutes for it in w_items)
        target_dt = base_dt + timedelta(days=w_idx * 7)
        milestones.append(
            RoadmapMilestone(
                id=f"{path_id}_m{w_idx}",
                week=w_idx,
                title=f"Tuần {w_idx}: Trọng tâm",
                description=f"Hoàn thành {len(w_items)} mục học ({t_minutes} phút)",
                target_date=target_dt.strftime("%Y-%m-%d"),
                item_ids=[it.id for it in w_items],
                total_minutes=t_minutes,
            )
        )

    return all_final_items, milestones


def generate_roadmap(
    path_id: str,
    goal: str,
    weekly_minutes: int,
    concepts: list[dict[str, Any]],
    relations: Sequence[ConceptRelation | dict[str, Any]],
    mastery: dict[str, Any],
    placement_weak_concept_ids: list[str] | None = None,
    weeks: int | None = None,
    start_date: str | None = None,
    skip_mastered: bool = True,
) -> GeneratedRoadmap:
    """Sinh lộ trình học tập."""
    definition = goal_definition_of(goal)
    by_id = {c.get("id"): c for c in concepts}

    def course_name_of(cid: str) -> str:
        c = next(
            (it for it in concepts if it.get("course_id") == cid or it.get("courseId") == cid), None
        )
        if c:
            return c.get("course_short_name") or c.get("courseShortName") or "Môn học"
        return "Môn học"

    placement_weak = set(placement_weak_concept_ids or [])

    if goal == "improve-gpa":
        target_ids = []
        for c in concepts:
            cid = c.get("id", "")
            m_val = mastery.get(cid)
            lvl = m_val.get("level") if isinstance(m_val, dict) else m_val or "not-started"
            if lvl in ("weak", "not-started") or cid in placement_weak:
                target_ids.append(cid)
    else:
        from_courses: list[str] = []
        for c in concepts:
            cid = c.get("id", "")
            course_id = c.get("course_id") or c.get("courseId")
            if course_id in definition.course_ids:
                m_val = mastery.get(cid)
                lvl = m_val.get("level") if isinstance(m_val, dict) else m_val or "not-started"
                if lvl != "strong" or cid in placement_weak:
                    from_courses.append(cid)
        # Combine definition concepts with from_courses
        combined = list(definition.concept_ids)
        for fc in from_courses:
            if fc not in combined:
                combined.append(fc)
        target_ids = combined

    with_prereqs: set[str] = set(target_ids)
    for tid in target_ids:
        for anc in prerequisite_ancestors(tid, relations):
            with_prereqs.add(anc)

    ordered = prerequisite_safe_order(list(with_prereqs), relations)

    skipped_strong_count = 0
    if skip_mastered:
        strong_ids: set[str] = set()
        for cid in ordered:
            m_val = mastery.get(cid)
            lvl = m_val.get("level") if isinstance(m_val, dict) else m_val or "not-started"
            is_target = cid in definition.concept_ids
            if lvl == "strong" and not is_target and cid not in placement_weak:
                strong_ids.add(cid)
        skipped_strong_count = len(strong_ids)
        ordered = [cid for cid in ordered if cid not in strong_ids]

    weak_first: list[str] = []
    rest: list[str] = []
    for cid in ordered:
        m_val = mastery.get(cid)
        lvl = m_val.get("level") if isinstance(m_val, dict) else m_val or "not-started"
        if lvl in ("weak", "not-started") or cid in placement_weak:
            weak_first.append(cid)
        else:
            rest.append(cid)
    prioritized = weak_first + rest

    raw_items: list[RoadmapItem] = []
    for cid in prioritized[:ROADMAP_MAX_CONCEPTS]:
        concept_item: dict[str, Any] | None = by_id.get(cid)
        if not concept_item:
            continue
        m_val = mastery.get(cid)
        lvl = m_val.get("level") if isinstance(m_val, dict) else m_val or "not-started"
        is_weak = lvl in ("weak", "not-started") or cid in placement_weak
        build_items_for_concept(concept_item, is_weak, path_id, course_name_of, raw_items)

    safe_weeks = max(1, min(ROADMAP_MAX_WEEKS, weeks or ROADMAP_MAX_WEEKS))
    s_date = start_date or datetime.now(UTC).strftime("%Y-%m-%d")

    final_items, milestones = distribute_across_weeks(
        raw_items, weekly_minutes, safe_weeks, path_id, s_date
    )

    course_ids = sorted({it.course_id for it in final_items if it.course_id})
    total_minutes = sum(it.estimated_minutes for it in final_items)

    # compute start_date in ISO UTC, matching milestoneStartDate
    try:
        # e.g. 2026-03-16 -> 2026-03-15T17:00:00.000Z (UTC+7 midnight)
        dt = datetime.fromisoformat(s_date)
        dt_vn_start = dt.replace(
            hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone(timedelta(hours=7))
        )
        start_iso = dt_vn_start.astimezone(UTC).isoformat().replace("+00:00", ".000Z")
    except Exception:
        start_iso = datetime.now(UTC).isoformat()

    target_date = milestones[-1].target_date if milestones else s_date

    return GeneratedRoadmap(
        milestones=milestones,
        items=final_items,
        course_ids=course_ids,
        total_minutes=total_minutes,
        skills=definition.skills,
        skipped_strong_count=skipped_strong_count,
        start_date=start_iso,
        target_date=target_date,
    )


def find_prerequisite_violations(
    ordered_items: Sequence[Any],
    relations: Sequence[ConceptRelation | dict[str, Any]],
) -> list[dict[str, str]]:
    """Phát hiện các vi phạm thứ tự tiên quyết trong danh sách mục lộ trình."""
    analysis = analyze_graph(relations)
    position_of: dict[str, int] = {}
    item_of: dict[str, str] = {}

    for idx, item in enumerate(ordered_items):
        cid = (
            getattr(item, "concept_id", None)
            if not isinstance(item, dict)
            else (item.get("concept_id") or item.get("conceptId"))
        )
        item_id = getattr(item, "id", "") if not isinstance(item, dict) else (item.get("id") or "")
        if cid:
            position_of[cid] = idx
            item_of[cid] = item_id

    violations: list[dict[str, str]] = []
    for concept_id, dep_pos in position_of.items():
        prereqs = analysis.prerequisite_map.get(concept_id, [])
        for prereq_id in prereqs:
            pre_pos = position_of.get(prereq_id)
            if pre_pos is not None and pre_pos > dep_pos:
                violations.append(
                    {
                        "prerequisiteId": prereq_id,
                        "dependentId": concept_id,
                        "prerequisiteItemId": item_of.get(prereq_id, prereq_id),
                        "dependentItemId": item_of.get(concept_id, concept_id),
                    }
                )
    return violations


def milestone_start_date(start_date: str, week_index: int) -> str:
    """Ngày bắt đầu của một mốc (yyyy-mm-dd)."""
    try:
        dt = datetime.fromisoformat(start_date)
    except Exception:
        dt = datetime.now(UTC)
    target = dt + timedelta(days=(week_index - 1) * 7)
    return target.strftime("%Y-%m-%d")
