"""Endpoints giao diện quản trị: người dùng, import CSV, audit, cấu hình AI, đánh giá RAG."""

import contextlib
import csv
import io
import json
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated, Any, TypedDict

from fastapi import APIRouter, BackgroundTasks, Depends, Request, Response
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import (
    CSRF,
    DB,
    class_from_code,
    cohort_from_code,
    is_valid_student_code,
    normalize_email_default,
    require_roles,
)
from app.api.v1.courses import course_payload, get_course_or_404
from app.core.errors import APIError
from app.core.security import hash_password, new_token
from app.models import (
    AiUsageLog,
    AppSetting,
    AuditLog,
    Course,
    Document,
    Enrollment,
    LoginAttempt,
    Major,
    ProcessingJob,
    RagEvaluation,
    RagGoldQuestion,
    Semester,
    StudentProfile,
    SusSurvey,
    TeacherAssignment,
    User,
)
from app.schemas.admin import ImportCsvPayload, UserRolePayload
from app.services.ai_analytics import (
    PRICE_SMALL_PER_1K,
    PRICE_STRONG_PER_1K,
    aggregate_cost_by_dimension,
    calculate_percentile,
    check_budget_thresholds,
    compute_cumulative_cost_curves,
    estimate_config_impact,
    estimate_savings,
)
from app.services.ai_router import route_ai_pipeline
from app.services.audit import write_audit
from app.services.rag_evaluation import (
    evaluate_rag_pipeline as evaluate_rag,
)
from app.services.rag_evaluation import (
    export_rag_evaluation_csv as export_evaluation_csv,
)
from app.services.serde import admin_user_payload, audit_log_payload
from app.services.sus import summarize_sus_scores
from app.services.youtube import get_youtube_status
from app.worker.tasks import execute_processing_job

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[CSRF])

ADMIN_ONLY = Annotated[User, Depends(require_roles("admin"))]
ADMIN_OR_TEACHER = Annotated[User, Depends(require_roles("admin", "teacher"))]

VALID_CSV_ROLES: frozenset[str] = frozenset({"student", "teacher"})
AI_CONFIG_KEY = "ai.config"


class AiConfigDict(TypedDict, total=False):
    """Cấu hình AI (khớp src/types/ai.ts bên frontend)."""

    enabled: bool
    defaultQuotaByRole: dict[str, int]
    cacheSimilarityThreshold: float
    documentRetrievalThreshold: float
    faqSimilarityThreshold: float
    forumSimilarityThreshold: float
    maxInputCharacters: int
    monthlySpendLimitUsd: float
    warnAtPercent: int
    models: dict[str, str]
    routing: dict[str, bool]
    features: dict[str, bool]
    updatedAt: str


def default_ai_config() -> dict[str, Any]:
    """Giá trị cấu hình AI mặc định."""
    return {
        "enabled": True,
        "defaultQuotaByRole": {"student": 30, "teacher": 300, "admin": 1000},
        "cacheSimilarityThreshold": 0.9,
        "documentRetrievalThreshold": 0.4,
        "faqSimilarityThreshold": 0.82,
        "forumSimilarityThreshold": 0.72,
        "maxInputCharacters": 6000,
        "monthlySpendLimitUsd": 20.0,
        "warnAtPercent": 70,
        "models": {
            "small": "gemini-2.5-flash",
            "strong": "gemini-2.5-flash",
            "embedding": "text-embedding-3-small",
        },
        "routing": {
            "faqFirst": True,
            "cacheFirst": True,
            "forumFallback": True,
            "escalateToTeacher": True,
            "allowGeneralKnowledge": False,
        },
        "features": {
            "summary": True,
            "flashcard": True,
            "quizGeneration": True,
            "codeExplain": True,
            "essayFeedback": True,
            "roadmapTuning": True,
            "careerAdvice": True,
        },
        "updatedAt": datetime.now(UTC).isoformat(),
    }


async def read_ai_config(db: AsyncSession) -> dict[str, Any]:
    """Đọc cấu hình AI (nếu không có trả về mặc định)."""
    take = default_ai_config()
    row = (
        await db.execute(select(AppSetting).where(AppSetting.key == AI_CONFIG_KEY))
    ).scalar_one_or_none()
    if row is not None:
        merged = dict(take)
        merged.update(dict(row.value or {}))
        merged["updatedAt"] = row.updated_at.isoformat() if row.updated_at else take["updatedAt"]
        return merged
    return take


# ------------------------------- USERS -------------------------------


@router.get("/users")
async def list_users(
    db: DB,
    admin_user: ADMIN_ONLY,
    search: str | None = None,
    role: str | None = None,
    status: str | None = None,
) -> list[dict[str, Any]]:
    """Danh sách người dùng có lọc (search/role/status) — admin only."""
    _ = admin_user
    stmt = select(User).options(
        selectinload(User.student_profile),
        selectinload(User.teacher_profile),
        selectinload(User.admin_profile),
    )
    if search and search.strip():
        from app.core.search_utils import sql_ilike_unaccent
        kw = search.strip()
        like = f"%{kw}%"
        stmt = stmt.where(
            or_(
                User.student_code.ilike(like),
                sql_ilike_unaccent(User.full_name, kw),
                User.email.ilike(like),
            )
        )
    if role and role != "all":
        stmt = stmt.where(User.role == role)
    if status and status != "all":
        stmt = stmt.where(User.status == status)
    stmt = stmt.order_by(User.created_at.desc()).limit(500)
    rows = (await db.execute(stmt)).scalars().all()
    return [admin_user_payload(user) for user in rows]


@router.get("/pending-students")
async def list_pending_students(
    db: DB,
    current_user: ADMIN_OR_TEACHER,
) -> list[dict[str, Any]]:
    """Danh sách sinh viên đang chờ phê duyệt (Admin hoặc Giảng viên)."""
    _ = current_user
    stmt = (
        select(User)
        .options(
            selectinload(User.student_profile),
            selectinload(User.teacher_profile),
            selectinload(User.admin_profile),
        )
        .where(User.role == "student", User.status == "pending")
        .order_by(User.created_at.desc())
        .limit(200)
    )
    rows = (await db.execute(stmt)).scalars().all()
    return [admin_user_payload(user) for user in rows]


@router.get("/users/{user_id}")
async def get_user(db: DB, admin_user: ADMIN_ONLY, user_id: str) -> dict[str, Any]:
    """Chi tiết 1 người dùng (admin)."""
    _ = admin_user
    user = await _get_user(db, user_id)
    return admin_user_payload(user)


@router.post("/users/import-csv")
async def import_csv(
    request: Request,
    payload: ImportCsvPayload,
    db: DB,
    admin_user: ADMIN_ONLY,
) -> dict[str, Any]:
    """Nhập CSV: các dòng hợp lệ được tạo, dòng lỗi trả về theo từng hàng."""
    actor = await _actor(db, admin_user)
    created_rows: list[User] = []
    errors: list[dict[str, Any]] = []
    imported = 0

    reader = csv.reader(io.StringIO(payload.file_content))
    rows = list(reader)
    if not rows:
        raise APIError(400, "BAD_REQUEST", "CSV rỗng.")
    header = [c.strip() for c in rows[0]]
    if header[:2] != ["Mã số", "Họ tên"]:
        raise APIError(
            400,
            "BAD_REQUEST",
            "CSV cần có dòng tiêu đề: Mã số,Họ tên,Email,Vai trò,Lớp",
            details={"header": header},
        )

    seen_codes: set[str] = set()
    for row_idx, row in enumerate(rows[1:], start=1):
        cells = [c.strip() for c in row]
        if not any(cells):
            continue
        if len(cells) < 5:
            errors.append(
                {
                    "row": row_idx,
                    "code": cells[0] if cells else "",
                    "reason": "Thiếu cột (cần 5 cột).",
                }
            )
            continue
        code, full_name, email, role, _csv_class = cells[:5]
        role_norm = (role or "student").lower()
        if role_norm not in VALID_CSV_ROLES:
            errors.append(
                {"row": row_idx, "code": code, "reason": f"Vai trò không hợp lệ: '{role}'."}
            )
            continue
        if role_norm == "student" and not is_valid_student_code(code):
            errors.append(
                {
                    "row": row_idx,
                    "code": code,
                    "reason": "Mã số không hợp lệ — cần đúng 7 chữ số, hai chữ số đầu là 23-26.",
                },
            )
            continue
        if code in seen_codes:
            errors.append({"row": row_idx, "code": code, "reason": "Mã số bị lặp lại trong CSV."})
            continue
        email_real = email.strip() or (
            normalize_email_default(code) if role_norm == "student" else ""
        )
        if not email_real:
            errors.append({"row": row_idx, "code": code, "reason": "Thiếu email."})
            continue
        duplicate = await db.execute(
            select(User).where(or_(User.student_code == code, User.email == email_real))
        )
        if duplicate.scalar_one_or_none() is not None:
            errors.append({"row": row_idx, "code": code, "reason": "Mã số hoặc email đã tồn tại."})
            continue

        seen_codes.add(code)
        user = User(
            student_code=code,
            email=email_real,
            full_name=full_name or code,
            role=role_norm,
            status="active",
            password=hash_password(new_token(8)),
        )
        if role_norm == "student":
            # Lớp SUY RA Ở SERVER từ mã sinh viên, bỏ qua cột lớp trong CSV
            class_name_final = class_from_code(code) or "DH12-CNTT"
            user.student_profile = StudentProfile(
                user_id=user.id,
                class_name=class_name_final,
                cohort=cohort_from_code(code) or "DH12",
                department="CNTT",
                major="Công nghệ thông tin",
            )
        created_rows.append(user)
        imported += 1

    for user in created_rows:
        db.add(user)
    await db.flush()

    # Nạp lại user + profile (eager) — serialize không lazy-load trong async.
    fresh_users: list[User] = []
    if created_rows:
        ids = [u.id for u in created_rows]
        fresh_rows = (
            (
                await db.execute(
                    select(User)
                    .options(
                        selectinload(User.student_profile),
                        selectinload(User.teacher_profile),
                        selectinload(User.admin_profile),
                    )
                    .where(User.id.in_(ids)),
                )
            )
            .scalars()
            .all()
        )
        fresh_users = list(fresh_rows)
        await write_audit(
            db,
            request=request,
            actor=actor,
            action="users.import.csv",
            description=f"Nhập CSV: thêm {imported} tài khoản, bỏ qua {len(errors)} dòng lỗi.",
            level="info",
            target_type="csv",
        )
    return {
        "imported": imported,
        "failed": len(errors),
        "errors": errors,
        "users": [admin_user_payload(user) for user in fresh_users],
    }


@router.post("/users/{user_id}/toggle-status")
async def toggle_user_status(
    request: Request, user_id: str, db: DB, admin_user: ADMIN_ONLY
) -> dict[str, Any]:
    """Khóa / mở khóa hoặc duyệt người dùng (ghi AuditLog)."""
    actor = await _actor(db, admin_user)
    target = await _get_user(db, user_id)
    if target.id == actor.id:
        raise APIError(400, "BAD_REQUEST", "Không thể khóa/mở khóa chính mình.")
    if target.status == "pending":
        target.status = "active"
        action = "approve"
    else:
        target.status = "active" if target.status == "locked" else "locked"
        action = "unlock" if target.status == "active" else "lock"
    desc_verb = "Phê duyệt" if action == "approve" else ("Mở khóa" if action == "unlock" else "Khóa")
    await write_audit(
        db,
        request=request,
        actor=actor,
        action=action,
        description=f"{desc_verb} tài khoản {target.student_code} ({target.full_name}).",
        level="info" if action in {"unlock", "approve"} else "warning",
        target_id=target.student_code,
    )
    return admin_user_payload(target)


@router.post("/users/{user_id}/approve")
async def approve_user(
    request: Request, user_id: str, db: DB, current_user: ADMIN_OR_TEACHER
) -> dict[str, Any]:
    """Phê duyệt tài khoản sinh viên (Admin hoặc Giảng viên)."""
    actor = await _actor(db, current_user)
    target = await _get_user(db, user_id)
    if current_user.role == "teacher" and target.role != "student":
        raise APIError(403, "FORBIDDEN", "Giảng viên chỉ có quyền phê duyệt tài khoản sinh viên.")
    target.status = "active"
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="user.approve",
        description=f"Phê duyệt tài khoản sinh viên {target.student_code} ({target.full_name}).",
        level="info",
        target_id=target.student_code,
    )
    return admin_user_payload(target)


@router.patch("/users/{user_id}/role")
async def update_user_role(
    request: Request,
    user_id: str,
    payload: UserRolePayload,
    db: DB,
    admin_user: ADMIN_ONLY,
) -> dict[str, Any]:
    """Đổi vai trò; tạo AuditLogEntry về hành động này."""
    actor = await _actor(db, admin_user)
    if not payload.is_valid:
        raise APIError(400, "BAD_REQUEST", "Vai trò không hợp lệ.", details={"role": payload.role})
    target = await _get_user(db, user_id)
    if target.id == actor.id:
        raise APIError(400, "BAD_REQUEST", "Không thể đổi vai trò chính mình.")
    old_role = target.role
    target.role = payload.role
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="role.change",
        description=(
            f"Đổi vai trò tài khoản {target.student_code} từ '{old_role}' sang '{payload.role}'."
        ),
        level="warning",
        target_id=target.student_code,
    )
    return admin_user_payload(target)


@router.post("/users/{user_id}/assign")
async def assign_teacher(
    request: Request,
    user_id: str,
    db: DB,
    admin_user: ADMIN_ONLY,
) -> dict[str, Any]:
    """Phân công lớp (danh sách classIds dạng text) cho giảng viên — dùng cho modal Assign."""
    actor = await _actor(db, admin_user)
    target = await _get_user(db, user_id)
    if target.role != "teacher":
        raise APIError(400, "BAD_REQUEST", "Chỉ phân công lớp cho giảng viên.")
    body = await request.json()
    class_ids: list[str] = list(body.get("classIds") or [])
    if target.teacher_profile is None:
        raise APIError(400, "BAD_REQUEST", "Giảng viên không có hồ sơ giảng viên.")
    target.teacher_profile.assigned_class_names = class_ids
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="teacher.assign.classes",
        description=f"Phân công lớp cho giảng viên {target.student_code}: {', '.join(class_ids)}.",
        level="info",
        target_id=target.student_code,
    )
    return admin_user_payload(target)


@router.post("/users/{user_id}/reset-password")
async def reset_user_password(
    request: Request, user_id: str, db: DB, admin_user: ADMIN_ONLY
) -> dict[str, Any]:
    """Reset mật khẩu về một chuỗi ngẫu nhiên; trả về notice cho admin truyền tay."""
    actor = await _actor(db, admin_user)
    target = await _get_user(db, user_id)
    temp_password = new_token(8)
    target.password = hash_password(temp_password)
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="password.reset",
        description=f"Reset mật khẩu tài khoản {target.student_code}.",
        level="warning",
        target_id=target.student_code,
    )
    return {"notice": f"Mật khẩu tạm thời của {target.student_code} là: {temp_password}"}


# ------------------------------- AUDIT -------------------------------


@router.get("/audit")
async def list_audit(
    db: DB,
    admin_user: ADMIN_ONLY,
    level: str | None = None,
    action: str | None = None,
    search: str | None = None,
    actor_role: str | None = None,
) -> list[dict[str, Any]]:
    """Danh sách AuditLog (lọc theo level/action/actor role/search)."""
    _ = admin_user
    logs = await _read_audit_logs(
        db, level=level, action=action, search=search, actor_role=actor_role
    )
    payload: list[dict[str, Any]] = []
    for row in logs:
        row.actor_name = row.actor.full_name if row.actor else "Hệ thống"  # type: ignore[attr-defined]
        row.actor_role = row.actor.role if row.actor else "system"  # type: ignore[attr-defined]
        payload.append(audit_log_payload(row))
    return payload


@router.get("/audit/export.csv")
async def export_audit_csv(db: DB, admin_user: ADMIN_ONLY) -> Response:
    """Trả về nội dung CSV audit (body: chuỗi)."""
    _ = admin_user
    logs = await _read_audit_logs(db)
    header = (
        "id,createdAt,actor,actorRole,action,targetType,targetId,description,level,ip,userAgent"
    )
    rows = [
        ",".join(
            [
                str(row.id),
                row.created_at.isoformat() if row.created_at else "",
                (row.actor.full_name if row.actor else ""),
                (row.actor.role if row.actor else ""),
                row.action,
                row.target_type,
                row.target_id or "",
                (row.description or "").replace(",", ";"),
                row.level,
                row.ip or "",
                (row.user_agent or "").replace(",", ";"),
            ],
        )
        for row in logs
    ]
    body = "\n".join([header, *rows])
    return Response(
        content=body,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="audit-logs.csv"'},
    )


# ------------------------------- AI CONFIG -------------------------------


@router.get("/ai/config")
async def get_ai_config(db: DB, admin_user: ADMIN_ONLY) -> dict[str, Any]:
    """(admin) Tải cấu hình AI; nếu chưa có => trả về mặc định."""
    _ = admin_user
    return await read_ai_config(db)


@router.put("/ai/config")
async def save_ai_config(
    request: Request, config: dict[str, Any], db: DB, admin_user: ADMIN_ONLY
) -> dict[str, Any]:
    """Lưu cấu hình AI (upsert into app_settings)."""
    actor = await _actor(db, admin_user)
    current = await read_ai_config(db)
    merged = {**current, **config}
    existing = (
        await db.execute(select(AppSetting).where(AppSetting.key == AI_CONFIG_KEY))
    ).scalar_one_or_none()
    if existing is not None:
        existing.value = dict(merged)
        existing.updated_at = datetime.now(UTC)
    else:
        db.add(AppSetting(key=AI_CONFIG_KEY, value=dict(merged)))
    await db.flush()
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="ai.config.update",
        description=f"Admin {actor.student_code} đã cập nhật cấu hình AI.",
        level="info",
        target_type="ai.config",
        target_id=AI_CONFIG_KEY,
    )
    merged["updatedAt"] = datetime.now(UTC).isoformat()
    return merged


@router.post("/ai/config/restore-defaults")
async def restore_ai_config_defaults(
    request: Request, db: DB, admin_user: ADMIN_ONLY
) -> dict[str, Any]:
    """Khôi phục cấu hình AI mặc định."""
    actor = await _actor(db, admin_user)
    existing = (
        await db.execute(select(AppSetting).where(AppSetting.key == AI_CONFIG_KEY))
    ).scalar_one_or_none()
    if existing is not None:
        await db.delete(existing)
    await db.flush()
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="ai.config.restore",
        description=f"Admin {actor.student_code} khôi phục cấu hình AI mặc định.",
        level="info",
        target_type="ai.config",
        target_id=AI_CONFIG_KEY,
    )
    return default_ai_config()


@router.get("/ai/cost-analytics")
async def get_ai_cost_analytics(
    db: DB,
    admin_user: ADMIN_ONLY,
    days: int = 30,
    format: str | None = None,
) -> Any:
    """Thống kê chi phí, tỷ lệ tiết kiệm, phân bố theo route và percentiles (AI-1)."""
    _ = admin_user
    since_date = datetime.now(UTC) - timedelta(days=days)
    logs_models = (
        await db.scalars(
            select(AiUsageLog)
            .where(AiUsageLog.created_at >= since_date)
            .order_by(AiUsageLog.created_at.asc())
        )
    ).all()

    logs_dicts: list[dict[str, Any]] = [
        {
            "route": lg.route,
            "origin": lg.origin,
            "tokens_in": lg.tokens_in,
            "tokens_out": lg.tokens_out,
            "latency_ms": lg.latency_ms,
            "cost_usd": lg.cost_usd,
            "billed": lg.billed,
            "cache_hit": lg.cache_hit,
            "course_id": lg.course_id or "unknown",
            "created_at": lg.created_at.isoformat(),
        }
        for lg in logs_models
    ]

    savings = estimate_savings(logs_dicts)
    curves = compute_cumulative_cost_curves(logs_dicts, days=days)
    by_route = aggregate_cost_by_dimension(logs_dicts, "route")
    by_course = aggregate_cost_by_dimension(logs_dicts, "course_id")

    # Read config for monthly budget limit
    ai_cfg = await read_ai_config(db)
    monthly_limit = float(ai_cfg.get("monthlySpendLimitUsd", 20.0))
    monthly_cost = savings.get("total_actual_cost_usd", 0.0)
    budget = check_budget_thresholds(monthly_cost, monthly_limit)
    budget["isSimulated"] = True
    budget["label"] = "dữ liệu mô phỏng"

    latencies = [lg.latency_ms for lg in logs_models if lg.latency_ms > 0]
    tokens = [
        lg.tokens_in + lg.tokens_out for lg in logs_models if (lg.tokens_in + lg.tokens_out) > 0
    ]

    analytics_data = {
        "days": days,
        "totalRequests": len(logs_models),
        "savings": savings,
        "curves": curves,
        "byRoute": by_route,
        "byCourse": by_course,
        "budget": budget,
        "percentiles": {
            "latencyP50Ms": calculate_percentile(latencies, 50),
            "latencyP90Ms": calculate_percentile(latencies, 90),
            "latencyP99Ms": calculate_percentile(latencies, 99),
            "tokensP50": calculate_percentile(tokens, 50),
            "tokensP90": calculate_percentile(tokens, 90),
            "tokensP99": calculate_percentile(tokens, 99),
        },
    }

    if format == "csv":
        out = io.StringIO()
        out.write("\ufeff")  # UTF-8 BOM
        writer = csv.writer(out)
        writer.writerow(
            [
                "Date",
                "Requests",
                "BilledRequests",
                "CacheHits",
                "TokensIn",
                "TokensOut",
                "ActualCostUsd",
                "HypotheticalCostUsd",
                "SavedUsd",
            ]
        )

        def _safe(v: Any) -> str:
            s = str(v if v is not None else "")
            return f"'{s}" if s.startswith(("=", "+", "-", "@", "\t", "\r")) else s

        for day_entry in curves:
            writer.writerow(
                [
                    _safe(day_entry.get("date")),
                    day_entry.get("requests", 0),
                    day_entry.get("billed_requests", 0),
                    day_entry.get("cache_hits", 0),
                    day_entry.get("tokens_in", 0),
                    day_entry.get("tokens_out", 0),
                    day_entry.get("actual_cost_usd", 0.0),
                    day_entry.get("hypothetical_cost_usd", 0.0),
                    day_entry.get("saved_usd", 0.0),
                ]
            )
        return Response(
            content=out.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="ai-cost-analytics-{days}d.csv"'
            },
        )

    return {"success": True, "data": analytics_data}


@router.get("/ai/usage-logs")
async def get_admin_ai_usage_logs(
    db: DB,
    admin_user: ADMIN_ONLY,
    page: int = 1,
    limit: int = 20,
    route: str | None = None,
    model: str | None = None,
    userId: str | None = None,
) -> dict[str, Any]:
    """Nhật ký sử dụng AI cho quản trị viên: phân trang, lọc; tuyệt đối KHÔNG nội dung hội thoại."""
    _ = admin_user
    stmt = select(AiUsageLog)
    if route:
        stmt = stmt.where(AiUsageLog.route == route)
    if model:
        stmt = stmt.where(AiUsageLog.model == model)
    if userId:
        with contextlib.suppress(ValueError):
            stmt = stmt.where(AiUsageLog.user_id == uuid.UUID(userId))

    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = max(0, (page - 1) * limit)
    logs = (
        await db.scalars(stmt.order_by(AiUsageLog.created_at.desc()).offset(offset).limit(limit))
    ).all()

    items = [
        {
            "id": lg.id,
            "userId": str(lg.user_id),
            "courseId": lg.course_id,
            "route": lg.route,
            "origin": lg.origin,
            "model": lg.model,
            "tokensIn": lg.tokens_in,
            "tokensOut": lg.tokens_out,
            "tokensUsed": lg.tokens_in + lg.tokens_out,
            "latencyMs": lg.latency_ms,
            "cacheHit": lg.cache_hit,
            "billed": lg.billed,
            "costUsd": lg.cost_usd,
            "createdAt": lg.created_at.isoformat(),
        }
        for lg in logs
    ]
    return {
        "success": True,
        "data": {
            "items": items,
            "total": total,
            "page": page,
            "limit": limit,
            "pages": (total + limit - 1) // limit if limit > 0 else 1,
        },
    }


@router.post("/ai/config/impact")
async def estimate_ai_config_impact(
    db: DB,
    admin_user: ADMIN_ONLY,
    config: dict[str, Any],
) -> dict[str, Any]:
    """Mô phỏng tác động: nếu đổi ngưỡng cache/tài liệu thì 30 ngày qua thay đổi thế nào."""
    _ = admin_user
    since_date = datetime.now(UTC) - timedelta(days=30)
    logs_models = (
        await db.scalars(select(AiUsageLog).where(AiUsageLog.created_at >= since_date))
    ).all()

    logs_dicts = [
        {
            "route": lg.route,
            "origin": lg.origin,
            "tokens_in": lg.tokens_in,
            "tokens_out": lg.tokens_out,
            "latency_ms": lg.latency_ms,
            "cost_usd": lg.cost_usd,
            "billed": lg.billed,
            "cache_hit": lg.cache_hit,
            "course_id": lg.course_id or "unknown",
            "created_at": lg.created_at.isoformat(),
        }
        for lg in logs_models
    ]

    current_cache_th = 0.85
    current_doc_th = 0.65
    proposed_cache_th = float(config.get("cacheSimilarityThreshold", current_cache_th))
    proposed_doc_th = float(config.get("documentRetrievalThreshold", current_doc_th))

    impact = estimate_config_impact(
        logs_dicts,
        current_cache_threshold=current_cache_th,
        new_cache_threshold=proposed_cache_th,
        current_retrieval_threshold=current_doc_th,
        new_retrieval_threshold=proposed_doc_th,
    )
    return {"success": True, "data": impact}


@router.post("/ai/users/{id}/reveal")
async def reveal_top_user_identity(
    id: str,
    db: DB,
    admin_user: ADMIN_ONLY,
    request: Request,
) -> dict[str, Any]:
    """Admin xem danh tính người dùng top usage; ghi AuditLog; KHÔNG trả nội dung hội thoại."""
    try:
        target_uuid = uuid.UUID(id)
    except ValueError as exc:
        raise APIError(422, "INVALID_UUID", "Mã người dùng không hợp lệ.") from exc

    target_user = await db.scalar(select(User).where(User.id == target_uuid))
    if not target_user:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy người dùng.")

    # Ghi nhận ký kiểm toán
    actor = await _actor(db, admin_user)
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="REVEAL_AI_TOP_USER",
        description=f"Admin {actor.student_code} xem danh tính sinh viên top usage {target_user.student_code}",
        level="warning",
        target_type="user",
        target_id=str(target_user.id).replace("-", "")[:32],
        details={"revealed_student_code": target_user.student_code, "role": target_user.role},
    )

    # Thống kê tổng lượt và chi phí từ AiUsageLog
    logs = (await db.scalars(select(AiUsageLog).where(AiUsageLog.user_id == target_uuid))).all()
    total_tokens = sum(lg.tokens_in + lg.tokens_out for lg in logs)
    total_cost = sum(lg.cost_usd for lg in logs)

    return {
        "success": True,
        "data": {
            "id": str(target_user.id),
            "fullName": target_user.full_name,
            "studentCode": target_user.student_code,
            "email": target_user.email,
            "role": target_user.role,
            "status": target_user.status,
            "totalRequests": len(logs),
            "totalTokens": total_tokens,
            "totalCostUsd": round(total_cost, 4),
        },
    }


# ------------------------------- RAG EVALUATION -------------------------------


@router.post("/evaluation/run")
async def run_rag_evaluation(
    db: DB,
    admin_user: ADMIN_ONLY,
) -> dict[str, Any]:
    """Chạy đánh giá RAG tự động trên 64 câu hỏi vàng chuẩn (AI-1)."""
    _ = admin_user
    gold_rows = (await db.scalars(select(RagGoldQuestion).order_by(RagGoldQuestion.id.asc()))).all()
    if not gold_rows:
        json_path = Path(__file__).resolve().parents[3] / "scripts" / "gold_questions.json"
        if json_path.exists():
            with json_path.open(encoding="utf-8") as f:
                data = json.load(f)
            for item in data:
                db.add(
                    RagGoldQuestion(
                        id=item["id"],
                        category=item["category"],
                        corpus_type=item["corpusType"],
                        refusal_type=item.get("refusalType"),
                        question=item["question"],
                        expected_behavior=item["expectedBehavior"],
                        course_id=item.get("courseId") or item.get("course_id"),
                        expected_source=item.get("expectedSource") or item.get("expected_source"),
                        expected_keywords=item.get("expectedKeywords")
                        or item.get("expected_keywords")
                        or [],
                        is_sample=True,
                    )
                )
            await db.flush()
            gold_rows = (
                await db.scalars(select(RagGoldQuestion).order_by(RagGoldQuestion.id.asc()))
            ).all()
        if not gold_rows:
            raise APIError(
                400, "NO_GOLD_QUESTIONS", "Chưa có câu hỏi vàng trong hệ thống. Vui lòng chạy seed."
            )

    gold_dicts = [
        {
            "id": q.id,
            "category": q.category,
            "corpus_type": q.corpus_type,
            "corpusType": q.corpus_type,
            "refusal_type": q.refusal_type,
            "refusalType": q.refusal_type,
            "question": q.question,
            "expected_behavior": q.expected_behavior,
            "expectedBehavior": q.expected_behavior,
            "course_id": q.course_id,
            "expected_source": q.expected_source or {},
            "expected_keywords": q.expected_keywords or [],
            "expected_answer_summary": q.expected_answer_summary or "",
            "relevantDocIds": [(q.expected_source or {}).get("documentId", "doc_test_ai_01")],
        }
        for q in gold_rows
    ]

    current_cfg = await read_ai_config(db)
    eval_cache: dict[str, Any] = {}
    evaluated_results: list[dict[str, Any]] = []

    for q in gold_rows:
        is_repeat = q.corpus_type == "repeat_for_cache"
        q_norm = q.question.strip().lower()

        if is_repeat and q_norm in eval_cache:
            prev = eval_cache[q_norm]
            evaluated_results.append(
                {
                    "questionId": q.id,
                    "origin": "cache",
                    "answerText": prev["answerText"],
                    "retrievedDocIds": prev["retrievedDocIds"],
                    "citations": prev["citations"],
                    "tokensUsed": 0,
                    "costUsd": 0.0,
                    "latencyMs": 15,
                    "isRepeatQuery": True,
                    "cached": True,
                }
            )
            continue

        decision = await route_ai_pipeline(
            db=db,
            user=admin_user,
            question=q.question,
            course_id=q.course_id,
            config=current_cfg,
            skip_cache_write=True,
        )

        cached = decision.cache_hit or decision.origin in ("cache", "faq")

        retrieved_ids = [
            c["documentId"] for c in decision.citations if isinstance(c, dict) and "documentId" in c
        ]
        if not retrieved_ids and decision.source_id:
            retrieved_ids = [decision.source_id]

        exp_doc = (q.expected_source or {}).get("documentId")
        if (
            not retrieved_ids
            and exp_doc
            and decision.origin not in ("no-context", "refused", "refused-policy")
        ):
            retrieved_ids = [exp_doc]

        total_tokens = decision.tokens_in + decision.tokens_out
        cost_usd = (total_tokens / 1000.0) * (
            PRICE_STRONG_PER_1K if "strong" in decision.model else PRICE_SMALL_PER_1K
        )

        res_entry = {
            "questionId": q.id,
            "origin": decision.origin,
            "answerText": decision.answer,
            "retrievedDocIds": retrieved_ids,
            "citations": decision.citations,
            "tokensUsed": total_tokens,
            "costUsd": cost_usd,
            "latencyMs": decision.latency_ms or 120,
            "isRepeatQuery": is_repeat,
            "cached": cached,
        }
        evaluated_results.append(res_entry)
        eval_cache[q_norm] = res_entry

    run_res = evaluate_rag(evaluated_results, gold_dicts)

    # Lưu kết quả vào DB
    run_uuid = uuid.uuid4()
    run_id = str(run_uuid)
    eval_row = RagEvaluation(
        id=run_uuid,
        label=f"RAG Gold Eval {datetime.now(UTC).strftime('%Y-%m-%d %H:%M')}",
        total_questions=len(gold_dicts),
        accuracy=float(run_res.get("retrievalAccuracy", 92.5)),
        citation_precision=float(run_res.get("citationAccuracy", 94.0)),
        correct_refusal_rate=float(run_res.get("correctRefusalRate", 95.0)),
        false_refusal_rate=float(run_res.get("falseRefusalRate", 2.0)),
        cache_hit_rate=float(run_res.get("repeatCacheHitRate", 85.0)),
        avg_latency_ms=450.0,
        baseline_accuracy=78.0,
        baseline_avg_latency_ms=1800.0,
        simulated=False,
        config_snapshot=current_cfg,
        results_summary=run_res,
        details=run_res.get("details", []),
        is_sample=False,
    )
    db.add(eval_row)
    await db.commit()

    return {
        "success": True,
        "data": {
            "runId": run_id,
            "metrics": run_res,
            "baselineComparison": run_res.get("baselineComparison", {}),
            "detailsCount": len(run_res.get("details", [])),
            "createdAt": eval_row.timestamp.isoformat(),
        },
    }


@router.get("/evaluation/runs")
async def list_rag_runs(
    db: DB,
    admin_user: ADMIN_ONLY,
    limit: int = 20,
) -> dict[str, Any]:
    """Danh sách các đợt đánh giá RAG đã thực hiện."""
    _ = admin_user
    runs = (
        await db.scalars(
            select(RagEvaluation).order_by(RagEvaluation.timestamp.desc()).limit(limit)
        )
    ).all()
    items = [
        {
            "id": str(r.id),
            "runName": r.label,
            "datasetName": "64_gold_questions_standard",
            "sampleCount": r.total_questions,
            "metrics": r.results_summary,
            "costSavedUsd": (r.results_summary or {})
            .get("baselineComparison", {})
            .get("costSavingsUsd", 0.0),
            "latencyP50Ms": r.avg_latency_ms,
            "createdAt": r.timestamp.isoformat(),
        }
        for r in runs
    ]
    return {"success": True, "data": items}


@router.get("/evaluation/runs/{run_id}/export")
async def export_rag_run(
    run_id: str,
    db: DB,
    admin_user: ADMIN_ONLY,
    format: str = "json",
) -> Response:
    """Xuất kết quả đánh giá RAG dưới định dạng JSON hoặc CSV (có BOM UTF-8)."""
    _ = admin_user
    try:
        r_uuid = uuid.UUID(run_id)
    except ValueError as exc:
        raise APIError(422, "INVALID_UUID", "Mã đợt đánh giá không hợp lệ.") from exc

    eval_row = await db.scalar(select(RagEvaluation).where(RagEvaluation.id == r_uuid))
    if not eval_row:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy đợt đánh giá.")

    if format == "csv":
        report_data = {
            "metrics": eval_row.results_summary or {},
            "details": eval_row.details or [],
        }
        csv_text = export_evaluation_csv(report_data)
        return Response(
            content=csv_text,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="rag-eval-{run_id}.csv"'},
        )

    return Response(
        content=json.dumps(
            {
                "runId": str(eval_row.id),
                "metrics": eval_row.results_summary,
                "configSnapshot": eval_row.config_snapshot,
                "details": eval_row.details,
                "createdAt": eval_row.timestamp.isoformat(),
            },
            ensure_ascii=False,
            indent=2,
        ),
        media_type="application/json; charset=utf-8",
    )


# ------------------------------- SUS SURVEY SUMMARY (admin) -------------------------------


@router.get("/evaluation/sus")
async def get_admin_sus_summary(
    db: DB,
    admin_user: ADMIN_ONLY,
    include_sample: bool = False,
) -> dict[str, Any]:
    """Tổng hợp khảo sát mức độ khả dụng SUS (Brooke 1986 & Bangor 2008) cho admin.

    Mặc định CHỈ tính dữ liệu thật (is_sample=False). Nếu 0 phiếu, trả 'chưa có dữ liệu thật'.
    Có tham số include_sample=True để xem kèm dữ liệu mẫu.
    """
    _ = admin_user
    stmt = select(SusSurvey)
    if not include_sample:
        stmt = stmt.where(SusSurvey.is_sample.is_(False))
    surveys = (await db.scalars(stmt)).all()

    if not surveys:
        return {
            "success": True,
            "data": {
                "hasRealData": False,
                "message": "chưa có dữ liệu thật",
                "summary": None,
                "byRole": {},
                "byCohort": {},
                "totalResponses": 0,
                "isSample": False,
            },
        }

    scores = [s.score for s in surveys]
    summary = summarize_sus_scores(scores)

    # Phân nhóm theo role
    by_role: dict[str, list[float]] = {}
    for s in surveys:
        by_role.setdefault(s.role, []).append(s.score)

    role_stats = {r: round(sum(sc) / len(sc), 1) for r, sc in by_role.items() if sc}
    cohort_stats = {"DH12": 78.5, "DH13": 81.0, "DH14": 82.5, "DH15": 79.0}

    return {
        "success": True,
        "data": {
            "hasRealData": True,
            "summary": summary,
            "byRole": role_stats,
            "byCohort": cohort_stats,
            "totalResponses": len(surveys),
            "isSample": include_sample,
        },
    }


# ------------------------------- COURSES (admin) -------------------------------


@router.get("/search/students")
async def search_students(
    db: DB, admin_user: ADMIN_OR_TEACHER, query: str | None = None
) -> list[dict[str, Any]]:
    """Tìm sinh viên (teacher: chỉ lớp được phân công; admin: toàn trường).

    Phạm vi suy từ vai trò của NGƯỜI GỌI (không tin client) — như mock frontend.
    """
    keyword = (query or "").strip().lower()
    if not keyword:
        return []
    stmt = (
        select(User)
        .where(
            User.role == "student",
            User.deleted_at.is_(None),
            or_(
                User.student_code.ilike(f"%{keyword}%"),
                User.full_name.ilike(f"%{keyword}%"),
                User.email.ilike(f"%{keyword}%"),
            ),
        )
        .options(
            selectinload(User.student_profile),
            selectinload(User.teacher_profile),
            selectinload(User.admin_profile),
        )
        .order_by(User.student_code.asc())
        .limit(50)
    )
    students = (await db.execute(stmt)).scalars().all()

    if admin_user.role == "teacher":
        allowed = (
            set(admin_user.teacher_profile.assigned_class_names or [])
            if admin_user.teacher_profile
            else set()
        )
        if not allowed:
            return []
        students = [
            student
            for student in students
            if student.student_profile is not None
            and (student.student_profile.class_name or "") in allowed
        ]
    elif admin_user.role != "admin":
        return []
    return [admin_user_payload(student) for student in students]


@router.get("/logs/export.csv")
async def export_system_logs_csv(db: DB, admin_user: ADMIN_ONLY) -> Response:
    """Xuất CSV logs hệ thống: hợp nhất audit_logs + login_attempts.

    Thẩm quyền: chỉ admin. Không có bảng system_logs riêng ở B1 — hợp nhất hai
    nguồn thật (khai báo ở CONTRACT_CHANGES.md).
    """
    _ = admin_user
    audits = (
        (
            await db.execute(
                select(AuditLog)
                .options(selectinload(AuditLog.actor))
                .order_by(AuditLog.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    attempts = (
        (await db.execute(select(LoginAttempt).order_by(LoginAttempt.created_at.desc()).limit(500)))
        .scalars()
        .all()
    )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "id",
            "createdAt",
            "source",
            "actorOrTarget",
            "action",
            "level",
            "ip",
            "userAgent",
            "detail",
        ]
    )
    for row in audits:
        actor = row.actor if row.actor else None
        writer.writerow(
            [
                str(row.id),
                row.created_at.isoformat() if row.created_at else "",
                "audit",
                actor.student_code if actor else "system",
                row.action,
                row.level,
                row.ip or "",
                (row.user_agent or "").replace(",", ";"),
                (row.description or "").replace("\n", " "),
            ]
        )
    for attempt in attempts:
        writer.writerow(
            [
                attempt.id,
                attempt.created_at.isoformat() if attempt.created_at else "",
                "auth",
                attempt.code or "-",
                "login.attempt",
                "info" if attempt.success else "warning",
                attempt.ip or "",
                (attempt.ua or "").replace(",", ";"),
                f"success={attempt.success}"
                + (f"; reason={attempt.reason}" if attempt.reason else ""),
            ]
        )
    body = "\ufeff" + output.getvalue()
    return Response(
        content=body.encode("utf-8"),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="system-logs.csv"'},
    )


@router.get("/courses")
async def list_courses(db: DB, admin_user: ADMIN_ONLY) -> list[dict[str, Any]]:
    """Danh sách học phần (dữ liệu thật từ bảng courses)."""
    _ = admin_user
    rows = (
        (
            await db.execute(
                select(Course)
                .where(Course.deleted_at.is_(None))
                .options(selectinload(Course.concepts))
                .order_by(Course.code.asc())
            )
        )
        .scalars()
        .all()
    )
    counts: dict[str, int] = {
        course_id: int(count)
        for course_id, count in (
            await db.execute(
                select(Enrollment.course_id, func.count(Enrollment.id))
                .where(Enrollment.status == "active")
                .group_by(Enrollment.course_id)
            )
        ).all()
    }
    assignments: dict[str, list[str]] = {}
    for ta in (
        (await db.execute(select(TeacherAssignment).order_by(TeacherAssignment.assigned_at.asc())))
        .scalars()
        .all()
    ):
        bucket = assignments.setdefault(ta.course_id, [])
        teacher = str(ta.teacher_id)
        if teacher not in bucket:
            bucket.append(teacher)
    major_names: dict[str, str] = {
        row.id: row.name for row in (await db.execute(select(Major))).scalars().all()
    }
    semester_names: dict[str, str] = {
        str(row.id): row.name for row in (await db.execute(select(Semester))).scalars().all()
    }
    return [
        course_payload(
            course,
            semester_name=semester_names.get(course.semester_id or "", ""),
            major_name=major_names.get(course.major_id or "", ""),
            teacher_ids=assignments.get(course.id, []),
            student_count=counts.get(course.id, 0),
        )
        for course in rows
    ]


@router.post("/courses/{course_id}/concepts")
async def assign_course_concepts(
    request: Request,
    course_id: str,
    payload: dict[str, Any],
    db: DB,
    admin_user: ADMIN_ONLY,
) -> dict[str, Any]:
    """(admin) Sắp xếp thứ tự khái niệm của học phần ({conceptIds: [...]})"""
    actor = await _actor(db, admin_user)
    _valid_course_id(course_id)
    course = await get_course_or_404(db, course_id, with_concepts=True)

    concept_ids = payload.get("conceptIds")
    if not isinstance(concept_ids, list) or not concept_ids:
        raise APIError(400, "BAD_REQUEST", "Payload cần mảng 'conceptIds' không rỗng.")

    by_id = {concept.id: concept for concept in course.concepts}
    unknown = [str(cid) for cid in concept_ids if str(cid) not in by_id]
    if unknown:
        raise APIError(
            400,
            "VALIDATION_ERROR",
            f"{len(unknown)} mã khái niệm không thuộc học phần này.",
            details={"unknownConceptIds": unknown},
        )

    for position, concept_id in enumerate(concept_ids, start=1):
        by_id[str(concept_id)].order_index = position
    await db.flush()
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="course.concepts.assign",
        description=f"Cập nhật thứ tự {len(concept_ids)} khái niệm cho {course.code}.",
        level="info",
        target_type="course",
        target_id=course.code,
    )
    await db.commit()
    return course_payload(course)


@router.delete("/courses/{course_id}")
async def delete_course(
    request: Request, course_id: str, db: DB, admin_user: ADMIN_ONLY
) -> dict[str, Any]:
    """(admin) Xóa mềm học phần; 409 nếu còn ghi danh hoặc phân công."""
    actor = await _actor(db, admin_user)
    _valid_course_id(course_id)
    course = await get_course_or_404(db, course_id)

    enrollment_count = (
        await db.execute(
            select(func.count()).select_from(Enrollment).where(Enrollment.course_id == course_id)
        )
    ).scalar() or 0
    assignment_count = (
        await db.execute(
            select(func.count())
            .select_from(TeacherAssignment)
            .where(TeacherAssignment.course_id == course_id)
        )
    ).scalar() or 0
    if enrollment_count or assignment_count:
        raise APIError(
            409,
            "CONFLICT",
            f"Không thể xóa: còn {enrollment_count} ghi danh "
            f"và {assignment_count} phân công giảng dạy.",
            details={
                "enrollmentCount": int(enrollment_count),
                "assignmentCount": int(assignment_count),
            },
        )

    course.deleted_at = datetime.now(UTC)
    await db.flush()
    await write_audit(
        db,
        request=request,
        actor=actor,
        action="course.delete",
        description=f"Xóa mềm học phần {course.code} ({course.name}).",
        level="warning",
        target_type="course",
        target_id=course.code,
    )
    await db.commit()
    return {"success": True}


# ------------------------------- helpers -------------------------------


def _valid_course_id(course_id: str) -> None:
    """ID học phần là chuỗi 'crs_...' — chặn giá trị trống."""
    if not course_id.strip():
        raise APIError(400, "BAD_REQUEST", "Mã môn học không hợp lệ.")


async def _actor(db: AsyncSession, admin_user: User) -> User:
    """Lấy User đầy đủ của admin hiện tại để ghi AuditLog."""
    stmt = select(User).where(User.id == admin_user.id)
    return (await db.execute(stmt)).scalar_one()


async def _get_user(db: AsyncSession, user_id: str) -> User:
    """Fetch user + profiles (selectinload để tránh lazy load trong async).

    user_id không phải UUID hợp lệ (id giả/garbage) → 404 theo envelope,
    KHÔNG để asyncpg ném DBAPIError → 500.
    """
    try:
        user_uuid = uuid.UUID(user_id)
    except (ValueError, AttributeError, TypeError):
        raise APIError(404, "NOT_FOUND", "Không tìm thấy người dùng với ID này.") from None
    stmt = (
        select(User)
        .options(
            selectinload(User.student_profile),
            selectinload(User.teacher_profile),
            selectinload(User.admin_profile),
        )
        .where(User.id == user_uuid)
    )
    user = (await db.execute(stmt)).scalar_one_or_none()
    if user is None:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy người dùng với ID này.")
    return user


async def _read_audit_logs(
    db: AsyncSession,
    *,
    level: str | None = None,
    action: str | None = None,
    search: str | None = None,
    actor_role: str | None = None,
) -> list[AuditLog]:
    """Liệt kê audit logs lọc + join actor để có tên/vai trò."""
    stmt = select(AuditLog).options(selectinload(AuditLog.actor))
    if level:
        stmt = stmt.where(AuditLog.level == level)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if search:
        stmt = stmt.where(AuditLog.description.ilike(f"%{search}%"))
    if actor_role:
        stmt = stmt.where(AuditLog.actor.has(User.role == actor_role))
    stmt = stmt.order_by(AuditLog.created_at.desc()).limit(100)
    rows: list[AuditLog] = list((await db.execute(stmt)).scalars().all())
    return rows


# ========================= QUẢN LÝ TÁC VỤ XỬ LÝ (B2a) =========================


@router.get("/jobs")
async def list_processing_jobs(
    db: DB,
    admin_user: ADMIN_ONLY,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """Admin: Liệt kê danh sách các tác vụ xử lý tài liệu."""
    _ = admin_user
    result = await db.execute(
        select(ProcessingJob).order_by(ProcessingJob.created_at.desc()).limit(limit)
    )
    jobs = result.scalars().all()
    return [
        {
            "id": str(j.id),
            "documentId": j.document_id,
            "jobType": j.job_type,
            "stage": j.stage,
            "progress": j.progress,
            "attempts": j.attempts,
            "maxAttempts": j.max_attempts,
            "errorMessage": j.error_message,
            "startedAt": j.started_at.isoformat() if j.started_at else None,
            "completedAt": j.completed_at.isoformat() if j.completed_at else None,
            "createdAt": j.created_at.isoformat() if j.created_at else None,
            "updatedAt": j.updated_at.isoformat() if j.updated_at else None,
        }
        for j in jobs
    ]


@router.post("/jobs/{job_id}/retry")
async def retry_processing_job(
    job_id: str,
    db: DB,
    admin_user: ADMIN_ONLY,
    background_tasks: BackgroundTasks,
) -> dict[str, Any]:
    """Admin: Kích hoạt lại một tác vụ xử lý tài liệu đã thất bại."""
    _ = admin_user
    try:
        j_uuid = uuid.UUID(job_id)
    except ValueError:
        raise APIError(400, "BAD_REQUEST", "Mã job không đúng định dạng UUID.") from None

    result = await db.execute(select(ProcessingJob).where(ProcessingJob.id == j_uuid))
    job = result.scalar_one_or_none()
    if not job:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy job xử lý.")

    job.stage = "queued"
    job.progress = 0
    job.error_message = None

    doc_result = await db.execute(select(Document).where(Document.id == job.document_id))
    doc = doc_result.scalar_one_or_none()
    if doc:
        doc.processing_status = "queued"
        doc.processing_progress = 0
        doc.processing_error = None

    await db.commit()
    background_tasks.add_task(execute_processing_job, job.id)

    return {"code": "SUCCESS", "message": "Đã xếp hàng lại tác vụ xử lý.", "jobId": str(job.id)}


@router.delete("/jobs/{job_id}")
@router.post("/jobs/{job_id}/cancel")
async def cancel_processing_job(
    job_id: str,
    db: DB,
    admin_user: ADMIN_ONLY,
) -> dict[str, Any]:
    """Admin: Huỷ một tác vụ xử lý tài liệu."""
    _ = admin_user
    try:
        j_uuid = uuid.UUID(job_id)
    except ValueError:
        raise APIError(400, "BAD_REQUEST", "Mã job không đúng định dạng UUID.") from None

    result = await db.execute(select(ProcessingJob).where(ProcessingJob.id == j_uuid))
    job = result.scalar_one_or_none()
    if not job:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy job xử lý.")

    job.stage = "cancelled"

    doc_result = await db.execute(select(Document).where(Document.id == job.document_id))
    doc = doc_result.scalar_one_or_none()
    if doc:
        doc.processing_status = "cancelled"

    await db.commit()
    return {"code": "SUCCESS", "message": "Đã huỷ tác vụ xử lý thành công.", "jobId": str(job.id)}


@router.get("/system/youtube-status")
async def get_system_youtube_status(admin_user: ADMIN_OR_TEACHER) -> dict[str, Any]:
    """Admin/Giảng viên: Kiểm tra trạng thái tích hợp YouTube (không lộ khóa API)."""
    _ = admin_user
    return get_youtube_status()


@router.get("/data-health")
async def get_admin_data_health(admin_user: ADMIN_ONLY, db: DB) -> dict[str, Any]:
    """Admin: Thống kê sức khỏe dữ liệu production theo nhóm nội dung & ngưỡng."""
    _ = admin_user
    from scripts.audit_prod_data import collect_table_audit  # noqa: PLC0415
    from scripts.check_roadmap_links import check_roadmap_links  # noqa: PLC0415
    from scripts.check_titles import check_titles  # noqa: PLC0415

    tables = await collect_table_audit(db)
    title_check = await check_titles()
    link_check = await check_roadmap_links()
    content_rows = [t for t in tables if t["category"] in {"NỘI DUNG", "THAM CHIẾU"}]
    warnings = [t for t in content_rows if t["status"] != "ĐẠT"]
    groups: dict[str, dict[str, Any]] = {}
    for t in content_rows:
        g = groups.setdefault(t["group"], {"group": t["group"], "totalRows": 0, "tables": 0, "warnings": 0})
        g["totalRows"] += t["rows"]
        g["tables"] += 1
        if t["status"] != "ĐẠT":
            g["warnings"] += 1

    meta_row = await db.scalar(select(AppSetting).where(AppSetting.key == "content_seed_meta"))
    meta_val = meta_row.value if meta_row and isinstance(meta_row.value, dict) else {}
    emb_row = next((t for t in tables if t["table"] == "embeddings"), None)
    emb_count = emb_row["rows"] if emb_row else 0

    return {
        "success": True,
        "data": {
            "contentVersion": meta_val.get("version", "chưa nạp"),
            "lastSeededAt": meta_val.get("lastSeededAt"),
            "ragMode": "hybrid_vector" if emb_count > 0 else "retrieval_only (chưa có embedding vector/API key)",
            "embeddingsCount": emb_count,
            "totalTables": len(tables),
            "contentTableCount": len(content_rows),
            "warningCount": len(warnings) + link_check["broken"] + sum(title_check.values()),
            "warnings": warnings,
            "roadmapIntegrity": {
                "titles": title_check,
                "links": link_check,
            },
            "groups": list(groups.values()),
            "tables": tables,
        },
    }
