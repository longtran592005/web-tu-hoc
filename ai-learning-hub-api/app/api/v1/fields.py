"""CUR-14 C2: Admin & Teacher Field Roadmap Management (/admin/fields/*, /admin/onboarding-settings, /admin/students/*/path-overrides)."""

from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import selectinload

from app.api.deps import DB, CurrentUser
from app.api.v1.curriculum import get_teacher_allowed_modules
from app.core.search_utils import normalize_vn
from app.models.curriculum import (
    CurriculumModule,
    CurriculumModulePrerequisite,
    CurriculumModuleWeek,
    CurriculumTrack,
    CurriculumTrackModule,
    CurriculumUserEnrollment,
    CurriculumUserItemProgress,
    CurriculumWeekItem,
)
from app.models.field import FieldVersion, OnboardingSetting, StudentPathOverride
from app.models.models import AuditLog, Notification, User

router = APIRouter(tags=["fields"])


def ok(data: Any) -> dict[str, Any]:
    return {"success": True, "data": data}


def _require_admin_or_teacher(user: CurrentUser) -> None:
    if user.role not in {"admin", "teacher"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sinh viên không có quyền quản lý lộ trình lĩnh vực.")


def _require_admin(user: CurrentUser) -> None:
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Chỉ quản trị viên mới có quyền thực hiện thao tác này.")


async def _load_track_or_404(db: DB, code: str) -> CurriculumTrack:
    track = await db.scalar(
        select(CurriculumTrack)
        .where(CurriculumTrack.code == code.upper())
        .options(selectinload(CurriculumTrack.track_modules).selectinload(CurriculumTrackModule.module))
    )
    if track is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Không tìm thấy lĩnh vực '{code}'.")
    return track


async def _get_onboarding_settings(db: DB) -> OnboardingSetting:
    row = await db.get(OnboardingSetting, "default")
    if row is None:
        row = OnboardingSetting(id="default", max_fields_per_student=2, placement_skip_threshold_pct=75, require_foundation_before_core=False, rules_json={})
        db.add(row)
        await db.commit()
        await db.refresh(row)
    return row


def _has_cycle(edges: list[tuple[str, str]]) -> bool:
    adj: dict[str, list[str]] = {}
    nodes: set[str] = set()
    for src, dst in edges:
        adj.setdefault(src, []).append(dst)
        nodes.add(src)
        nodes.add(dst)
    visiting: set[str] = set()
    visited: set[str] = set()

    def dfs(u: str) -> bool:
        if u in visiting:
            return True
        if u in visited:
            return False
        visiting.add(u)
        for v in adj.get(u, []):
            if dfs(v):
                return True
        visiting.remove(u)
        visited.add(u)
        return False

    return any(dfs(n) for n in nodes)


class FieldUpdatePayload(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    nameEn: str | None = None
    description: str | None = None
    icon: str | None = None
    status: str | None = Field(default=None, pattern="^(active|hidden)$")
    standardWeeks: int | None = Field(default=None, ge=1, le=200)
    orderIndex: int | None = Field(default=None, ge=0, le=500)


class FieldModuleAddPayload(BaseModel):
    moduleCode: str = Field(min_length=1, max_length=32)
    role: str = Field(default="core", pattern="^(foundation|core|elective)$")
    isRequired: bool = True
    tier: str = Field(default="A", pattern="^(A|B)$")


class FieldReorderPayload(BaseModel):
    moduleCodes: list[str] = Field(min_length=1)


class FieldPrereqEdge(BaseModel):
    sourceModuleCode: str
    targetModuleCode: str


class FieldPrereqsPayload(BaseModel):
    edges: list[FieldPrereqEdge]


class OnboardingSettingsPayload(BaseModel):
    maxFieldsPerStudent: int = Field(ge=1, le=6)
    placementSkipThresholdPct: int = Field(ge=0, le=100)
    requireFoundationBeforeCore: bool


class StudentPathOverridePayload(BaseModel):
    trackCode: str = Field(min_length=1, max_length=20)
    moduleCode: str = Field(min_length=1, max_length=32)
    action: str = Field(pattern="^(add|remove|skip|reset|reorder)$")
    reason: str | None = None


class FieldPublishPayload(BaseModel):
    note: str | None = None


@router.get("/admin/fields")
async def list_admin_fields(db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin_or_teacher(current_user)
    tracks = (
        await db.scalars(
            select(CurriculumTrack)
            .options(selectinload(CurriculumTrack.track_modules).selectinload(CurriculumTrackModule.module))
            .order_by(CurriculumTrack.order_index.asc(), CurriculumTrack.code.asc())
        )
    ).all()
    allowed = await get_teacher_allowed_modules(current_user.id, db) if current_user.role == "teacher" else {"*"}

    enr_counts = dict(
        (
            await db.execute(
                select(CurriculumUserEnrollment.track_id, func.count(CurriculumUserEnrollment.id)).group_by(
                    CurriculumUserEnrollment.track_id
                )
            )
        ).all()
    )

    items = []
    for t in tracks:
        mod_codes = [tm.module.code for tm in t.track_modules if tm.module]
        if current_user.role == "teacher" and not any(mc.upper() in allowed for mc in mod_codes):
            continue
        items.append(
            {
                "id": t.id,
                "code": t.code,
                "title": t.title,
                "nameEn": t.name_en,
                "description": t.description,
                "icon": t.icon,
                "status": t.status,
                "orderIndex": t.order_index,
                "standardWeeks": t.standard_weeks,
                "moduleCount": len(mod_codes),
                "studentCount": int(enr_counts.get(t.id, 0)),
                "canEditAll": current_user.role == "admin",
            }
        )
    return ok(items)


@router.get("/admin/fields/{code}")
async def get_admin_field_detail(code: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin_or_teacher(current_user)
    track = await _load_track_or_404(db, code)
    allowed = await get_teacher_allowed_modules(current_user.id, db) if current_user.role == "teacher" else {"*"}

    mod_ids = [tm.module_id for tm in track.track_modules]
    if current_user.role == "teacher":
        mod_codes = [tm.module.code for tm in track.track_modules if tm.module]
        if not any(mc.upper() in allowed for mc in mod_codes):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Giảng viên không được phân công học phần nào trong lĩnh vực này.")

    prereqs = (
        await db.scalars(
            select(CurriculumModulePrerequisite).where(
                CurriculumModulePrerequisite.from_module_id.in_(mod_ids),
                CurriculumModulePrerequisite.to_module_id.in_(mod_ids),
            )
        )
    ).all() if mod_ids else []
    mod_id_to_code = {tm.module_id: tm.module.code for tm in track.track_modules if tm.module}

    versions = (
        await db.scalars(select(FieldVersion).where(FieldVersion.track_id == track.id).order_by(FieldVersion.version.desc()))
    ).all()
    onboarding = await _get_onboarding_settings(db)
    all_catalog = (await db.scalars(select(CurriculumModule).order_by(CurriculumModule.code.asc()))).all()
    student_count = int(
        (await db.execute(select(func.count(CurriculumUserEnrollment.id)).where(CurriculumUserEnrollment.track_id == track.id))).scalar() or 0
    )

    return ok(
        {
            "id": track.id,
            "code": track.code,
            "title": track.title,
            "nameEn": track.name_en,
            "description": track.description,
            "icon": track.icon,
            "status": track.status,
            "orderIndex": track.order_index,
            "standardWeeks": track.standard_weeks,
            "studentCount": student_count,
            "canEditAll": current_user.role == "admin",
            "modules": [
                {
                    "id": str(tm.id),
                    "moduleId": tm.module_id,
                    "moduleCode": tm.module.code,
                    "title": tm.module.title,
                    "totalWeeks": tm.module.total_weeks,
                    "orderIndex": tm.order_index,
                    "role": tm.role,
                    "isRequired": tm.is_required,
                    "tier": tm.tier,
                    "canEdit": current_user.role == "admin" or tm.module.code.upper() in allowed,
                }
                for tm in sorted(track.track_modules, key=lambda x: x.order_index)
                if tm.module
            ],
            "prerequisites": [
                {
                    "sourceModuleCode": mod_id_to_code.get(p.from_module_id, ""),
                    "targetModuleCode": mod_id_to_code.get(p.to_module_id, ""),
                }
                for p in prereqs
                if p.from_module_id in mod_id_to_code and p.to_module_id in mod_id_to_code
            ],
            "versions": [
                {"id": str(v.id), "version": v.version, "status": v.status, "note": v.note, "createdAt": v.created_at.isoformat()}
                for v in versions
            ],
            "onboardingSettings": {
                "maxFieldsPerStudent": onboarding.max_fields_per_student,
                "placementSkipThresholdPct": onboarding.placement_skip_threshold_pct,
                "requireFoundationBeforeCore": onboarding.require_foundation_before_core,
            },
            "catalogModules": [{"code": m.code, "title": m.title, "totalWeeks": m.total_weeks} for m in all_catalog],
        }
    )


@router.put("/admin/fields/{code}")
async def update_admin_field(code: str, payload: FieldUpdatePayload, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin(current_user)
    track = await _load_track_or_404(db, code)
    before = {"title": track.title, "status": track.status, "standardWeeks": track.standard_weeks}
    if payload.title is not None:
        track.title = payload.title.strip()
    if payload.nameEn is not None:
        track.name_en = payload.nameEn.strip() or None
    if payload.description is not None:
        track.description = payload.description.strip()
    if payload.icon is not None:
        track.icon = payload.icon.strip() or None
    if payload.status is not None:
        track.status = payload.status
    if payload.standardWeeks is not None:
        track.standard_weeks = payload.standardWeeks
    if payload.orderIndex is not None:
        track.order_index = payload.orderIndex

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="field_update",
            target_type="curriculum_track",
            target_id=track.id,
            description=f"Cập nhật thông tin lĩnh vực {track.code}",
            details={"before": before, "after": {"title": track.title, "status": track.status, "standardWeeks": track.standard_weeks}},
        )
    )
    await db.commit()
    return ok({"updated": True, "code": track.code})


@router.post("/admin/fields/{code}/modules")
async def add_module_to_field(code: str, payload: FieldModuleAddPayload, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin(current_user)
    track = await _load_track_or_404(db, code)
    mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == payload.moduleCode.upper()))
    if mod is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Không tìm thấy học phần '{payload.moduleCode}'.")

    existing = await db.scalar(
        select(CurriculumTrackModule).where(CurriculumTrackModule.track_id == track.id, CurriculumTrackModule.module_id == mod.id)
    )
    if existing is not None:
        existing.role = payload.role
        existing.is_required = payload.isRequired
        existing.tier = payload.tier
    else:
        max_ord = max((tm.order_index for tm in track.track_modules), default=0)
        db.add(
            CurriculumTrackModule(
                id=uuid.uuid4(),
                track_id=track.id,
                module_id=mod.id,
                order_index=max_ord + 1,
                is_required=payload.isRequired,
                role=payload.role,
                tier=payload.tier,
                is_sample=False,
            )
        )

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="field_module_add",
            target_type="curriculum_track",
            target_id=track.id,
            description=f"Thêm/cập nhật học phần {mod.code} vào lĩnh vực {track.code}",
            details={"moduleCode": mod.code, "role": payload.role, "isRequired": payload.isRequired, "tier": payload.tier},
        )
    )
    await db.commit()
    return ok({"added": True, "moduleCode": mod.code})


@router.delete("/admin/fields/{code}/modules/{module_code}")
async def remove_module_from_field(code: str, module_code: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin(current_user)
    track = await _load_track_or_404(db, code)
    mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == module_code.upper()))
    if mod is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Không tìm thấy học phần '{module_code}'.")
    await db.execute(
        delete(CurriculumTrackModule).where(CurriculumTrackModule.track_id == track.id, CurriculumTrackModule.module_id == mod.id)
    )
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="field_module_remove",
            target_type="curriculum_track",
            target_id=track.id,
            description=f"Gỡ học phần {mod.code} khỏi lĩnh vực {track.code}",
            details={"moduleCode": mod.code},
        )
    )
    await db.commit()
    return ok({"removed": True, "moduleCode": mod.code})


@router.post("/admin/fields/{code}/reorder")
async def reorder_field_modules(code: str, payload: FieldReorderPayload, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin_or_teacher(current_user)
    track = await _load_track_or_404(db, code)
    if current_user.role == "teacher":
        allowed = await get_teacher_allowed_modules(current_user.id, db)
        if not any(mc.upper() in allowed for mc in payload.moduleCodes):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Giảng viên không có quyền sắp xếp lĩnh vực này.")

    by_code = {tm.module.code.upper(): tm for tm in track.track_modules if tm.module}
    for idx, mc in enumerate(payload.moduleCodes, start=1):
        tm = by_code.get(mc.upper())
        if tm:
            tm.order_index = idx
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="field_reorder",
            target_type="curriculum_track",
            target_id=track.id,
            description=f"Đổi thứ tự học phần lĩnh vực {track.code}",
            details={"order": payload.moduleCodes},
        )
    )
    await db.commit()
    return ok({"reordered": True, "count": len(payload.moduleCodes)})


@router.put("/admin/fields/{code}/prerequisites")
async def update_field_prerequisites(code: str, payload: FieldPrereqsPayload, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin(current_user)
    track = await _load_track_or_404(db, code)
    by_code = {tm.module.code.upper(): tm.module_id for tm in track.track_modules if tm.module}

    edge_pairs: list[tuple[str, str]] = []
    for e in payload.edges:
        src = e.sourceModuleCode.upper()
        dst = e.targetModuleCode.upper()
        if src not in by_code or dst not in by_code:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"Học phần không thuộc lĩnh vực {track.code}: {src} -> {dst}")
        if src == dst:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"Không thể tự tiên quyết chính mình ({src}).")
        edge_pairs.append((src, dst))

    if _has_cycle(edge_pairs):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Đồ thị tiên quyết của lĩnh vực bị tạo chu trình, không thể lưu.")

    mod_ids = list(by_code.values())
    if mod_ids:
        await db.execute(
            delete(CurriculumModulePrerequisite).where(
                CurriculumModulePrerequisite.from_module_id.in_(mod_ids),
                CurriculumModulePrerequisite.to_module_id.in_(mod_ids),
            )
        )
    for src, dst in edge_pairs:
        db.add(
            CurriculumModulePrerequisite(
                id=uuid.uuid4(),
                from_module_id=by_code[src],
                to_module_id=by_code[dst],
            )
        )

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="field_prerequisites_update",
            target_type="curriculum_track",
            target_id=track.id,
            description=f"Cập nhật {len(edge_pairs)} quan hệ tiên quyết trong {track.code}",
            details={"edges": [f"{s}->{d}" for s, d in edge_pairs]},
        )
    )
    await db.commit()
    return ok({"updated": True, "edgeCount": len(edge_pairs)})


@router.put("/admin/onboarding-settings")
async def update_onboarding_settings(payload: OnboardingSettingsPayload, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin(current_user)
    row = await _get_onboarding_settings(db)
    row.max_fields_per_student = payload.maxFieldsPerStudent
    row.placement_skip_threshold_pct = payload.placementSkipThresholdPct
    row.require_foundation_before_core = payload.requireFoundationBeforeCore
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="onboarding_settings_update",
            target_type="onboarding_settings",
            target_id="default",
            description="Cập nhật cấu hình onboarding lĩnh vực",
            details=payload.model_dump(),
        )
    )
    await db.commit()
    return ok(payload.model_dump())


@router.get("/admin/fields/{code}/students")
async def list_field_students(
    code: str,
    db: DB,
    current_user: CurrentUser,
    q: Annotated[str | None, Query()] = None,
) -> dict[str, Any]:
    _require_admin_or_teacher(current_user)
    track = await _load_track_or_404(db, code)
    enrs = (
        await db.scalars(select(CurriculumUserEnrollment).where(CurriculumUserEnrollment.track_id == track.id))
    ).all()
    if not enrs:
        return ok([])

    user_ids = [e.user_id for e in enrs]
    users = {u.id: u for u in (await db.scalars(select(User).where(User.id.in_(user_ids)))).all()}

    mod_ids = [tm.module_id for tm in track.track_modules]
    weeks = (await db.scalars(select(CurriculumModuleWeek.id).where(CurriculumModuleWeek.module_id.in_(mod_ids)))).all() if mod_ids else []
    total_items = int(
        (await db.execute(select(func.count(CurriculumWeekItem.id)).where(CurriculumWeekItem.week_id.in_(weeks)))).scalar() or 0
    ) if weeks else 0

    done_rows = (
        await db.execute(
            select(CurriculumUserItemProgress.user_id, func.count(CurriculumUserItemProgress.id))
            .where(CurriculumUserItemProgress.user_id.in_(user_ids), CurriculumUserItemProgress.status == "completed")
            .group_by(CurriculumUserItemProgress.user_id)
        )
    ).all()
    done_by_user = {uid: int(cnt) for uid, cnt in done_rows}

    overrides = (
        await db.scalars(
            select(StudentPathOverride)
            .where(StudentPathOverride.track_id == track.id, StudentPathOverride.user_id.in_(user_ids))
            .order_by(StudentPathOverride.created_at.desc())
        )
    ).all()
    ov_by_user: dict[uuid.UUID, list[dict[str, Any]]] = {}
    for ov in overrides:
        ov_by_user.setdefault(ov.user_id, []).append(
            {"moduleCode": ov.module_code, "action": ov.action, "reason": ov.reason, "createdAt": ov.created_at.isoformat()}
        )

    qn = normalize_vn(q) if q and q.strip() else ""
    out = []
    for e in enrs:
        u = users.get(e.user_id)
        if not u:
            continue
        if qn and qn not in normalize_vn(u.full_name) and qn not in normalize_vn(u.student_code):
            continue
        done_cnt = done_by_user.get(u.id, 0)
        pct = round(min(100.0, (done_cnt / total_items) * 100.0), 1) if total_items > 0 else 0.0
        out.append(
            {
                "userId": str(u.id),
                "studentCode": u.student_code,
                "fullName": u.full_name,
                "status": e.status,
                "weeklyHours": e.weekly_hours,
                "progressPct": pct,
                "overrides": ov_by_user.get(u.id, []),
            }
        )
    return ok(out)


@router.get("/admin/fields/{code}/analytics")
async def get_field_analytics(code: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin_or_teacher(current_user)
    track = await _load_track_or_404(db, code)
    enrs = (await db.scalars(select(CurriculumUserEnrollment).where(CurriculumUserEnrollment.track_id == track.id))).all()
    completed_count = sum(1 for e in enrs if e.status == "completed")
    avg_hours = round(sum(e.weekly_hours for e in enrs) / len(enrs), 1) if enrs else 0.0

    mod_rates = []
    for tm in sorted(track.track_modules, key=lambda x: x.order_index):
        if not tm.module:
            continue
        mod_rates.append({"moduleCode": tm.module.code, "title": tm.module.title, "totalWeeks": tm.module.total_weeks})

    return ok(
        {
            "trackCode": track.code,
            "enrollmentCount": len(enrs),
            "completedCount": completed_count,
            "avgWeeklyHours": avg_hours,
            "moduleBreakdown": mod_rates,
        }
    )


@router.post("/admin/students/{user_id}/path-overrides")
async def create_student_path_override(
    user_id: str,
    payload: StudentPathOverridePayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    _require_admin_or_teacher(current_user)
    try:
        uid = uuid.UUID(user_id)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ID sinh viên không hợp lệ.") from err

    student = await db.get(User, uid)
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sinh viên.")
    track = await _load_track_or_404(db, payload.trackCode)

    if current_user.role == "teacher":
        allowed = await get_teacher_allowed_modules(current_user.id, db)
        if payload.moduleCode.upper() not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Giảng viên chỉ được điều chỉnh học phần được phân công.")

    ov = StudentPathOverride(
        id=uuid.uuid4(),
        user_id=student.id,
        track_id=track.id,
        module_code=payload.moduleCode.upper(),
        action=payload.action,
        reason=payload.reason,
        actor_id=current_user.id,
    )
    db.add(ov)
    db.add(
        Notification(
            user_id=student.id,
            title=f"Lộ trình {track.code} đã được điều chỉnh",
            body=f"Học phần {payload.moduleCode.upper()} đã được cập nhật ({payload.action}). Lý do: {payload.reason or 'Theo điều chỉnh của giảng viên/quản trị viên.'}",
            type="system",
            href="/roadmap",
        )
    )
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="student_path_override",
            target_type="user",
            target_id=str(student.id),
            description=f"Điều chỉnh lộ trình {track.code} ({payload.action} {payload.moduleCode.upper()}) cho {student.student_code}",
            details=payload.model_dump(),
        )
    )
    await db.commit()
    return ok({"overrideId": str(ov.id), "action": ov.action, "moduleCode": ov.module_code})


@router.post("/admin/fields/{code}/publish")
async def publish_field_version(
    code: str,
    db: DB,
    current_user: CurrentUser,
    payload: FieldPublishPayload | None = None,
) -> dict[str, Any]:
    _require_admin(current_user)
    track = await _load_track_or_404(db, code)
    latest = await db.scalar(
        select(FieldVersion).where(FieldVersion.track_id == track.id).order_by(FieldVersion.version.desc()).limit(1)
    )
    next_ver = (latest.version + 1) if latest else 1
    snapshot = {
        "title": track.title,
        "status": track.status,
        "standardWeeks": track.standard_weeks,
        "modules": [
            {
                "moduleId": tm.module_id,
                "moduleCode": tm.module.code,
                "orderIndex": tm.order_index,
                "role": tm.role,
                "isRequired": tm.is_required,
                "tier": tm.tier,
            }
            for tm in sorted(track.track_modules, key=lambda x: x.order_index)
            if tm.module
        ],
    }
    db.add(
        FieldVersion(
            id=uuid.uuid4(),
            track_id=track.id,
            version=next_ver,
            status="published",
            snapshot_json=snapshot,
            note=(payload.note if payload else None) or f"Xuất bản lĩnh vực {track.code} v{next_ver}",
            created_by=current_user.id,
        )
    )
    affected = int(
        (await db.execute(select(func.count(CurriculumUserEnrollment.id)).where(CurriculumUserEnrollment.track_id == track.id))).scalar() or 0
    )
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="field_publish",
            target_type="curriculum_track",
            target_id=track.id,
            description=f"Xuất bản lĩnh vực {track.code} v{next_ver} (giữ nguyên tiến độ của {affected} sinh viên)",
            details={"version": next_ver, "affectedStudents": affected},
        )
    )
    await db.commit()
    return ok({"published": True, "version": next_ver, "affectedStudentsCount": affected})


@router.post("/admin/fields/{code}/revert/{version}")
async def revert_field_version(code: str, version: int, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin(current_user)
    track = await _load_track_or_404(db, code)
    ver_row = await db.scalar(select(FieldVersion).where(FieldVersion.track_id == track.id, FieldVersion.version == version))
    if ver_row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Không tìm thấy phiên bản v{version} của {track.code}.")

    snap = ver_row.snapshot_json or {}
    if snap.get("title"):
        track.title = snap["title"]
    if snap.get("status"):
        track.status = snap["status"]
    await db.execute(delete(CurriculumTrackModule).where(CurriculumTrackModule.track_id == track.id))
    for m in snap.get("modules", []):
        db.add(
            CurriculumTrackModule(
                id=uuid.uuid4(),
                track_id=track.id,
                module_id=m["moduleId"],
                order_index=m["orderIndex"],
                role=m.get("role", "core"),
                is_required=m.get("isRequired", True),
                tier=m.get("tier", "A"),
                is_sample=False,
            )
        )
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="field_revert",
            target_type="curriculum_track",
            target_id=track.id,
            description=f"Hoàn tác lĩnh vực {track.code} về phiên bản v{version}",
            details={"revertedTo": version},
        )
    )
    await db.commit()
    return ok({"reverted": True, "revertedTo": version})
