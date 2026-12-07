"""Kiểm thử đơn vị thuần Python cho hệ thống phân tích lớp học (Class Analytics).

Dùng lại nguyên vẹn vector kiểm thử vàng từ frontend (src/lib/__tests__/class-analytics.test.ts).
"""

from app.services.class_analytics import (
    analyze_class_dashboard,
    build_score_histogram,
    cluster_ai_questions,
    rank_top_missed_concepts,
)


def make_student(**kwargs: object) -> dict[str, object]:
    metrics: dict[str, object] = {
        "active_days_14": 8,
        "total_events": 45,
        "days_since_last_active": 2,
        "minutes_7d": 140,
        "minutes_7d_before": 120,
        "quiz_avg_5": 75.0,
        "quiz_avg_5_before": 70.0,
        "quiz_attempts_14": 4,
        "code_submissions_14": 3,
        "overdue_count": 0,
    }
    base: dict[str, object] = {
        "user_id": "usr_test_1",
        "full_name": "Nguyễn Văn A",
        "student_code": "2300001",
        "class_name": "DH12-CNTT",
        "metrics": metrics,
        "course_progress": [
            {
                "course_id": "crs_dsa",
                "course_name": "Cấu trúc dữ liệu & Giải thuật",
                "completed_percent": 60.0,
            },
            {"course_id": "crs_db", "course_name": "Cơ sở dữ liệu", "completed_percent": 80.0},
        ],
    }
    base.update(kwargs)
    return base


def test_empty_class_safe_defaults() -> None:
    summary = analyze_class_dashboard(students=[], ai_logs=[], concept_mistakes=[])
    assert summary["total_students"] == 0
    assert summary["active_students_7d"] == 0
    assert summary["active_students_14d"] == 0
    assert summary["active_students_30d"] == 0
    assert summary["average_minutes_7d"] == 0.0
    assert summary["average_minutes_30d"] == 0.0
    assert summary["average_quiz_score"] is None
    assert summary["at_risk_count"] == 0
    assert summary["risk_by_level"] == {"none": 0, "low": 0, "medium": 0, "high": 0}
    assert summary["course_progress"] == []
    assert summary["top_missed_concepts"] == []
    assert summary["ai_question_clusters"] == []
    assert summary["students"] == []
    assert all(b["count"] == 0 and b["percent"] == 0.0 for b in summary["score_histogram"])


def test_active_students_window_counts() -> None:
    s1 = make_student(
        user_id="st1",
        metrics={
            "active_days_14": 6,
            "total_events": 30,
            "days_since_last_active": 2,
            "minutes_7d": 100,
            "minutes_7d_before": 80,
            "quiz_avg_5": 80.0,
            "quiz_avg_5_before": 70.0,
            "quiz_attempts_14": 3,
            "code_submissions_14": 2,
            "overdue_count": 0,
        },
    )
    s2 = make_student(
        user_id="st2",
        metrics={
            "active_days_14": 2,
            "total_events": 25,
            "days_since_last_active": 10,
            "minutes_7d": 0,
            "minutes_7d_before": 120,
            "quiz_avg_5": 65.0,
            "quiz_avg_5_before": 70.0,
            "quiz_attempts_14": 1,
            "code_submissions_14": 0,
            "overdue_count": 0,
        },
    )
    s3 = make_student(
        user_id="st3",
        metrics={
            "active_days_14": 0,
            "total_events": 15,
            "days_since_last_active": 22,
            "minutes_7d": 0,
            "minutes_7d_before": 0,
            "quiz_avg_5": 50.0,
            "quiz_avg_5_before": 60.0,
            "quiz_attempts_14": 0,
            "code_submissions_14": 0,
            "overdue_count": 1,
        },
    )
    s4 = make_student(
        user_id="st4",
        metrics={
            "active_days_14": 0,
            "total_events": 0,
            "days_since_last_active": None,
            "minutes_7d": 0,
            "minutes_7d_before": 0,
            "quiz_avg_5": None,
            "quiz_avg_5_before": None,
            "quiz_attempts_14": 0,
            "code_submissions_14": 0,
            "overdue_count": 0,
        },
    )

    summary = analyze_class_dashboard(students=[s1, s2, s3, s4])
    assert summary["total_students"] == 4
    assert summary["active_students_7d"] == 1
    assert summary["active_students_14d"] == 2
    assert summary["active_students_30d"] == 3
    assert summary["average_minutes_7d"] == 25.0
    assert summary["average_minutes_30d"] == 75.0
    assert summary["average_quiz_score"] == 65.0


def test_score_histogram_4_bins() -> None:
    scores = [30.0, 45.0, 55.0, 60.0, 68.0, 72.0, 80.0, 90.0, 95.0, 100.0]
    histogram = build_score_histogram(scores)
    assert len(histogram) == 4

    bin_lt_50 = next(b for b in histogram if b.range == "< 50")
    assert bin_lt_50.count == 2
    assert bin_lt_50.percent == 20.0

    bin_50_69 = next(b for b in histogram if b.range == "50 - 69")
    assert bin_50_69.count == 3
    assert bin_50_69.percent == 30.0


def test_rank_top_missed_concepts_with_sample_threshold() -> None:
    mistakes = [
        {"concept_id": "c1", "concept_name": "Cây đỏ đen", "is_correct": False},
        {"concept_id": "c1", "concept_name": "Cây đỏ đen", "is_correct": False},
        {"concept_id": "c1", "concept_name": "Cây đỏ đen", "is_correct": False},
        {"concept_id": "c1", "concept_name": "Cây đỏ đen", "is_correct": True},
        {"concept_id": "c2", "concept_name": "Khóa ngoại SQL", "is_correct": False},
        {"concept_id": "c2", "concept_name": "Khóa ngoại SQL", "is_correct": False},
        {"concept_id": "c2", "concept_name": "Khóa ngoại SQL", "is_correct": True},
        {"concept_id": "c2", "concept_name": "Khóa ngoại SQL", "is_correct": True},
        {"concept_id": "c2", "concept_name": "Khóa ngoại SQL", "is_correct": True},
        {"concept_id": "c3", "concept_name": "Deadlock Banker", "is_correct": False},
        {"concept_id": "c3", "concept_name": "Deadlock Banker", "is_correct": False},
    ]

    ranked = rank_top_missed_concepts(mistakes, min_sample=3)
    assert len(ranked) == 2
    assert ranked[0].concept_id == "c1"
    assert ranked[0].wrong_rate == 75.0
    assert ranked[0].wrong_count == 3
    assert ranked[0].total_attempts == 4

    assert ranked[1].concept_id == "c2"
    assert ranked[1].wrong_rate == 40.0


def test_cluster_ai_questions_anonymized_no_text_leak() -> None:
    logs = [
        {"question": "Giải thích cú pháp con trỏ trong C++"},
        {"question": "Cách khai báo biến và hàm trong Python"},
        {"question": "Cú pháp câu lệnh SELECT JOIN trong SQL"},
        {"question": "Khóa chính và quan hệ bảng CSDL"},
        {"question": "Thuật toán sắp xếp QuickSort và độ phức tạp cây"},
        {"question": "Điều kiện xảy ra Deadlock trong Hệ điều hành"},
        {"question": "Thời gian thi giữa kỳ là ngày nào?"},
    ]

    clusters = cluster_ai_questions(logs)
    assert len(clusters) >= 3

    # TUYỆT ĐỐI KHÔNG chứa trường câu hỏi nào, chỉ có cluster và count
    for cl in clusters:
        assert hasattr(cl, "cluster")
        assert hasattr(cl, "count")
        assert not hasattr(cl, "sample_questions")
        assert not hasattr(cl, "sampleQuestions")

    csdl = next((c for c in clusters if c.cluster == "Cơ sở dữ liệu & SQL"), None)
    assert csdl is not None
    assert csdl.count == 2
