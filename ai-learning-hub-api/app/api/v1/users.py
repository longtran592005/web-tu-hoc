"""Endpoints người dùng (`/users/*`, `/teachers/:id/profile`) — B1c.2.

Port từ B1b.2, thích ứng infra hiện tại: envelope, CSRF (X-Requested-With),
phiên cookie httpOnly, lockout Redis, PBKDF2. Khuôn phản hồi bám frontend:
- TeacherProfile (src/types/user.ts): {userId, teacherCode, departmentName,
  academicTitle, courseIds, assignedClassNames, officeHours}
- list/create/update/delete/bulk-status/export.csv cho quản trị.

Thứ tự khai báo: các path TĨNH (me, export.csv, bulk-status) đứng trước
path tham số ({user_id}) để không bị khớp nhầm.
"""

import csv
import io
import uuid
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import (
    CSRF,
    DB,
    CurrentUser,
    class_from_code,
    cohort_from_code,
    is_valid_student_code,
    normalize_email_default,
    require_roles,
)
from app.core.errors import APIError
from app.core.security import hash_password
from app.core.search_utils import normalize_vn
from app.models import StudentProfile, TeacherAssignment, TeacherProfile, User
from app.services.audit import write_audit
from app.services.serde import admin_user_payload, user_payload

router = APIRouter(dependencies=[CSRF], tags=["users"])

ADMIN_ONLY = Annotated[User, Depends(require_roles("admin"))]
CREATABLE_ROLES = frozenset({"student", "teacher", "admin"})
BULK_STATUSES = frozenset({"active", "locked", "inactive"})

PROFILE_ALIASES: dict[str, str] = {
    "fullName": "full_name",
    "phone": "phone",
    "avatarUrl": "avatar_url",
    "bio": "bio",
    "learningGoal": "learning_goal",
    "careerInterest": "career_interest",
    "dailyStudyTargetMinutes": "daily_study_target_minutes",
    "weeklyStudyTargetMinutes": "weekly_study_target_minutes",
    "preferredLearningStyle": "preferred_learning_style",
}


class UpdateMePayload(BaseModel):
    """Cập nhật hồ sơ cá nhân (khớp UpdateProfilePayload bên frontend)."""

    model_config = ConfigDict(populate_by_name=True)

    full_name: str | None = Field(default=None, alias="fullName", max_length=255)
    phone: str | None = Field(default=None, max_length=32)
    avatar_url: str | None = Field(default=None, alias="avatarUrl", max_length=500)
    bio: str | None = Field(default=None, max_length=1000)
    learning_goal: str | None = Field(default=None, alias="learningGoal", max_length=500)
    career_interest: str | None = Field(default=None, alias="careerInterest", max_length=500)
    weekly_study_target_minutes: int | None = Field(
        default=None, alias="weeklyStudyTargetMinutes", ge=0, le=10000
    )
    daily_study_target_minutes: int | None = Field(
        default=None, alias="dailyStudyTargetMinutes", ge=0, le=1440
    )
    preferred_learning_style: str | None = Field(
        default=None, alias="preferredLearningStyle", max_length=20
    )


class CreatePayload(BaseModel):
    """Tạo tài khoản (admin); code + role bắt buộc."""

    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(min_length=2, max_length=32)
    full_name: str = Field(default="", alias="fullName", max_length=255)
    email: str | None = Field(default=None, max_length=255)
    password: str | None = Field(default=None, min_length=8, max_length=128)
    role: str = "student"
    class_name: str | None = Field(default=None, alias="className", max_length=50)


class UpdateUserPayload(BaseModel):
    """Cập nhật người dùng (self: hồ sơ; admin: thêm trạng thái)."""

    model_config = ConfigDict(populate_by_name=True)

    full_name: str | None = Field(default=None, alias="fullName", max_length=255)
    phone: str | None = Field(default=None, max_length=32)
    status: str | None = Field(default=None, max_length=20)


class BulkStatusPayload(BaseModel):
    """Đổi trạng thái hàng loạt (admin)."""

    model_config = ConfigDict(populate_by_name=True)

    user_ids: list[str] = Field(alias="userIds", min_length=1)
    status: str = Field(min_length=3, max_length=20)


async def get_user_or_404(db: AsyncSession, user_id: str, *, with_profiles: bool = True) -> User:
    """Nạp user theo UUID; 400 nếu không phải UUID, 404 nếu không thấy."""
    try:
        user_uuid = uuid.UUID(user_id)
    except ValueError as exc:
        raise APIError(400, "BAD_REQUEST", "Mã người dùng không hợp lệ.") from exc
    stmt = select(User)
    if with_profiles:
        stmt = stmt.options(
            selectinload(User.student_profile),
            selectinload(User.teacher_profile),
            selectinload(User.admin_profile),
        )
    user = (await db.execute(stmt.where(User.id == user_uuid))).scalar_one_or_none()
    if user is None:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy người dùng.")
    return user


def _apply_profile_fields(user: User, payload: UpdateMePayload) -> bool:
    """Áp các trường hồ sơ được gửi lên; trả về True nếu có thay đổi."""
    changed = False
    for attr in PROFILE_ALIASES.values():
        value = getattr(payload, attr)
        if value is not None:
            setattr(user, attr, value)
            changed = True
    return changed


@router.patch("/users/me")
async def update_me(payload: UpdateMePayload, user: CurrentUser, db: DB) -> dict[str, Any]:
    """Cập nhật hồ sơ của chính tài khoản."""
    changed = _apply_profile_fields(user, payload)
    if changed:
        await write_audit(
            db,
            actor=user,
            action="profile.update",
            description=f"Cập nhật hồ sơ cá nhân {user.student_code}.",
            level="info",
            target_id=user.student_code,
        )
        await db.commit()
    return user_payload(user)


@router.get("/users")
async def list_users(
    current_user: CurrentUser,
    db: DB,
    search: str | None = None,
    role: str | None = None,
    status: str | None = None,
) -> list[dict[str, Any]]:
    """Danh sách tài khoản: admin xem toàn bộ; teacher chỉ xem SV thuộc lớp được phân công; student 403."""
    if current_user.role == "student":
        raise APIError(403, "PERMISSION_DENIED", "Sinh viên không có quyền xem danh sách người dùng.")
    if current_user.role not in {"admin", "teacher"}:
        raise APIError(403, "PERMISSION_DENIED", "Không có quyền truy cập.")
    if current_user.role == "teacher" and role != "student":
        raise APIError(403, "PERMISSION_DENIED", "Giảng viên chỉ được xem danh sách sinh viên thuộc phạm vi phân công.")

    stmt = select(User).where(User.deleted_at.is_(None)).order_by(User.created_at.desc()).limit(500)

    if current_user.role == "teacher":
        tp = await db.scalar(select(TeacherProfile).where(TeacherProfile.user_id == current_user.id))
        ta_classes = (
            await db.scalars(select(TeacherAssignment.class_code).where(TeacherAssignment.teacher_id == current_user.id))
        ).all()
        allowed_classes = {c for c in (tp.assigned_class_names if tp and tp.assigned_class_names else []) if c} | {
            c for c in ta_classes if c
        }
        if not allowed_classes:
            return []
        stmt = stmt.join(StudentProfile, StudentProfile.user_id == User.id).where(
            User.role == "student",
            StudentProfile.class_name.in_(allowed_classes),
        )
    elif role and role != "all":
        stmt = stmt.where(User.role == role)

    if status and status != "all":
        stmt = stmt.where(User.status == status)
    stmt = stmt.options(
        selectinload(User.student_profile),
        selectinload(User.teacher_profile),
        selectinload(User.admin_profile),
    )
    rows = (await db.execute(stmt)).scalars().all()
    if search and search.strip():
        qn = normalize_vn(search)
        rows = [
            u
            for u in rows
            if qn in normalize_vn(u.student_code)
            or qn in normalize_vn(u.full_name)
            or qn in normalize_vn(u.email or "")
            or (u.student_profile is not None and qn in normalize_vn(u.student_profile.class_name or ""))
        ]
    return [admin_user_payload(user) for user in rows]


@router.get("/users/export.csv")
async def export_users_csv(
    admin_user: ADMIN_ONLY, db: DB, role: str | None = None, status: str | None = None
) -> Response:
    """Xuất CSV danh sách người dùng (UTF-8 BOM) — admin."""
    _ = admin_user
    query = select(User).where(User.deleted_at.is_(None)).order_by(User.created_at.desc())
    if role:
        query = query.where(User.role == role)
    if status:
        query = query.where(User.status == status)
    query = query.options(selectinload(User.student_profile))
    rows = (await db.execute(query)).scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "ID",
            "Mã SV/Cán bộ",
            "Họ và tên",
            "Email",
            "Vai trò",
            "Trạng thái",
            "Lớp",
            "Khóa",
            "Ngày tạo",
        ]
    )
    for row in rows:
        profile = row.student_profile
        writer.writerow(
            [
                str(row.id),
                row.student_code,
                row.full_name,
                row.email,
                row.role,
                row.status,
                profile.class_name if profile else "",
                profile.cohort if profile else "",
                row.created_at.isoformat() if row.created_at else "",
            ]
        )
    body = "\ufeff" + output.getvalue()
    await write_audit(
        db,
        actor=admin_user,
        action="users.export.csv",
        description=f"Xuất CSV danh sách người dùng ({len(rows)} dòng).",
        level="info",
        target_type="csv",
    )
    await db.commit()
    return Response(
        content=body.encode("utf-8"),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="users.csv"'},
    )


@router.post("/users")
async def create_user(payload: CreatePayload, user: CurrentUser, db: DB) -> dict[str, Any]:
    """Tạo tài khoản mới (admin)."""
    if user.role != "admin":
        raise APIError(403, "FORBIDDEN", "Chỉ admin được tạo tài khoản.")
    if payload.role not in CREATABLE_ROLES:
        raise APIError(400, "BAD_REQUEST", "Vai trò không hợp lệ.")

    code = payload.code.strip()
    if payload.role == "student" and not is_valid_student_code(code):
        raise APIError(
            400,
            "VALIDATION_ERROR",
            "Mã sinh viên không hợp lệ — cần 7 chữ số, hai chữ số đầu là 23-26.",
            details={"field": "code"},
        )

    email = payload.email
    if not email:
        email = normalize_email_default(code)

    duplicate = (
        await db.execute(select(User).where(or_(User.student_code == code, User.email == email)))
    ).scalar_one_or_none()
    if duplicate is not None:
        raise APIError(
            409,
            "CONFLICT",
            "Email này đã được sử dụng trên hệ thống."
            if duplicate.email == email
            else "Mã định danh này đã được đăng ký tài khoản.",
        )

    new_user = User(
        student_code=code,
        email=email,
        full_name=payload.full_name.strip() or code,
        role=payload.role,
        status="active",
        password=hash_password(payload.password or "123456"),
    )
    if payload.role == "student":
        new_user.student_profile = StudentProfile(
            user_id=new_user.id,
            class_name=payload.class_name or class_from_code(code),
            cohort=cohort_from_code(code),
            department="CNTT",
            major="Công nghệ thông tin",
        )
    elif payload.role == "teacher":
        new_user.teacher_profile = TeacherProfile(
            user_id=new_user.id,
            department_name="Bộ môn Công nghệ thông tin",
        )
    db.add(new_user)
    await write_audit(
        db,
        actor=user,
        action="user.create",
        description=f"Tạo tài khoản {code} ({payload.role}).",
        level="info",
        target_id=code,
    )
    await db.commit()
    fresh = (
        await db.execute(
            select(User)
            .options(
                selectinload(User.student_profile),
                selectinload(User.teacher_profile),
                selectinload(User.admin_profile),
            )
            .where(User.id == new_user.id)
        )
    ).scalar_one()
    return admin_user_payload(fresh)


@router.post("/users/bulk-status")
async def bulk_update_status(
    payload: BulkStatusPayload, user: CurrentUser, db: DB
) -> dict[str, Any]:
    """Đổi trạng thái hàng loạt (admin)."""
    if user.role != "admin":
        raise APIError(403, "FORBIDDEN", "Chỉ admin được đổi trạng thái hàng loạt.")
    if payload.status not in BULK_STATUSES:
        raise APIError(400, "BAD_REQUEST", "Trạng thái không hợp lệ.")
    uuids: list[uuid.UUID] = []
    for raw_id in payload.user_ids:
        try:
            uuids.append(uuid.UUID(raw_id))
        except ValueError as exc:
            raise APIError(400, "BAD_REQUEST", f"Mã người dùng không hợp lệ: {raw_id}.") from exc
    rows = (
        (await db.execute(select(User).where(User.id.in_(uuids), User.deleted_at.is_(None))))
        .scalars()
        .all()
    )
    count = 0
    for row in rows:
        if row.id == user.id:
            continue  # không tự đổi trạng thái chính mình
        row.status = payload.status
        count += 1
    await write_audit(
        db,
        actor=user,
        action="users.bulk_status",
        description=f"Đổi trạng thái {count} tài khoản sang '{payload.status}'.",
        level="warning" if payload.status != "active" else "info",
    )
    await db.commit()
    return {"updated": count}


@router.get("/users/{user_id}")
async def get_user(user_id: str, user: CurrentUser, db: DB) -> dict[str, Any]:
    """Chi tiết người dùng (Self hoặc Admin)."""
    target = await get_user_or_404(db, user_id)
    if user.id != target.id and user.role != "admin":
        raise APIError(403, "FORBIDDEN", "Chỉ chính chủ hoặc admin được xem hồ sơ này.")
    return admin_user_payload(target)


@router.patch("/users/{user_id}")
async def update_user(
    user_id: str, payload: UpdateUserPayload, user: CurrentUser, db: DB
) -> dict[str, Any]:
    """Cập nhật người dùng (self: hồ sơ; admin: thêm trạng thái)."""
    target = await get_user_or_404(db, user_id)
    if user.id != target.id and user.role != "admin":
        raise APIError(403, "FORBIDDEN", "Chỉ chính chủ hoặc admin được sửa hồ sơ.")
    if user.role != "admin" and payload.status is not None:
        raise APIError(403, "FORBIDDEN", "Chỉ admin được đổi trạng thái.")
    if payload.status is not None and payload.status not in BULK_STATUSES:
        raise APIError(400, "BAD_REQUEST", "Trạng thái không hợp lệ.")

    changed_status = False
    if payload.full_name is not None:
        if not payload.full_name.strip():
            raise APIError(400, "BAD_REQUEST", "Tên không được rỗng.")
        target.full_name = payload.full_name.strip()
    if payload.phone is not None:
        target.phone = payload.phone.strip() or None
    if payload.status is not None and payload.status != target.status:
        changed_status = True
        target.status = payload.status

    await write_audit(
        db,
        actor=user,
        action="user.status" if changed_status else "user.update",
        description=f"Cập nhật hồ sơ {target.student_code}"
        + (f"; trạng thái '{payload.status}'" if changed_status else ""),
        level="warning" if changed_status else "info",
        target_id=target.student_code,
    )
    await db.commit()
    return admin_user_payload(target)


@router.delete("/users/{user_id}")
async def delete_user(user_id: str, user: CurrentUser, db: DB) -> dict[str, Any]:
    """Xóa mềm người dùng (admin; không xóa chính mình)."""
    if user.role != "admin":
        raise APIError(403, "FORBIDDEN", "Chỉ admin được xóa tài khoản.")
    target = await get_user_or_404(db, user_id)
    if target.id == user.id:
        raise APIError(400, "BAD_REQUEST", "Không thể xóa chính mình.")
    target.deleted_at = datetime.now(UTC)
    target.status = "inactive"
    await write_audit(
        db,
        actor=user,
        action="user.delete",
        description=f"Xóa mềm tài khoản {target.student_code} ({target.full_name}).",
        level="warning",
        target_id=target.student_code,
    )
    await db.commit()
    return {"success": True}


@router.get("/teachers/{user_id}/profile")
async def get_teacher_profile(user_id: str, user: CurrentUser, db: DB) -> dict[str, Any]:
    """Hồ sơ giảng viên (Self hoặc Admin) — khuôn TeacherProfile frontend."""
    target = await get_user_or_404(db, user_id)
    if user.id != target.id and user.role != "admin":
        raise APIError(403, "FORBIDDEN", "Chỉ chính chủ hoặc admin được xem hồ sơ này.")
    if target.role != "teacher" or target.teacher_profile is None:
        raise APIError(404, "NOT_FOUND", "Giảng viên không tồn tại.")

    assignments = (
        (
            await db.execute(
                select(TeacherAssignment).where(TeacherAssignment.teacher_id == target.id)
            )
        )
        .scalars()
        .all()
    )
    assigned_classes = {row.class_code for row in assignments}
    assigned_classes.update(target.teacher_profile.assigned_class_names or [])
    course_ids = list(dict.fromkeys(row.course_id for row in assignments))
    return {
        "userId": str(target.id),
        "teacherCode": target.student_code,
        "departmentName": target.teacher_profile.department_name,
        "academicTitle": "Giảng viên",
        "courseIds": course_ids,
        "assignedClassNames": sorted(assigned_classes),
        "officeHours": "",
    }


@router.get("/me/header-stats")
async def get_my_header_stats(current_user: CurrentUser, db: DB) -> dict[str, Any]:
    """CUR-15B B3: Nguồn dữ liệu thật duy nhất cho Header (XP, cấp, streak, giờ học, flashcard, quota AI)."""
    from zoneinfo import ZoneInfo  # noqa: PLC0415
    from sqlalchemy import func  # noqa: PLC0415
    from app.models.models import (  # noqa: PLC0415
        AiQuotaUsage,
        FlashcardReview,
        StudySession,
        UserGamification,
        XpLedgerEntry,
    )
    from app.services.xp import calculate_level  # noqa: PLC0415

    vn_tz = ZoneInfo("Asia/Ho_Chi_Minh")
    now_vn = datetime.now(vn_tz)
    today_start_vn = now_vn.replace(hour=0, minute=0, second=0, microsecond=0)
    today_date_key = now_vn.strftime("%Y-%m-%d")

    # Study minutes today (Asia/Ho_Chi_Minh)
    study_secs = int(
        (
            await db.scalar(
                select(func.coalesce(func.sum(StudySession.active_seconds), 0)).where(
                    StudySession.user_id == current_user.id,
                    StudySession.started_at >= today_start_vn,
                )
            )
        )
        or 0
    )
    today_minutes = study_secs // 60

    # AI Quota today
    quota_limit = 20
    q_row = await db.scalar(
        select(AiQuotaUsage).where(
            AiQuotaUsage.user_id == current_user.id,
            AiQuotaUsage.date == today_date_key,
        )
    )
    ai_used = int(q_row.used) if q_row else 0
    ai_remaining = max(0, quota_limit - ai_used)

    if current_user.role != "student":
        return {
            "success": True,
            "data": {
                "showGamification": False,
                "xp": None,
                "level": None,
                "levelName": None,
                "nextLevelXp": None,
                "xpToNextLevel": None,
                "streak": None,
                "todayStudyMinutes": today_minutes,
                "dueFlashcardsToday": None,
                "aiQuotaUsed": ai_used,
                "aiQuotaLimit": quota_limit,
                "aiQuotaRemaining": ai_remaining,
            },
        }

    # Student XP from XpLedgerEntry (authoritative) + UserGamification streak
    ledger_xp = int(
        (
            await db.scalar(
                select(func.coalesce(func.sum(XpLedgerEntry.points), 0)).where(
                    XpLedgerEntry.user_id == current_user.id
                )
            )
        )
        or 0
    )
    gam = await db.scalar(
        select(UserGamification).where(UserGamification.user_id == current_user.id)
    )
    if gam is not None and gam.xp != ledger_xp:
        gam.xp = ledger_xp
        await db.commit()

    lvl, lvl_name, _xp_in_lvl, xp_to_next, _pct = calculate_level(ledger_xp)
    next_lvl_xp = ledger_xp + xp_to_next
    streak = int(gam.streak_days) if gam else 0

    # Due flashcards today: cards the user has started reviewing whose latest next_review <= now
    from datetime import timedelta  # noqa: PLC0415

    now_utc = datetime.now(UTC)
    rev_rows = (
        await db.scalars(
            select(FlashcardReview)
            .where(FlashcardReview.user_id == current_user.id)
            .order_by(FlashcardReview.reviewed_at.desc())
        )
    ).all()
    latest_by_card: dict[str, FlashcardReview] = {}
    for rv in rev_rows:
        if rv.card_id not in latest_by_card:
            latest_by_card[rv.card_id] = rv
    due_cards = sum(
        1
        for rv in latest_by_card.values()
        if rv.reviewed_at + timedelta(days=int(rv.interval_days or 0)) <= now_utc
    )

    return {
        "success": True,
        "data": {
            "showGamification": True,
            "xp": ledger_xp,
            "level": lvl,
            "levelName": lvl_name,
            "nextLevelXp": next_lvl_xp,
            "xpToNextLevel": xp_to_next,
            "streak": streak,
            "todayStudyMinutes": today_minutes,
            "dueFlashcardsToday": due_cards,
            "aiQuotaUsed": ai_used,
            "aiQuotaLimit": quota_limit,
            "aiQuotaRemaining": ai_remaining,
        },
    }


# ==============================================================================
# CUR-15F: QUẢN LÝ DANH SÁCH & CHI TIẾT SINH VIÊN CHO GIẢNG VIÊN / ADMIN
# ==============================================================================


class TeacherNotifyPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    studentIds: list[str] = Field(min_length=1, max_length=200)
    title: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=2, max_length=2000)


async def _teacher_authorized_classes(user: User, db: AsyncSession) -> list[str]:
    if user.role == "admin":
        ta_cls = (await db.scalars(select(TeacherAssignment.class_code).distinct())).all()
        sp_cls = (await db.scalars(select(StudentProfile.class_name).distinct())).all()
        ordered: list[str] = []
        seen: set[str] = set()
        for c in [*ta_cls, *sp_cls]:
            if c and c not in seen:
                seen.add(c)
                ordered.append(c)
        return ordered
    if user.role == "teacher":
        ta_cls = (
            await db.scalars(
                select(TeacherAssignment.class_code)
                .where(TeacherAssignment.teacher_id == user.id)
                .distinct()
            )
        ).all()
        tp = await db.scalar(select(TeacherProfile).where(TeacherProfile.user_id == user.id))
        tp_cls = list(tp.assigned_class_names or []) if tp else []
        ordered = []
        seen = set()
        for c in [*tp_cls, *ta_cls]:
            if c and c not in seen:
                seen.add(c)
                ordered.append(c)
        return ordered
    return []


async def _build_teacher_student_rows(
    current_user: User,
    db: AsyncSession,
    *,
    search: str | None = None,
    class_name: str | None = None,
    track_code: str | None = None,
    risk_level: str | None = None,
    activity: str | None = None,
) -> tuple[list[dict[str, Any]], list[str]]:
    if current_user.role == "student":
        raise APIError(403, "PERMISSION_DENIED", "Sinh viên không có quyền truy cập danh sách sinh viên.")
    if current_user.role not in {"teacher", "admin"}:
        raise APIError(403, "PERMISSION_DENIED", "Không có quyền truy cập.")

    allowed_classes = await _teacher_authorized_classes(current_user, db)
    if class_name and class_name != "all":
        if current_user.role == "teacher" and class_name not in allowed_classes:
            raise APIError(403, "PERMISSION_DENIED", f"Giảng viên không phụ trách lớp '{class_name}'.")
        target_classes = [class_name]
    else:
        if current_user.role == "teacher" and not allowed_classes:
            return [], []
        target_classes = allowed_classes

    stmt = (
        select(User)
        .join(StudentProfile, StudentProfile.user_id == User.id)
        .where(User.deleted_at.is_(None), User.role == "student")
        .options(selectinload(User.student_profile))
        .order_by(User.student_code.asc())
    )
    if target_classes:
        stmt = stmt.where(StudentProfile.class_name.in_(target_classes))
    students = (await db.execute(stmt)).scalars().all()
    if not students:
        return [], allowed_classes

    from datetime import timedelta  # noqa: PLC0415

    from sqlalchemy import func  # noqa: PLC0415

    from app.models.curriculum import (  # noqa: PLC0415
        CurriculumModuleWeek,
        CurriculumTrack,
        CurriculumTrackModule,
        CurriculumUserEnrollment,
        CurriculumUserItemProgress,
        CurriculumWeekItem,
    )
    from app.models.models import (  # noqa: PLC0415
        Flashcard,
        QuizAttempt,
        StudySession,
        XpLedgerEntry,
    )
    from app.services.early_warning import StudentRiskMetrics, assess_student_risk  # noqa: PLC0415
    from app.services.gamification import calculate_level  # noqa: PLC0415

    s_ids = [s.id for s in students]
    now = datetime.now(UTC)
    t7 = now - timedelta(days=7)
    t14 = now - timedelta(days=14)
    t30 = now - timedelta(days=30)

    # XP per student
    xp_rows = (
        await db.execute(
            select(XpLedgerEntry.user_id, func.coalesce(func.sum(XpLedgerEntry.points), 0))
            .where(XpLedgerEntry.user_id.in_(s_ids))
            .group_by(XpLedgerEntry.user_id)
        )
    ).all()
    xp_map = {uid: int(pts or 0) for uid, pts in xp_rows}

    # Study sessions 30d (duration + active_seconds + last active)
    sess_rows = (
        await db.execute(
            select(
                StudySession.user_id,
                StudySession.started_at,
                StudySession.active_seconds,
                StudySession.duration_seconds,
            ).where(StudySession.user_id.in_(s_ids), StudySession.started_at >= t30)
        )
    ).all()
    sec_7d: dict[uuid.UUID, int] = {}
    min_7d: dict[uuid.UUID, int] = {}
    min_prev7: dict[uuid.UUID, int] = {}
    act_14: dict[uuid.UUID, set[str]] = {uid: set() for uid in s_ids}
    last_act: dict[uuid.UUID, datetime] = {}
    tot_events: dict[uuid.UUID, int] = {}
    for uid, started_at, act_s, dur_s in sess_rows:
        s_val = int(act_s or dur_s or 0)
        tot_events[uid] = tot_events.get(uid, 0) + 1
        if started_at:
            if uid not in last_act or started_at > last_act[uid]:
                last_act[uid] = started_at
            if started_at >= t7:
                sec_7d[uid] = sec_7d.get(uid, 0) + s_val
                min_7d[uid] = min_7d.get(uid, 0) + s_val // 60
            elif started_at >= t14:
                min_prev7[uid] = min_prev7.get(uid, 0) + s_val // 60
            if started_at >= t14:
                act_14[uid].add(started_at.strftime("%Y-%m-%d"))

    # Quiz attempts for risk assessment
    q_rows = (
        await db.execute(
            select(QuizAttempt.user_id, QuizAttempt.score, QuizAttempt.max_score, QuizAttempt.submitted_at)
            .where(QuizAttempt.user_id.in_(s_ids), QuizAttempt.submitted_at.is_not(None))
            .order_by(QuizAttempt.submitted_at.desc())
        )
    ).all()
    q_scores: dict[uuid.UUID, list[float]] = {uid: [] for uid in s_ids}
    q_14: dict[uuid.UUID, int] = {}
    for uid, sc, msc, sub_at in q_rows:
        tot_events[uid] = tot_events.get(uid, 0) + 1
        q_scores[uid].append((sc / msc * 100.0) if msc and msc > 0 else 0.0)
        if sub_at and sub_at >= t14:
            q_14[uid] = q_14.get(uid, 0) + 1

    # Overdue flashcards
    today_str = now.strftime("%Y-%m-%d")
    od_rows = (
        await db.execute(
            select(Flashcard.user_id, func.count(Flashcard.id))
            .where(Flashcard.user_id.in_(s_ids), Flashcard.due_date < today_str)
            .group_by(Flashcard.user_id)
        )
    ).all()
    od_map = {uid: int(c) for uid, c in od_rows}

    # Enrollments & track progress
    enr_rows = (
        await db.execute(
            select(CurriculumUserEnrollment, CurriculumTrack)
            .join(CurriculumTrack, CurriculumTrack.id == CurriculumUserEnrollment.track_id)
            .where(CurriculumUserEnrollment.user_id.in_(s_ids), CurriculumUserEnrollment.status == "active")
        )
    ).all()
    enr_by_user: dict[uuid.UUID, list[tuple[CurriculumUserEnrollment, CurriculumTrack]]] = {}
    track_ids_seen: set[str] = set()
    for enr, trk in enr_rows:
        enr_by_user.setdefault(enr.user_id, []).append((enr, trk))
        track_ids_seen.add(trk.id)

    # Total items per track & completed items per enrollment
    track_item_counts: dict[str, int] = {}
    if track_ids_seen:
        tc_rows = (
            await db.execute(
                select(CurriculumTrackModule.track_id, func.count(CurriculumWeekItem.id))
                .join(CurriculumModuleWeek, CurriculumModuleWeek.module_id == CurriculumTrackModule.module_id)
                .join(CurriculumWeekItem, CurriculumWeekItem.week_id == CurriculumModuleWeek.id)
                .where(CurriculumTrackModule.track_id.in_(track_ids_seen))
                .group_by(CurriculumTrackModule.track_id)
            )
        ).all()
        track_item_counts = {tid: int(cnt) for tid, cnt in tc_rows}

    comp_rows = (
        await db.execute(
            select(CurriculumUserItemProgress.enrollment_id, func.count(CurriculumUserItemProgress.id))
            .where(CurriculumUserItemProgress.user_id.in_(s_ids), CurriculumUserItemProgress.status == "completed")
            .group_by(CurriculumUserItemProgress.enrollment_id)
        )
    ).all()
    comp_by_enr = {eid: int(cnt) for eid, cnt in comp_rows}

    rows_out: list[dict[str, Any]] = []
    for stu in students:
        cls = stu.student_profile.class_name if stu.student_profile else ""
        xp_val = xp_map.get(stu.id, 0)
        lvl, lvl_name, _, _, _ = calculate_level(xp_val)
        last_dt = last_act.get(stu.id) or stu.last_active_at
        days_since = (now.date() - last_dt.date()).days if last_dt else None
        scores = q_scores.get(stu.id, [])
        avg5 = round(sum(scores[:5]) / len(scores[:5]), 1) if scores[:5] else None
        avgp5 = round(sum(scores[5:10]) / len(scores[5:10]), 1) if scores[5:10] else None

        assessment = assess_student_risk(
            StudentRiskMetrics(
                active_days_14=len(act_14.get(stu.id, set())),
                total_events=tot_events.get(stu.id, 0),
                days_since_last_active=days_since,
                minutes_7d=min_7d.get(stu.id, 0),
                minutes_7d_before=min_prev7.get(stu.id, 0),
                quiz_avg_5=avg5,
                quiz_avg_5_before=avgp5,
                quiz_attempts_14=q_14.get(stu.id, 0),
                code_submissions_14=0,
                overdue_count=od_map.get(stu.id, 0),
            )
        )

        stu_tracks: list[dict[str, Any]] = []
        pcts: list[float] = []
        for enr, trk in enr_by_user.get(stu.id, []):
            tot_i = track_item_counts.get(trk.id, 0)
            done_i = comp_by_enr.get(enr.id, 0)
            pct = round(min(100.0, (done_i / tot_i * 100.0)) if tot_i > 0 else 0.0, 1)
            pcts.append(pct)
            stu_tracks.append({"code": trk.code, "name": trk.title, "progressPercent": pct})
        avg_prog = round(sum(pcts) / len(pcts), 1) if pcts else 0.0

        # Filters
        if search and search.strip():
            qn = normalize_vn(search)
            if (
                qn not in normalize_vn(stu.student_code)
                and qn not in normalize_vn(stu.full_name)
                and qn not in normalize_vn(stu.email or "")
                and qn not in normalize_vn(cls)
            ):
                continue
        if track_code and track_code != "all":
            if not any(t["code"].lower() == track_code.lower() for t in stu_tracks):
                continue
        if risk_level and risk_level != "all" and assessment.risk_level != risk_level:
            continue
        if activity == "active_7d" and (not last_dt or last_dt < t7):
            continue
        if activity == "inactive_7d" and last_dt and last_dt >= t7:
            continue

        rows_out.append(
            {
                "id": str(stu.id),
                "studentCode": stu.student_code,
                "fullName": stu.full_name,
                "email": stu.email,
                "className": cls,
                "status": stu.status,
                "tracks": stu_tracks,
                "progressPercent": avg_prog,
                "weeklyStudyHours": round(sec_7d.get(stu.id, 0) / 3600.0, 1),
                "lastActiveAt": last_dt.isoformat() if last_dt else None,
                "xp": xp_val,
                "level": lvl,
                "levelName": lvl_name,
                "riskStatus": assessment.risk_level,
            }
        )
    return rows_out, allowed_classes


@router.get("/teacher/students")
async def list_teacher_students(
    current_user: CurrentUser,
    db: DB,
    search: str | None = None,
    className: str | None = None,
    trackCode: str | None = None,
    riskLevel: str | None = None,
    activity: str | None = None,
    sort: str = "name",
    order: str = "asc",
    page: int = 1,
    pageSize: int = 20,
) -> dict[str, Any]:
    """Danh sách sinh viên cho giảng viên (đúng phạm vi lớp) hoặc admin."""
    rows, allowed_classes = await _build_teacher_student_rows(
        current_user,
        db,
        search=search,
        class_name=className,
        track_code=trackCode,
        risk_level=riskLevel,
        activity=activity,
    )
    reverse = order.lower() == "desc"
    risk_rank = {"high": 3, "medium": 2, "low": 1, "none": 0}
    if sort == "progress":
        rows.sort(key=lambda r: r["progressPercent"], reverse=reverse)
    elif sort == "study_hours":
        rows.sort(key=lambda r: r["weeklyStudyHours"], reverse=reverse)
    elif sort == "last_active":
        rows.sort(key=lambda r: r["lastActiveAt"] or "", reverse=reverse)
    elif sort == "xp":
        rows.sort(key=lambda r: r["xp"], reverse=reverse)
    elif sort == "risk":
        rows.sort(key=lambda r: risk_rank.get(r["riskStatus"], 0), reverse=reverse)
    else:
        rows.sort(key=lambda r: normalize_vn(r["fullName"]), reverse=reverse)

    safe_size = max(1, min(100, pageSize))
    safe_page = max(1, page)
    start = (safe_page - 1) * safe_size
    return {
        "success": True,
        "data": {
            "items": rows[start : start + safe_size],
            "total": len(rows),
            "page": safe_page,
            "pageSize": safe_size,
            "classes": allowed_classes,
        },
    }


@router.get("/teacher/students/export.csv")
async def export_teacher_students_csv(
    current_user: CurrentUser,
    db: DB,
    search: str | None = None,
    className: str | None = None,
    trackCode: str | None = None,
    riskLevel: str | None = None,
    activity: str | None = None,
) -> Response:
    """Xuất CSV danh sách sinh viên thuộc phạm vi giảng viên (UTF-8 BOM)."""
    rows, _ = await _build_teacher_student_rows(
        current_user,
        db,
        search=search,
        class_name=className,
        track_code=trackCode,
        risk_level=riskLevel,
        activity=activity,
    )
    out = io.StringIO()
    out.write("\ufeff")
    w = csv.writer(out)
    w.writerow(["Mã SV", "Họ và tên", "Lớp", "Lĩnh vực", "Tiến độ (%)", "Giờ học tuần", "XP", "Cấp", "Mức rủi ro", "Hoạt động gần nhất"])
    for r in rows:
        tracks_str = "; ".join(f"{t['code']} ({t['progressPercent']}%)" for t in r["tracks"]) or "Chưa đăng ký"
        w.writerow([
            r["studentCode"],
            r["fullName"],
            r["className"],
            tracks_str,
            r["progressPercent"],
            r["weeklyStudyHours"],
            r["xp"],
            r["level"],
            r["riskStatus"],
            r["lastActiveAt"] or "",
        ])
    return Response(
        content=out.getvalue().encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="danh-sach-sinh-vien.csv"'},
    )


@router.post("/teacher/students/notify")
async def notify_teacher_students(
    payload: TeacherNotifyPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Gửi thông báo nhắc học cho danh sách sinh viên thuộc phạm vi giảng viên."""
    if current_user.role == "student":
        raise APIError(403, "PERMISSION_DENIED", "Sinh viên không có quyền gửi thông báo lớp.")
    if current_user.role not in {"teacher", "admin"}:
        raise APIError(403, "PERMISSION_DENIED", "Không có quyền truy cập.")

    allowed_classes = await _teacher_authorized_classes(current_user, db)
    from app.models.models import Notification  # noqa: PLC0415

    target_uuids: list[uuid.UUID] = []
    for sid in payload.studentIds:
        try:
            target_uuids.append(uuid.UUID(sid))
        except ValueError as exc:
            raise APIError(400, "INVALID_ID", f"Mã sinh viên không hợp lệ: {sid}") from exc

    students = (
        await db.execute(
            select(User)
            .where(User.id.in_(target_uuids), User.role == "student", User.deleted_at.is_(None))
            .options(selectinload(User.student_profile))
        )
    ).scalars().all()

    if len(students) != len(set(target_uuids)):
        raise APIError(404, "NOT_FOUND", "Có sinh viên không tồn tại.")

    for stu in students:
        cls = stu.student_profile.class_name if stu.student_profile else ""
        if current_user.role == "teacher" and cls not in allowed_classes:
            raise APIError(403, "PERMISSION_DENIED", f"Sinh viên {stu.student_code} không thuộc lớp bạn phụ trách.")
        db.add(
            Notification(
                user_id=stu.id,
                type="teacher_reminder",
                title=payload.title.strip(),
                body=payload.message.strip(),
                href="/curriculum",
                priority="normal",
                is_sample=False,
            )
        )

    await write_audit(
        db,
        actor=current_user,
        action="TEACHER_NOTIFY_STUDENTS",
        target_type="user",
        target_id=",".join(str(s.id) for s in students[:10]),
        description=f"count={len(students)} title={payload.title.strip()[:80]}",
    )
    await db.commit()
    return {"success": True, "data": {"sentCount": len(students)}}


@router.get("/teacher/students/{student_id}")
async def get_teacher_student_detail(
    student_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Chi tiết 1 sinh viên cho giảng viên / admin (ghi AuditLog)."""
    if current_user.role == "student":
        raise APIError(403, "PERMISSION_DENIED", "Sinh viên không có quyền xem hồ sơ sinh viên khác.")
    if current_user.role not in {"teacher", "admin"}:
        raise APIError(403, "PERMISSION_DENIED", "Không có quyền truy cập.")

    try:
        s_uuid = uuid.UUID(student_id)
    except ValueError as exc:
        raise APIError(400, "INVALID_ID", "Mã sinh viên không hợp lệ.") from exc

    stu = await db.scalar(
        select(User)
        .where(User.id == s_uuid, User.role == "student", User.deleted_at.is_(None))
        .options(selectinload(User.student_profile))
    )
    if not stu:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy sinh viên.")

    cls = stu.student_profile.class_name if stu.student_profile else ""
    allowed_classes = await _teacher_authorized_classes(current_user, db)
    if current_user.role == "teacher" and cls not in allowed_classes:
        raise APIError(403, "PERMISSION_DENIED", f"Giảng viên không phụ trách lớp '{cls}'.")

    from datetime import timedelta  # noqa: PLC0415

    from sqlalchemy import func  # noqa: PLC0415

    from app.models.curriculum import (  # noqa: PLC0415
        CurriculumModuleWeek,
        CurriculumTrack,
        CurriculumTrackModule,
        CurriculumUserEnrollment,
        CurriculumUserItemProgress,
        CurriculumWeekItem,
    )
    from app.models.field import StudentPathOverride  # noqa: PLC0415
    from app.models.models import (  # noqa: PLC0415
        CodeSubmissionRecord,
        FlashcardReview,
        PlacementAttempt,
        QuizAttempt,
        StudySession,
        UserGamification,
        XpLedgerEntry,
    )
    from app.services.gamification import calculate_level  # noqa: PLC0415

    xp_val = int((await db.scalar(select(func.coalesce(func.sum(XpLedgerEntry.points), 0)).where(XpLedgerEntry.user_id == stu.id))) or 0)
    lvl, lvl_name, _, _, _ = calculate_level(xp_val)
    gam = await db.scalar(select(UserGamification).where(UserGamification.user_id == stu.id))

    now = datetime.now(UTC)
    t7 = now - timedelta(days=7)
    t30 = now - timedelta(days=30)

    sec_7d = int((await db.scalar(select(func.coalesce(func.sum(func.coalesce(StudySession.active_seconds, StudySession.duration_seconds, 0)), 0)).where(StudySession.user_id == stu.id, StudySession.started_at >= t7))) or 0)
    sec_30d = int((await db.scalar(select(func.coalesce(func.sum(func.coalesce(StudySession.active_seconds, StudySession.duration_seconds, 0)), 0)).where(StudySession.user_id == stu.id, StudySession.started_at >= t30))) or 0)
    fc_7d = int((await db.scalar(select(func.count(FlashcardReview.id)).where(FlashcardReview.user_id == stu.id, FlashcardReview.reviewed_at >= t7))) or 0)
    code_ac = int((await db.scalar(select(func.count(CodeSubmissionRecord.id)).where(CodeSubmissionRecord.user_id == stu.id, CodeSubmissionRecord.submitted_at >= t30, CodeSubmissionRecord.status.in_(["accepted", "Accepted", "AC"])))) or 0)

    quizzes = (
        await db.scalars(
            select(QuizAttempt)
            .where(QuizAttempt.user_id == stu.id, QuizAttempt.is_completed.is_(True))
            .order_by(QuizAttempt.submitted_at.desc())
            .limit(10)
        )
    ).all()
    q_avg = round(sum((q.correct_count / q.total_questions * 100.0) if q.total_questions > 0 else 0.0 for q in quizzes) / len(quizzes), 1) if quizzes else 0.0

    enr_rows = (
        await db.execute(
            select(CurriculumUserEnrollment, CurriculumTrack)
            .join(CurriculumTrack, CurriculumTrack.id == CurriculumUserEnrollment.track_id)
            .where(CurriculumUserEnrollment.user_id == stu.id)
        )
    ).all()
    tracks_detail: list[dict[str, Any]] = []
    for enr, trk in enr_rows:
        tot_i = int(
            (
                await db.scalar(
                    select(func.count(CurriculumWeekItem.id))
                    .join(CurriculumModuleWeek, CurriculumModuleWeek.id == CurriculumWeekItem.week_id)
                    .join(CurriculumTrackModule, CurriculumTrackModule.module_id == CurriculumModuleWeek.module_id)
                    .where(CurriculumTrackModule.track_id == trk.id)
                )
            )
            or 0
        )
        done_i = int((await db.scalar(select(func.count(CurriculumUserItemProgress.id)).where(CurriculumUserItemProgress.enrollment_id == enr.id, CurriculumUserItemProgress.status == "completed"))) or 0)
        tracks_detail.append({
            "trackId": trk.id,
            "code": trk.code,
            "title": trk.title,
            "status": enr.status,
            "completedItems": done_i,
            "totalItems": tot_i,
            "progressPercent": round(min(100.0, done_i / tot_i * 100.0) if tot_i > 0 else 0.0, 1),
            "skippedModules": enr.skipped_module_ids,
        })

    overrides = (
        await db.scalars(
            select(StudentPathOverride)
            .where(StudentPathOverride.user_id == stu.id)
            .order_by(StudentPathOverride.created_at.desc())
            .limit(20)
        )
    ).all()
    placements = (
        await db.scalars(
            select(PlacementAttempt)
            .where(PlacementAttempt.user_id == stu.id)
            .order_by(PlacementAttempt.started_at.desc())
            .limit(5)
        )
    ).all()
    code_subs = (
        await db.scalars(
            select(CodeSubmissionRecord)
            .where(CodeSubmissionRecord.user_id == stu.id)
            .order_by(CodeSubmissionRecord.submitted_at.desc())
            .limit(5)
        )
    ).all()

    await write_audit(
        db,
        actor=current_user,
        action="VIEW_STUDENT_DETAIL",
        target_type="user",
        target_id=str(stu.id),
        description=f"studentCode={stu.student_code} class={cls}",
    )
    await db.commit()

    return {
        "success": True,
        "data": {
            "student": {
                "id": str(stu.id),
                "studentCode": stu.student_code,
                "fullName": stu.full_name,
                "email": stu.email,
                "className": cls,
                "cohort": stu.student_profile.cohort if stu.student_profile else "",
                "major": stu.student_profile.major if stu.student_profile else "",
                "status": stu.status,
                "xp": xp_val,
                "level": lvl,
                "levelName": lvl_name,
                "streakDays": int(gam.streak_days) if gam else 0,
            },
            "tracks": tracks_detail,
            "overrides": [
                {
                    "id": str(o.id),
                    "trackId": o.track_id,
                    "moduleCode": o.module_code,
                    "action": o.action,
                    "reason": o.reason,
                    "createdAt": o.created_at.isoformat(),
                }
                for o in overrides
            ],
            "studyStats": {
                "totalMinutes7d": sec_7d // 60,
                "totalMinutes30d": sec_30d // 60,
                "flashcardsReviewed7d": fc_7d,
                "quizCountRecent": len(quizzes),
                "quizAvgScore": q_avg,
                "codeAccepted30d": code_ac,
            },
            "placementAttempts": [
                {
                    "id": p.id,
                    "testId": p.test_id,
                    "status": p.status,
                    "startedAt": p.started_at.isoformat(),
                    "completedAt": p.completed_at.isoformat() if p.completed_at else None,
                }
                for p in placements
            ],
            "recentSubmissions": [
                *[
                    {
                        "type": "quiz",
                        "id": q.id,
                        "title": f"Quiz ({q.mode})",
                        "scorePercent": round((q.correct_count / q.total_questions * 100.0) if q.total_questions > 0 else 0.0, 1),
                        "at": (q.submitted_at or q.started_at).isoformat(),
                    }
                    for q in quizzes[:5]
                ],
                *[
                    {
                        "type": "code",
                        "id": str(c.id),
                        "title": f"Code ({c.language})",
                        "status": c.status,
                        "at": c.submitted_at.isoformat(),
                    }
                    for c in code_subs
                ],
            ],
        },
    }
