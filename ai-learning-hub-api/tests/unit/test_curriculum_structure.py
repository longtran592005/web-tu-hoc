"""Unit tests cho các quy tắc cấu trúc tuần của CURRICULUM-3 (app.services.curriculum_structure)."""


from app.services.curriculum_structure import (
    apply_acceleration_to_module_weeks,
    compute_week_durations,
    is_week_completed,
    validate_week_structure,
)


def test_compute_week_durations():
    items = [
        {"itemType": "lecture", "durationMinutes": 30},
        {"itemType": "video", "durationMinutes": 25},
        {"itemType": "flashcard_deck", "durationMinutes": 15},
        {"itemType": "quiz", "durationMinutes": 15},
    ]
    res = compute_week_durations(items)
    assert res["learningMinutes"] == 55
    assert res["practiceMinutes"] == 30
    assert res["totalMinutes"] == 85
    assert res["learningPercent"] >= 60.0


def test_valid_week_structure_passes():
    items = [
        {"itemType": "lecture", "title": "Bài giảng 1", "durationMinutes": 35},
        {"itemType": "lecture", "title": "Bài giảng 2", "durationMinutes": 35},
        {"itemType": "video", "title": "Video thực hành", "durationMinutes": 30},
        {"itemType": "flashcard_deck", "title": "Flashcards", "durationMinutes": 15},
        {"itemType": "quiz", "title": "Trắc nghiệm tuần", "durationMinutes": 15},
        {"itemType": "code", "title": "Thực hành code", "durationMinutes": 25},
    ]
    valid, _msg, durations = validate_week_structure("Tuần 1 — HTML: cấu trúc trang và thẻ ngữ nghĩa", items)
    assert valid is True
    assert durations["learningPercent"] >= 60.0


def test_all_quiz_week_rejected():
    items = [
        {"itemType": "quiz", "title": "Quiz 1", "durationMinutes": 15},
        {"itemType": "quiz", "title": "Quiz 2", "durationMinutes": 15},
    ]
    valid, msg, _ = validate_week_structure("Tuần 1", items)
    assert valid is False
    assert "Không tuần nào được chỉ toàn trắc nghiệm" in msg


def test_learning_after_practice_rejected():
    items = [
        {"itemType": "quiz", "title": "Quiz trước", "durationMinutes": 15},
        {"itemType": "lecture", "title": "Bài giảng sau", "durationMinutes": 30},
    ]
    valid, msg, _ = validate_week_structure("Tuần 1", items)
    assert valid is False
    assert "HỌC trước, ÔN sau" in msg


def test_forbidden_title_rejected():
    items = [
        {"itemType": "lecture", "durationMinutes": 40},
        {"itemType": "quiz", "durationMinutes": 15},
    ]
    valid, msg, _ = validate_week_structure("Tuần 1: Bạn còn yếu ở khái niệm này", items)
    assert valid is False
    assert "Bạn còn yếu" in msg


def test_weakness_remedy_items_limit_and_position():
    # Thử thêm 3 mục weakness -> fail (> 2 mục)
    items_excess = [
        {"itemType": "lecture", "durationMinutes": 50},
        {"itemType": "quiz", "durationMinutes": 15},
        {"itemType": "weakness_remedy", "durationMinutes": 10},
        {"itemType": "weakness_remedy", "durationMinutes": 10},
        {"itemType": "weakness_remedy", "durationMinutes": 10},
    ]
    valid, msg, _ = validate_week_structure("Tuần 1", items_excess)
    assert valid is False
    assert "vượt quá giới hạn tối đa 2 mục" in msg

    # Thử đặt weakness_remedy ở đầu tuần -> fail
    items_misplaced = [
        {"itemType": "weakness_remedy", "durationMinutes": 10},
        {"itemType": "lecture", "durationMinutes": 50},
        {"itemType": "quiz", "durationMinutes": 15},
    ]
    valid, msg, _ = validate_week_structure("Tuần 1", items_misplaced)
    assert valid is False


def test_is_week_completed():
    items = [
        {"itemType": "lecture", "status": "completed"},
        {"itemType": "video", "status": "completed"},
        {"itemType": "quiz", "status": "completed", "score": 75},
    ]
    assert is_week_completed(items) is True

    # Nếu quiz < 60% -> chưa hoàn thành
    items_low_quiz = [
        {"itemType": "lecture", "status": "completed"},
        {"itemType": "video", "status": "completed"},
        {"itemType": "quiz", "status": "completed", "score": 50},
    ]
    assert is_week_completed(items_low_quiz) is False

    # Nếu lecture chưa xong -> chưa hoàn thành
    items_uncompleted_lecture = [
        {"itemType": "lecture", "status": "in_progress"},
        {"itemType": "video", "status": "completed"},
        {"itemType": "quiz", "status": "completed", "score": 80},
    ]
    assert is_week_completed(items_uncompleted_lecture) is False


def test_apply_acceleration():
    weeks = [
        {"weekNo": 1, "title": "Tuần 1", "conceptIds": ["cpt_a", "cpt_b"]},
        {"weekNo": 2, "title": "Tuần 2", "conceptIds": ["cpt_c"]},
    ]
    # Skip
    skip_res = apply_acceleration_to_module_weeks("FND-01", weeks, "skip", {"cpt_b"})
    assert len(skip_res) == 1
    assert skip_res[0]["isConfirmationWeek"] is True

    # Accelerate
    acc_res = apply_acceleration_to_module_weeks("FND-01", weeks, "accelerate", {"cpt_b"})
    assert len(acc_res) == 1
    assert acc_res[0]["weekNo"] == 1
