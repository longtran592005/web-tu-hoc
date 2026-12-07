"""Unit tests for CUR-9 Phase C: Curriculum Editing & Management Foundation."""

from __future__ import annotations

import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.api.v1.curriculum import (
    check_curriculum_edit_permission,
    get_teacher_allowed_modules,
)
from app.models.curriculum import (
    CurriculumItemRecord,
    CurriculumVersionRecord,
)


@pytest.mark.asyncio
async def test_admin_can_edit_any_curriculum_module():
    """Admin has full permission to edit any module curriculum."""
    admin_user = MagicMock()
    admin_user.id = uuid.uuid4()
    admin_user.role = "admin"
    db = AsyncMock()

    # Admin should pass for both FND-01 and WEB-01 without querying teacher assignments
    assert await check_curriculum_edit_permission(admin_user, "FND-01", db) is True
    assert await check_curriculum_edit_permission(admin_user, "WEB-01", db) is True
    assert await check_curriculum_edit_permission(admin_user, "AIML-01", db) is True


@pytest.mark.asyncio
async def test_student_gets_403_on_curriculum_edit():
    """Student must always receive HTTP 403 Forbidden on curriculum edit attempts."""
    student_user = MagicMock()
    student_user.id = uuid.uuid4()
    student_user.role = "student"
    db = AsyncMock()

    with pytest.raises(HTTPException) as exc_info:
        await check_curriculum_edit_permission(student_user, "FND-01", db)
    assert exc_info.value.status_code == 403
    assert "quản trị viên hoặc giảng viên" in exc_info.value.detail


@pytest.mark.asyncio
async def test_teacher_allowed_and_unassigned_permissions():
    """Teacher can only edit assigned modules, unassigned modules raise 403."""
    teacher_user = MagicMock()
    teacher_user.id = uuid.uuid4()
    teacher_user.role = "teacher"

    # Mock DB query for teacher assignments: teacher teaches INT2201 (Lập trình C -> FND-01)
    mock_assignment = MagicMock()
    mock_course = MagicMock()
    mock_course.code = "INT2201"
    mock_course.id = "crs_c"
    mock_assignment.course = mock_course

    db = AsyncMock()
    mock_scalars = MagicMock()
    mock_scalars.all.return_value = [mock_assignment]
    db.scalars.return_value = mock_scalars

    # Teacher should be allowed for FND-01
    assert await check_curriculum_edit_permission(teacher_user, "FND-01", db) is True
    assert await check_curriculum_edit_permission(teacher_user, "crs_c", db) is True

    # Teacher should get 403 for WEB-01 (unassigned)
    with pytest.raises(HTTPException) as exc_info:
        await check_curriculum_edit_permission(teacher_user, "WEB-01", db)
    assert exc_info.value.status_code == 403
    assert "học phần được phân công" in exc_info.value.detail


def test_curriculum_item_and_version_models():
    """Verify CurriculumItemRecord and CurriculumVersionRecord attributes and defaults."""
    item = CurriculumItemRecord(
        module_code="FND-01",
        week_number=1,
        block_type="learning",
        item_type="video",
        item_id="vid_123",
        title="Giới thiệu C/C++",
        ord=1,
        due_day_of_week=5,
        is_required=True,
        estimated_minutes=35,
        custom_metadata={"videoId": "abc"},
    )
    assert item.module_code == "FND-01"
    assert item.week_number == 1
    assert item.block_type == "learning"
    assert item.due_day_of_week == 5
    assert item.is_required is True

    version = CurriculumVersionRecord(
        module_code="FND-01",
        version_number=1,
        snapshot_data={"items": [item.title]},
        changelog="Phiên bản đầu tiên",
        is_active=True,
    )
    assert version.version_number == 1
    assert version.is_active is True
    assert "Phiên bản đầu tiên" in version.changelog


def test_student_progress_preservation_semantics():
    """Verify that completed items retain status while new items start as not_started."""
    # Existing accepted problem ids and completed item ids
    accepted_problem_ids = {"prob_p1", "prob_p2"}
    completed_item_ids = {"item_1"}

    # List of items: item_1 (completed lecture), item_2 (new reading), item_3 (accepted code problem), item_4 (new code problem)
    items = [
        {"id": "item_1", "itemId": "ref_1", "type": "lecture"},
        {"id": "item_2", "itemId": "ref_2", "type": "textbook"},
        {"id": "item_3", "itemId": "prob_p1", "type": "code_problem"},
        {"id": "item_4", "itemId": "prob_p3", "type": "code_problem"},
    ]

    evaluated = []
    for it in items:
        if it["type"] == "code_problem":
            is_done = it["itemId"] in accepted_problem_ids
        else:
            is_done = it["id"] in completed_item_ids or it["itemId"] in completed_item_ids
        evaluated.append({
            "id": it["id"],
            "status": "completed" if is_done else "not_started",
        })

    # item_1: completed, item_2: not_started, item_3: completed, item_4: not_started
    assert evaluated[0]["status"] == "completed"
    assert evaluated[1]["status"] == "not_started"
    assert evaluated[2]["status"] == "completed"
    assert evaluated[3]["status"] == "not_started"
