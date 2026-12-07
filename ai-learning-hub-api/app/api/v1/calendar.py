"""Calendar & deadlines router."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import or_, select

from app.api.deps import DB, CurrentUser
from app.models.models import CalendarEventRecord
from app.services.calendar_service import compute_deadline_summary, generate_ics_calendar

router = APIRouter(prefix="/calendar", tags=["calendar"])
VIETNAM_TZ = timezone(timedelta(hours=7))


class CreateEventPayload(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: str | None = None
    type: str = "personal"
    startAt: datetime
    endAt: datetime
    allDay: bool = False
    courseId: str | None = None
    courseName: str | None = None
    colorHex: str = "#3B82F6"
    location: str | None = None
    resourceId: str | None = None
    resourceType: str | None = None
    reminderMinutes: list[int] = Field(default_factory=list)
    priority: str = "normal"


class UpdateEventPayload(BaseModel):
    title: str | None = None
    description: str | None = None
    type: str | None = None
    startAt: datetime | None = None
    endAt: datetime | None = None
    allDay: bool | None = None
    courseId: str | None = None
    courseName: str | None = None
    colorHex: str | None = None
    location: str | None = None
    resourceId: str | None = None
    resourceType: str | None = None
    reminderMinutes: list[int] | None = None
    priority: str | None = None
    completed: bool | None = None


def event_to_dict(ev: CalendarEventRecord) -> dict[str, Any]:
    now_vn = datetime.now(UTC).astimezone(VIETNAM_TZ).date()
    start_vn = ev.start_at.astimezone(VIETNAM_TZ).date()
    days_left = (start_vn - now_vn).days

    return {
        "id": ev.id,
        "title": ev.title,
        "description": ev.description,
        "type": ev.type,
        "startAt": ev.start_at.isoformat(),
        "endAt": ev.end_at.isoformat(),
        "allDay": ev.all_day,
        "courseId": ev.course_id,
        "courseName": ev.course_name,
        "colorHex": ev.color_hex,
        "location": ev.location,
        "resourceId": ev.resource_id,
        "resourceType": ev.resource_type,
        "reminderMinutes": ev.reminder_minutes or [],
        "completed": ev.completed,
        "priority": ev.priority,
        "daysLeft": days_left,
        "createdBy": ev.created_by,
    }


@router.get("/events")
async def list_events(
    current_user: CurrentUser,
    db: DB,
) -> list[dict[str, Any]]:
    # Current user personal events OR system/course-wide events
    stmt = (
        select(CalendarEventRecord)
        .where(
            or_(
                CalendarEventRecord.user_id == current_user.id,
                CalendarEventRecord.created_by == "system",
            )
        )
        .order_by(CalendarEventRecord.start_at.asc())
    )
    events = (await db.scalars(stmt)).all()
    return [event_to_dict(ev) for ev in events]


@router.post("/events", status_code=201)
async def create_event(
    payload: CreateEventPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    event_id = f"evt-{uuid.uuid4().hex[:8]}"
    ev = CalendarEventRecord(
        id=event_id,
        user_id=current_user.id,
        title=payload.title,
        description=payload.description,
        type=payload.type,
        start_at=payload.startAt,
        end_at=payload.endAt,
        all_day=payload.allDay,
        course_id=payload.courseId,
        course_name=payload.courseName,
        color_hex=payload.colorHex,
        location=payload.location,
        resource_id=payload.resourceId,
        resource_type=payload.resourceType,
        reminder_minutes=payload.reminderMinutes,
        completed=False,
        priority=payload.priority,
        created_by="user",
    )
    db.add(ev)
    await db.flush()
    await db.refresh(ev)
    return event_to_dict(ev)


@router.patch("/events/{event_id}")
async def update_event(
    event_id: str,
    payload: UpdateEventPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    stmt = select(CalendarEventRecord).where(CalendarEventRecord.id == event_id)
    ev = await db.scalar(stmt)
    if not ev:
        raise HTTPException(status_code=404, detail="Sự kiện không tồn tại.")

    if ev.created_by != "user" or ev.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Chỉ sửa được sự kiện cá nhân do bạn tạo.")

    if payload.title is not None:
        ev.title = payload.title
    if payload.description is not None:
        ev.description = payload.description
    if payload.type is not None:
        ev.type = payload.type
    if payload.startAt is not None:
        ev.start_at = payload.startAt
    if payload.endAt is not None:
        ev.end_at = payload.endAt
    if payload.allDay is not None:
        ev.all_day = payload.allDay
    if payload.courseId is not None:
        ev.course_id = payload.courseId
    if payload.courseName is not None:
        ev.course_name = payload.courseName
    if payload.colorHex is not None:
        ev.color_hex = payload.colorHex
    if payload.location is not None:
        ev.location = payload.location
    if payload.resourceId is not None:
        ev.resource_id = payload.resourceId
    if payload.resourceType is not None:
        ev.resource_type = payload.resourceType
    if payload.reminderMinutes is not None:
        ev.reminder_minutes = payload.reminderMinutes
    if payload.priority is not None:
        ev.priority = payload.priority
    if payload.completed is not None:
        ev.completed = payload.completed

    await db.flush()
    await db.refresh(ev)
    return event_to_dict(ev)


@router.delete("/events/{event_id}", status_code=204)
async def delete_event(
    event_id: str,
    current_user: CurrentUser,
    db: DB,
) -> None:
    stmt = select(CalendarEventRecord).where(CalendarEventRecord.id == event_id)
    ev = await db.scalar(stmt)
    if not ev:
        raise HTTPException(status_code=404, detail="Sự kiện không tồn tại.")

    if ev.created_by != "user" or ev.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Chỉ xóa được sự kiện cá nhân do bạn tạo.")

    await db.delete(ev)
    await db.flush()


@router.get("/deadlines")
async def get_deadlines(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, list[dict[str, Any]]]:
    stmt = (
        select(CalendarEventRecord)
        .where(
            or_(
                CalendarEventRecord.user_id == current_user.id,
                CalendarEventRecord.created_by == "system",
            )
        )
        .order_by(CalendarEventRecord.start_at.asc())
    )
    events = (await db.scalars(stmt)).all()

    summary = compute_deadline_summary(
        [
            {
                "id": ev.id,
                "title": ev.title,
                "description": ev.description,
                "type": ev.type,
                "start_at": ev.start_at,
                "end_at": ev.end_at,
                "completed": ev.completed,
                "dict_val": event_to_dict(ev),
            }
            for ev in events
        ]
    )

    return {
        "today": [item["dict_val"] for item in summary["today"]],
        "tomorrow": [item["dict_val"] for item in summary["tomorrow"]],
        "thisWeek": [item["dict_val"] for item in summary["thisWeek"]],
        "overdue": [item["dict_val"] for item in summary["overdue"]],
    }


@router.get("/export.ics")
async def export_ics(
    current_user: CurrentUser,
    db: DB,
) -> Response:
    stmt = (
        select(CalendarEventRecord)
        .where(
            or_(
                CalendarEventRecord.user_id == current_user.id,
                CalendarEventRecord.created_by == "system",
            )
        )
        .order_by(CalendarEventRecord.start_at.asc())
    )
    events = (await db.scalars(stmt)).all()

    ev_list = [
        {
            "id": ev.id,
            "title": ev.title,
            "description": ev.description,
            "location": ev.location,
            "start_at": ev.start_at,
            "end_at": ev.end_at,
            "all_day": ev.all_day,
            "priority": ev.priority,
        }
        for ev in events
    ]

    ics_content = generate_ics_calendar(ev_list)
    return Response(
        content=ics_content,
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=calendar.ics"},
    )
