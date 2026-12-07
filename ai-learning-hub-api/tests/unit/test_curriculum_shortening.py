"""Unit tests cho logic kiểm tra đầu vào và quy tắc rút ngắn lộ trình học tập."""

from app.services.curriculum_shortening import (
    calculate_track_shortening,
    evaluate_module_mastery,
)


def test_evaluate_module_mastery_high_score_skips():
    """Điểm >= 80% xếp loại BỎ QUA (chỉ giữ 1 tuần xác nhận)."""
    ev = evaluate_module_mastery(
        module_code="WEB-01",
        correct_count=9,
        total_count=10,
        standard_weeks=4,
    )
    assert ev.status == "skipped"
    assert ev.mastery_percentage == 90.0
    assert ev.active_weeks == [4]
    assert ev.saved_weeks == 3


def test_evaluate_module_mastery_medium_score_condenses():
    """Điểm từ 50% đến 79% xếp loại RÚT GỌN (giữ 50% số tuần)."""
    ev = evaluate_module_mastery(
        module_code="FND-01",
        correct_count=6,
        total_count=10,
        standard_weeks=6,
    )
    assert ev.status == "condensed"
    assert ev.mastery_percentage == 60.0
    assert len(ev.active_weeks) == 3
    assert ev.saved_weeks == 3


def test_evaluate_module_mastery_low_score_full():
    """Điểm dưới 50% xếp loại HỌC ĐẦY ĐỦ (giữ 100% số tuần)."""
    ev = evaluate_module_mastery(
        module_code="FND-02",
        correct_count=4,
        total_count=10,
        standard_weeks=5,
    )
    assert ev.status == "full"
    assert ev.mastery_percentage == 40.0
    assert len(ev.active_weeks) == 5
    assert ev.saved_weeks == 0


def test_evaluate_module_mastery_shared_completed_other_track():
    """Học phần dùng chung đã hoàn thành ở lộ trình khác thì tự BỎ QUA."""
    ev = evaluate_module_mastery(
        module_code="FND-01",
        correct_count=0,
        total_count=0,
        standard_weeks=6,
        already_completed_in_other_track=True,
    )
    assert ev.status == "skipped"
    assert ev.saved_weeks == 6


def test_calculate_track_shortening_timeline_hours():
    """Tính toán thời gian biểu và số tuần tiết kiệm theo giờ/tuần."""
    track_modules = [
        {"code": "FND-01", "weeks": 6, "isShared": True},
        {"code": "WEB-01", "weeks": 4, "isShared": False},
        {"code": "WEB-02", "weeks": 5, "isShared": False},
    ]
    # FND-01 đã hoàn thành ở track khác, WEB-01 đạt 85% (skip), WEB-02 đạt 30% (full)
    module_scores = {
        "WEB-01": {"correct": 9, "total": 10},
        "WEB-02": {"correct": 3, "total": 10},
    }
    shared_done = {"FND-01"}

    # Chuẩn: 6 + 4 + 5 = 15 tuần chuẩn 8h = 120h
    # Thực tế: FND-01 (1 tuần xác nhận), WEB-01 (1 tuần xác nhận), WEB-02 (5 tuần) = 7 tuần 8h = 56h
    # Ở 8h/tuần: chuẩn 15 tuần, thực tế 7 tuần -> tiết kiệm 8 tuần
    res_8h = calculate_track_shortening(
        track_code="WEB",
        track_modules=track_modules,
        module_scores=module_scores,
        weekly_hours=8,
        shared_completed_modules=shared_done,
    )
    assert res_8h.standard_calendar_weeks == 15
    assert res_8h.effective_calendar_weeks == 7
    assert res_8h.saved_calendar_weeks == 8
    assert "FND-01" in res_8h.skipped_module_codes
    assert "WEB-01" in res_8h.skipped_module_codes
    assert "WEB-02" in res_8h.full_module_codes

    # Ở 16h/tuần: chuẩn ceil(120/16) = 8 tuần, thực tế ceil(56/16) = 4 tuần -> tiết kiệm 4 tuần
    res_16h = calculate_track_shortening(
        track_code="WEB",
        track_modules=track_modules,
        module_scores=module_scores,
        weekly_hours=16,
        shared_completed_modules=shared_done,
    )
    assert res_16h.standard_calendar_weeks == 8
    assert res_16h.effective_calendar_weeks == 4
    assert res_16h.saved_calendar_weeks == 4
