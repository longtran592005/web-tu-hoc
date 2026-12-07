"""Server-authoritative study time, progress and private study data."""

import csv
import io
import math
import uuid
from datetime import UTC, datetime, timedelta, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Query, Response
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import CSRF, DB, CurrentUser
from app.core.cache import runtime_state
from app.core.config import settings
from app.core.errors import APIError
from app.models.models import (
    AuditLog,
    Course,
    Document,
    Flashcard,
    Notification,
    QuizAttempt,
    StudyBookmark,
    StudyHeartbeat,
    StudySession,
)
from app.services.sm2 import vn_date_key
from app.services.study_time import (
    clamp_position,
    counted_heartbeat_seconds,
    covered_seconds,
    server_now,
    study_day_start,
)

router = APIRouter(prefix="/study", dependencies=[CSRF], tags=["study"])
pomodoro_router = APIRouter(prefix="/pomodoro", dependencies=[CSRF], tags=["pomodoro"])
VIETNAM_TZ = timezone(timedelta(hours=7))
MAX_DAILY_SECONDS = 8 * 60 * 60
SESSION_LOCK_TTL = 60


async def _acquire_session_lock(
    user_id: uuid.UUID,
    resource_id: str,
    session_id: uuid.UUID,
    db: AsyncSession | None = None,
) -> None:
    client = runtime_state.redis_client
    if client is None:
        return
    lock_key = f"alh:study:lock:{user_id}:{resource_id}"
    holder = await client.get(lock_key)
    if holder and holder != str(session_id):
        if db is not None:
            try:
                holder_uuid = uuid.UUID(str(holder))
                old_sess = await db.scalar(
                    select(StudySession).where(StudySession.id == holder_uuid)
                )
                # Cho phép tiếp quản nếu phiên cũ đã kết thúc hoặc không còn gửi heartbeat (>20s)
                if old_sess is None or old_sess.ended_at is not None:
                    await client.set(lock_key, str(session_id), ex=SESSION_LOCK_TTL)
                    return
                now_utc = datetime.now(UTC)
                last_hb = old_sess.last_heartbeat_at or old_sess.started_at
                if last_hb and (now_utc - last_hb).total_seconds() > 20:
                    old_sess.ended_at = now_utc
                    await db.commit()
                    await client.set(lock_key, str(session_id), ex=SESSION_LOCK_TTL)
                    return
            except Exception:
                pass
        raise APIError(
            423,
            "SESSION_LOCKED",
            "Tài nguyên đang được học trên một phiên hoặc thiết bị khác.",
            details={"lockedBySessionId": holder, "resourceId": resource_id},
        )
    await client.set(lock_key, str(session_id), ex=SESSION_LOCK_TTL)


async def _refresh_session_lock(
    user_id: uuid.UUID, resource_id: str, session_id: uuid.UUID
) -> None:
    client = runtime_state.redis_client
    if client is None:
        return
    lock_key = f"alh:study:lock:{user_id}:{resource_id}"
    holder = await client.get(lock_key)
    if holder and holder != str(session_id):
        raise APIError(
            423,
            "SESSION_LOCKED",
            "Phiên học bị khóa bởi phiên khác trên cùng tài nguyên.",
            details={"lockedBySessionId": holder, "resourceId": resource_id},
        )
    await client.set(lock_key, str(session_id), ex=SESSION_LOCK_TTL)


async def _release_session_lock(
    user_id: uuid.UUID, resource_id: str, session_id: uuid.UUID
) -> None:
    client = runtime_state.redis_client
    if client is None:
        return
    lock_key = f"alh:study:lock:{user_id}:{resource_id}"
    holder = await client.get(lock_key)
    if holder == str(session_id):
        await client.delete(lock_key)


async def _cap_parallel_user_learning(
    user_id: uuid.UUID, received_at: datetime, counted: int
) -> int:
    client = runtime_state.redis_client
    if client is None or counted <= 0:
        return counted
    user_hb_key = f"alh:study:user_last_hb:{user_id}"
    last_ts_str = await client.get(user_hb_key)
    if last_ts_str:
        try:
            last_ts = float(last_ts_str)
            elapsed = max(0.0, received_at.timestamp() - last_ts)
            max_allowed = int(elapsed)
            counted = max(0, min(counted, max_allowed))
        except (ValueError, TypeError):
            pass
    if counted > 0:
        await client.set(user_hb_key, str(received_at.timestamp()), ex=300)
    return counted


def _uuid(value: str, field: str) -> uuid.UUID:
    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise APIError(422, "INVALID_ID", f"{field} không hợp lệ.") from exc


def _session_payload(row: StudySession) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "resourceId": row.resource_id,
        "courseId": row.course_id,
        "resourceType": row.resource_type,
        "durationSeconds": row.duration_seconds,
        "activeSeconds": row.active_seconds,
        "coveredSeconds": row.covered_seconds,
        "completed": row.completed,
        "suspicious": row.suspicious,
        "startedAt": row.started_at.isoformat() if row.started_at else None,
        "endedAt": row.ended_at.isoformat() if row.ended_at else None,
    }


def _parse_client_time(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    return parsed.astimezone(UTC)


@router.get("/stats")
async def stats(
    db: DB,
    user: CurrentUser,
    range: str = Query(default="week", pattern="^(day|week|month|semester|all|7d|30d|90d)$"),
) -> dict[str, Any]:
    norm_range = {
        "7d": "week",
        "30d": "month",
        "90d": "semester",
    }.get(range, range)
    now = server_now()
    starts = {
        "day": now - timedelta(days=1),
        "week": now - timedelta(days=7),
        "month": now - timedelta(days=30),
        "semester": now - timedelta(days=180),
        "all": datetime.min.replace(tzinfo=UTC),
    }
    rows = (
        await db.scalars(
            select(StudySession).where(
                StudySession.user_id == user.id,
                StudySession.started_at >= starts[norm_range],
            )
        )
    ).all()
    total = sum(row.active_seconds for row in rows)
    by_course: dict[str, int] = {}
    by_type: dict[str, int] = {}
    by_day: dict[str, int] = {}
    for row in rows:
        by_course[row.course_id or "unknown"] = (
            by_course.get(row.course_id or "unknown", 0) + row.active_seconds
        )
        by_type[row.resource_type] = by_type.get(row.resource_type, 0) + row.active_seconds
        key = row.started_at.astimezone(VIETNAM_TZ).date().isoformat()
        by_day[key] = by_day.get(key, 0) + row.active_seconds

    from sqlalchemy import func  # noqa: PLC0415
    from app.models.models import (  # noqa: PLC0415
        CodeSubmissionRecord,
        ConceptMastery,
        FlashcardReview,
        QuizAttempt,
        UserGamification,
    )

    since_dt = starts[norm_range]
    flashcards_reviewed = int(
        (
            await db.scalar(
                select(func.count(FlashcardReview.id)).where(
                    FlashcardReview.user_id == user.id,
                    FlashcardReview.reviewed_at >= since_dt,
                )
            )
        )
        or 0
    )
    quiz_rows = (
        await db.scalars(
            select(QuizAttempt).where(
                QuizAttempt.user_id == user.id,
                QuizAttempt.submitted_at >= since_dt,
                QuizAttempt.is_completed.is_(True),
            )
        )
    ).all()
    quiz_accuracy = (
        round(
            sum(
                (float(q.correct_count) / float(q.total_questions) * 100.0)
                if q.total_questions > 0
                else 0.0
                for q in quiz_rows
            )
            / len(quiz_rows),
            1,
        )
        if quiz_rows
        else 0.0
    )
    code_accepted = int(
        (
            await db.scalar(
                select(func.count(CodeSubmissionRecord.id)).where(
                    CodeSubmissionRecord.user_id == user.id,
                    CodeSubmissionRecord.created_at >= since_dt,
                    CodeSubmissionRecord.status.in_(["accepted", "Accepted", "AC"]),
                )
            )
        )
        or 0
    )
    gam = await db.scalar(select(UserGamification).where(UserGamification.user_id == user.id))
    streak_days = int(gam.streak_days) if gam else 0
    mastered_concepts = int(
        (
            await db.scalar(
                select(func.count(ConceptMastery.id)).where(
                    ConceptMastery.user_id == user.id,
                    ConceptMastery.level == "mastered",
                )
            )
        )
        or 0
    )

    return {
        "success": True,
        "data": {
            "range": range,
            "totalSeconds": total,
            "totalMinutes": total // 60,
            "byCourse": by_course,
            "byResourceType": by_type,
            "byDay": by_day,
            "flashcardsReviewed": flashcards_reviewed,
            "quizCount": len(quiz_rows),
            "quizAccuracy": quiz_accuracy,
            "codeAccepted": code_accepted,
            "streakDays": streak_days,
            "masteredConcepts": mastered_concepts,
        },
    }


@router.get("/resume-points")
async def resume_points(
    db: DB, user: CurrentUser, limit: int = Query(default=10, ge=1, le=50)
) -> dict[str, Any]:
    rows = (
        await db.scalars(
            select(StudySession)
            .where(StudySession.user_id == user.id, StudySession.ended_at.is_(None))
            .order_by(StudySession.last_heartbeat_at.desc().nullslast())
            .limit(limit)
        )
    ).all()
    return {"success": True, "data": [_session_payload(row) for row in rows]}


@router.get("/sessions")
async def list_sessions(
    db: DB,
    user: CurrentUser,
    page: int = Query(default=1, ge=1),
    pageSize: int = Query(default=10, ge=1, le=100),
    courseId: str | None = None,
    resourceType: str | None = None,
) -> dict[str, Any]:
    """Danh sách phiên học của người dùng hiện tại (hỗ trợ phân trang và lọc)."""
    stmt = select(StudySession).where(StudySession.user_id == user.id)
    if courseId and courseId != "all":
        stmt = stmt.where(StudySession.course_id == courseId)
    if resourceType and resourceType != "all":
        stmt = stmt.where(StudySession.resource_type == resourceType)

    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items_stmt = (
        stmt.order_by(StudySession.started_at.desc()).offset((page - 1) * pageSize).limit(pageSize)
    )
    rows = (await db.scalars(items_stmt)).all()

    items = []
    for r in rows:
        cov = (
            round((r.covered_seconds / r.duration_seconds) * 100) if r.duration_seconds > 0 else 100
        )
        items.append(
            {
                "id": str(r.id),
                "resourceId": r.resource_id,
                "resourceTitle": r.resource_id,
                "resourceType": r.resource_type,
                "courseId": r.course_id,
                "startedAt": r.started_at.isoformat() if r.started_at else None,
                "endedAt": r.ended_at.isoformat() if r.ended_at else None,
                "activeSeconds": r.active_seconds,
                "pausedSeconds": 0,
                "completionPercent": cov,
                "xpEarned": max(0, r.active_seconds // 60),
                "suspicious": r.suspicious,
            }
        )
    return {
        "success": True,
        "data": {
            "items": items,
            "total": total,
            "page": page,
            "pageSize": pageSize,
        },
    }


@router.post("/sessions")
async def start_session(payload: dict[str, Any], db: DB, user: CurrentUser) -> dict[str, Any]:
    resource_id = str(payload.get("resourceId") or "")
    if not resource_id:
        raise APIError(422, "RESOURCE_REQUIRED", "resourceId là bắt buộc.")
    duration = max(0, int(payload.get("durationSeconds") or 0))
    if duration == 0:
        doc = await db.scalar(select(Document).where(Document.id == resource_id))
        if doc and doc.duration_seconds:
            duration = doc.duration_seconds
    session_uuid = uuid.uuid4()
    await _acquire_session_lock(user.id, resource_id, session_uuid, db)

    row = StudySession(
        id=session_uuid,
        user_id=user.id,
        resource_id=resource_id,
        course_id=str(payload["courseId"]) if payload.get("courseId") else None,
        resource_type=str(payload.get("resourceType") or "video"),
        duration_seconds=duration,
        device_key=str(payload["deviceKey"])[:100] if payload.get("deviceKey") else None,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return {"success": True, "data": _session_payload(row)}


@router.post("/heartbeat")
async def heartbeat(payload: dict[str, Any], db: DB, user: CurrentUser) -> dict[str, Any]:
    session_id = _uuid(str(payload.get("sessionId") or ""), "sessionId")
    row = await db.scalar(select(StudySession).where(StudySession.id == session_id))
    if row is None or row.user_id != user.id:
        raise APIError(404, "SESSION_NOT_FOUND", "Không tìm thấy phiên học.")
    await _refresh_session_lock(user.id, row.resource_id, row.id)
    event_id = str(
        payload.get("eventId")
        or payload.get("id")
        or payload.get("clientEventId")
        or f"hb_{uuid.uuid4().hex[:12]}"
    )
    duplicate = await db.scalar(
        select(StudyHeartbeat).where(
            StudyHeartbeat.session_id == row.id,
            StudyHeartbeat.client_event_id == event_id,
        )
    )
    if duplicate:
        return {
            "success": True,
            "data": {"countedSeconds": 0, "duplicate": True, "session": _session_payload(row)},
        }
    received_at = server_now()
    active = payload.get("activeSeconds", 0)
    try:
        active_float = float(active)
    except (TypeError, ValueError):
        active_float = 0
    segments_raw = payload.get("segments") or []
    segments: list[tuple[float, float]] = []
    invalid = not math.isfinite(active_float) or active_float < 0
    client_at = _parse_client_time(payload.get("clientTimestamp"))
    if client_at is not None and (
        received_at - client_at > timedelta(minutes=5)
        or client_at - received_at > timedelta(minutes=1)
    ):
        invalid = True
    if row.duration_seconds == 0:
        doc = await db.scalar(select(Document).where(Document.id == row.resource_id))
        if doc and doc.duration_seconds:
            row.duration_seconds = doc.duration_seconds
    for item in segments_raw:
        start: float = 0.0
        end: float = 0.0
        if isinstance(item, dict):
            try:
                start = float(item.get("start", 0))
                end = float(item.get("end", 0))
            except (TypeError, ValueError):
                invalid = True
                continue
        elif isinstance(item, (list, tuple)) and len(item) == 2:
            try:
                start = float(item[0])
                end = float(item[1])
            except (TypeError, ValueError):
                invalid = True
                continue
        else:
            invalid = True
            continue
        if (
            not math.isfinite(start)
            or not math.isfinite(end)
            or start < 0
            or (row.duration_seconds > 0 and end > row.duration_seconds + 5)
        ):
            invalid = True
        segments.append((start, end))
    counted = counted_heartbeat_seconds(
        active_float,
        row.last_heartbeat_at or row.started_at,
        received_at,
    )
    reason = "invalid_payload" if invalid else None
    if invalid:
        counted = 0
    counted = await _cap_parallel_user_learning(user.id, received_at, counted)
    day_total = await db.scalar(
        select(func.coalesce(func.sum(StudySession.active_seconds), 0)).where(
            StudySession.user_id == user.id,
            StudySession.started_at >= study_day_start(received_at),
            StudySession.id != row.id,
        )
    )
    remaining_today = max(0, MAX_DAILY_SECONDS - int(day_total or 0) - row.active_seconds)
    if counted > remaining_today:
        counted = remaining_today
        invalid = True
        reason = "daily_cap"
    row.active_seconds += counted
    if counted > 0:
        max_coverage_gain = int(counted * settings.study_max_coverage_speed_factor)
        calc_coverage = (
            covered_seconds(segments, row.duration_seconds) if row.duration_seconds > 0 else 0
        )
        target_coverage = max(calc_coverage, row.covered_seconds + counted)
        allowed_new_coverage = (
            min(row.duration_seconds, row.covered_seconds + max_coverage_gain)
            if row.duration_seconds > 0
            else (row.covered_seconds + counted)
        )
        row.covered_seconds = max(row.covered_seconds, min(target_coverage, allowed_new_coverage))
    row.last_heartbeat_at = received_at
    row.suspicious = row.suspicious or invalid or active_float > 15
    heartbeat_row = StudyHeartbeat(
        user_id=user.id,
        session_id=row.id,
        client_event_id=event_id,
        client_at=client_at,
        counted_seconds=counted,
        suspicious_reason=reason or ("active_seconds_capped" if active_float > 15 else None),
        payload=payload,
    )
    db.add(heartbeat_row)
    if invalid or active_float > 15:
        db.add(
            AuditLog(
                actor_id=user.id,
                action="study_suspicious_heartbeat",
                target_type="study_session",
                target_id=str(row.id)[:32],
                level="warning",
                details={"reason": reason or "active_seconds_capped"},
            )
        )
    await db.commit()
    return {
        "success": True,
        "data": {"countedSeconds": counted, "duplicate": False, "session": _session_payload(row)},
    }


@router.post("/heartbeat/batch")
async def heartbeat_batch(payload: dict[str, Any], db: DB, user: CurrentUser) -> dict[str, Any]:
    items = payload.get("heartbeats")
    if not isinstance(items, list) or len(items) > 100:
        raise APIError(422, "INVALID_BATCH", "heartbeats phải là danh sách tối đa 100 phần tử.")
    results = [await heartbeat(item, db, user) for item in items if isinstance(item, dict)]
    return {"success": True, "data": {"accepted": len(results), "results": results}}


@router.post("/sessions/{session_id}/end")
async def end_session(session_id: str, db: DB, user: CurrentUser) -> dict[str, Any]:
    row = await db.scalar(
        select(StudySession).where(StudySession.id == _uuid(session_id, "sessionId"))
    )
    if row is None or row.user_id != user.id:
        raise APIError(404, "SESSION_NOT_FOUND", "Không tìm thấy phiên học.")
    row.ended_at = datetime.now(UTC)
    await _release_session_lock(user.id, row.resource_id, row.id)
    await db.commit()
    return {"success": True, "data": _session_payload(row)}


async def _progress(
    resource_id: str, payload: dict[str, Any], db: DB, user: CurrentUser
) -> dict[str, Any]:
    row = await db.scalar(
        select(StudySession)
        .where(StudySession.user_id == user.id, StudySession.resource_id == resource_id)
        .order_by(StudySession.started_at.desc())
    )
    if row is None:
        raise APIError(404, "SESSION_NOT_FOUND", "Chưa có phiên học cho tài nguyên.")
    position = clamp_position(float(payload.get("positionSeconds", 0)), row.duration_seconds)
    row.suspicious = row.suspicious or position < 0 or position > row.duration_seconds
    await db.commit()
    return {"success": True, "data": _session_payload(row)}


@router.post("/progress/{resource_id}")
async def video_progress(
    resource_id: str, payload: dict[str, Any], db: DB, user: CurrentUser
) -> dict[str, Any]:
    return await _progress(resource_id, payload, db, user)


@router.post("/reading/{resource_id}")
async def reading_progress(
    resource_id: str, payload: dict[str, Any], db: DB, user: CurrentUser
) -> dict[str, Any]:
    return await _progress(resource_id, payload, db, user)


@router.post("/complete/{resource_id}")
async def complete(resource_id: str, db: DB, user: CurrentUser) -> dict[str, Any]:
    row = await db.scalar(
        select(StudySession)
        .where(StudySession.user_id == user.id, StudySession.resource_id == resource_id)
        .order_by(StudySession.started_at.desc())
    )
    if row is None:
        raise APIError(404, "SESSION_NOT_FOUND", "Chưa có phiên học cho tài nguyên.")
    if (
        row.duration_seconds
        and row.covered_seconds < row.duration_seconds * settings.study_completion_threshold
    ):
        raise APIError(409, "INSUFFICIENT_COVERAGE", "Chưa học đủ nội dung để hoàn tất.")
    row.completed = True
    await db.commit()
    return {"success": True, "data": _session_payload(row)}


@router.get("/sessions/export.csv")
async def export_csv(db: DB, user: CurrentUser) -> Response:
    rows = (await db.scalars(select(StudySession).where(StudySession.user_id == user.id))).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["sessionId", "resourceId", "courseId", "activeSeconds", "coveredSeconds"])
    for row in rows:
        writer.writerow(
            [row.id, row.resource_id, row.course_id or "", row.active_seconds, row.covered_seconds]
        )
    return Response(output.getvalue(), media_type="text/csv")


@pomodoro_router.get("/summary")
@router.get("/pomodoro/summary")
async def pomodoro_summary(db: DB, user: CurrentUser) -> dict[str, Any]:
    total = await db.scalar(
        select(func.coalesce(func.sum(StudySession.active_seconds), 0)).where(
            StudySession.user_id == user.id
        )
    )
    return {
        "success": True,
        "data": {"totalSeconds": int(total or 0), "completedPomodoros": int(total or 0) // 1500},
    }


@router.get("/summary")
async def study_summary(db: DB, user: CurrentUser) -> dict[str, Any]:
    """Tổng quan hạn học (deadline reminder — DATA-1).

    Nếu có flashcard đến hạn hôm nay hoặc lượt thi trắc nghiệm chưa nộp
    (bắt đầu trong 3 ngày qua) -> tạo 1 Notification `deadline_reminder`,
    mỗi user tối đa 1 lần trong 24h (chưa có noti cùng type trong 24h qua).
    """
    today_key = vn_date_key(datetime.now(UTC))

    due_flashcards = int(
        await db.scalar(
            select(func.count(Flashcard.id)).where(
                Flashcard.user_id == user.id,
                Flashcard.suspended.is_(False),
                Flashcard.due_date.is_not(None),
                Flashcard.due_date <= today_key,
            )
        )
        or 0
    )
    unfinished_attempts = int(
        await db.scalar(
            select(func.count(QuizAttempt.id)).where(
                QuizAttempt.user_id == user.id,
                QuizAttempt.is_completed.is_(False),
                QuizAttempt.started_at >= datetime.now(UTC) - timedelta(days=3),
            )
        )
        or 0
    )

    reminder_created = False
    if due_flashcards > 0 or unfinished_attempts > 0:
        cutoff_24h = datetime.now(UTC) - timedelta(hours=24)
        recent = await db.scalar(
            select(Notification.id).where(
                Notification.user_id == user.id,
                Notification.type == "deadline_reminder",
                Notification.created_at >= cutoff_24h,
            )
        )
        if recent is None:
            db.add(
                Notification(
                    user_id=user.id,
                    type="deadline_reminder",
                    title="Bạn có việc học sắp đến hạn",
                    body=(
                        f"Có {due_flashcards} thẻ ôn tập đến hạn hôm nay và "
                        f"{unfinished_attempts} bài trắc nghiệm chưa hoàn thành."
                    ),
                    href="/flashcards",
                    priority="normal",
                )
            )
            await db.commit()
            reminder_created = True

    return {
        "success": True,
        "data": {
            "dueFlashcards": due_flashcards,
            "unfinishedQuizAttempts": unfinished_attempts,
            "deadlineReminderCreated": reminder_created,
        },
    }


@pomodoro_router.get("/settings")
@router.get("/pomodoro/settings")
async def pomodoro_settings(user: CurrentUser) -> dict[str, Any]:
    _ = user
    return {
        "success": True,
        "data": {
            "focusDurationMinutes": 25,
            "shortBreakDurationMinutes": 5,
            "longBreakDurationMinutes": 15,
            "longBreakInterval": 4,
            "autoStartBreaks": False,
            "autoStartPomodoros": False,
            "soundEnabled": True,
            "notificationsEnabled": True,
        },
    }


@pomodoro_router.patch("/settings")
@router.patch("/pomodoro/settings")
async def update_pomodoro_settings(payload: dict[str, Any], user: CurrentUser) -> dict[str, Any]:
    _ = user
    return {
        "success": True,
        "data": {
            "focusDurationMinutes": payload.get("focusDurationMinutes", 25),
            "shortBreakDurationMinutes": payload.get("shortBreakDurationMinutes", 5),
            "longBreakDurationMinutes": payload.get("longBreakDurationMinutes", 15),
            "longBreakInterval": payload.get("longBreakInterval", 4),
            "autoStartBreaks": payload.get("autoStartBreaks", False),
            "autoStartPomodoros": payload.get("autoStartPomodoros", False),
            "soundEnabled": payload.get("soundEnabled", True),
            "notificationsEnabled": payload.get("notificationsEnabled", True),
        },
    }


@router.get("/bookmarks")
async def list_bookmarks(
    db: DB,
    user: CurrentUser,
    course_id: Annotated[str | None, Query(alias="courseId")] = None,
    sort_by: Annotated[str | None, Query(alias="sortBy")] = None,
    search: str | None = None,
) -> dict[str, Any]:
    query = (
        select(StudyBookmark, Document, Course)
        .outerjoin(Document, StudyBookmark.resource_id == Document.id)
        .outerjoin(Course, Document.course_id == Course.id)
        .where(StudyBookmark.user_id == user.id)
    )
    if course_id and course_id != "all":
        query = query.where(Document.course_id == course_id)
    if search and search.strip():
        from app.core.search_utils import sql_ilike_unaccent
        kw = search.strip()
        query = query.where(
            or_(
                sql_ilike_unaccent(func.coalesce(StudyBookmark.note, ""), kw),
                sql_ilike_unaccent(func.coalesce(Document.title, ""), kw),
            )
        )
    if sort_by == "time":
        query = query.order_by(StudyBookmark.position_seconds.asc())
    else:
        query = query.order_by(StudyBookmark.created_at.desc())
    results = (await db.execute(query)).all()

    data = []
    for b, doc, course in results:
        pos = b.position_seconds
        mins = pos // 60
        secs = pos % 60
        timecode = f"{mins:02d}:{secs:02d}"
        doc_title = doc.title if doc else "Video"
        c_id = (course.id if course else (doc.course_id if doc else "general")) or "general"
        c_name = (course.name if course else "Chung") or "Chung"
        c_code = (course.code if course else c_id) or c_id
        dur = (doc.duration_seconds if doc else 600) or 600
        created = b.created_at.isoformat() if b.created_at else datetime.now(UTC).isoformat()
        lbl = b.note or "Điểm ghi nhớ"

        data.append(
            {
                "id": str(b.id),
                "resourceId": b.resource_id,
                "videoId": b.resource_id,
                "positionSeconds": pos,
                "timeSeconds": pos,
                "timecode": timecode,
                "note": b.note,
                "label": lbl,
                "documentTitle": doc_title,
                "courseId": c_id,
                "courseName": c_name,
                "courseShortName": c_code,
                "durationSeconds": dur,
                "createdAt": created,
            }
        )

    return {"success": True, "data": data}


@router.post("/bookmarks")
async def create_bookmark(payload: dict[str, Any], db: DB, user: CurrentUser) -> dict[str, Any]:
    resource_id = str(payload.get("resourceId") or payload.get("videoId") or "").strip()
    if not resource_id:
        raise APIError(422, "RESOURCE_REQUIRED", "resourceId hoặc videoId là bắt buộc.")
    pos = (
        payload.get("positionSeconds")
        if payload.get("positionSeconds") is not None
        else payload.get("timeSeconds")
    )
    if pos is None:
        raise APIError(422, "POSITION_REQUIRED", "positionSeconds hoặc timeSeconds là bắt buộc.")
    try:
        pos_int = int(pos)
    except (TypeError, ValueError) as exc:
        raise APIError(422, "INVALID_POSITION", "positionSeconds phải là số nguyên.") from exc
    if pos_int < 0:
        raise APIError(422, "INVALID_POSITION", "Vị trí bookmark không được âm.")

    doc = await db.scalar(select(Document).where(Document.id == resource_id))
    if doc and doc.duration_seconds and pos_int > doc.duration_seconds:
        raise APIError(
            422,
            "INVALID_POSITION",
            f"Vị trí bookmark vượt quá thời lượng tài liệu ({doc.duration_seconds}s).",
        )

    note_text = payload.get("note") or payload.get("label")
    row = StudyBookmark(
        user_id=user.id,
        resource_id=resource_id,
        position_seconds=pos_int,
        note=str(note_text)[:2000] if note_text is not None else None,
    )
    db.add(row)
    await db.commit()
    return {
        "success": True,
        "data": {
            "id": str(row.id),
            "resourceId": row.resource_id,
            "videoId": row.resource_id,
            "positionSeconds": row.position_seconds,
            "timeSeconds": row.position_seconds,
            "note": row.note,
            "label": row.note or "Điểm ghi nhớ",
        },
    }


@router.patch("/bookmarks/{bookmark_id}")
async def update_bookmark(
    bookmark_id: str, payload: dict[str, Any], db: DB, user: CurrentUser
) -> dict[str, Any]:
    row = await db.scalar(
        select(StudyBookmark).where(StudyBookmark.id == _uuid(bookmark_id, "bookmarkId"))
    )
    if row is None or row.user_id != user.id:
        raise APIError(404, "BOOKMARK_NOT_FOUND", "Không tìm thấy bookmark.")
    if "positionSeconds" in payload or "timeSeconds" in payload:
        raw_pos = (
            payload.get("positionSeconds")
            if "positionSeconds" in payload
            else payload.get("timeSeconds")
        )
        if raw_pos is None:
            raise APIError(422, "INVALID_POSITION", "positionSeconds không được rỗng.")
        try:
            pos_int = int(str(raw_pos))
        except (TypeError, ValueError) as exc:
            raise APIError(422, "INVALID_POSITION", "positionSeconds phải là số nguyên.") from exc
        if pos_int < 0:
            raise APIError(422, "INVALID_POSITION", "Vị trí bookmark không được âm.")
        doc = await db.scalar(select(Document).where(Document.id == row.resource_id))
        if doc and doc.duration_seconds and pos_int > doc.duration_seconds:
            raise APIError(
                422,
                "INVALID_POSITION",
                f"Vị trí bookmark vượt quá thời lượng tài liệu ({doc.duration_seconds}s).",
            )
        row.position_seconds = pos_int
    if "note" in payload or "label" in payload:
        note_val = payload.get("note") or payload.get("label")
        row.note = str(note_val)[:2000] if note_val is not None else None
    await db.commit()
    return {
        "success": True,
        "data": {
            "id": str(row.id),
            "resourceId": row.resource_id,
            "videoId": row.resource_id,
            "positionSeconds": row.position_seconds,
            "timeSeconds": row.position_seconds,
            "note": row.note,
            "label": row.note or "Điểm ghi nhớ",
        },
    }


@router.delete("/bookmarks/{bookmark_id}")
async def delete_bookmark(bookmark_id: str, db: DB, user: CurrentUser) -> dict[str, Any]:
    row = await db.scalar(
        select(StudyBookmark).where(StudyBookmark.id == _uuid(bookmark_id, "bookmarkId"))
    )
    if row is None or row.user_id != user.id:
        raise APIError(404, "BOOKMARK_NOT_FOUND", "Không tìm thấy bookmark.")
    await db.delete(row)
    await db.commit()
    return {"success": True, "data": {"deleted": True}}
