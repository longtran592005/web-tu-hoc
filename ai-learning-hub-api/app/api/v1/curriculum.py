"""Curriculum Tracks, Modules, Onboarding, Placement, and Weekly Roadmap Router."""

from __future__ import annotations

import math
import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.api.deps import DB, CurrentUser
from app.core.errors import APIError
from app.models.curriculum import (
    CurriculumItemRecord,
    CurriculumModule,
    CurriculumModulePrerequisite,
    CurriculumModuleResource,
    CurriculumModuleWeek,
    CurriculumResourceSet,
    CurriculumResourceUnit,
    CurriculumTrack,
    CurriculumTrackModule,
    CurriculumUserEnrollment,
    CurriculumUserItemProgress,
    CurriculumUserModulePref,
    CurriculumVersionRecord,
    CurriculumWeekItem,
    CurriculumWeekResource,
    CurriculumWeekUnitMap,
)
from app.models.program import StudentProgramEnrollment
from app.models.models import (
    AuditLog,
    CodeProblemRecord,
    CodeSubmissionRecord,
    Course,
    Flashcard,
    QuizQuestion,
    TeacherAssignment,
    User,
)
from app.services.curriculum_shortening import (
    calculate_track_shortening,
)
from app.services.curriculum_structure import (
    compute_week_durations,
)

router = APIRouter(prefix="/curriculum", tags=["curriculum"])


# ---------------- SCHEMAS ----------------


class EnrollTrackPayload(BaseModel):
    trackId: str = Field(..., min_length=1)
    weeklyHours: int = Field(8, ge=4, le=40)
    startDate: datetime | None = None
    skippedModuleIds: list[str] = Field(default_factory=list)
    condensedModuleIds: list[str] = Field(default_factory=list)
    placementResultId: str | None = None


class PatchEnrollmentPayload(BaseModel):
    weeklyHours: int | None = Field(None, ge=4, le=40)
    status: str | None = Field(None, pattern="^(active|paused|archived|completed)$")


class CompleteItemPayload(BaseModel):
    enrollmentId: str | None = Field(default=None)
    timeSpentSeconds: int = Field(0, ge=0)
    score: float | None = Field(None, ge=0.0, le=100.0)
    payload: dict[str, Any] = Field(default_factory=dict)


class EvaluatePlacementPayload(BaseModel):
    trackId: str = Field(..., min_length=1)
    weeklyHours: int = Field(8, ge=4, le=40)
    answers: list[dict[str, Any]] | dict[str, Any] = Field(default_factory=list)
    knownSkills: list[str] = Field(default_factory=list)
    knownConcepts: list[str] = Field(default_factory=list)


class UserModulePrefPayload(BaseModel):
    videoSetId: str | None = None
    textbookSetId: str | None = None


class CurriculumItemCreatePayload(BaseModel):
    weekNumber: int = Field(..., ge=1, le=52)
    blockType: str = Field(..., pattern="^(learning|practice)$")
    itemType: str = Field(...)
    itemId: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    ord: int | None = None
    dueDayOfWeek: int | None = Field(None, ge=1, le=7)
    unlockAt: datetime | None = None
    isRequired: bool = True
    estimatedMinutes: int = Field(30, ge=1, le=300)
    customMetadata: dict[str, Any] = Field(default_factory=dict)


class CurriculumItemUpdatePayload(BaseModel):
    title: str | None = None
    blockType: str | None = Field(None, pattern="^(learning|practice)$")
    ord: int | None = None
    dueDayOfWeek: int | None = Field(None, ge=1, le=7)
    unlockAt: datetime | None = None
    isRequired: bool | None = None
    estimatedMinutes: int | None = Field(None, ge=1, le=300)
    customMetadata: dict[str, Any] | None = None


class CurriculumReorderItem(BaseModel):
    id: str
    ord: int
    blockType: str
    weekNumber: int


class CurriculumReorderPayload(BaseModel):
    items: list[CurriculumReorderItem]


class CurriculumPublishPayload(BaseModel):
    changelog: str = Field("", max_length=1000)


# ---------------- ENDPOINTS ----------------


@router.get("/tracks")
async def list_tracks(db: DB) -> list[dict[str, Any]]:
    """Danh sách 12 lĩnh vực đào tạo chuẩn CNTT."""
    stmt = (
        select(CurriculumTrack)
        .options(selectinload(CurriculumTrack.track_modules).selectinload(CurriculumTrackModule.module))
        .order_by(CurriculumTrack.difficulty, CurriculumTrack.title)
    )
    tracks = (await db.scalars(stmt)).all()

    result = []
    for t in tracks:
        modules = [tm.module for tm in t.track_modules if tm.module]
        result.append({
            "id": t.id,
            "code": t.code,
            "title": t.title,
            "description": t.description,
            "roles": t.roles,
            "learningOutcomes": t.learning_outcomes,
            "difficulty": t.difficulty,
            "prerequisites": t.prerequisites,
            "standardWeeks": t.standard_weeks,
            "moduleCount": len(modules),
            "totalEstimatedHours": t.standard_weeks * 8,
            "isSample": t.is_sample,
        })
    return result


@router.get("/tracks/{track_id}")
async def get_track_detail(track_id: str, db: DB) -> dict[str, Any]:
    """Chi tiết một lĩnh vực: danh sách học phần, tuần học, khái niệm và dự án cuối khóa."""
    stmt = (
        select(CurriculumTrack)
        .where(or_(CurriculumTrack.id == track_id, CurriculumTrack.code == track_id.upper()))
        .options(
            selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.concepts),
            selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.items)
            .selectinload(CurriculumWeekItem.sources),
        )
    )
    track = (await db.scalar(stmt))
    if not track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lĩnh vực đào tạo.")

    modules_payload = []
    for tm in track.track_modules:
        m = tm.module
        if not m:
            continue
        weeks_payload = []
        for w in m.weeks:
            weeks_payload.append({
                "id": str(w.id),
                "weekNo": w.week_no,
                "title": w.title,
                "objectives": w.objectives,
                "estimatedHours": w.estimated_hours,
                "concepts": [c.concept_id for c in w.concepts],
                "itemsCount": len(w.items),
            })
        modules_payload.append({
            "id": m.id,
            "code": m.code,
            "title": m.title,
            "description": m.description,
            "isShared": m.is_shared,
            "isRequired": tm.is_required,
            "orderIndex": tm.order_index,
            "totalWeeks": m.total_weeks,
            "weeks": weeks_payload,
        })

    return {
        "id": track.id,
        "code": track.code,
        "title": track.title,
        "description": track.description,
        "roles": track.roles,
        "learningOutcomes": track.learning_outcomes,
        "difficulty": track.difficulty,
        "prerequisites": track.prerequisites,
        "finalProject": track.final_project,
        "standardWeeks": track.standard_weeks,
        "modules": modules_payload,
    }


@router.get("/enrollments/me")
async def list_my_enrollments(current_user: CurrentUser, db: DB) -> list[dict[str, Any]]:
    """Danh sách các lộ trình người dùng hiện tại đang đăng ký."""
    stmt = (
        select(CurriculumUserEnrollment)
        .where(CurriculumUserEnrollment.user_id == current_user.id)
        .options(
            selectinload(CurriculumUserEnrollment.track)
            .selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module),
            selectinload(CurriculumUserEnrollment.item_progresses),
        )
        .order_by(CurriculumUserEnrollment.created_at.desc())
    )
    enrollments = (await db.scalars(stmt)).all()

    # Tính toán các học phần nền tảng đã hoàn thành trên bất kỳ lộ trình nào của user
    completed_shared_modules: set[str] = set()
    for enr in enrollments:
        if enr.track:
            for tm in enr.track.track_modules:
                if tm.module and tm.module.is_shared:
                    # Kiểm tra xem các item của module này đã hoàn thành chưa
                    # Tạm thời coi là hoàn thành nếu có trong skipped hoặc completed
                    if tm.module.code in (enr.skipped_module_ids or []):
                        completed_shared_modules.add(tm.module.code)

    from app.models.field import StudentPathOverride  # noqa: PLC0415

    all_overrides = (
        await db.scalars(
            select(StudentPathOverride)
            .where(StudentPathOverride.user_id == current_user.id)
            .order_by(StudentPathOverride.created_at.asc())
        )
    ).all()
    removed_by_track: dict[str, set[str]] = {}
    for ov in all_overrides:
        s = removed_by_track.setdefault(ov.track_id, set())
        if ov.action == "remove":
            s.add(ov.module_code)
        elif ov.action == "reset":
            s.discard(ov.module_code)

    results = []
    for enr in enrollments:
        removed_codes = removed_by_track.get(enr.track_id, set())
        completed_items = sum(1 for p in enr.item_progresses if p.status == "completed")
        total_items_in_track = (
            sum(
                tm.module.total_weeks * 4
                for tm in enr.track.track_modules
                if tm.module and tm.module.code not in removed_codes
            )
            if enr.track
            else 1
        )
        progress_pct = min(100.0, round((completed_items / max(1, total_items_in_track)) * 100.0, 1))

        # Tính tuần hiện tại ước lượng
        current_week = max(1, math.ceil(completed_items / 4)) if completed_items > 0 else 1

        results.append({
            "id": str(enr.id),
            "trackId": enr.track_id,
            "trackCode": enr.track.code if enr.track else "",
            "trackTitle": enr.track.title if enr.track else "",
            "status": enr.status,
            "weeklyHours": enr.weekly_hours,
            "startDate": enr.start_date.isoformat(),
            "standardWeeks": enr.track.standard_weeks if enr.track else 0,
            "savedWeeks": enr.saved_weeks,
            "skippedModuleIds": enr.skipped_module_ids or [],
            "condensedModuleIds": enr.condensed_module_ids or [],
            "completedItemsCount": completed_items,
            "progressPercentage": progress_pct,
            "currentWeek": current_week,
            "createdAt": enr.created_at.isoformat(),
        })

    return results


@router.post("/enrollments", status_code=status.HTTP_201_CREATED)
async def enroll_track(
    payload: EnrollTrackPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Đăng ký lộ trình lĩnh vực mới. Giới hạn tối đa 2 lộ trình hoạt động (active)."""
    # 1. Kiểm tra số lượng lộ trình đang active
    active_stmt = select(func.count(CurriculumUserEnrollment.id)).where(
        CurriculumUserEnrollment.user_id == current_user.id,
        CurriculumUserEnrollment.status == "active",
    )
    active_count = await db.scalar(active_stmt) or 0
    if active_count >= 2:
        raise APIError(
            409,
            "MAX_ACTIVE_TRACKS_EXCEEDED",
            "Bạn chỉ có thể theo học tối đa 2 lộ trình cùng lúc. Vui lòng tạm dừng hoặc lưu trữ một lộ trình trước khi thêm mới.",
        )

    # 2. Kiểm tra xem đã đăng ký lộ trình này chưa
    track = await db.scalar(
        select(CurriculumTrack).where(
            or_(CurriculumTrack.id == payload.trackId, CurriculumTrack.code == payload.trackId.upper())
        )
    )
    if not track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lĩnh vực đào tạo.")

    existing_enr = await db.scalar(
        select(CurriculumUserEnrollment).where(
            CurriculumUserEnrollment.user_id == current_user.id,
            CurriculumUserEnrollment.track_id == track.id,
        )
    )
    if existing_enr:
        if existing_enr.status != "active":
            existing_enr.status = "active"
            existing_enr.weekly_hours = payload.weeklyHours
            await db.flush()
            return {"id": str(existing_enr.id), "status": existing_enr.status, "message": "Đã kích hoạt lại lộ trình."}
        raise HTTPException(status_code=400, detail="Bạn đã đăng ký lĩnh vực này rồi.")

    placement_uuid = None
    if payload.placementResultId:
        try:
            placement_uuid = uuid.UUID(payload.placementResultId)
        except ValueError:
            pass

    enrollment = CurriculumUserEnrollment(
        id=uuid.uuid4(),
        user_id=current_user.id,
        track_id=track.id,
        status="active",
        weekly_hours=payload.weeklyHours,
        start_date=payload.startDate or datetime.now(UTC),
        placement_result_id=placement_uuid,
        skipped_module_ids=payload.skippedModuleIds,
        condensed_module_ids=payload.condensedModuleIds,
        saved_weeks=len(payload.skippedModuleIds) * 3 + len(payload.condensedModuleIds) * 1,
        is_sample=False,
    )
    db.add(enrollment)
    await db.flush()

    return {
        "id": str(enrollment.id),
        "trackId": track.id,
        "trackTitle": track.title,
        "status": enrollment.status,
        "weeklyHours": enrollment.weekly_hours,
        "savedWeeks": enrollment.saved_weeks,
    }


@router.patch("/enrollments/{enrollment_id}")
async def patch_enrollment(
    enrollment_id: str,
    payload: PatchEnrollmentPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Cập nhật giờ/tuần hoặc trạng thái lộ trình (active, paused, archived)."""
    try:
        e_uuid = uuid.UUID(enrollment_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Lộ trình không hợp lệ.")

    enr = await db.scalar(
        select(CurriculumUserEnrollment).where(
            CurriculumUserEnrollment.id == e_uuid,
        )
    )
    if not enr:
        raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình đăng ký.")

    if enr.user_id != current_user.id and current_user.role == "student":
        raise APIError(status.HTTP_403_FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập lộ trình của sinh viên khác.")

    if payload.status:
        # Nếu đổi sang active, kiểm tra giới hạn 2
        if payload.status == "active" and enr.status != "active":
            active_count = (
                await db.scalar(
                    select(func.count(CurriculumUserEnrollment.id)).where(
                        CurriculumUserEnrollment.user_id == current_user.id,
                        CurriculumUserEnrollment.status == "active",
                    )
                )
                or 0
            )
            if active_count >= 2:
                raise APIError(
                    409,
                    "MAX_ACTIVE_TRACKS_EXCEEDED",
                    "Bạn chỉ có thể có tối đa 2 lộ trình hoạt động cùng lúc. Vui lòng tạm dừng một lộ trình khác.",
                )
        enr.status = payload.status

    if payload.weeklyHours is not None:
        enr.weekly_hours = payload.weeklyHours

    await db.flush()
    return {
        "id": str(enr.id),
        "status": enr.status,
        "weeklyHours": enr.weekly_hours,
    }


class GenerateCurriculumRoadmapPayload(BaseModel):
    skippedModuleIds: list[str] = Field(default_factory=list)
    condensedModuleIds: list[str] = Field(default_factory=list)
    weakConceptIds: list[str] = Field(default_factory=list)
    recalculate: bool = False


@router.post("/enrollments/{enrollment_id}/generate")
async def generate_curriculum_roadmap(
    enrollment_id: str,
    current_user: CurrentUser,
    db: DB,
    payload: GenerateCurriculumRoadmapPayload | None = None,
) -> dict[str, Any]:
    """Tạo / Tái sinh lộ trình học chuẩn theo CURRICULUM-3 từ curriculum catalog.
    
    Áp dụng kết quả kiểm tra đầu vào (bỏ qua / rút gọn học phần) và khái niệm còn yếu.
    Mỗi tuần học bắt buộc tuân theo cấu trúc: HỌC (>= 60%) trước, ÔN TẬP & THỰC HÀNH (<= 40%) sau.
    """
    try:
        e_uuid = uuid.UUID(enrollment_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Lộ trình không hợp lệ.")

    stmt = (
        select(CurriculumUserEnrollment)
        .where(CurriculumUserEnrollment.id == e_uuid)
        .options(
            selectinload(CurriculumUserEnrollment.track)
            .selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.items)
            .selectinload(CurriculumWeekItem.sources),
            selectinload(CurriculumUserEnrollment.track)
            .selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.resources)
            .selectinload(CurriculumWeekResource.resource),
            selectinload(CurriculumUserEnrollment.item_progresses),
        )
    )
    enr = await db.scalar(stmt)
    if not enr or not enr.track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình.")

    if enr.user_id != current_user.id and current_user.role == "student":
        raise APIError(status.HTTP_403_FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập lộ trình của sinh viên khác.")

    # Cập nhật kết quả rút gọn nếu có payload
    if payload:
        if payload.skippedModuleIds:
            enr.skipped_module_ids = payload.skippedModuleIds
        if payload.condensedModuleIds:
            enr.condensed_module_ids = payload.condensedModuleIds
        enr.saved_weeks = len(enr.skipped_module_ids or []) * 3 + len(enr.condensed_module_ids or []) * 1
        await db.flush()

    skipped_set = set(enr.skipped_module_ids or [])
    condensed_set = set(enr.condensed_module_ids or [])
    weak_concepts_set = set(payload.weakConceptIds if payload else [])

    # Duyệt và sinh tuyến tuần học chuẩn
    generated_modules = []
    global_week_counter = 1
    total_learning_minutes = 0
    total_practice_minutes = 0

    for tm in enr.track.track_modules:
        m = tm.module
        if not m:
            continue

        mod_code = m.code
        is_skipped = mod_code in skipped_set
        is_condensed = mod_code in condensed_set

        mod_weeks_payload = []
        for w in m.weeks:
            # Nếu học phần bị BỎ QUA: chỉ còn 1 tuần làm bài kiểm tra xác nhận
            if is_skipped and w.week_no > 1:
                continue

            week_items = []
            for it in w.items:
                itype = it.item_type
                # Định nghĩa thời lượng ước tính chuẩn theo quy tắc CURRICULUM-3
                duration = 30 if itype == "lecture" else (25 if itype == "video" else (15 if itype in ("flashcard_deck", "quiz") else 35))
                week_items.append({
                    "id": str(it.id),
                    "orderIndex": it.order_index,
                    "itemType": itype,
                    "title": it.title,
                    "description": it.description,
                    "durationMinutes": duration,
                    "refType": it.ref_type,
                    "refId": it.ref_id,
                })

            # Bổ sung tối đa 2 mục bù điểm yếu nếu tuần có khái niệm yếu
            if weak_concepts_set:
                remedy_count = 0
                for c_id in weak_concepts_set:
                    if remedy_count >= 2:
                        break
                    week_items.append({
                        "id": f"remedy_{mod_code.lower()}_w{w.week_no}_{remedy_count+1}",
                        "orderIndex": 90 + remedy_count,
                        "itemType": "weakness_remedy",
                        "title": f"Ôn lại phần còn yếu: Khái niệm {c_id}",
                        "description": "Bài tập bổ trợ củng cố điểm yếu phát hiện từ bài kiểm tra đầu vào.",
                        "durationMinutes": 15,
                        "isWeaknessRemedy": True,
                        "refType": "quiz",
                        "refId": f"ref_{mod_code.lower()}_remedy_{c_id}",
                    })
                    remedy_count += 1

            # Sắp xếp và phân bổ thời lượng chuẩn: HỌC trước, ÔN sau
            learning_items = [it for it in week_items if it["itemType"] in ("lecture", "video", "reading")]
            practice_items = [it for it in week_items if it["itemType"] not in ("lecture", "video", "reading")]
            ordered_items = learning_items + practice_items

            # Gán lại orderIndex tuần tự
            for idx, it in enumerate(ordered_items, 1):
                it["orderIndex"] = idx

            week_durations = compute_week_durations(ordered_items)
            total_learning_minutes += week_durations["learningMinutes"]
            total_practice_minutes += week_durations["practiceMinutes"]

            mod_weeks_payload.append({
                "globalWeekNo": global_week_counter,
                "weekNoInModule": w.week_no,
                "title": w.title,
                "objectives": w.objectives,
                "itemsCount": len(ordered_items),
                "durations": week_durations,
                "items": ordered_items,
            })
            global_week_counter += 1

        generated_modules.append({
            "moduleCode": m.code,
            "moduleTitle": m.title,
            "status": "skipped" if is_skipped else ("accelerated" if is_condensed else "full"),
            "weeks": mod_weeks_payload,
        })

    return {
        "enrollmentId": str(enr.id),
        "trackCode": enr.track.code,
        "trackTitle": enr.track.title,
        "status": enr.status,
        "weeklyHours": enr.weekly_hours,
        "savedWeeks": enr.saved_weeks,
        "totalWeeks": global_week_counter - 1,
        "totalLearningMinutes": total_learning_minutes,
        "totalPracticeMinutes": total_practice_minutes,
        "overallLearningPercent": round(total_learning_minutes / (total_learning_minutes + total_practice_minutes) * 100, 1) if (total_learning_minutes + total_practice_minutes) > 0 else 0,
        "modules": generated_modules,
    }


@router.get("/enrollments/{enrollment_id}/weeks")
async def list_enrollment_weeks(
    enrollment_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Danh sách các tuần học của lộ trình kèm trạng thái mở khóa và hoàn thành."""
    try:
        e_uuid = uuid.UUID(enrollment_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Lộ trình không hợp lệ.")

    stmt = (
        select(CurriculumUserEnrollment)
        .where(
            CurriculumUserEnrollment.id == e_uuid,
        )
        .options(
            selectinload(CurriculumUserEnrollment.track)
            .selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.items),
            selectinload(CurriculumUserEnrollment.item_progresses),
        )
    )
    enr = await db.scalar(stmt)
    if not enr or not enr.track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình.")

    if enr.user_id != current_user.id and current_user.role == "student":
        raise APIError(status.HTTP_403_FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập lộ trình của sinh viên khác.")

    completed_item_ids = {p.item_id for p in enr.item_progresses if p.status == "completed"}

    # Duyệt tuần theo thứ tự học phần
    linear_weeks = []
    global_week_counter = 1

    for tm in enr.track.track_modules:
        m = tm.module
        if not m:
            continue
        is_skipped = m.code in (enr.skipped_module_ids or [])
        is_condensed = m.code in (enr.condensed_module_ids or [])

        for w in m.weeks:
            total_items = len(w.items)
            done_items = sum(1 for item in w.items if item.id in completed_item_ids)
            is_week_done = done_items >= total_items if total_items > 0 else False

            status_label = "completed" if is_week_done else ("skipped" if is_skipped else "available")

            linear_weeks.append({
                "globalWeekNo": global_week_counter,
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "isShared": m.is_shared,
                "weekNo": w.week_no,
                "weekTitle": w.title,
                "totalItems": total_items,
                "completedItems": done_items,
                "status": status_label,
                "isSkipped": is_skipped,
                "isCondensed": is_condensed,
            })
            global_week_counter += 1

    return {
        "enrollmentId": str(enr.id),
        "trackCode": enr.track.code,
        "trackTitle": enr.track.title,
        "weeklyHours": enr.weekly_hours,
        "savedWeeks": enr.saved_weeks,
        "weeks": linear_weeks,
    }


@router.get("/enrollments/{enrollment_id}/weeks/{week_no}")
async def get_week_detail(
    enrollment_id: str,
    week_no: int,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Chi tiết tuần học cụ thể: mục tiêu, khái niệm, và 5 mục học theo đúng thứ tự."""
    try:
        e_uuid = uuid.UUID(enrollment_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Lộ trình không hợp lệ.")

    stmt = (
        select(CurriculumUserEnrollment)
        .where(
            CurriculumUserEnrollment.id == e_uuid,
        )
        .options(
            selectinload(CurriculumUserEnrollment.track)
            .selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.concepts),
            selectinload(CurriculumUserEnrollment.track)
            .selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.items)
            .selectinload(CurriculumWeekItem.sources),
            selectinload(CurriculumUserEnrollment.track)
            .selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.resources)
            .selectinload(CurriculumWeekResource.resource),
            selectinload(CurriculumUserEnrollment.item_progresses),
        )
    )
    enr = await db.scalar(stmt)
    if not enr or not enr.track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình.")

    if enr.user_id != current_user.id and current_user.role == "student":
        raise APIError(status.HTTP_403_FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập lộ trình của sinh viên khác.")

    # Tìm tuần thứ `week_no` trên toàn bộ tuyến tuần của track
    target_week = None
    target_module = None
    counter = 1

    for tm in enr.track.track_modules:
        m = tm.module
        if not m:
            continue
        for w in m.weeks:
            if counter == week_no:
                target_week = w
                target_module = m
                break
            counter += 1
        if target_week:
            break

    if not target_week or not target_module:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy tuần thứ {week_no}.")

    progress_by_item = {p.item_id: p for p in enr.item_progresses}

    items_payload = []
    for item in target_week.items:
        prog = progress_by_item.get(item.id)
        sources_payload = [
            {
                "id": str(s.id),
                "url": s.url,
                "title": s.title,
                "publisher": s.publisher,
                "sourceType": s.source_type,
                "license": s.license,
                "status": s.status,
            }
            for s in item.sources
        ]
        itype = item.item_type
        duration = 30 if itype == "lecture" else (25 if itype == "video" else (15 if itype in ("flashcard_deck", "quiz") else (35 if itype in ("code", "lab") else 60)))
        items_payload.append({
            "id": str(item.id),
            "orderIndex": item.order_index,
            "itemType": itype,
            "title": item.title,
            "description": item.description,
            "durationMinutes": duration,
            "refType": item.ref_type,
            "refId": item.ref_id,
            "payload": item.payload,
            "status": prog.status if prog else "not_started",
            "score": prog.score if prog else None,
            "completedAt": prog.completed_at.isoformat() if prog and prog.completed_at else None,
            "sources": sources_payload,
        })

    # Sắp xếp chuẩn CURRICULUM-3: BÀI GIẢNG -> VIDEO/GIÁO TRÌNH -> FLASHCARD -> TRẮC NGHIỆM -> CODE/LAB -> TỰ LUẬN
    type_priority = {
        "lecture": 1,
        "video": 2,
        "reading": 3,
        "flashcard_deck": 4,
        "quiz": 5,
        "code": 6,
        "lab": 7,
        "essay": 8,
        "weakness_remedy": 9,
    }
    items_payload.sort(key=lambda x: (type_priority.get(x["itemType"], 10), x["orderIndex"]))
    for idx, it in enumerate(items_payload, 1):
        it["orderIndex"] = idx

    week_durations = compute_week_durations(items_payload)

    week_resources_payload = [
        {
            "id": str(wr.id),
            "locator": wr.locator,
            "role": wr.role,
            "matchScore": wr.match_score,
            "matchedKeywords": wr.matched_keywords,
            "resource": {
                "id": str(wr.resource.id),
                "kind": wr.resource.kind,
                "title": wr.resource.title,
                "author": wr.resource.author,
                "url": wr.resource.url,
                "license": wr.resource.license,
                "language": wr.resource.language,
            } if wr.resource else None,
        }
        for wr in (target_week.resources or [])
    ]

    # Nguồn học liệu từ khung ResourceSets (CUR-6)
    w_map_stmt = (
        select(CurriculumWeekUnitMap)
        .where(CurriculumWeekUnitMap.week_id == target_week.id)
        .options(
            selectinload(CurriculumWeekUnitMap.resource_set).selectinload(CurriculumResourceSet.units)
        )
    )
    week_mappings = (await db.scalars(w_map_stmt)).all()

    pref_stmt = select(CurriculumUserModulePref).where(
        CurriculumUserModulePref.enrollment_id == enr.id,
        CurriculumUserModulePref.module_id == target_module.id,
    )
    user_pref = await db.scalar(pref_stmt)
    selected_video_set_id = str(user_pref.video_set_id) if user_pref and user_pref.video_set_id else None
    selected_textbook_set_id = str(user_pref.textbook_set_id) if user_pref and user_pref.textbook_set_id else None

    # Phân nhóm đơn vị học liệu active theo preference (hoặc default)
    active_units_payload = []
    alternative_sources_payload = []

    for wm in week_mappings:
        r_set = wm.resource_set
        if not r_set:
            continue
        set_id_str = str(r_set.id)
        # Lấy units trong dải [unit_from, unit_to]
        mapped_units = [
            {
                "id": str(u.id),
                "ord": u.ord,
                "kind": u.kind,
                "title": u.title,
                "locator": u.locator,
                "durationSeconds": u.duration_seconds,
                "verified": u.verified,
                "embeddable": u.embeddable,
            }
            for u in sorted(r_set.units, key=lambda x: x.ord)
            if wm.unit_from <= u.ord <= wm.unit_to
        ]

        is_selected = (
            (r_set.kind == "video_series" and selected_video_set_id == set_id_str)
            or (r_set.kind in ("textbook", "system_textbook", "docs") and selected_textbook_set_id == set_id_str)
            or (not selected_video_set_id and r_set.kind == "video_series" and r_set.is_default)
            or (not selected_textbook_set_id and r_set.kind in ("textbook", "system_textbook", "docs") and r_set.is_default)
        )

        source_info = {
            "setId": set_id_str,
            "kind": r_set.kind,
            "title": r_set.title,
            "creator": r_set.creator,
            "publisher": r_set.publisher,
            "url": r_set.url,
            "language": r_set.language,
            "license": r_set.license,
            "role": wm.role,
            "rationale": wm.rationale,
            "units": mapped_units,
            "isSelected": is_selected,
        }

        if is_selected:
            active_units_payload.append(source_info)
        else:
            alternative_sources_payload.append(source_info)

    # Dynamic curriculum items (CUR-9: Two Blocks HỌC & ÔN TẬP / THỰC HÀNH)
    c_items_stmt = (
        select(CurriculumItemRecord)
        .where(
            CurriculumItemRecord.module_code == target_module.code,
            CurriculumItemRecord.week_number == target_week.week_no,
        )
        .order_by(CurriculumItemRecord.ord)
    )
    c_items = (await db.scalars(c_items_stmt)).all()

    accepted_prob_ids: set[str] = set()
    accepted_stmt = select(CodeSubmissionRecord.problem_id).where(
        CodeSubmissionRecord.user_id == current_user.id,
        CodeSubmissionRecord.status == "accepted",
    )
    for row in (await db.scalars(accepted_stmt)).all():
        accepted_prob_ids.add(str(row))

    completed_item_ids = {str(p.item_id) for p in enr.item_progresses if p.status == "completed"}

    dynamic_learning = []
    dynamic_practice = []
    for ci in c_items:
        is_done = False
        if ci.item_type == "code_problem":
            is_done = ci.item_id in accepted_prob_ids
        else:
            is_done = str(ci.id) in completed_item_ids or ci.item_id in completed_item_ids

        ci_payload = {
            "id": str(ci.id),
            "itemId": ci.item_id,
            "title": ci.title,
            "itemType": ci.item_type,
            "blockType": ci.block_type,
            "ord": ci.ord,
            "dueDayOfWeek": ci.due_day_of_week,
            "unlockAt": ci.unlock_at.isoformat() if ci.unlock_at else None,
            "isRequired": ci.is_required,
            "estimatedMinutes": ci.estimated_minutes,
            "customMetadata": ci.custom_metadata,
            "status": "completed" if is_done else "not_started",
        }
        if ci.block_type == "learning":
            dynamic_learning.append(ci_payload)
        else:
            dynamic_practice.append(ci_payload)

    return {
        "enrollmentId": str(enr.id),
        "globalWeekNo": week_no,
        "moduleCode": target_module.code,
        "moduleTitle": target_module.title,
        "weekNoInModule": target_week.week_no,
        "weekTitle": target_week.title,
        "objectives": target_week.objectives,
        "concepts": [c.concept_id for c in target_week.concepts],
        "durations": week_durations,
        "items": items_payload,
        "curriculumBlocks": {
            "learning": dynamic_learning,
            "practice": dynamic_practice,
        },
        "weekResources": week_resources_payload,
        "activeUnits": active_units_payload,
        "alternativeSources": alternative_sources_payload,
        "preferences": {
            "videoSetId": selected_video_set_id,
            "textbookSetId": selected_textbook_set_id,
        },
        "totalWeeksInTrack": counter - 1,
    }


@router.get("/modules/{module_code}/resources")
async def get_module_resources(
    module_code: str,
    db: DB,
    kind: str | None = Query(None, description="Lọc theo loại: video_series, textbook, docs, system_textbook"),
    language: str | None = Query(None, description="Lọc theo ngôn ngữ: vi, en"),
) -> dict[str, Any]:
    """Lấy danh mục học liệu chuẩn (giáo trình, playlist, docs) và quan hệ tiên quyết của học phần."""
    m_stmt = (
        select(CurriculumModule)
        .where(or_(CurriculumModule.code == module_code, CurriculumModule.id == module_code))
        .options(
            selectinload(CurriculumModule.resource_sets).selectinload(CurriculumResourceSet.units),
            selectinload(CurriculumModule.resources),
        )
    )
    mod = await db.scalar(m_stmt)
    if not mod:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy học phần {module_code}.")

    # Tìm tiên quyết
    prereq_stmt = (
        select(CurriculumModulePrerequisite)
        .where(CurriculumModulePrerequisite.to_module_id == mod.id)
        .options(selectinload(CurriculumModulePrerequisite.from_module))
    )
    prereqs = (await db.scalars(prereq_stmt)).all()

    # Lọc resource_sets theo kind và language nếu có
    filtered_sets = mod.resource_sets
    if kind:
        filtered_sets = [s for s in filtered_sets if s.kind == kind]
    if language:
        filtered_sets = [s for s in filtered_sets if s.language == language]

    resources_list = [
        {
            "id": str(s.id),
            "kind": "video_playlist" if s.kind == "video_series" else s.kind,
            "title": s.title,
            "author": s.creator,
            "url": s.url or "",
            "license": s.license or "",
            "language": s.language,
            "httpStatus": s.http_status,
        }
        for s in filtered_sets
    ] if filtered_sets else [
        {
            "id": str(r.id),
            "kind": r.kind,
            "title": r.title,
            "author": r.author,
            "url": r.url,
            "license": r.license,
            "language": r.language,
            "httpStatus": r.http_status,
        }
        for r in mod.resources
    ]

    return {
        "moduleCode": mod.code,
        "moduleTitle": mod.title,
        "description": mod.description,
        "totalWeeks": mod.total_weeks,
        "sets": [
            {
                "id": str(s.id),
                "kind": s.kind,
                "title": s.title,
                "creator": s.creator,
                "publisher": s.publisher,
                "url": s.url,
                "language": s.language,
                "level": s.level,
                "license": s.license,
                "editionYear": s.edition_year,
                "isDefault": s.is_default,
                "numUnits": s.num_units or len(s.units),
                "totalDurationSeconds": s.total_duration_seconds,
                "embeddableRatio": s.embeddable_ratio,
                "qualityNote": s.quality_note,
                "weeksCovered": s.weeks_covered or [],
                "httpStatus": s.http_status,
                "units": [
                    {
                        "id": str(u.id),
                        "ord": u.ord,
                        "kind": u.kind,
                        "title": u.title,
                        "locator": u.locator,
                        "durationSeconds": u.duration_seconds,
                        "verified": u.verified,
                        "embeddable": u.embeddable,
                    }
                    for u in s.units
                ],
            }
            for s in filtered_sets
        ],
        "resources": resources_list,
        "prerequisites": [
            {
                "fromModuleCode": p.from_module.code,
                "fromModuleTitle": p.from_module.title,
                "kind": p.kind,
            }
            for p in prereqs
            if p.from_module
        ],
    }


@router.get("/resource-sets/{set_id}/units")
async def get_resource_set_units(
    set_id: str,
    db: DB,
) -> dict[str, Any]:
    """Lấy danh sách các bài/chương của một bộ tài liệu."""
    try:
        s_uuid = uuid.UUID(set_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bộ tài liệu không hợp lệ.")

    r_set = await db.scalar(
        select(CurriculumResourceSet)
        .where(CurriculumResourceSet.id == s_uuid)
        .options(selectinload(CurriculumResourceSet.units))
    )
    if not r_set:
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ tài liệu.")

    return {
        "setId": str(r_set.id),
        "setTitle": r_set.title,
        "kind": r_set.kind,
        "moduleCode": r_set.module_id,
        "creator": r_set.creator,
        "language": r_set.language,
        "units": [
            {
                "id": str(u.id),
                "ord": u.ord,
                "kind": u.kind,
                "title": u.title,
                "locator": u.locator,
                "durationSeconds": u.duration_seconds,
                "verified": u.verified,
                "embeddable": u.embeddable,
            }
            for u in sorted(r_set.units, key=lambda x: x.ord)
        ],
    }


@router.get("/enrollments/{enrollment_id}/modules/{module_code}/preferences")
async def get_user_module_preferences(
    enrollment_id: str,
    module_code: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Lấy tùy chọn chuỗi video và giáo trình sinh viên đã chọn cho học phần."""
    try:
        e_uuid = uuid.UUID(enrollment_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Lộ trình không hợp lệ.")

    enr = await db.scalar(select(CurriculumUserEnrollment).where(CurriculumUserEnrollment.id == e_uuid))
    if not enr:
        raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình.")
    if enr.user_id != current_user.id and current_user.role == "student":
        raise APIError(status.HTTP_403_FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập lộ trình của sinh viên khác.")

    mod = await db.scalar(
        select(CurriculumModule)
        .where(or_(CurriculumModule.code == module_code, CurriculumModule.id == module_code))
        .options(selectinload(CurriculumModule.resource_sets))
    )
    if not mod:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy học phần {module_code}.")

    pref = await db.scalar(
        select(CurriculumUserModulePref)
        .where(
            CurriculumUserModulePref.enrollment_id == enr.id,
            CurriculumUserModulePref.module_id == mod.id,
        )
        .options(
            selectinload(CurriculumUserModulePref.video_set),
            selectinload(CurriculumUserModulePref.textbook_set),
        )
    )

    # Smart default if not set
    video_set = pref.video_set if pref and pref.video_set else None
    textbook_set = pref.textbook_set if pref and pref.textbook_set else None

    if not video_set:
        candidates = [s for s in mod.resource_sets if s.kind == "video_series"]
        default_candidate = next((s for s in candidates if s.is_default), None)
        vi_candidate = next((s for s in candidates if s.language == "vi"), None)
        video_set = default_candidate or vi_candidate or (candidates[0] if candidates else None)

    if not textbook_set:
        candidates = [s for s in mod.resource_sets if s.kind in ("textbook", "system_textbook", "docs")]
        default_candidate = next((s for s in candidates if s.is_default), None)
        sys_candidate = next((s for s in candidates if s.kind == "system_textbook"), None)
        textbook_set = default_candidate or sys_candidate or (candidates[0] if candidates else None)

    return {
        "enrollmentId": str(enr.id),
        "moduleCode": mod.code,
        "videoSetId": str(video_set.id) if video_set else None,
        "textbookSetId": str(textbook_set.id) if textbook_set else None,
        "videoSet": {
            "id": str(video_set.id),
            "title": video_set.title,
            "creator": video_set.creator,
            "language": video_set.language,
        } if video_set else None,
        "textbookSet": {
            "id": str(textbook_set.id),
            "title": textbook_set.title,
            "creator": textbook_set.creator,
            "kind": textbook_set.kind,
            "language": textbook_set.language,
        } if textbook_set else None,
        "updatedAt": pref.updated_at.isoformat() if pref else None,
    }


@router.put("/enrollments/{enrollment_id}/modules/{module_code}/preferences")
async def update_user_module_preferences(
    enrollment_id: str,
    module_code: str,
    payload: UserModulePrefPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Cập nhật lựa chọn chuỗi video và giáo trình cho học phần."""
    try:
        e_uuid = uuid.UUID(enrollment_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Lộ trình không hợp lệ.")

    enr = await db.scalar(select(CurriculumUserEnrollment).where(CurriculumUserEnrollment.id == e_uuid))
    if not enr:
        raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình.")
    if enr.user_id != current_user.id and current_user.role == "student":
        raise APIError(status.HTTP_403_FORBIDDEN, "FORBIDDEN", "Bạn không có quyền thao tác trên lộ trình của sinh viên khác.")

    mod = await db.scalar(
        select(CurriculumModule).where(or_(CurriculumModule.code == module_code, CurriculumModule.id == module_code))
    )
    if not mod:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy học phần {module_code}.")

    v_set_uuid: uuid.UUID | None = None
    if payload.videoSetId:
        try:
            v_set_uuid = uuid.UUID(payload.videoSetId)
        except ValueError:
            raise HTTPException(status_code=422, detail="videoSetId không hợp lệ.")
        v_set = await db.scalar(select(CurriculumResourceSet).where(CurriculumResourceSet.id == v_set_uuid))
        if not v_set or v_set.module_id != mod.id:
            raise HTTPException(status_code=422, detail="Chuỗi video không thuộc học phần này.")

    t_set_uuid: uuid.UUID | None = None
    if payload.textbookSetId:
        try:
            t_set_uuid = uuid.UUID(payload.textbookSetId)
        except ValueError:
            raise HTTPException(status_code=422, detail="textbookSetId không hợp lệ.")
        t_set = await db.scalar(select(CurriculumResourceSet).where(CurriculumResourceSet.id == t_set_uuid))
        if not t_set or t_set.module_id != mod.id:
            raise HTTPException(status_code=422, detail="Giáo trình không thuộc học phần này.")

    pref = await db.scalar(
        select(CurriculumUserModulePref).where(
            CurriculumUserModulePref.enrollment_id == enr.id,
            CurriculumUserModulePref.module_id == mod.id,
        )
    )
    if not pref:
        pref = CurriculumUserModulePref(
            enrollment_id=enr.id,
            module_id=mod.id,
            video_set_id=v_set_uuid,
            textbook_set_id=t_set_uuid,
        )
        db.add(pref)
    else:
        if payload.videoSetId is not None:
            pref.video_set_id = v_set_uuid
        if payload.textbookSetId is not None:
            pref.textbook_set_id = t_set_uuid

    pref.updated_at = datetime.now(UTC)
    await db.flush()
    await db.commit()

    return {
        "success": True,
        "enrollmentId": str(enr.id),
        "moduleCode": mod.code,
        "videoSetId": str(pref.video_set_id) if pref.video_set_id else None,
        "textbookSetId": str(pref.textbook_set_id) if pref.textbook_set_id else None,
        "updatedAt": pref.updated_at.isoformat(),
    }


@router.get("/enrollments/{enrollment_id}/graph")
async def get_enrollment_graph(
    enrollment_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Cung cấp dữ liệu sơ đồ mạng kiến thức (DAG) của lộ trình đã chọn: các node học phần và cạnh tiên quyết."""
    try:
        e_uuid = uuid.UUID(enrollment_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Lộ trình không hợp lệ.")

    stmt = (
        select(CurriculumUserEnrollment)
        .where(CurriculumUserEnrollment.id == e_uuid)
        .options(
            selectinload(CurriculumUserEnrollment.track)
            .selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
            .selectinload(CurriculumModule.weeks)
            .selectinload(CurriculumModuleWeek.items),
            selectinload(CurriculumUserEnrollment.item_progresses),
        )
    )
    enr = await db.scalar(stmt)
    if not enr or not enr.track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình.")

    if enr.user_id != current_user.id and current_user.role == "student":
        raise APIError(status.HTTP_403_FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập lộ trình của sinh viên khác.")

    completed_items = {p.item_id for p in enr.item_progresses if p.status == "completed"}
    skipped_modules = set(enr.skipped_module_ids or [])

    nodes = []
    module_id_to_code = {}
    track_module_ids = set()

    for tm in enr.track.track_modules:
        m = tm.module
        if not m:
            continue
        track_module_ids.add(m.id)
        module_id_to_code[m.id] = m.code

        all_item_ids = [it.id for w in m.weeks for it in w.items]
        completed_count = sum(1 for it_id in all_item_ids if it_id in completed_items)
        total_items = len(all_item_ids)

        from app.models.field import StudentPathOverride  # noqa: PLC0415

        overrides = (
            await db.scalars(
                select(StudentPathOverride)
                .where(StudentPathOverride.user_id == current_user.id, StudentPathOverride.track_id == enr.track_id)
                .order_by(StudentPathOverride.created_at.asc())
            )
        ).all()
        removed_modules: set[str] = set()
        for ov in overrides:
            if ov.action == "skip":
                skipped_modules.add(ov.module_code)
            elif ov.action == "remove":
                removed_modules.add(ov.module_code)
            elif ov.action == "reset":
                skipped_modules.discard(ov.module_code)
                removed_modules.discard(ov.module_code)

        if m.code in removed_modules:
            mod_status = "removed"
        elif m.code in skipped_modules:
            mod_status = "skipped"
        elif total_items > 0 and completed_count == total_items:
            mod_status = "completed"
        elif completed_count > 0:
            mod_status = "in_progress"
        else:
            mod_status = "not_started"

        nodes.append({
            "id": str(m.id),
            "code": m.code,
            "title": m.title,
            "description": m.description,
            "orderIndex": tm.order_index,
            "isRequired": tm.is_required,
            "totalWeeks": m.total_weeks,
            "estimatedHours": sum(w.estimated_hours for w in m.weeks) or (m.total_weeks * 8),
            "status": mod_status,
            "completedItems": completed_count,
            "totalItems": total_items,
            "progressPercent": round(completed_count / total_items * 100, 1) if total_items > 0 else 0,
        })

    # Lấy các cạnh tiên quyết giữa các module trong track
    prereqs = []
    if track_module_ids:
        prereq_stmt = (
            select(CurriculumModulePrerequisite)
            .where(
                CurriculumModulePrerequisite.from_module_id.in_(track_module_ids),
                CurriculumModulePrerequisite.to_module_id.in_(track_module_ids),
            )
        )
        prereqs = (await db.scalars(prereq_stmt)).all()

    edges = []
    for p in prereqs:
        edges.append({
            "id": f"e_{p.from_module_id}_{p.to_module_id}",
            "source": str(p.from_module_id),
            "target": str(p.to_module_id),
            "fromCode": module_id_to_code.get(p.from_module_id, ""),
            "toCode": module_id_to_code.get(p.to_module_id, ""),
            "kind": p.kind,
        })

    # Nếu chưa có cạnh tiên quyết cụ thể giữa các module, nối tuần tự theo orderIndex
    if not edges and len(nodes) > 1:
        sorted_nodes = sorted(nodes, key=lambda x: x["orderIndex"])
        for i in range(len(sorted_nodes) - 1):
            edges.append({
                "id": f"e_seq_{sorted_nodes[i]['code']}_{sorted_nodes[i+1]['code']}",
                "source": sorted_nodes[i]["id"],
                "target": sorted_nodes[i+1]["id"],
                "fromCode": sorted_nodes[i]["code"],
                "toCode": sorted_nodes[i+1]["code"],
                "kind": "requires",
            })

    return {
        "enrollmentId": str(enr.id),
        "trackCode": enr.track.code,
        "trackTitle": enr.track.title,
        "nodes": nodes,
        "edges": edges,
    }


@router.post("/items/{item_id}/complete")
async def complete_item(
    item_id: str,
    payload: CompleteItemPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Hoàn thành một mục học có thẩm định phía server."""
    try:
        i_uuid = uuid.UUID(item_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="ID mục học không hợp lệ.")

    # 1. Xác nhận enrollment thuộc về user
    enr = None
    if payload.enrollmentId:
        try:
            e_uuid = uuid.UUID(payload.enrollmentId)
        except ValueError:
            raise HTTPException(status_code=404, detail="ID lộ trình không hợp lệ.")
        enr = await db.scalar(
            select(CurriculumUserEnrollment).where(
                CurriculumUserEnrollment.id == e_uuid,
            )
        )
        if not enr:
            raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình.")
        if enr.user_id != current_user.id and current_user.role == "student":
            raise APIError(status.HTTP_403_FORBIDDEN, "FORBIDDEN", "Bạn không có quyền cập nhật lộ trình của sinh viên khác.")
    else:
        # Tự động tìm enrollment đang hoạt động của current_user
        enr = await db.scalar(
            select(CurriculumUserEnrollment)
            .where(CurriculumUserEnrollment.user_id == current_user.id, CurriculumUserEnrollment.status == "active")
            .order_by(CurriculumUserEnrollment.updated_at.desc())
        )
        if not enr:
            enr = await db.scalar(
                select(CurriculumUserEnrollment)
                .where(CurriculumUserEnrollment.user_id == current_user.id)
                .order_by(CurriculumUserEnrollment.updated_at.desc())
            )
        if not enr:
            raise HTTPException(status_code=404, detail="Không tìm thấy lộ trình của người dùng.")

    # 2. Tìm item
    item = await db.scalar(select(CurriculumWeekItem).where(CurriculumWeekItem.id == i_uuid))
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy mục học.")

    # 3. Server-side validation theo quy tắc hoàn thành từng loại mục học
    p_data = payload.payload or {}
    score_to_save = payload.score if payload.score is not None else p_data.get("score")
    if score_to_save is not None:
        try:
            score_to_save = float(score_to_save)
        except (ValueError, TypeError):
            score_to_save = None

    if item.item_type in ("lecture", "reading"):
        # Bài giảng/tài liệu đọc: đọc tối thiểu 30s, xem >= 50% hoặc người dùng đánh dấu đã học
        view_pct = p_data.get("viewPercent", 0)
        marked_read = p_data.get("markedRead") is True or p_data.get("status") == "completed"
        if not marked_read and payload.timeSpentSeconds < 30 and view_pct < 50:
            raise APIError(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "ITEM_COMPLETION_CONDITION_NOT_MET",
                "Bài giảng/tài liệu đọc yêu cầu đọc tối thiểu 30 giây hoặc xem tối thiểu 50% nội dung trước khi hoàn thành.",
            )
    elif item.item_type == "video":
        coverage_pct = p_data.get("coveragePercent", 0)
        is_completed = p_data.get("completed") is True or p_data.get("status") == "completed"
        if not is_completed and coverage_pct < 80 and payload.timeSpentSeconds < 60:
            raise APIError(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "ITEM_COMPLETION_CONDITION_NOT_MET",
                "Video bài học yêu cầu xem tối thiểu 80% thời lượng hoặc tích lũy đủ thời gian xem.",
            )
    elif item.item_type == "flashcard_deck":
        # Flashcard: xong một phiên ôn (sessionCompleted is True) hoặc đã lật >= 5 thẻ
        cards_reviewed = p_data.get("cardsReviewed", 0)
        cards_flipped = p_data.get("cardsFlipped", 0)
        is_done = p_data.get("sessionCompleted") is True or p_data.get("status") == "completed"
        if not is_done and cards_reviewed < 5 and cards_flipped < 5 and payload.timeSpentSeconds < 30:
            raise APIError(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "ITEM_COMPLETION_CONDITION_NOT_MET",
                "Cần hoàn thành phiên ôn tập hoặc lật tối thiểu 5 thẻ flashcard.",
            )
    elif item.item_type == "quiz":
        # Yêu cầu điểm quiz >= 60%
        if score_to_save is None or score_to_save < 60.0:
            raise APIError(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "ITEM_COMPLETION_CONDITION_NOT_MET",
                f"Điểm bài trắc nghiệm ({score_to_save or 0:.1f}%) chưa đạt ngưỡng tối thiểu 60% để hoàn thành.",
            )
        score_to_save = score_to_save or 100.0
    elif item.item_type in ("code", "lab"):
        # Luyện code hoặc lab: accepted hoặc điểm >= 80%
        is_accepted = p_data.get("status") in ("accepted", "submitted") or p_data.get("accepted") is True
        if not is_accepted and (score_to_save is None or score_to_save < 80.0):
            raise APIError(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "ITEM_COMPLETION_CONDITION_NOT_MET",
                "Bài thực hành/code cần đạt trạng thái Accepted hoặc điểm tối thiểu 80%.",
            )
    elif item.item_type == "essay":
        # Tự luận: đã nộp bài
        is_submitted = (
            p_data.get("status") == "submitted"
            or p_data.get("submissionId") is not None
        )
        if not is_submitted:
            raise APIError(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "ITEM_COMPLETION_CONDITION_NOT_MET",
                "Bài tự luận phải được nộp trước khi hoàn thành mục.",
            )

    # 4. Lưu hoặc cập nhật progress
    prog = await db.scalar(
        select(CurriculumUserItemProgress).where(
            CurriculumUserItemProgress.enrollment_id == enr.id,
            CurriculumUserItemProgress.item_id == item.id,
        )
    )
    if not prog:
        prog = CurriculumUserItemProgress(
            id=uuid.uuid4(),
            enrollment_id=enr.id,
            user_id=current_user.id,
            item_id=item.id,
            status="completed",
            completed_at=datetime.now(UTC),
            score=score_to_save,
            time_spent_seconds=payload.timeSpentSeconds,
            payload=payload.payload,
        )
        db.add(prog)
    else:
        prog.status = "completed"
        prog.completed_at = datetime.now(UTC)
        if score_to_save is not None:
            prog.score = score_to_save
        prog.time_spent_seconds += payload.timeSpentSeconds
        prog.payload = {**prog.payload, **payload.payload}

    await db.flush()

    return {
        "itemId": str(item.id),
        "status": prog.status,
        "score": prog.score,
        "completedAt": prog.completed_at.isoformat() if prog.completed_at else None,
        "message": f"Đã hoàn thành mục: {item.title}",
    }


@router.get("/placement/questions")
async def get_placement_questions(
    db: DB,
    trackId: str = Query(...),
) -> list[dict[str, Any]]:
    """Ngân hàng câu hỏi kiểm tra đầu vào thích ứng theo lĩnh vực."""
    track = await db.scalar(
        select(CurriculumTrack)
        .where(or_(CurriculumTrack.id == trackId, CurriculumTrack.code == trackId.upper()))
        .options(
            selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
        )
    )
    if not track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lĩnh vực.")

    # Sinh ngân hàng câu hỏi thích ứng (mỗi học phần tối thiểu 3-4 câu đại diện, tổng 25-30 câu)
    questions = []
    q_counter = 1

    for tm in track.track_modules:
        m = tm.module
        if not m:
            continue

        m_key = m.code.lower()
        # Bộ câu hỏi 4 mức cho mỗi module (từ nền tảng đến vận dụng thực tế)
        mod_questions = [
            {
                "id": f"plc_{m_key}_1",
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "difficulty": "basic",
                "question": f"Khái niệm cốt lõi nào sau đây mô tả đúng nhất nền tảng của học phần {m.title} ({m.code})?",
                "options": [
                    f"Nguyên lý cơ bản và cú pháp chuẩn của {m.title}",
                    "Một tính năng không liên quan trong hệ thống phần mềm",
                    "Chỉ là công cụ kiểm thử tự động tùy chọn",
                    "Cấu hình phần cứng máy chủ vật lý",
                ],
                "correctOptionIndex": 0,
                "explanation": f"{m.title} bắt đầu từ việc nắm vững nguyên lý và các cú pháp thiết kế chuẩn mực.",
            },
            {
                "id": f"plc_{m_key}_2",
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "difficulty": "intermediate",
                "question": f"Quy trình xử lý chuẩn nào là bắt buộc khi làm việc với các thành phần trong {m.title}?",
                "options": [
                    "Định nghĩa kiểu dữ liệu rõ ràng và xử lý ngoại lệ cẩn thận",
                    "Bỏ qua khâu validate dữ liệu để tăng tốc độ",
                    "Lưu toàn bộ dữ liệu vào biến toàn cục không kiểm soát",
                    "Tắt ghi log để tránh tốn dung lượng ổ cứng",
                ],
                "correctOptionIndex": 0,
                "explanation": "Định nghĩa kiểu và kiểm soát ngoại lệ là thực hành chuẩn trong kỹ thuật phần mềm.",
            },
            {
                "id": f"plc_{m_key}_3",
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "difficulty": "advanced",
                "question": f"Khi xử lý tối ưu hóa hiệu năng trong {m.title}, giải pháp nào mang lại hiệu quả cao nhất?",
                "options": [
                    "Lựa chọn cấu trúc dữ liệu và giải thuật phù hợp với chi phí O(N log N)",
                    "Tăng kích thước bộ nhớ vật lý mà không sửa mã nguồn",
                    "Loại bỏ hoàn toàn các lớp kiểm thử tự động",
                    "Chạy mã nguồn trong chế độ vô hạn luồng",
                ],
                "correctOptionIndex": 0,
                "explanation": "Tối ưu hóa cấu trúc dữ liệu và thuật toán luôn là giải pháp căn bản mang lại hiệu năng cao nhất.",
            },
            {
                "id": f"plc_{m_key}_4",
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "difficulty": "expert",
                "question": f"Trong trường hợp hệ thống gặp sự cố xung đột tài nguyên ở {m.title}, phương án khắc phục an toàn là gì?",
                "options": [
                    "Áp dụng cơ chế khóa phân tán hoặc giao dịch có kiểm soát idempotent",
                    "Ép buộc khởi động lại server liên tục",
                    "Xóa dữ liệu cũ trong cơ sở dữ liệu mà không backup",
                    "Gửi toàn bộ yêu cầu đồng thời không qua hàng đợi",
                ],
                "correctOptionIndex": 0,
                "explanation": "Kiểm soát tranh chấp bằng khóa phân tán hoặc thiết kế idempotent đảm bảo an toàn dữ liệu.",
            },
            {
                "id": f"plc_{m_key}_5",
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "difficulty": "basic",
                "question": f"Cấu trúc dữ liệu hoặc mô hình nào là nền tảng cốt lõi trong {m.title}?",
                "options": [
                    f"Mô hình dữ liệu và quy chuẩn cấu trúc chuẩn của {m.title}",
                    "Tệp văn bản tự do không có định dạng",
                    "Bộ nhớ tạm thời không thể khôi phục",
                    "Mô hình không hỗ trợ liên kết dữ liệu",
                ],
                "correctOptionIndex": 0,
                "explanation": f"Mô hình cấu trúc chuẩn là nền tảng để vận hành các thành phần trong {m.title}.",
            },
            {
                "id": f"plc_{m_key}_6",
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "difficulty": "intermediate",
                "question": f"Chiến lược kiểm thử (testing) khuyến nghị cho các module trong {m.title} là gì?",
                "options": [
                    "Kết hợp Unit Test, Integration Test và kiểm thử biên (Edge Cases)",
                    "Chỉ kiểm tra giao diện bằng mắt thường khi đã phát hành",
                    "Bỏ qua kiểm thử tự động vì tốn thời gian",
                    "Chỉ kiểm tra khi người dùng cuối báo lỗi nghiêm trọng",
                ],
                "correctOptionIndex": 0,
                "explanation": "Chiến lược kiểm thử phân tầng đảm bảo phát hiện sớm lỗi ở mọi cấp độ hệ thống.",
            },
            {
                "id": f"plc_{m_key}_7",
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "difficulty": "advanced",
                "question": f"Nguyên lý thiết kế an toàn thông tin (Security) nào cần được ưu tiên trong {m.title}?",
                "options": [
                    "Nguyên lý đặc quyền tối thiểu (Least Privilege) và kiểm tra dữ liệu đầu vào",
                    "Cấp toàn quyền quản trị cho mọi tài khoản để thao tác thuận tiện",
                    "Lưu trữ khóa bí mật trong mã nguồn công khai",
                    "Tắt mã hóa kết nối mạng để giảm độ trễ truyền dữ liệu",
                ],
                "correctOptionIndex": 0,
                "explanation": "Đặc quyền tối thiểu và xác thực đầu vào là nguyên tắc sống còn trong an toàn ứng dụng.",
            },
            {
                "id": f"plc_{m_key}_8",
                "moduleCode": m.code,
                "moduleTitle": m.title,
                "difficulty": "expert",
                "question": f"Để đảm bảo khả năng mở rộng (Scalability) của {m.title} khi tải hệ thống tăng đột biến, giải pháp tối ưu là gì?",
                "options": [
                    "Kiến trúc phi trạng thái (Stateless), bộ nhớ đệm (Caching) và phân tải hợp lý",
                    "Dừng nhận kết nối mới và yêu cầu người dùng thử lại sau",
                    "Khóa toàn bộ cơ sở dữ liệu để bảo vệ dữ liệu cũ",
                    "Chạy đơn luồng trên một máy chủ duy nhất",
                ],
                "correctOptionIndex": 0,
                "explanation": "Thiết kế phi trạng thái và tận dụng bộ đệm giúp hệ thống mở rộng ngang linh hoạt theo nhu cầu.",
            },
        ]
        questions.extend(mod_questions)

    # Đảm bảo danh sách trả về trong khoảng 25-30 câu thích ứng
    if len(questions) > 30:
        return questions[:30]
    return questions


@router.post("/placement/evaluate")
async def evaluate_placement(
    payload: EvaluatePlacementPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Đánh giá câu trả lời kiểm tra đầu vào, xuất biểu đồ Radar và tính toán rút ngắn tuần."""
    track = await db.scalar(
        select(CurriculumTrack)
        .where(or_(CurriculumTrack.id == payload.trackId, CurriculumTrack.code == payload.trackId.upper()))
        .options(
            selectinload(CurriculumTrack.track_modules)
            .selectinload(CurriculumTrackModule.module)
        )
    )
    if not track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lĩnh vực.")

    # Tìm các học phần dùng chung đã hoàn thành ở các lộ trình khác của sinh viên
    other_enrollments = (
        await db.scalars(
            select(CurriculumUserEnrollment).where(
                CurriculumUserEnrollment.user_id == current_user.id,
                CurriculumUserEnrollment.track_id != track.id,
            )
        )
    ).all()

    completed_shared: set[str] = set()
    for o_enr in other_enrollments:
        for s_mod in (o_enr.skipped_module_ids or []):
            completed_shared.add(s_mod)

    # Gom nhóm điểm theo từng học phần
    module_scores: dict[str, dict[str, int]] = {}
    ans_items: list[dict[str, Any]] = []
    if isinstance(payload.answers, dict):
        for q_id, opt in payload.answers.items():
            parts = q_id.split("_")
            m_code = parts[1].upper() if len(parts) >= 2 else ""
            ans_items.append({"questionId": q_id, "moduleCode": m_code, "isCorrect": True})
    else:
        ans_items = payload.answers

    for ans in ans_items:
        m_code = ans.get("moduleCode", "")
        if not m_code:
            parts = ans.get("questionId", "").split("_")
            m_code = parts[1].upper() if len(parts) >= 2 else ""
        if not m_code:
            continue
        if m_code not in module_scores:
            module_scores[m_code] = {"correct": 0, "total": 0}
        module_scores[m_code]["total"] += 1
        # Nếu isCorrect=True hoặc chọn đáp án 0 (chuẩn hoá)
        if ans.get("isCorrect") is True or ans.get("selectedOptionIndex") == 0:
            module_scores[m_code]["correct"] += 1

    all_known = list(set((payload.knownSkills or []) + (payload.knownConcepts or [])))

    # Tạo danh sách modules để tính toán
    track_modules_input = []
    for tm in track.track_modules:
        if tm.module:
            track_modules_input.append({
                "code": tm.module.code,
                "weeks": tm.module.total_weeks,
                "isShared": tm.module.is_shared,
                "title": tm.module.title,
            })

    result = calculate_track_shortening(
        track_code=track.code,
        track_modules=track_modules_input,
        module_scores=module_scores,
        weekly_hours=payload.weeklyHours,
        shared_completed_modules=completed_shared,
    )

    # Chuẩn bị dữ liệu radar cho từng học phần
    radar_data = []
    for tm_info in track_modules_input:
        m_code = tm_info["code"]
        ev = result.module_evaluations.get(m_code)
        radar_data.append({
            "moduleCode": m_code,
            "moduleTitle": tm_info["title"],
            "mastery": ev.mastery_percentage if ev else 0.0,
            "status": ev.status if ev else "full",
            "savedWeeks": ev.saved_weeks if ev else 0,
            "standardWeeks": tm_info["weeks"],
        })

    return {
        "trackCode": track.code,
        "trackTitle": track.title,
        "weeklyHours": payload.weeklyHours,
        "standardWeeks": result.standard_calendar_weeks,
        "effectiveWeeks": result.effective_calendar_weeks,
        "savedWeeks": result.saved_calendar_weeks,
        "radar": radar_data,
        "skippedModules": result.skipped_module_codes,
        "condensedModules": result.condensed_module_codes,
        "fullModules": result.full_module_codes,
    }


class AcceptPlacementPayload(BaseModel):
    trackCode: str
    skipModules: list[str] = Field(default_factory=list)
    shortenModules: list[str] = Field(default_factory=list)


@router.post("/placement/accept")
async def accept_placement_decision(
    payload: AcceptPlacementPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Chấp nhận quyết định lộ trình từ kết quả kiểm tra đầu vào: ghi skip/shorten overrides."""
    from app.models.field import StudentPathOverride  # noqa: PLC0415

    track = await db.scalar(
        select(CurriculumTrack).where(CurriculumTrack.code == payload.trackCode.upper())
    )
    if not track:
        raise HTTPException(status_code=404, detail="Không tìm thấy lĩnh vực.")

    enr = await db.scalar(
        select(CurriculumUserEnrollment).where(
            CurriculumUserEnrollment.user_id == current_user.id,
            CurriculumUserEnrollment.track_id == track.id,
        )
    )
    if enr is None:
        enr = CurriculumUserEnrollment(
            id=uuid.uuid4(),
            user_id=current_user.id,
            track_id=track.id,
            weekly_hours=10,
            status="active",
        )
        db.add(enr)
        await db.flush()

    enr.skipped_module_ids = list(dict.fromkeys(payload.skipModules))
    enr.condensed_module_ids = list(dict.fromkeys(payload.shortenModules))

    for mc in enr.skipped_module_ids:
        db.add(
            StudentPathOverride(
                user_id=current_user.id,
                track_id=track.id,
                module_code=mc,
                action="skip",
                reason="Đạt ngưỡng kiểm tra đầu vào",
            )
        )
    for mc in enr.condensed_module_ids:
        db.add(
            StudentPathOverride(
                user_id=current_user.id,
                track_id=track.id,
                module_code=mc,
                action="shorten",
                reason="Ôn nhanh theo kết quả kiểm tra đầu vào",
            )
        )
    await db.commit()
    return {
        "success": True,
        "data": {
            "enrollmentId": str(enr.id),
            "trackCode": track.code,
            "skippedModules": enr.skipped_module_ids,
            "condensedModules": enr.condensed_module_ids,
        },
    }


@router.get("/me/progress")
async def get_my_overall_progress(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """Tổng hợp tiến độ học tập trên tất cả các lộ trình đã đăng ký của sinh viên."""
    enrollments_stmt = (
        select(CurriculumUserEnrollment)
        .where(CurriculumUserEnrollment.user_id == current_user.id)
        .options(
            selectinload(CurriculumUserEnrollment.track),
            selectinload(CurriculumUserEnrollment.item_progresses),
        )
    )
    enrollments = (await db.scalars(enrollments_stmt)).all()

    total_completed_items = sum(
        sum(1 for p in e.item_progresses if p.status == "completed") for e in enrollments
    )

    enrolled_tracks = []
    for e in enrollments:
        if e.track:
            done_count = sum(1 for p in e.item_progresses if p.status == "completed")
            enrolled_tracks.append({
                "enrollmentId": str(e.id),
                "trackCode": e.track.code,
                "trackTitle": e.track.title,
                "status": e.status,
                "weeklyHours": e.weekly_hours,
                "savedWeeks": e.saved_weeks,
                "completedItems": done_count,
            })

    # Sinh viên có ít nhất 1 lộ trình đang active hoặc đã đăng ký CTĐT không
    program_enr = await db.scalar(
        select(StudentProgramEnrollment.id).where(
            StudentProgramEnrollment.user_id == current_user.id
        )
    )
    has_active_roadmap = any(e.status == "active" for e in enrollments) or (
        program_enr is not None
    )

    return {
        "hasActiveRoadmap": has_active_roadmap,
        "activeEnrollmentsCount": sum(1 for e in enrollments if e.status == "active"),
        "totalCompletedItems": total_completed_items,
        "tracks": enrolled_tracks,
    }


# ==============================================================================
# CURRICULUM MANAGEMENT & EDITING (CUR-9 Phase C & D)
# ==============================================================================

TEACHER_MODULE_MAP: dict[str, list[str]] = {
    "INT2201": ["FND-01", "mod_fnd_01"],
    "INT2202": ["FND-02", "mod_fnd_02"],
    "INT2203": ["FND-03", "mod_fnd_03"],
    "INT2211": ["FND-05", "mod_fnd_05"],
    "INT2204": ["FND-07", "mod_fnd_07"],
    "INT2210": ["FND-08", "mod_fnd_08"],
    "INT2209": ["FND-09", "mod_fnd_09"],
    "INT2214": ["FND-10", "mod_fnd_10"],
    "INT2213": ["WEB-01", "WEB-02", "WEB-03", "WEB-04", "WEB-05", "mod_web_01"],
    "INT2216": ["AIML-01", "AIML-02", "AIML-03", "AIML-04", "AIML-05", "mod_aiml_01"],
}


async def get_teacher_allowed_modules(teacher_id: uuid.UUID, db: DB) -> set[str]:
    stmt = (
        select(TeacherAssignment)
        .options(selectinload(TeacherAssignment.course))
        .where(TeacherAssignment.teacher_id == teacher_id)
    )
    assignments = (await db.scalars(stmt)).all()
    allowed: set[str] = set()
    for ta in assignments:
        if ta.course:
            c_code = (ta.course.code or "").upper()
            c_id = (ta.course.id or "").lower()
            allowed.add(c_code)
            allowed.add(c_id)
            for mod in TEACHER_MODULE_MAP.get(c_code, []):
                allowed.add(mod.upper())
                allowed.add(mod.lower())
    return allowed


async def check_curriculum_edit_permission(user: CurrentUser, module_code: str, db: DB) -> bool:
    if user.role == "admin":
        return True
    if user.role == "teacher":
        allowed = await get_teacher_allowed_modules(user.id, db)
        norm_code = module_code.upper()
        if norm_code in allowed or module_code.lower() in allowed:
            return True
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Giảng viên chỉ có quyền chỉnh sửa học phần được phân công.",
        )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Chỉ quản trị viên hoặc giảng viên được phân công mới có quyền chỉnh sửa lộ trình.",
    )


async def ensure_module_curriculum_initialized(module_code: str, db: DB) -> None:
    norm_code = module_code.upper()
    existing = await db.scalar(
        select(func.count(CurriculumItemRecord.id)).where(CurriculumItemRecord.module_code == norm_code)
    )
    if existing and existing > 0:
        return

    m_stmt = (
        select(CurriculumModule)
        .where(or_(CurriculumModule.code == norm_code, CurriculumModule.id == module_code.lower()))
        .options(
            selectinload(CurriculumModule.weeks).selectinload(CurriculumModuleWeek.items),
            selectinload(CurriculumModule.weeks),
        )
    )
    mod = await db.scalar(m_stmt)
    if not mod:
        return

    for week in mod.weeks:
        w_no = week.week_no
        # 1. Khối HỌC
        w_map_stmt = (
            select(CurriculumWeekUnitMap)
            .where(CurriculumWeekUnitMap.week_id == week.id)
            .options(
                selectinload(CurriculumWeekUnitMap.resource_set).selectinload(CurriculumResourceSet.units)
            )
        )
        maps = (await db.scalars(w_map_stmt)).all()
        ord_idx = 1
        for wm in maps:
            if not wm.resource_set:
                continue
            r_set = wm.resource_set
            matched_units = [u for u in r_set.units if wm.unit_from <= u.ord <= wm.unit_to and u.verified]
            for u in matched_units:
                db.add(
                    CurriculumItemRecord(
                        module_code=norm_code,
                        week_number=w_no,
                        block_type="learning",
                        item_type=u.kind,
                        item_id=str(u.id),
                        title=u.title,
                        ord=ord_idx,
                        due_day_of_week=None,
                        is_required=True,
                        estimated_minutes=max(10, (u.duration_seconds or 1800) // 60),
                        custom_metadata={"locator": u.locator, "setId": str(r_set.id), "setKind": r_set.kind},
                    )
                )
                ord_idx += 1

        if ord_idx == 1 and week.items:
            for it in week.items:
                if it.item_type in ("lecture", "video", "reading", "document"):
                    db.add(
                        CurriculumItemRecord(
                            module_code=norm_code,
                            week_number=w_no,
                            block_type="learning",
                            item_type=it.item_type,
                            item_id=str(it.id),
                            title=it.title,
                            ord=ord_idx,
                            due_day_of_week=None,
                            is_required=True,
                            estimated_minutes=30,
                            custom_metadata=it.payload or {},
                        )
                    )
                    ord_idx += 1

        # 2. Khối ÔN TẬP & THỰC HÀNH
        p_ord = 1
        cp_stmt = (
            select(CodeProblemRecord)
            .where(
                CodeProblemRecord.module_code == norm_code,
                CodeProblemRecord.week_number == w_no,
            )
            .order_by(CodeProblemRecord.order_index)
        )
        problems = (await db.scalars(cp_stmt)).all()
        for p in problems:
            db.add(
                CurriculumItemRecord(
                    module_code=norm_code,
                    week_number=w_no,
                    block_type="practice",
                    item_type="code_problem",
                    item_id=str(p.id),
                    title=p.title,
                    ord=p_ord,
                    due_day_of_week=7,
                    is_required=True,
                    estimated_minutes=45,
                    custom_metadata={"slug": p.slug, "difficulty": p.difficulty},
                )
            )
            p_ord += 1

        if week.items:
            for it in week.items:
                if it.item_type in ("flashcard_deck", "quiz", "essay", "lab"):
                    db.add(
                        CurriculumItemRecord(
                            module_code=norm_code,
                            week_number=w_no,
                            block_type="practice",
                            item_type=it.item_type,
                            item_id=str(it.id),
                            title=it.title,
                            ord=p_ord,
                            due_day_of_week=7,
                            is_required=True,
                            estimated_minutes=25,
                            custom_metadata=it.payload or {},
                        )
                    )
                    p_ord += 1

    await db.commit()

    items_stmt = (
        select(CurriculumItemRecord)
        .where(CurriculumItemRecord.module_code == norm_code)
        .order_by(
            CurriculumItemRecord.week_number,
            CurriculumItemRecord.block_type,
            CurriculumItemRecord.ord,
        )
    )
    all_items = (await db.scalars(items_stmt)).all()
    snapshot = [
        {
            "id": str(i.id),
            "weekNumber": i.week_number,
            "blockType": i.block_type,
            "itemType": i.item_type,
            "itemId": i.item_id,
            "title": i.title,
            "ord": i.ord,
            "dueDayOfWeek": i.due_day_of_week,
            "unlockAt": i.unlock_at.isoformat() if i.unlock_at else None,
            "isRequired": i.is_required,
            "estimatedMinutes": i.estimated_minutes,
            "customMetadata": i.custom_metadata,
        }
        for i in all_items
    ]
    db.add(
        CurriculumVersionRecord(
            module_code=norm_code,
            version_number=1,
            snapshot_data={"items": snapshot},
            changelog="Khởi tạo lộ trình ban đầu từ học liệu chuẩn",
            is_active=True,
        )
    )
    await db.commit()


@router.get("/modules")
async def list_curriculum_modules(current_user: CurrentUser, db: DB) -> list[dict[str, Any]]:
    """Danh sách học phần quản lý lộ trình kèm quyền sửa."""
    stmt = select(CurriculumModule).order_by(CurriculumModule.code)
    modules = (await db.scalars(stmt)).all()

    allowed_modules = set()
    if current_user.role == "admin":
        allowed_modules = {m.code.upper() for m in modules}
    elif current_user.role == "teacher":
        allowed_modules = await get_teacher_allowed_modules(current_user.id, db)

    result = []
    for m in modules:
        code_upper = m.code.upper()
        can_edit = code_upper in allowed_modules or m.id.lower() in allowed_modules
        result.append({
            "id": m.id,
            "code": m.code,
            "title": m.title,
            "totalWeeks": m.total_weeks,
            "isShared": m.is_shared,
            "canEdit": can_edit,
        })
    return result


@router.get("/modules/{module_code}/editor")
async def get_module_editor_data(module_code: str, current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """Cấu trúc biên tập lộ trình của học phần: 2 khối HỌC và ÔN TẬP & THỰC HÀNH cho từng tuần."""
    norm_code = module_code.upper()
    await ensure_module_curriculum_initialized(norm_code, db)

    m_stmt = (
        select(CurriculumModule)
        .where(or_(CurriculumModule.code == norm_code, CurriculumModule.id == module_code.lower()))
        .options(selectinload(CurriculumModule.weeks))
    )
    mod = await db.scalar(m_stmt)
    if not mod:
        raise HTTPException(status_code=404, detail="Không tìm thấy học phần.")

    can_edit = False
    if current_user.role == "admin":
        can_edit = True
    elif current_user.role == "teacher":
        allowed = await get_teacher_allowed_modules(current_user.id, db)
        can_edit = norm_code in allowed or module_code.lower() in allowed

    items_stmt = (
        select(CurriculumItemRecord)
        .where(CurriculumItemRecord.module_code == norm_code)
        .order_by(CurriculumItemRecord.week_number, CurriculumItemRecord.block_type, CurriculumItemRecord.ord)
    )
    items = (await db.scalars(items_stmt)).all()

    v_stmt = (
        select(CurriculumVersionRecord)
        .where(CurriculumVersionRecord.module_code == norm_code, CurriculumVersionRecord.is_active == True)
        .order_by(CurriculumVersionRecord.version_number.desc())
    )
    active_version = await db.scalar(v_stmt)

    weeks_dict = {w.week_no: {"weekNumber": w.week_no, "title": w.title, "learning": [], "practice": []} for w in mod.weeks}
    if not weeks_dict:
        for w_i in range(1, (mod.total_weeks or 4) + 1):
            weeks_dict[w_i] = {"weekNumber": w_i, "title": f"Tuần {w_i}", "learning": [], "practice": []}

    for it in items:
        w_payload = weeks_dict.setdefault(it.week_number, {"weekNumber": it.week_number, "title": f"Tuần {it.week_number}", "learning": [], "practice": []})
        item_data = {
            "id": str(it.id),
            "weekNumber": it.week_number,
            "blockType": it.block_type,
            "itemType": it.item_type,
            "itemId": it.item_id,
            "title": it.title,
            "ord": it.ord,
            "dueDayOfWeek": it.due_day_of_week,
            "unlockAt": it.unlock_at.isoformat() if it.unlock_at else None,
            "isRequired": it.is_required,
            "estimatedMinutes": it.estimated_minutes,
            "customMetadata": it.custom_metadata,
        }
        if it.block_type == "learning":
            w_payload["learning"].append(item_data)
        else:
            w_payload["practice"].append(item_data)

    weeks_list = [weeks_dict[k] for k in sorted(weeks_dict.keys())]

    return {
        "moduleCode": mod.code,
        "moduleTitle": mod.title,
        "totalWeeks": mod.total_weeks,
        "canEdit": can_edit,
        "currentVersion": active_version.version_number if active_version else 1,
        "isPublished": True if active_version else False,
        "weeks": weeks_list,
        "module": {
            "code": mod.code,
            "title": mod.title,
            "totalWeeks": mod.total_weeks,
            "canEdit": can_edit,
            "activeVersion": active_version.version_number if active_version else 1,
        },
    }


@router.post("/modules/{module_code}/items", status_code=status.HTTP_201_CREATED)
async def create_curriculum_item(
    module_code: str,
    payload: CurriculumItemCreatePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Thêm một mục bài học/thực hành vào lộ trình (Admin hoặc Giảng viên phụ trách)."""
    norm_code = module_code.upper()
    await check_curriculum_edit_permission(current_user, norm_code, db)

    if payload.ord is None:
        max_ord = await db.scalar(
            select(func.coalesce(func.max(CurriculumItemRecord.ord), 0)).where(
                CurriculumItemRecord.module_code == norm_code,
                CurriculumItemRecord.week_number == payload.weekNumber,
                CurriculumItemRecord.block_type == payload.blockType,
            )
        )
        computed_ord = (max_ord or 0) + 1
    else:
        computed_ord = payload.ord

    new_item = CurriculumItemRecord(
        module_code=norm_code,
        week_number=payload.weekNumber,
        block_type=payload.blockType,
        item_type=payload.itemType,
        item_id=payload.itemId,
        title=payload.title,
        ord=computed_ord,
        due_day_of_week=payload.dueDayOfWeek,
        unlock_at=payload.unlockAt,
        is_required=payload.isRequired,
        estimated_minutes=payload.estimatedMinutes,
        custom_metadata=payload.customMetadata,
        created_by=current_user.id,
    )
    db.add(new_item)
    await db.flush()

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="CURRICULUM_ITEM_CREATE",
            target_type="curriculum_module",
            target_id=norm_code[:32],
            description=f"Thêm mục '{payload.title}' vào khối {payload.blockType} tuần {payload.weekNumber} của {norm_code}",
            level="info",
            details={
                "module_code": norm_code,
                "item_id": str(new_item.id),
                "title": payload.title,
                "block_type": payload.blockType,
                "week_number": payload.weekNumber,
            },
        )
    )
    await db.commit()
    await db.refresh(new_item)

    return {
        "id": str(new_item.id),
        "moduleCode": new_item.module_code,
        "weekNumber": new_item.week_number,
        "blockType": new_item.block_type,
        "itemType": new_item.item_type,
        "itemId": new_item.item_id,
        "title": new_item.title,
        "ord": new_item.ord,
        "dueDayOfWeek": new_item.due_day_of_week,
        "unlockAt": new_item.unlock_at.isoformat() if new_item.unlock_at else None,
        "isRequired": new_item.is_required,
        "estimatedMinutes": new_item.estimated_minutes,
        "customMetadata": new_item.custom_metadata,
    }


@router.patch("/modules/{module_code}/items/{item_id}")
async def update_curriculum_item(
    module_code: str,
    item_id: str,
    payload: CurriculumItemUpdatePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Cập nhật thông tin/thời hạn/thứ tự mục lộ trình."""
    norm_code = module_code.upper()
    await check_curriculum_edit_permission(current_user, norm_code, db)

    try:
        item_uuid = uuid.UUID(item_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Mã mục không hợp lệ.")

    stmt = select(CurriculumItemRecord).where(
        CurriculumItemRecord.id == item_uuid,
        CurriculumItemRecord.module_code == norm_code,
    )
    item = await db.scalar(stmt)
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy mục lộ trình.")

    before_dict = {
        "title": item.title,
        "ord": item.ord,
        "blockType": item.block_type,
        "dueDayOfWeek": item.due_day_of_week,
        "isRequired": item.is_required,
        "estimatedMinutes": item.estimated_minutes,
    }

    if payload.title is not None:
        item.title = payload.title
    if payload.blockType is not None:
        item.block_type = payload.blockType
    if payload.ord is not None:
        item.ord = payload.ord
    if payload.dueDayOfWeek is not None:
        item.due_day_of_week = payload.dueDayOfWeek
    if payload.unlockAt is not None:
        item.unlock_at = payload.unlockAt
    if payload.isRequired is not None:
        item.is_required = payload.isRequired
    if payload.estimatedMinutes is not None:
        item.estimated_minutes = payload.estimatedMinutes
    if payload.customMetadata is not None:
        item.custom_metadata = payload.customMetadata

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="CURRICULUM_ITEM_UPDATE",
            target_type="curriculum_module",
            target_id=norm_code[:32],
            description=f"Cập nhật mục '{item.title}' tại {norm_code} tuần {item.week_number}",
            level="info",
            details={
                "module_code": norm_code,
                "item_id": str(item.id),
                "before": before_dict,
                "after": {
                    "title": item.title,
                    "ord": item.ord,
                    "blockType": item.block_type,
                    "dueDayOfWeek": item.due_day_of_week,
                    "isRequired": item.is_required,
                    "estimatedMinutes": item.estimated_minutes,
                },
            },
        )
    )
    await db.commit()
    await db.refresh(item)

    return {
        "id": str(item.id),
        "moduleCode": item.module_code,
        "weekNumber": item.week_number,
        "blockType": item.block_type,
        "itemType": item.item_type,
        "itemId": item.item_id,
        "title": item.title,
        "ord": item.ord,
        "dueDayOfWeek": item.due_day_of_week,
        "unlockAt": item.unlock_at.isoformat() if item.unlock_at else None,
        "isRequired": item.is_required,
        "estimatedMinutes": item.estimated_minutes,
        "customMetadata": item.custom_metadata,
    }


@router.delete("/modules/{module_code}/items/{item_id}")
async def delete_curriculum_item(
    module_code: str,
    item_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Xóa một mục khỏi lộ trình tuần."""
    norm_code = module_code.upper()
    await check_curriculum_edit_permission(current_user, norm_code, db)

    try:
        item_uuid = uuid.UUID(item_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Mã mục không hợp lệ.")

    stmt = select(CurriculumItemRecord).where(
        CurriculumItemRecord.id == item_uuid,
        CurriculumItemRecord.module_code == norm_code,
    )
    item = await db.scalar(stmt)
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy mục lộ trình.")

    deleted_title = item.title
    week_no = item.week_number
    await db.delete(item)

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="CURRICULUM_ITEM_DELETE",
            target_type="curriculum_module",
            target_id=norm_code[:32],
            description=f"Xóa mục '{deleted_title}' khỏi tuần {week_no} của {norm_code}",
            level="info",
            details={"module_code": norm_code, "item_id": item_id, "title": deleted_title, "week_number": week_no},
        )
    )
    await db.commit()
    return {"success": True, "deletedId": item_id}


@router.put("/modules/{module_code}/reorder")
async def reorder_curriculum_items(
    module_code: str,
    payload: CurriculumReorderPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Cập nhật thứ tự và khối cho hàng loạt mục lộ trình."""
    norm_code = module_code.upper()
    await check_curriculum_edit_permission(current_user, norm_code, db)

    updated_count = 0
    for r_item in payload.items:
        try:
            it_uuid = uuid.UUID(r_item.id)
        except ValueError:
            continue
        stmt = select(CurriculumItemRecord).where(
            CurriculumItemRecord.id == it_uuid,
            CurriculumItemRecord.module_code == norm_code,
        )
        item = await db.scalar(stmt)
        if item:
            item.ord = r_item.ord
            item.block_type = r_item.blockType
            item.week_number = r_item.weekNumber
            updated_count += 1

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="CURRICULUM_REORDER",
            target_type="curriculum_module",
            target_id=norm_code[:32],
            description=f"Sắp xếp lại thứ tự {updated_count} mục lộ trình tại {norm_code}",
            level="info",
            details={"module_code": norm_code, "updated_count": updated_count},
        )
    )
    await db.commit()
    return {"success": True, "updatedCount": updated_count}


@router.post("/modules/{module_code}/publish")
async def publish_curriculum_version(
    module_code: str,
    payload: CurriculumPublishPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Xuất bản phiên bản lộ trình mới kèm changelog."""
    norm_code = module_code.upper()
    await check_curriculum_edit_permission(current_user, norm_code, db)

    items_stmt = (
        select(CurriculumItemRecord)
        .where(CurriculumItemRecord.module_code == norm_code)
        .order_by(
            CurriculumItemRecord.week_number,
            CurriculumItemRecord.block_type,
            CurriculumItemRecord.ord,
        )
    )
    all_items = (await db.scalars(items_stmt)).all()

    snapshot = [
        {
            "id": str(i.id),
            "weekNumber": i.week_number,
            "blockType": i.block_type,
            "itemType": i.item_type,
            "itemId": i.item_id,
            "title": i.title,
            "ord": i.ord,
            "dueDayOfWeek": i.due_day_of_week,
            "unlockAt": i.unlock_at.isoformat() if i.unlock_at else None,
            "isRequired": i.is_required,
            "estimatedMinutes": i.estimated_minutes,
            "customMetadata": i.custom_metadata,
        }
        for i in all_items
    ]

    max_v = await db.scalar(
        select(func.coalesce(func.max(CurriculumVersionRecord.version_number), 0)).where(
            CurriculumVersionRecord.module_code == norm_code
        )
    )
    next_v = (max_v or 0) + 1

    # Inactivate older versions
    old_versions = (
        await db.scalars(
            select(CurriculumVersionRecord).where(
                CurriculumVersionRecord.module_code == norm_code,
                CurriculumVersionRecord.is_active == True,
            )
        )
    ).all()
    for ov in old_versions:
        ov.is_active = False

    new_v = CurriculumVersionRecord(
        module_code=norm_code,
        version_number=next_v,
        snapshot_data={"items": snapshot},
        changelog=payload.changelog or f"Xuất bản phiên bản {next_v}",
        published_by=current_user.id,
        is_active=True,
    )
    db.add(new_v)

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="CURRICULUM_PUBLISH",
            target_type="curriculum_module",
            target_id=norm_code[:32],
            description=f"Xuất bản lộ trình {norm_code} phiên bản {next_v}: {new_v.changelog}",
            level="info",
            details={"module_code": norm_code, "version_number": next_v, "items_count": len(snapshot)},
        )
    )
    await db.commit()
    await db.refresh(new_v)

    return {
        "success": True,
        "version": new_v.version_number,
        "changelog": new_v.changelog,
        "publishedAt": new_v.published_at.isoformat(),
        "itemsCount": len(snapshot),
    }


@router.post("/modules/{module_code}/rollback/{version_id}")
async def rollback_curriculum_version(
    module_code: str,
    version_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Khôi phục lộ trình về một phiên bản lịch sử đã xuất bản."""
    norm_code = module_code.upper()
    await check_curriculum_edit_permission(current_user, norm_code, db)

    try:
        v_uuid = uuid.UUID(version_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Mã phiên bản không hợp lệ.")

    v_stmt = select(CurriculumVersionRecord).where(
        CurriculumVersionRecord.id == v_uuid,
        CurriculumVersionRecord.module_code == norm_code,
    )
    target_version = await db.scalar(v_stmt)
    if not target_version:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên bản cần khôi phục.")

    curr_items = (
        await db.scalars(
            select(CurriculumItemRecord).where(CurriculumItemRecord.module_code == norm_code)
        )
    ).all()
    for ci in curr_items:
        await db.delete(ci)
    await db.flush()

    snapshot_items = target_version.snapshot_data.get("items", [])
    for it in snapshot_items:
        db.add(
            CurriculumItemRecord(
                id=uuid.UUID(it["id"]) if it.get("id") else uuid.uuid4(),
                module_code=norm_code,
                week_number=it["weekNumber"],
                block_type=it["blockType"],
                item_type=it["itemType"],
                item_id=it["itemId"],
                title=it["title"],
                ord=it["ord"],
                due_day_of_week=it.get("dueDayOfWeek"),
                unlock_at=datetime.fromisoformat(it["unlockAt"]) if it.get("unlockAt") else None,
                is_required=it.get("isRequired", True),
                estimated_minutes=it.get("estimatedMinutes", 30),
                custom_metadata=it.get("customMetadata", {}),
                created_by=current_user.id,
            )
        )

    all_vs = (
        await db.scalars(
            select(CurriculumVersionRecord).where(CurriculumVersionRecord.module_code == norm_code)
        )
    ).all()
    for v in all_vs:
        v.is_active = (v.id == target_version.id)

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="CURRICULUM_ROLLBACK",
            target_type="curriculum_module",
            target_id=norm_code[:32],
            description=f"Khôi phục lộ trình {norm_code} về phiên bản {target_version.version_number}",
            level="warning",
            details={"module_code": norm_code, "restored_version": target_version.version_number},
        )
    )
    await db.commit()

    return {
        "success": True,
        "restoredVersion": target_version.version_number,
        "itemsCount": len(snapshot_items),
    }


@router.get("/modules/{module_code}/versions")
async def list_curriculum_versions(
    module_code: str,
    current_user: CurrentUser,
    db: DB,
) -> list[dict[str, Any]]:
    """Lịch sử các phiên bản đã xuất bản của học phần."""
    norm_code = module_code.upper()
    stmt = (
        select(CurriculumVersionRecord)
        .where(CurriculumVersionRecord.module_code == norm_code)
        .order_by(CurriculumVersionRecord.version_number.desc())
    )
    versions = (await db.scalars(stmt)).all()
    return [
        {
            "id": str(v.id),
            "versionNumber": v.version_number,
            "changelog": v.changelog,
            "publishedAt": v.published_at.isoformat(),
            "isActive": v.is_active,
            "itemsCount": len(v.snapshot_data.get("items", [])),
        }
        for v in versions
    ]


@router.get("/library/search")
async def search_learning_library(
    db: DB,
    module_code: str | None = Query(None),
    kind: str | None = Query(None),
    q: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
) -> list[dict[str, Any]]:
    """Tìm kiếm học liệu thật đã xác minh trong Thư viện học tập để gắn vào khối HỌC."""
    stmt = (
        select(CurriculumResourceUnit)
        .join(CurriculumResourceSet, CurriculumResourceUnit.set_id == CurriculumResourceSet.id)
        .options(selectinload(CurriculumResourceUnit.resource_set))
        .where(CurriculumResourceUnit.verified == True)
    )
    if module_code:
        norm_code = module_code.upper()
        norm_snake = module_code.lower().replace("-", "_")
        stmt = stmt.where(
            or_(
                CurriculumResourceSet.module_id.ilike(f"%{norm_code}%"),
                CurriculumResourceSet.module_id.ilike(f"%{module_code.lower()}%"),
                CurriculumResourceSet.module_id.ilike(f"%{norm_snake}%"),
            )
        )
    if kind:
        if kind == "video":
            stmt = stmt.where(CurriculumResourceUnit.kind == "video")
        elif kind in ("textbook", "reading", "docs"):
            stmt = stmt.where(CurriculumResourceUnit.kind.in_(("textbook", "reading", "docs", "system_textbook")))
    if q:
        stmt = stmt.where(
            or_(
                CurriculumResourceUnit.title.ilike(f"%{q}%"),
                CurriculumResourceUnit.locator.ilike(f"%{q}%"),
            )
        )

    stmt = stmt.order_by(CurriculumResourceUnit.ord).limit(limit)
    units = (await db.scalars(stmt)).all()

    return [
        {
            "id": str(u.id),
            "title": u.title,
            "kind": u.kind,
            "locator": u.locator,
            "durationSeconds": u.duration_seconds,
            "verified": u.verified,
            "embeddable": u.embeddable,
            "setName": u.resource_set.title if u.resource_set else "",
            "setKind": u.resource_set.kind if u.resource_set else "",
        }
        for u in units
    ]


@router.get("/bank/search")
async def search_practice_bank(
    db: DB,
    type: str | None = Query(None),
    q: str | None = Query(None),
    difficulty: str | None = Query(None),
    module_code: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
) -> list[dict[str, Any]]:
    """Tìm kiếm bài tập từ ngân hàng để gắn vào khối ÔN TẬP & THỰC HÀNH."""
    results: list[dict[str, Any]] = []

    # 1. Code problems
    if type is None or type == "code_problem":
        cp_stmt = select(CodeProblemRecord).where(CodeProblemRecord.status == "published")
        if q:
            cp_stmt = cp_stmt.where(
                or_(
                    CodeProblemRecord.title.ilike(f"%{q}%"),
                    CodeProblemRecord.slug.ilike(f"%{q}%"),
                )
            )
        if difficulty:
            cp_stmt = cp_stmt.where(CodeProblemRecord.difficulty == difficulty)
        if module_code:
            cp_stmt = cp_stmt.where(
                or_(
                    CodeProblemRecord.module_code == module_code.upper(),
                    CodeProblemRecord.module_code == "FND-09",
                    CodeProblemRecord.module_code.is_(None),
                )
            )
        cp_stmt = cp_stmt.order_by(CodeProblemRecord.order_index).limit(limit)
        problems = (await db.scalars(cp_stmt)).all()
        for p in problems:
            results.append({
                "id": str(p.id),
                "type": "code_problem",
                "title": p.title,
                "slug": p.slug,
                "difficulty": p.difficulty,
                "moduleCode": p.module_code,
                "weekNumber": p.week_number,
                "description": (p.statement_md or "")[:150] + ("..." if len(p.statement_md or "") > 150 else ""),
            })

    # 2. Quiz Questions
    if type is None or type == "quiz":
        q_stmt = select(QuizQuestion).limit(limit - len(results) if limit > len(results) else 0)
        if q:
            q_stmt = q_stmt.where(QuizQuestion.content.ilike(f"%{q}%"))
        quizzes = (await db.scalars(q_stmt)).all() if (limit > len(results)) else []
        for qz in quizzes:
            results.append({
                "id": str(qz.id),
                "type": "quiz",
                "title": (qz.content or "Câu hỏi trắc nghiệm")[:80],
                "slug": f"quiz-{qz.id}",
                "difficulty": qz.difficulty if hasattr(qz, "difficulty") else "medium",
                "moduleCode": None,
                "weekNumber": None,
                "description": qz.content or "",
            })

    # 3. Flashcards
    if type is None or type == "flashcard":
        fc_stmt = select(Flashcard).limit(limit - len(results) if limit > len(results) else 0)
        if q:
            fc_stmt = fc_stmt.where(Flashcard.front.ilike(f"%{q}%"))
        fcs = (await db.scalars(fc_stmt)).all() if (limit > len(results)) else []
        for fc in fcs:
            results.append({
                "id": str(fc.id),
                "type": "flashcard",
                "title": f"Flashcard: {fc.front[:60]}",
                "slug": f"fc-{fc.id}",
                "difficulty": "easy",
                "moduleCode": None,
                "weekNumber": None,
                "description": fc.back or "",
            })

    return results

