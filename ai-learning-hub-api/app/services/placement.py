"""Bài kiểm tra đầu vào thích ứng (mốc 4, mục 3) — logic thuần, không gọi AI.

Chuyển đổi từ src/lib/placement.ts.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

DifficultyLevel = Literal["easy", "medium", "hard"]
PlacementLevel = Literal["basic", "intermediate", "good", "advanced"]

DEFAULT_MAX_QUESTIONS = 10
DEFAULT_MIN_QUESTIONS = 6
DEFAULT_TOPIC_COVERAGE_TARGET = 4
DEFAULT_START_DIFFICULTY: DifficultyLevel = "medium"
DIFFICULTY_LADDER: list[DifficultyLevel] = ["easy", "medium", "hard"]


@dataclass
class PlacementConfig:
    max_questions: int = DEFAULT_MAX_QUESTIONS
    min_questions: int = DEFAULT_MIN_QUESTIONS
    topic_coverage_target: int = DEFAULT_TOPIC_COVERAGE_TARGET
    start_difficulty: DifficultyLevel = DEFAULT_START_DIFFICULTY
    ladder: list[DifficultyLevel] = field(default_factory=lambda: list(DIFFICULTY_LADDER))


def step_difficulty(
    current: DifficultyLevel,
    was_correct: bool,
    ladder: list[DifficultyLevel] | None = None,
) -> DifficultyLevel:
    """Bước tiếp theo trên thang độ khó."""
    if ladder is None:
        ladder = DIFFICULTY_LADDER
    try:
        index = ladder.index(current)
    except ValueError:
        index = 0
    next_idx = index + 1 if was_correct else index - 1
    clamped = max(0, min(len(ladder) - 1, next_idx))
    return ladder[clamped]


def is_answer_correct(
    question: dict[str, Any],
    answer: dict[str, Any],
) -> bool:
    """Kiểm tra câu trả lời có đúng không."""
    if "is_correct" in answer:
        return bool(answer["is_correct"])
    if "isCorrect" in answer:
        return bool(answer["isCorrect"])

    q_type = question.get("type", "single")
    sel = answer.get("selected_option") or answer.get("selectedOption") or answer.get("value")

    if q_type == "single":
        correct_val = question.get("correct_answer") or question.get("correctAnswer")
        return bool(sel is not None and sel == correct_val)
    if q_type == "multiple":
        corr_list = question.get("correct_answers") or question.get("correctAnswers") or []
        sel_list = sel if isinstance(sel, list) else [sel] if sel else []
        return set(sel_list) == set(corr_list)
    return False


def target_difficulty_for(
    pool: list[dict[str, Any]],
    answers: list[dict[str, Any]],
    config: PlacementConfig | None = None,
) -> DifficultyLevel:
    """Độ khó mục tiêu sau một chuỗi câu đã trả lời."""
    if config is None:
        config = PlacementConfig()
    difficulty = config.start_difficulty
    pool_map = {q.get("id"): q for q in pool}

    for answer in answers:
        qid = answer.get("question_id") or answer.get("questionId")
        q = pool_map.get(qid)
        if not q:
            continue
        corr = is_answer_correct(q, answer)
        difficulty = step_difficulty(difficulty, corr, config.ladder)
    return difficulty


def uncovered_topics(
    pool: list[dict[str, Any]],
    answers: list[dict[str, Any]],
) -> list[str]:
    """Chủ đề trong bể chưa từng được hỏi."""
    asked_ids = {a.get("question_id") or a.get("questionId") for a in answers}
    visited: set[str] = set()
    for q in pool:
        if q.get("id") in asked_ids:
            t = q.get("topic")
            if t:
                visited.add(t)

    remaining: set[str] = set()
    for q in pool:
        t = q.get("topic")
        if t and t not in visited:
            remaining.add(t)

    return sorted(remaining)


def is_placement_finished(
    pool: list[dict[str, Any]],
    answers: list[dict[str, Any]],
    config: PlacementConfig | None = None,
) -> bool:
    """Đã kết thúc bài chưa?"""
    if config is None:
        config = PlacementConfig()

    if len(answers) >= config.max_questions:
        return True

    asked_ids = {a.get("question_id") or a.get("questionId") for a in answers}
    remaining = [q for q in pool if q.get("id") not in asked_ids]
    if not remaining:
        return True

    if len(answers) < config.min_questions:
        return False

    all_topics = {q.get("topic") for q in pool if q.get("topic")}
    pool_map = {q.get("id"): q for q in pool}
    asked_topics = {
        pool_map[a.get("question_id") or a.get("questionId")].get("topic")
        for a in answers
        if (a.get("question_id") or a.get("questionId")) in pool_map
        and pool_map[a.get("question_id") or a.get("questionId")].get("topic")
    }

    covered_all = all_topics.issubset(asked_topics)
    target = min(config.topic_coverage_target, len(all_topics))
    return covered_all or len(asked_topics) >= target


def select_next_question(  # noqa: PLR0911
    pool: list[dict[str, Any]],
    answers: list[dict[str, Any]],
    config: PlacementConfig | None = None,
) -> dict[str, Any] | None:
    """Chọn câu hỏi kế tiếp theo độ khó và độ phủ chủ đề."""
    if config is None:
        config = PlacementConfig()

    if is_placement_finished(pool, answers, config):
        return None

    asked_ids = {a.get("question_id") or a.get("questionId") for a in answers}
    candidates = [q for q in pool if q.get("id") not in asked_ids]
    if not candidates:
        return None

    uncov = set(uncovered_topics(pool, answers))
    target_diff = target_difficulty_for(pool, answers, config)

    # Ưu tiên 1: chủ đề chưa hỏi VÀ đúng độ khó
    p1 = [q for q in candidates if q.get("topic") in uncov and q.get("difficulty") == target_diff]
    if p1:
        return p1[0]

    # Ưu tiên 2: chủ đề chưa hỏi (bất kỳ độ khó)
    p2 = [q for q in candidates if q.get("topic") in uncov]
    if p2:
        return p2[0]

    # Ưu tiên 3: đúng độ khó
    p3 = [q for q in candidates if q.get("difficulty") == target_diff]
    if p3:
        return p3[0]

    # Ưu tiên 4: mức trung bình
    p4 = [q for q in candidates if q.get("difficulty") == "medium"]
    if p4:
        return p4[0]

    # Còn lại
    return candidates[0]


def placement_level(percentage: float) -> PlacementLevel:
    """Xếp mức trình độ theo % điểm."""
    if percentage >= 80:
        return "advanced"
    if percentage >= 65:
        return "good"
    if percentage >= 45:
        return "intermediate"
    return "basic"


@dataclass
class TopicScore:
    topic: str
    correct: int
    total: int
    percentage: float


@dataclass
class WeaknessDetail:
    topic: str
    concept_ids: list[str]
    accuracy: float
    total: int
    recommended_document_ids: list[str] = field(default_factory=list)


@dataclass
class PlacementOutcome:
    max_score: int
    score: int
    percentage: float
    level: PlacementLevel
    topic_scores: list[TopicScore]
    weak_topics: list[str]
    strong_topics: list[str]
    weaknesses: list[WeaknessDetail]
    estimated_total_minutes: int
    recommended_weekly_minutes: int


def compute_placement_outcome(
    pool: list[dict[str, Any]],
    answers: list[dict[str, Any]],
    options: dict[str, Any] | None = None,
) -> PlacementOutcome:
    """Tính điểm trên các câu đã hỏi và liệt kê điểm yếu."""
    if options is None:
        options = {}
    minutes_by_concept: dict[str, int] = (
        options.get("minutesByConcept") or options.get("minutes_by_concept") or {}
    )

    pool_map = {q.get("id"): q for q in pool}
    asked_pairs: list[tuple[dict[str, Any], dict[str, Any]]] = []
    for a in answers:
        qid = a.get("question_id") or a.get("questionId")
        if qid in pool_map:
            asked_pairs.append((pool_map[qid], a))

    if not asked_pairs:
        return PlacementOutcome(
            max_score=0,
            score=0,
            percentage=0.0,
            level="basic",
            topic_scores=[],
            weak_topics=[],
            strong_topics=[],
            weaknesses=[],
            estimated_total_minutes=0,
            recommended_weekly_minutes=120,
        )

    # Group by topic in order of appearance
    topics_map: dict[str, dict[str, Any]] = {}
    total_correct = 0

    for q, a in asked_pairs:
        t = q.get("topic", "Chủ đề chung")
        if t not in topics_map:
            topics_map[t] = {
                "correct": 0,
                "total": 0,
                "concept_ids": set(),
                "doc_ids": set(),
            }
        corr = is_answer_correct(q, a)
        if corr:
            topics_map[t]["correct"] += 1
            total_correct += 1
        topics_map[t]["total"] += 1

        cids = q.get("concept_ids") or q.get("conceptIds") or []
        for cid in cids:
            topics_map[t]["concept_ids"].add(cid)
        if not cids and q.get("concept_id"):
            topics_map[t]["concept_ids"].add(q["concept_id"])
        elif not cids and q.get("conceptId"):
            topics_map[t]["concept_ids"].add(q["conceptId"])
        elif not cids:
            topics_map[t]["concept_ids"].add(f"cpt_{t}")

        dids = q.get("document_ids") or q.get("documentIds") or []
        for did in dids:
            topics_map[t]["doc_ids"].add(did)

    total_asked = len(asked_pairs)
    overall_percentage = round((total_correct / total_asked) * 100, 1)
    level = placement_level(overall_percentage)

    topic_scores: list[TopicScore] = []
    weak_topics: list[str] = []
    strong_topics: list[str] = []
    weaknesses: list[WeaknessDetail] = []

    for t, data in topics_map.items():
        c_cnt = data["correct"]
        t_cnt = data["total"]
        pct = round((c_cnt / t_cnt) * 100, 1)
        topic_scores.append(TopicScore(topic=t, correct=c_cnt, total=t_cnt, percentage=pct))

        if pct >= 80.0:
            strong_topics.append(t)
        if pct < 70.0:
            weak_topics.append(t)
            weaknesses.append(
                WeaknessDetail(
                    topic=t,
                    concept_ids=sorted(data["concept_ids"]),
                    accuracy=round(c_cnt / t_cnt, 2),
                    total=t_cnt,
                    recommended_document_ids=sorted(data["doc_ids"])[:3],
                )
            )

    # Sort weaknesses: lowest accuracy first
    weaknesses.sort(key=lambda w: (w.accuracy, -w.total))

    # Estimated minutes to fix weaknesses
    weak_concept_ids: set[str] = set()
    for w in weaknesses:
        weak_concept_ids.update(w.concept_ids)

    est_minutes = sum(minutes_by_concept.get(cid, 60) for cid in weak_concept_ids)

    return PlacementOutcome(
        max_score=total_asked,
        score=total_correct,
        percentage=overall_percentage,
        level=level,
        topic_scores=topic_scores,
        weak_topics=weak_topics,
        strong_topics=strong_topics,
        weaknesses=weaknesses,
        estimated_total_minutes=est_minutes,
        recommended_weekly_minutes=120 if est_minutes <= 180 else 180,
    )


def decide_track_placement(
    ordered_modules: list[dict[str, str]],
    prereq_edges: list[tuple[str, str]],
    module_scores: dict[str, dict[str, float]],
    skip_threshold: float = 75.0,
    shorten_threshold: float = 50.0,
) -> dict[str, Any]:
    """Quyết định lộ trình theo từng học phần dựa trên điểm + đồ thị tiên quyết.

    - ordered_modules: [{"code": "FND-01", "title": "..."}, ...] theo thứ tự lộ trình.
    - prereq_edges: [(from_code, to_code), ...] trong đó from_code là tiên quyết của to_code.
    - module_scores: {code: {"correct": n, "total": m, "percentage": pct}}.
    Quy tắc:
    1. Học phần có total == 0 (không có câu hỏi) KHÔNG bao giờ tự động bỏ qua.
    2. Học phần đạt >= skip_threshold VÀ mọi tiên quyết đều đã skip mới được "skip".
    3. Học phần đạt >= shorten_threshold (hoặc >= skip_threshold nhưng thiếu tiên quyết) -> "shorten" (ôn nhanh).
    4. Còn lại -> "learn".
    5. firstModuleCode là học phần đầu tiên có action != "skip".
    """
    prereqs_of: dict[str, list[str]] = {}
    for src, dst in prereq_edges:
        prereqs_of.setdefault(dst, []).append(src)

    decisions: list[dict[str, Any]] = []
    status_by_code: dict[str, str] = {}

    for mod in ordered_modules:
        code = mod["code"]
        title = mod.get("title", code)
        sc = module_scores.get(code, {})
        total = int(sc.get("total", 0) or 0)
        correct = int(sc.get("correct", 0) or 0)
        pct = float(sc.get("percentage", 0.0) or 0.0)

        missing_prereqs = [p for p in prereqs_of.get(code, []) if status_by_code.get(p) != "skip"]

        if total == 0:
            action = "learn"
            reason = "Chưa có câu hỏi đánh giá cho học phần này (không tự động bỏ qua)."
        elif pct >= skip_threshold and not missing_prereqs:
            action = "skip"
            reason = f"Đạt {round(pct, 1)}% (>= {round(skip_threshold)}%) và đã đạt mọi môn tiên quyết."
        elif pct >= skip_threshold and missing_prereqs:
            action = "shorten"
            reason = f"Đạt {round(pct, 1)}% nhưng chưa vượt qua tiên quyết ({', '.join(missing_prereqs)}); xếp ôn nhanh."
        elif pct >= shorten_threshold:
            action = "shorten"
            reason = f"Đạt {round(pct, 1)}% (mức trung bình-khá); nên ôn nhanh để củng cố."
        else:
            action = "learn"
            reason = f"Đạt {round(pct, 1)}% (< {round(shorten_threshold)}%); cần học đầy đủ."

        status_by_code[code] = action
        decisions.append(
            {
                "moduleCode": code,
                "moduleTitle": title,
                "correct": correct,
                "total": total,
                "percentage": round(pct, 1),
                "action": action,
                "reason": reason,
            }
        )

    first_module = next((d["moduleCode"] for d in decisions if d["action"] != "skip"), None)
    if first_module is None and decisions:
        first_module = decisions[-1]["moduleCode"]

    return {
        "firstModuleCode": first_module,
        "skipModules": [d["moduleCode"] for d in decisions if d["action"] == "skip"],
        "shortenModules": [d["moduleCode"] for d in decisions if d["action"] == "shorten"],
        "learnModules": [d["moduleCode"] for d in decisions if d["action"] == "learn"],
        "moduleDecisions": decisions,
        "skipThreshold": skip_threshold,
    }
