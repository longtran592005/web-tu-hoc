"""Kiểm thử thuần cho placement (ca vàng từ frontend)."""

from typing import Any

from app.services.placement import (
    PlacementConfig,
    compute_placement_outcome,
    is_placement_finished,
    placement_level,
    select_next_question,
    step_difficulty,
    target_difficulty_for,
    uncovered_topics,
)


def make_question(qid: str, topic: str, difficulty: str, index: int = 1) -> dict[str, Any]:
    return {
        "id": qid,
        "quiz_id": "bank_1",
        "index": index,
        "type": "single",
        "content": f"Câu {qid}",
        "correct_answer": "o_right",
        "options": [
            {"id": "o_right", "label": "Đúng"},
            {"id": "o_wrong", "label": "Sai"},
        ],
        "difficulty": difficulty,
        "topic": topic,
        "concept_id": f"cpt_{topic}",
    }


def correct(q: dict[str, Any]) -> dict[str, Any]:
    return {"question_id": q["id"], "selected_option": "o_right"}


def wrong(q: dict[str, Any]) -> dict[str, Any]:
    return {"question_id": q["id"], "selected_option": "o_wrong"}


def test_step_difficulty() -> None:
    assert step_difficulty("medium", True) == "hard"
    assert step_difficulty("medium", False) == "easy"
    assert step_difficulty("hard", True) == "hard"
    assert step_difficulty("easy", False) == "easy"


def test_target_difficulty_for() -> None:
    pool = [
        make_question("q1", "A", "easy", 1),
        make_question("q2", "A", "medium", 2),
        make_question("q3", "A", "hard", 3),
    ]
    answers = [correct(pool[0]), correct(pool[1])]
    assert target_difficulty_for(pool, answers) == "hard"

    assert target_difficulty_for(pool, [wrong(pool[0])]) == "easy"


def test_select_next_question_and_uncovered_topics() -> None:
    pool = [
        make_question("q1", "Độ phức tạp", "easy", 1),
        make_question("q2", "Độ phức tạp", "medium", 2),
        make_question("q3", "Độ phức tạp", "hard", 3),
        make_question("q4", "Cây", "medium", 4),
    ]
    # First question is medium
    q = select_next_question(pool, [])
    assert q is not None
    assert q["difficulty"] == "medium"
    assert q["id"] == "q2"

    # After correct on q2, remaining topics include 'Cây'
    uncov = uncovered_topics(pool, [correct(pool[1])])
    assert "Cây" in uncov
    assert "Độ phức tạp" not in uncov

    # Next question prefers uncovered topic 'Cây'
    next_q = select_next_question(pool, [correct(pool[1])])
    assert next_q is not None
    assert next_q["id"] == "q4"


def test_is_placement_finished() -> None:
    pool = [
        make_question("q1", "A", "medium", 1),
        make_question("q2", "B", "medium", 2),
        make_question("q3", "C", "medium", 3),
        make_question("q4", "D", "medium", 4),
        make_question("q5", "E", "hard", 5),
    ]
    cfg = PlacementConfig(min_questions=3, max_questions=5, topic_coverage_target=3)
    assert is_placement_finished(pool, [correct(pool[0])], cfg) is False

    # 3 answers covering 3 topics (A, B, C) -> finished
    answers_3 = [correct(pool[0]), correct(pool[1]), correct(pool[2])]
    assert is_placement_finished(pool, answers_3, cfg) is True


def test_placement_level() -> None:
    assert placement_level(20) == "basic"
    assert placement_level(46) == "intermediate"
    assert placement_level(70) == "good"
    assert placement_level(90) == "advanced"


def test_compute_placement_outcome() -> None:
    pool = [
        make_question("q1", "Độ phức tạp", "medium", 1),
        make_question("q2", "Độ phức tạp", "medium", 2),
        make_question("q3", "Cây", "medium", 3),
        make_question("q4", "Cây", "medium", 4),
        make_question("q5", "Đồ thị", "hard", 5),
    ]
    answers = [
        correct(pool[0]),
        correct(pool[1]),
        wrong(pool[2]),
        wrong(pool[3]),
        correct(pool[4]),
    ]
    outcome = compute_placement_outcome(
        pool,
        answers,
        options={"minutesByConcept": {"cpt_Cây": 90}},
    )
    assert outcome.max_score == 5
    assert outcome.score == 3
    assert outcome.percentage == 60.0
    assert outcome.level == "intermediate"
    assert outcome.weak_topics == ["Cây"]
    assert outcome.strong_topics == ["Độ phức tạp", "Đồ thị"]
    assert len(outcome.weaknesses) == 1
    assert outcome.weaknesses[0].concept_ids == ["cpt_Cây"]
    assert outcome.estimated_total_minutes == 90
    assert outcome.recommended_weekly_minutes == 120
