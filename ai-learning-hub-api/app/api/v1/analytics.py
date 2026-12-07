"""Router phân tích học tập, cảnh báo sớm và đánh giá lớp học (TEACH-1).

Quy tắc bất biến:
1. Phạm vi giảng viên suy ra từ phiên đăng nhập (TeacherAssignment joined with current_user.id).
2. Tuyệt đối KHÔNG trả nội dung chat AI, ghi chú riêng tư cho bất kỳ ai ngoài chủ sở hữu.
3. Ghi AuditLog khi xem chi tiết rủi ro sinh viên (action: VIEW_STUDENT_RISK_DETAIL).
4. Xuất CSV có UTF-8 BOM và chống formula injection (prefix '=', '+', '-', '@' bằng '\'').
"""

from __future__ import annotations

import csv
import io
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import DB, CurrentUser
from app.models.models import (
    AiConversation,
    AuditLog,
    Concept,
    Flashcard,
    QuizAttempt,
    QuizQuestion,
    QuizReviewItem,
    StudentProfile,
    StudySession,
    TeacherAssignment,
    TeacherProfile,
    User,
)
from app.services.class_analytics import (
    analyze_class_dashboard,
)
from app.services.early_warning import (
    StudentRiskMetrics,
    assess_student_risk,
)

router = APIRouter(prefix="/analytics", tags=["analytics"])
teachers_colleagues_router = APIRouter(prefix="/teachers", tags=["teachers"])


async def _get_authorized_classes(user: User, db: AsyncSession) -> list[str]:
    """Lấy danh sách tên lớp mà người dùng có quyền xem (hợp nhất TeacherAssignment + TeacherProfile)."""
    if user.role == "admin":
        ta_classes = (await db.scalars(select(TeacherAssignment.class_code).distinct())).all()
        sp_classes = (await db.scalars(select(StudentProfile.class_name).distinct())).all()
        ordered: list[str] = []
        seen: set[str] = set()
        for c in [*ta_classes, *sp_classes]:
            if c and c not in seen:
                seen.add(c)
                ordered.append(c)
        return ordered

    if user.role == "teacher":
        ta_classes = (
            await db.scalars(
                select(TeacherAssignment.class_code)
                .where(TeacherAssignment.teacher_id == user.id)
                .distinct()
            )
        ).all()
        tp = await db.scalar(select(TeacherProfile).where(TeacherProfile.user_id == user.id))
        tp_classes = list(tp.assigned_class_names or []) if tp else []
        ordered = []
        seen = set()
        for c in [*tp_classes, *ta_classes]:
            if c and c not in seen:
                seen.add(c)
                ordered.append(c)
        return ordered

    raise HTTPException(
        status_code=403, detail="Chỉ giảng viên hoặc quản trị viên có quyền truy cập."
    )


async def _verify_class_access(user: User, class_name: str, db: AsyncSession) -> None:
    """Kiểm tra quyền truy cập của người dùng đối với một lớp cụ thể."""
    if user.role == "admin":
        return
    if user.role == "teacher":
        authorized = await _get_authorized_classes(user, db)
        if class_name not in authorized:
            raise HTTPException(
                status_code=403,
                detail=f"Giảng viên không phụ trách lớp '{class_name}'.",
            )
        return
    raise HTTPException(status_code=403, detail="Không có quyền truy cập.")


def _sanitize_csv_cell(value: Any) -> str:
    """Chống formula injection cho CSV (prefix các ký tự điều khiển bằng ')."""
    s = str(value if value is not None else "").strip()
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{s}"
    return s


async def _collect_class_student_metrics(class_name: str, db: AsyncSession) -> list[dict[str, Any]]:
    """Tổng hợp metrics học tập của toàn bộ sinh viên trong lớp theo batch (chống N+1)."""
    students_data = (
        await db.execute(
            select(User, StudentProfile)
            .join(StudentProfile, User.id == StudentProfile.user_id)
            .where(
                StudentProfile.class_name == class_name,
                User.role == "student",
            )
            .order_by(User.student_code)
        )
    ).all()

    if not students_data:
        return []

    student_users = [u for u, _ in students_data]
    student_ids = [u.id for u in student_users]
    now = datetime.now(UTC)
    t7 = now - timedelta(days=7)
    t14 = now - timedelta(days=14)
    t30 = now - timedelta(days=30)

    # 1. Tổng thời gian và số buổi học 7 ngày và 30 ngày (batch)
    sessions_30d = (
        await db.execute(
            select(
                StudySession.user_id,
                StudySession.started_at,
                StudySession.duration_seconds,
            ).where(
                StudySession.user_id.in_(student_ids),
                StudySession.started_at >= t30,
            )
        )
    ).all()

    minutes_7d_map: dict[uuid.UUID, int] = dict.fromkeys(student_ids, 0)
    minutes_prev7_map: dict[uuid.UUID, int] = dict.fromkeys(student_ids, 0)
    active_dates_14d_map: dict[uuid.UUID, set[str]] = {uid: set() for uid in student_ids}
    last_active_map: dict[uuid.UUID, datetime] = {}
    total_events_map: dict[uuid.UUID, int] = dict.fromkeys(student_ids, 0)

    for uid, started_at, duration in sessions_30d:
        dur_min = (duration or 0) // 60
        total_events_map[uid] = total_events_map.get(uid, 0) + 1

        if started_at:
            if uid not in last_active_map or started_at > last_active_map[uid]:
                last_active_map[uid] = started_at

            if started_at >= t7:
                minutes_7d_map[uid] = minutes_7d_map.get(uid, 0) + dur_min
            elif started_at >= t14:
                minutes_prev7_map[uid] = minutes_prev7_map.get(uid, 0) + dur_min

            if started_at >= t14:
                d_key = started_at.strftime("%Y-%m-%d")
                active_dates_14d_map[uid].add(d_key)

    # 2. Lượt làm quiz và điểm trung bình 5 bài gần nhất (batch)
    quiz_rows = (
        await db.execute(
            select(
                QuizAttempt.user_id,
                QuizAttempt.score,
                QuizAttempt.max_score,
                QuizAttempt.submitted_at,
            )
            .where(
                QuizAttempt.user_id.in_(student_ids),
                QuizAttempt.submitted_at.is_not(None),
            )
            .order_by(QuizAttempt.submitted_at.desc())
        )
    ).all()

    quiz_scores_by_user: dict[uuid.UUID, list[float]] = {uid: [] for uid in student_ids}
    quiz_attempts_14_map: dict[uuid.UUID, int] = dict.fromkeys(student_ids, 0)

    for uid, score, max_score, sub_at in quiz_rows:
        total_events_map[uid] = total_events_map.get(uid, 0) + 1
        pct = (score / max_score * 100.0) if max_score and max_score > 0 else 0.0
        quiz_scores_by_user[uid].append(pct)
        if sub_at and sub_at >= t14:
            quiz_attempts_14_map[uid] = quiz_attempts_14_map.get(uid, 0) + 1

    # 3. Thẻ flashcard quá hạn (overdue_count)
    today_str = now.strftime("%Y-%m-%d")
    overdue_rows = (
        await db.execute(
            select(Flashcard.user_id, func.count(Flashcard.id))
            .where(
                Flashcard.user_id.in_(student_ids),
                Flashcard.due_date < today_str,
            )
            .group_by(Flashcard.user_id)
        )
    ).all()
    overdue_map: dict[uuid.UUID, int] = {uid: int(cnt) for uid, cnt in overdue_rows}

    # 4. Lắp ráp dữ liệu chuẩn hóa cho từng sinh viên
    result: list[dict[str, Any]] = []
    for user, _profile in students_data:
        uid = user.id
        scores = quiz_scores_by_user.get(uid, [])
        recent_5 = scores[:5]
        prev_5 = scores[5:10]

        avg_5 = round(sum(recent_5) / len(recent_5), 1) if recent_5 else None
        avg_prev_5 = round(sum(prev_5) / len(prev_5), 1) if prev_5 else None

        last_act = last_active_map.get(uid)
        days_since = (now.date() - last_act.date()).days if last_act else None

        tot_events = total_events_map.get(uid, 0)

        metrics = StudentRiskMetrics(
            active_days_14=len(active_dates_14d_map.get(uid, set())),
            total_events=tot_events,
            days_since_last_active=days_since,
            minutes_7d=minutes_7d_map.get(uid, 0),
            minutes_7d_before=minutes_prev7_map.get(uid, 0),
            quiz_avg_5=avg_5,
            quiz_avg_5_before=avg_prev_5,
            quiz_attempts_14=quiz_attempts_14_map.get(uid, 0),
            code_submissions_14=0,
            overdue_count=overdue_map.get(uid, 0),
        )

        result.append(
            {
                "user_id": str(uid),
                "full_name": user.full_name or "Sinh viên",
                "student_code": user.student_code or "",
                "class_name": class_name,
                "metrics": metrics,
            }
        )

    return result


# ==============================================================================
# 1. GET /analytics/assigned-classes
# ==============================================================================
@router.get("/assigned-classes")
async def get_assigned_classes(
    current_user: CurrentUser,
    db: DB,
) -> list[str]:
    """Danh sách tên các lớp mà giảng viên phụ trách (hoặc tất cả nếu là admin)."""
    return await _get_authorized_classes(current_user, db)


# ==============================================================================
# 2. GET /analytics/class
# ==============================================================================
@router.get("/class")
async def get_class_analytics(
    current_user: CurrentUser,
    db: DB,
    course_id: str | None = Query(None),
    courseId: str | None = Query(None),
    class_name: str | None = Query(None),
    className: str | None = Query(None),
) -> dict[str, Any]:
    """Tổng quan phân tích học tập của một lớp."""
    _ = (course_id, courseId)
    target_class = class_name or className
    if target_class:
        await _verify_class_access(current_user, target_class, db)
    else:
        authorized_classes = await _get_authorized_classes(current_user, db)
        if not authorized_classes:
            return analyze_class_dashboard([])
        target_class = authorized_classes[0]

    students = await _collect_class_student_metrics(target_class, db)
    student_ids = [uuid.UUID(s["user_id"]) for s in students]

    # Gom câu hỏi AI liên quan (chỉ lấy tiêu đề conversation để gom cụm, KHÔNG lộ nội dung chat)
    ai_logs: list[dict[str, Any]] = []
    if student_ids:
        ai_convs = (
            await db.scalars(
                select(AiConversation.title).where(AiConversation.user_id.in_(student_ids))
            )
        ).all()
        ai_logs = [{"question": title} for title in ai_convs if title]

    # Khái niệm hay sai
    concept_mistakes: list[dict[str, Any]] = []
    if student_ids:
        mistake_rows = (
            await db.execute(
                select(
                    QuizQuestion.concept_id,
                    Concept.name,
                )
                .select_from(QuizReviewItem)
                .join(QuizQuestion, QuizReviewItem.question_id == QuizQuestion.id)
                .join(Concept, QuizQuestion.concept_id == Concept.id, isouter=True)
                .where(QuizReviewItem.user_id.in_(student_ids))
            )
        ).all()
        concept_mistakes = [
            {
                "concept_id": str(cid),
                "concept_name": cname or "Khái niệm",
                "is_correct": False,
            }
            for cid, cname in mistake_rows
            if cid
        ]

    dashboard_data = analyze_class_dashboard(
        students=students,
        ai_logs=ai_logs,
        concept_mistakes=concept_mistakes,
        options={"min_sample_for_concept": 3},
    )
    dashboard_data["class_name"] = target_class
    dashboard_data["className"] = target_class
    return dashboard_data


# ==============================================================================
# 3. GET /analytics/class/activity
# ==============================================================================
@router.get("/class/activity")
async def get_class_activity(
    current_user: CurrentUser,
    db: DB,
    course_id: str | None = Query(None),
    courseId: str | None = Query(None),
    class_name: str | None = Query(None),
    className: str | None = Query(None),
    days: int = Query(14, ge=1, le=90),
) -> list[dict[str, Any]]:
    """Chuỗi thời gian hoạt động của lớp (activeStudents, minutes, aiRequests theo ngày)."""
    _ = (course_id, courseId)
    target_class = class_name or className
    if target_class:
        await _verify_class_access(current_user, target_class, db)
    else:
        authorized_classes = await _get_authorized_classes(current_user, db)
        if not authorized_classes:
            return []
        target_class = authorized_classes[0]

    students = (
        await db.scalars(
            select(StudentProfile.user_id).where(StudentProfile.class_name == target_class)
        )
    ).all()
    if not students:
        return []

    now = datetime.now(UTC)
    start_date = now - timedelta(days=days)

    # 1. Phiên học
    sessions = (
        await db.execute(
            select(
                func.date(StudySession.started_at).label("d"),
                func.count(StudySession.user_id.distinct()).label("active_students"),
                func.sum(StudySession.duration_seconds).label("tot_sec"),
            )
            .where(
                StudySession.user_id.in_(students),
                StudySession.started_at >= start_date,
            )
            .group_by(func.date(StudySession.started_at))
        )
    ).all()

    # 2. Câu hỏi AI theo ngày
    ai_reqs = (
        await db.execute(
            select(
                func.date(AiConversation.created_at).label("d"),
                func.count(AiConversation.id).label("cnt"),
            )
            .where(
                AiConversation.user_id.in_(students),
                AiConversation.created_at >= start_date,
            )
            .group_by(func.date(AiConversation.created_at))
        )
    ).all()

    activity_map: dict[str, dict[str, int]] = {}
    for i in range(days):
        dt = (start_date + timedelta(days=i)).strftime("%Y-%m-%d")
        activity_map[dt] = {"activeStudents": 0, "minutes": 0, "aiRequests": 0}

    for d, act, sec in sessions:
        if d:
            dt_str = str(d)
            if dt_str in activity_map:
                activity_map[dt_str]["activeStudents"] = int(str(act)) if act is not None else 0
                activity_map[dt_str]["minutes"] = (int(str(sec)) // 60) if sec is not None else 0

    for d, cnt in ai_reqs:
        if d:
            dt_str = str(d)
            if dt_str in activity_map:
                activity_map[dt_str]["aiRequests"] = int(str(cnt)) if cnt is not None else 0

    return [
        {
            "date": dt,
            "activeStudents": data["activeStudents"],
            "minutes": data["minutes"],
            "aiRequests": data["aiRequests"],
        }
        for dt, data in sorted(activity_map.items())
    ]


# ==============================================================================
# 4. GET /analytics/student-risks
# ==============================================================================
@router.get("/student-risks")
async def get_student_risks(
    current_user: CurrentUser,
    db: DB,
    course_id: str | None = Query(None),
    courseId: str | None = Query(None),
    class_name: str | None = Query(None),
    className: str | None = Query(None),
    risk_level: str | None = Query(None, alias="riskLevel"),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100, alias="pageSize"),
) -> Any:
    """Danh sách cảnh báo sớm sinh viên có phân trang và bộ lọc."""
    target_class = class_name or className
    _ = (course_id, courseId)
    if target_class:
        await _verify_class_access(current_user, target_class, db)
        target_classes = [target_class]
    else:
        authorized_classes = await _get_authorized_classes(current_user, db)
        if not authorized_classes:
            return []
        target_classes = authorized_classes

    students: list[dict[str, Any]] = []
    for cls_name in target_classes:
        students.extend(await _collect_class_student_metrics(cls_name, db))
    items: list[dict[str, Any]] = []

    for s in students:
        assessment = assess_student_risk(s["metrics"])
        r_level = assessment.risk_level

        if risk_level and risk_level not in ("all", r_level):
            continue

        full_name = s["full_name"]
        code = s["student_code"]
        if search:
            q = search.lower().strip()
            if q not in full_name.lower() and q not in code.lower():
                continue

        items.append(
            {
                "userId": s["user_id"],
                "fullName": full_name,
                "studentCode": code,
                "className": s["class_name"],
                "riskLevel": r_level,
                "reasons": [
                    {
                        "code": r.code,
                        "label": r.label,
                        "detail": r.detail,
                        "weight": r.weight,
                    }
                    for r in assessment.reasons
                ],
                "dataQuality": {
                    "sufficient": assessment.data_quality.sufficient,
                    "missing": assessment.data_quality.missing,
                    "note": assessment.data_quality.note,
                },
                "dataSource": "real",
                "evaluatedAt": datetime.now(UTC).isoformat(),
            }
        )

    # Phân trang
    start_idx = (page - 1) * page_size
    return items[start_idx : start_idx + page_size]


# ==============================================================================
# 5. GET /analytics/student-risks/export-csv
# ==============================================================================
@router.get("/student-risks/export-csv")
async def export_student_risks_csv(
    current_user: CurrentUser,
    db: DB,
    course_id: str | None = Query(None),
    courseId: str | None = Query(None),
    class_name: str | None = Query(None),
    className: str | None = Query(None),
) -> Response:
    """Xuất danh sách cảnh báo sớm ra file CSV có BOM UTF-8 và chống formula injection."""
    _ = (course_id, courseId)
    target_class = class_name or className
    if target_class:
        await _verify_class_access(current_user, target_class, db)
        target_classes = [target_class]
    else:
        authorized_classes = await _get_authorized_classes(current_user, db)
        if not authorized_classes:
            # Nếu không có lớp nào, trả về CSV tiêu đề rỗng an toàn
            return Response(
                content="\ufeffMã sinh viên,Họ và tên,Lớp,Mức rủi ro,Tổng trọng số,Lý do cảnh báo,Đủ dữ liệu,Ngày xuất báo cáo\n".encode(
                    "utf-8"
                ),
                media_type="text/csv; charset=utf-8",
                headers={"Content-Disposition": 'attachment; filename="canh_bao_som_empty.csv"'},
            )
        target_classes = authorized_classes

    students: list[dict[str, Any]] = []
    for cls_name in target_classes:
        students.extend(await _collect_class_student_metrics(cls_name, db))

    output = io.StringIO()
    # UTF-8 BOM để Excel hiển thị đúng tiếng Việt
    output.write("\ufeff")
    writer = csv.writer(output)

    # Tiêu đề bảng
    writer.writerow(
        [
            "Mã sinh viên",
            "Họ và tên",
            "Lớp",
            "Mức rủi ro",
            "Tổng trọng số",
            "Lý do cảnh báo",
            "Đủ dữ liệu",
            "Ngày xuất báo cáo",
        ]
    )

    now_str = datetime.now(UTC).strftime("%d/%m/%Y %H:%M")
    for s in students:
        assessment = assess_student_risk(s["metrics"])
        tot_weight = sum(r.weight for r in assessment.reasons)
        reasons_text = "; ".join(f"{r.label} ({r.detail})" for r in assessment.reasons)

        writer.writerow(
            [
                _sanitize_csv_cell(s["student_code"]),
                _sanitize_csv_cell(s["full_name"]),
                _sanitize_csv_cell(s["class_name"]),
                _sanitize_csv_cell(assessment.risk_level),
                _sanitize_csv_cell(tot_weight),
                _sanitize_csv_cell(reasons_text or "Không có"),
                _sanitize_csv_cell("Có" if assessment.data_quality.sufficient else "Chưa đủ"),
                _sanitize_csv_cell(now_str),
            ]
        )

    csv_bytes = output.getvalue().encode("utf-8")
    filename = f"canh_bao_som_{target_class}_{datetime.now(UTC).strftime('%Y%m%d')}.csv"

    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-cache",
        },
    )


# ==============================================================================
# 6. GET /analytics/student-risks/{id}
# ==============================================================================
@router.get("/student-risks/{student_id}")
async def get_student_risk_detail(
    student_id: str,
    request: Request,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Xem chi tiết rủi ro một sinh viên.

    BẮT BUỘC: Ghi nhật ký kiểm toán AuditLog hành động VIEW_STUDENT_RISK_DETAIL.
    BẢO MẬT: TUYỆT ĐỐI KHÔNG chứa nội dung chat AI hay dữ liệu nhạy cảm riêng tư.
    """
    try:
        s_uuid = uuid.UUID(student_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Mã sinh viên không hợp lệ.") from exc

    student = await db.scalar(select(User).where(User.id == s_uuid, User.role == "student"))
    if not student:
        raise HTTPException(status_code=404, detail="Không tìm thấy sinh viên.")

    profile = await db.scalar(select(StudentProfile).where(StudentProfile.user_id == s_uuid))
    student_class = profile.class_name if profile else ""

    # Kiểm tra quyền
    if current_user.role != "admin":
        authorized_classes = await _get_authorized_classes(current_user, db)
        if student_class not in authorized_classes:
            raise HTTPException(
                status_code=403,
                detail=f"Giảng viên không phụ trách lớp của sinh viên ({student_class}).",
            )

    # 1. Tính toán metric
    class_students = await _collect_class_student_metrics(student_class, db)
    target_data = next((s for s in class_students if s["user_id"] == student_id), None)
    metrics = StudentRiskMetrics() if not target_data else target_data["metrics"]

    assessment = assess_student_risk(metrics)

    risk_item = {
        "userId": student_id,
        "fullName": student.full_name,
        "studentCode": student.student_code,
        "className": student_class,
        "riskLevel": assessment.risk_level,
        "reasons": [
            {
                "code": r.code,
                "label": r.label,
                "detail": r.detail,
                "weight": r.weight,
            }
            for r in assessment.reasons
        ],
        "dataQuality": {
            "sufficient": assessment.data_quality.sufficient,
            "missing": assessment.data_quality.missing,
            "note": assessment.data_quality.note,
        },
        "dataSource": "real",
        "evaluatedAt": datetime.now(UTC).isoformat(),
    }

    evaluation: dict[str, Any] = {
        "userId": student_id,
        "fullName": student.full_name,
        "className": student_class,
        "verdict": "improved"
        if (metrics.quiz_avg_5 or 0) >= (metrics.quiz_avg_5_before or 0)
        else "declined",
        "score": metrics.quiz_avg_5,
        "comparisons": [],
        "dataQuality": {
            "sufficient": assessment.data_quality.sufficient,
            "missing": assessment.data_quality.missing,
            "note": assessment.data_quality.note,
        },
        "dataSource": "real",
        "evaluatedAt": datetime.now(UTC).isoformat(),
    }

    # 2. GHI NHẬT KÝ KIỂM TOÁN (AuditLog) - target_id varchar(32)
    clean_target_id = str(student_id).replace("-", "")[:32]
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="VIEW_STUDENT_RISK_DETAIL",
            target_type="student",
            target_id=clean_target_id,
            description=f"Giảng viên {current_user.full_name} xem chi tiết rủi ro sinh viên {student.full_name} ({student_class})",
            level="info",
            ip=request.client.host if request.client else None,
            user_agent=request.headers.get("user-agent"),
            details={
                "student_code": student.student_code,
                "class_name": student_class,
                "risk_level": assessment.risk_level,
            },
        )
    )
    await db.commit()

    return {
        "student": {
            "id": student_id,
            "fullName": student.full_name,
            "email": student.email,
            "role": "student",
            "code": student.student_code,
            "studentProfile": {
                "className": student_class,
                "studentCode": student.student_code,
            },
        },
        "riskItem": risk_item,
        "evaluation": evaluation,
    }


# ==============================================================================
# 7. GET /analytics/evaluation
# ==============================================================================
@router.get("/evaluation")
async def get_evaluation_report(
    current_user: CurrentUser,
    db: DB,
    course_id: str | None = Query(None),
    courseId: str | None = Query(None),
    class_name: str | None = Query(None),
    className: str | None = Query(None),
) -> list[dict[str, Any]]:
    """Đánh giá tác động học tập của sinh viên trong lớp."""
    _ = (course_id, courseId)
    target_class = class_name or className
    if target_class:
        await _verify_class_access(current_user, target_class, db)
    else:
        authorized_classes = await _get_authorized_classes(current_user, db)
        if not authorized_classes:
            return []
        target_class = authorized_classes[0]

    students = await _collect_class_student_metrics(target_class, db)
    results: list[dict[str, Any]] = []

    for s in students:
        m = s["metrics"]
        assessment = assess_student_risk(m)

        q_curr = m.quiz_avg_5
        q_prev = m.quiz_avg_5_before
        delta = round(q_curr - q_prev, 1) if q_curr is not None and q_prev is not None else None

        if delta is not None:
            verdict = "improved" if delta > 5 else ("declined" if delta < -5 else "steady")
        else:
            verdict = "insufficient"

        results.append(
            {
                "userId": s["user_id"],
                "fullName": s["full_name"],
                "className": target_class,
                "verdict": verdict,
                "score": q_curr,
                "comparisons": [
                    {
                        "metric": "quiz-avg",
                        "previous": q_prev,
                        "current": q_curr,
                        "deltaPercent": delta,
                        "note": f"Điểm trung bình 5 bài gần nhất {'tăng' if delta and delta > 0 else 'giảm'} {abs(delta or 0)}%",
                    }
                ],
                "dataQuality": {
                    "sufficient": assessment.data_quality.sufficient,
                    "missing": assessment.data_quality.missing,
                    "note": assessment.data_quality.note,
                },
                "dataSource": "real",
                "evaluatedAt": datetime.now(UTC).isoformat(),
            }
        )

    return results


# ==============================================================================
# 8. GET /teachers/colleagues (Sửa lỗi 403 khi trang /teacher/inbox tải danh sách GV)
# ==============================================================================
@teachers_colleagues_router.get("/colleagues")
async def get_teacher_colleagues(
    current_user: CurrentUser,
    db: DB,
) -> list[dict[str, Any]]:
    """Lấy danh sách đồng nghiệp giảng viên để gán xử lý phiếu hỏi đáp.

    Chỉ cho phép giảng viên hoặc quản trị viên; trả về thông tin tối thiểu an toàn.
    """
    if current_user.role not in ("teacher", "admin"):
        raise HTTPException(
            status_code=403,
            detail="Chỉ giảng viên hoặc quản trị viên có quyền xem danh sách đồng nghiệp.",
        )

    # Lấy danh sách giảng viên đang hoạt động
    teachers = (
        await db.execute(
            select(User, TeacherProfile)
            .join(TeacherProfile, User.id == TeacherProfile.user_id, isouter=True)
            .where(User.role == "teacher", User.status == "active")
            .order_by(User.full_name)
        )
    ).all()

    return [
        {
            "id": str(u.id),
            "fullName": u.full_name or "Giảng viên",
            "teacherCode": u.student_code or "",
            "department": tp.department_name if tp else "Khoa Công nghệ thông tin",
            "academicDegree": None,
        }
        for u, tp in teachers
    ]
