"""Endpoints học phần (B1c.2 — port từ B1b.2, khớp khuôn frontend).

Mọi dữ liệu truy vấn DB thật (học phần, ngành, học kỳ, ghi danh, phân công).
Dữ liệu học tập chi tiết (tiến độ, điểm, số tài liệu hoàn thành...) thuộc B2 —
chỉ trả về giá trị đã lưu trong DB (mặc định 0), KHÔNG sinh số liệu giả.
"""

import uuid
from typing import Any

from fastapi import APIRouter, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import CSRF, DB, CurrentUser
from app.core.errors import APIError
from app.models import Concept, Course, Enrollment, Major, Semester, TeacherAssignment

router = APIRouter(dependencies=[CSRF], tags=["courses"])

_COLOR_FALLBACK = "DED7FD"


def course_payload(
    course: Course,
    *,
    semester_name: str = "",
    major_name: str = "",
    teacher_ids: list[str] | None = None,
    student_count: int = 0,
) -> dict[str, Any]:
    """Khuôn Course của frontend (camelCase)."""
    return {
        "id": course.id,
        "code": course.code,
        "name": course.name,
        "shortName": course.short_name or "",
        "description": course.description or "",
        "credits": course.credits,
        "semesterId": course.semester_id,
        "semesterName": semester_name,
        "majorId": course.major_id,
        "majorName": major_name,
        "colorHex": course.color_hex or _COLOR_FALLBACK,
        "icon": course.icon or "book",
        "teacherIds": teacher_ids or [],
        # Chương gắn với học liệu là scope B2 — chưa có dữ liệu thật ở B1.
        "chapterCount": 0,
        "documentCount": course.document_count,
        "studentCount": student_count,
        # Mức độ khó người học tự đánh giá (1-5) — dữ liệu học tập B2+.
        "selfRatedDifficulty": 0,
        "tags": course.tags or [],
        "conceptsCount": len(course.concepts),
    }


def enrolled_payload(enrollment: Enrollment, course: Course) -> dict[str, Any]:
    """Khuôn EnrolledCourse của frontend."""
    return {
        "id": str(enrollment.id),
        "courseId": course.id,
        "code": course.code,
        "name": course.name,
        "shortName": course.short_name or "",
        "description": course.description or "",
        "credits": course.credits,
        "semesterId": course.semester_id,
        "semesterName": "",
        "majorId": course.major_id,
        "majorName": "",
        "colorHex": course.color_hex or _COLOR_FALLBACK,
        "icon": course.icon or "book",
        "teacherIds": [],
        "chapterCount": 0,
        "documentCount": course.document_count,
        "studentCount": 0,
        "selfRatedDifficulty": 0,
        "tags": course.tags or [],
        "progressPercent": enrollment.progress_percent,
        "studyMinutes": enrollment.study_minutes,
        "completedDocuments": enrollment.completed_documents,
        "totalDocuments": enrollment.total_documents,
        "currentScore": enrollment.current_score,
        # Xu hướng tiến độ — dữ liệu học tập B2+ (không suy đoán).
        "trend": None,
        "enrolledAt": enrollment.enrolled_at.isoformat(),
        "status": enrollment.status,
    }


def progress_payload(course: Course, enrollment: Enrollment | None = None) -> dict[str, Any]:
    """Khuôn CourseProgressSummary của frontend."""
    return {
        "courseId": course.id,
        "courseName": course.name,
        "shortName": course.short_name or "",
        "colorHex": course.color_hex or _COLOR_FALLBACK,
        "progressPercent": enrollment.progress_percent if enrollment else 0.0,
        "studyMinutes": enrollment.study_minutes if enrollment else 0,
        "documentsCompleted": enrollment.completed_documents if enrollment else 0,
        "documentsTotal": enrollment.total_documents if enrollment else course.document_count,
        "quizzesTaken": 0,
        "averageQuizScore": 0,
        "flashcardsMastered": 0,
        "codeSolved": 0,
        "currentScore": enrollment.current_score if enrollment else 0,
        "trend": None,
    }


def semester_payload(semester: Semester) -> dict[str, Any]:
    """Khuôn Semester của frontend; ngày chưa có dữ liệu thì để rỗng."""
    return {
        "id": str(semester.id),
        "code": semester.code,
        "name": semester.name,
        "startDate": semester.start_date.isoformat() if semester.start_date else "",
        "endDate": semester.end_date.isoformat() if semester.end_date else "",
        "isCurrent": semester.is_current,
    }


async def get_course_or_404(
    db: AsyncSession, course_id: str, *, with_concepts: bool = False
) -> Course:
    """Nạp học phần chưa bị xóa mềm; raise 404 nếu không thấy."""
    stmt = select(Course).where(Course.id == course_id, Course.deleted_at.is_(None))
    if with_concepts:
        stmt = stmt.options(selectinload(Course.concepts))
    course = (await db.execute(stmt)).scalar_one_or_none()
    if course is None:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy môn học.")
    return course


async def _student_counts(db: AsyncSession) -> dict[str, int]:
    """Số sinh viên active ghi danh theo học phần."""
    rows = (
        await db.execute(
            select(Enrollment.course_id, func.count(Enrollment.id))
            .where(Enrollment.status == "active")
            .group_by(Enrollment.course_id)
        )
    ).all()
    return dict(rows)


async def _teacher_ids_by_course(db: AsyncSession) -> dict[str, list[str]]:
    """Teacher - course mapping (theo trạng thái phân công)."""
    rows = (
        (await db.execute(select(TeacherAssignment).order_by(TeacherAssignment.assigned_at.asc())))
        .scalars()
        .all()
    )
    mapping: dict[str, list[str]] = {}
    for row in rows:
        bucket = mapping.setdefault(row.course_id, [])
        teacher = str(row.teacher_id)
        if teacher not in bucket:
            bucket.append(teacher)
    return mapping


@router.get("/courses")
async def list_courses(
    user: CurrentUser,
    db: DB,
    semester_id: str | None = Query(default=None, alias="semesterId"),
    major_id: str | None = Query(default=None, alias="majorId"),
    search: str | None = None,
) -> list[dict[str, Any]]:
    """Danh sách học phần; lọc theo kỳ / ngành / từ khóa."""
    _ = user
    query = (
        select(Course)
        .where(Course.deleted_at.is_(None))
        .options(selectinload(Course.concepts))
        .order_by(Course.code.asc())
    )
    if semester_id:
        try:
            sem_uuid = uuid.UUID(semester_id)  # Semester.id là UUID — chuỗi lạ → 404
        except ValueError as exc:
            raise APIError(404, "NOT_FOUND", "Không tìm thấy học kỳ.") from exc
        current = (
            await db.execute(select(Semester).where(Semester.id == sem_uuid))
        ).scalar_one_or_none()
        if current is None:
            raise APIError(404, "NOT_FOUND", "Không tìm thấy học kỳ.")
    if major_id:
        major = (await db.execute(select(Major).where(Major.id == major_id))).scalar_one_or_none()
        if major is None:
            raise APIError(404, "NOT_FOUND", "Không tìm thấy ngành.")
    if semester_id:
        query = query.where(Course.semester_id == semester_id)
    if major_id:
        query = query.where(Course.major_id == major_id)
    if search and search.strip():
        from app.core.search_utils import sql_ilike_unaccent
        kw = search.strip()
        query = query.where(or_(sql_ilike_unaccent(Course.name, kw), sql_ilike_unaccent(Course.code, kw)))

    rows = (await db.execute(query)).scalars().all()
    counts = await _student_counts(db)
    teacher_ids = await _teacher_ids_by_course(db)
    major_names: dict[str, str] = {
        major.id: major.name for major in (await db.execute(select(Major))).scalars()
    }
    semester_names: dict[str, str] = {
        str(semester.id): semester.name
        for semester in (await db.execute(select(Semester))).scalars()
    }

    result: list[dict[str, Any]] = []
    for course in rows:
        sid = course.semester_id or ""
        mid = course.major_id or ""
        result.append(
            course_payload(
                course,
                semester_name=semester_names.get(sid, "") if sid else "",
                major_name=major_names.get(mid, "") if mid else "",
                teacher_ids=teacher_ids.get(course.id, []),
                student_count=counts.get(course.id, 0),
            )
        )
    return result


@router.get("/courses/enrolled/me")
async def get_enrolled_courses(user: CurrentUser, db: DB) -> list[dict[str, Any]]:
    """Học phần đã ghi danh của chính tài khoản."""
    rows = (
        await db.execute(
            select(Enrollment, Course)
            .join(Course, Enrollment.course_id == Course.id)
            .where(
                Enrollment.user_id == user.id,
                Enrollment.status == "active",
                Course.deleted_at.is_(None),
            )
            .order_by(Enrollment.enrolled_at.desc())
        )
    ).all()
    return [enrolled_payload(enrollment, course) for enrollment, course in rows]


@router.get("/courses/progress/me")
async def get_my_course_progress(user: CurrentUser, db: DB) -> list[dict[str, Any]]:
    """Tổng hợp tiến độ theo học phần của tài khoản."""
    rows = (
        await db.execute(
            select(Enrollment, Course)
            .join(Course, Enrollment.course_id == Course.id)
            .where(
                Enrollment.user_id == user.id,
                Enrollment.status == "active",
                Course.deleted_at.is_(None),
            )
        )
    ).all()
    return [progress_payload(course, enrollment) for enrollment, course in rows]


@router.get("/courses/{course_id}/progress")
async def get_course_progress(course_id: str, user: CurrentUser, db: DB) -> list[dict[str, Any]]:
    """Tiến độ của một học phần cho tài khoản hiện tại."""
    course = await get_course_or_404(db, course_id)
    enrollment = (
        await db.execute(
            select(Enrollment).where(
                Enrollment.user_id == user.id, Enrollment.course_id == course_id
            )
        )
    ).scalar_one_or_none()
    return [progress_payload(course, enrollment)]


@router.get("/courses/{course_id}/chapters")
async def get_course_chapters(course_id: str, user: CurrentUser, db: DB) -> list[dict[str, Any]]:
    """Chương học — B1: mỗi khái niệm là một mục học; chương đầy đủ cấu trúc
    tài liệu (documents) là scope B2. Khuôn Chapter trả đủ trường."""
    _ = user
    concepts = (
        (
            await db.execute(
                select(Concept)
                .where(Concept.course_id == course_id)
                .order_by(Concept.order_index.asc())
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": concept.id,
            "courseId": concept.course_id,
            "index": concept.order_index,
            "title": concept.name,
            "description": concept.description or "",
            "documentCount": 0,
            "expectedMinutes": 0,
        }
        for concept in concepts
    ]


@router.get("/courses/{course_id}")
async def get_course_by_id(course_id: str, user: CurrentUser, db: DB) -> dict[str, Any]:
    """Chi tiết một học phần."""
    _ = user
    course = await get_course_or_404(db, course_id, with_concepts=True)
    semester_name, major_name = "", ""
    if course.semester_id:
        semester = (
            await db.execute(select(Semester).where(Semester.id == course.semester_id))
        ).scalar_one_or_none()
        semester_name = semester.name if semester else ""
    if course.major_id:
        major = (
            await db.execute(select(Major).where(Major.id == course.major_id))
        ).scalar_one_or_none()
        major_name = major.name if major else ""
    teacher_ids = list((await _teacher_ids_by_course(db)).get(course.id, []))
    student_count = (await _student_counts(db)).get(course.id, 0)
    return course_payload(
        course,
        semester_name=semester_name,
        major_name=major_name,
        teacher_ids=teacher_ids,
        student_count=student_count,
    )


@router.get("/majors")
async def list_majors(db: DB) -> list[dict[str, Any]]:
    """Danh sách ngành học (kèm id các học phần thật). Không yêu cầu phiên đăng nhập."""
    rows = (await db.execute(select(Major).order_by(Major.code.asc()))).scalars().all()
    pairs = (
        await db.execute(
            select(Course.major_id, Course.id)
            .where(Course.major_id.is_not(None), Course.deleted_at.is_(None))
            .order_by(Course.code.asc())
        )
    ).all()
    by_major: dict[str, list[str]] = {}
    for major_id, course_id in pairs:
        by_major.setdefault(major_id or "", []).append(course_id)
    return [
        {
            "id": major.id,
            "code": major.code,
            "name": major.name,
            "faculty": major.faculty,
            "facultyId": major.faculty_id,
            "description": major.description or "",
            "totalCredits": major.total_credits,
            "courseIds": by_major.get(major.id, []),
        }
        for major in rows
    ]


@router.get("/semesters")
async def list_semesters(user: CurrentUser, db: DB) -> list[dict[str, Any]]:
    """Danh sách học kỳ."""
    _ = user
    rows = (await db.execute(select(Semester).order_by(Semester.code.desc()))).scalars().all()
    return [semester_payload(semester) for semester in rows]


@router.get("/semesters/current")
async def get_current_semester(user: CurrentUser, db: DB) -> dict[str, Any]:
    """Học kỳ hiện tại; nếu không đánh dấu current thì lấy kỳ theo mã lớn nhất."""
    _ = user
    semester = (
        await db.execute(select(Semester).where(Semester.is_current.is_(True)))
    ).scalar_one_or_none()
    if semester is None:
        semester = (
            (await db.execute(select(Semester).order_by(Semester.code.desc()))).scalars().first()
        )
    if semester is None:
        raise APIError(404, "NOT_FOUND", "Chưa cấu hình học kỳ hiện tại.")
    return semester_payload(semester)
