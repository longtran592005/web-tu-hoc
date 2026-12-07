"""Serde user → dạng chờ frontend (camelCase, các profile lồng theo vai trò)."""

import datetime
from typing import Any

from app.models import AuditLog, User


def iso(dt: datetime.datetime | None) -> str | None:
    """Chuẩn hóa ISODateTime (timezone UTC)."""
    return dt.isoformat() if dt else None


def user_payload(user: User) -> dict[str, Any]:
    """Serialize User + profile tuỳ vai trò về kiểu AuthUser của frontend."""
    extra: dict[str, Any] = {}
    student = user.student_profile
    if student is not None:
        extra["studentProfile"] = {
            "userId": str(user.id),
            "studentCode": user.student_code,
            "className": student.class_name,
            "cohort": student.cohort,
            "majorId": "maj_cntt",
            "majorName": student.major or "Công nghệ thông tin",
            # B1c.2: gpa/credits là dữ liệu học tập B2+ — trả 0, không giả số.
            "gpa": 0.0,
            "creditsEarned": 0,
            "enrolledCourseIds": student.courses or [],
            "learningGoal": user.learning_goal,
            "weeklyStudyTargetMinutes": user.weekly_study_target_minutes or 600,
            "dailyStudyTargetMinutes": user.daily_study_target_minutes or 90,
            "preferredLearningStyle": user.preferred_learning_style or "mixed",
            "careerInterest": user.career_interest,
        }
    teacher = user.teacher_profile
    if teacher is not None:
        extra["teacherProfile"] = {
            "userId": str(user.id),
            "teacherCode": user.student_code,
            "departmentName": teacher.department_name,
            "academicTitle": "Giảng viên" if teacher.is_active else "Chỉ định",
            "courseIds": [],
            "assignedClassNames": teacher.assigned_class_names,
            "officeHours": "",
        }
    admin = user.admin_profile
    if admin is not None:
        extra["adminProfile"] = {
            "userId": str(user.id),
            "adminLevel": "super",
            "permissions": admin.permissions or ["all"],
        }
    return {
        "id": str(user.id),
        "code": user.student_code,
        "fullName": user.full_name,
        "email": user.email or "",
        "phone": user.phone or "",
        "avatarUrl": user.avatar_url or "",
        "bio": user.bio or "",
        "role": user.role,
        "status": user.status,
        "createdAt": iso(user.created_at),
        "lastActiveAt": iso(user.last_active_at),
        **extra,
    }


def session_payload(
    user: User,
    *,
    expires_at: datetime.datetime,
) -> dict[str, Any]:
    """Khuôn AuthSession — B1c.2: token CHỈ ở cookie httpOnly, không trong body."""
    return {
        "user": user_payload(user),
        "expiresAt": expires_at.isoformat(),
    }


def admin_user_payload(user: User) -> dict[str, Any]:
    """Khuôn AdminUser hiển thị trong bảng quản lý người dùng."""
    teacher_profile = user.teacher_profile
    student_profile = user.student_profile
    return {
        "id": str(user.id),
        "code": user.student_code,
        "fullName": user.full_name,
        "email": user.email or "",
        "role": user.role,
        "status": user.status,
        "className": student_profile.class_name if student_profile else None,
        "assignedClasses": teacher_profile.assigned_class_names if teacher_profile else [],
        "assignedCourses": [],
        "createdAt": iso(user.created_at),
    }


def audit_log_payload(log: "AuditLog") -> dict[str, Any]:
    """Khuôn AuditLogEntry của frontend (kèm actor info được join trước)."""
    return {
        "id": str(log.id),
        "actorId": str(log.actor_id or ""),
        "actorName": getattr(log, "actor_name", None) or "Hệ thống",
        "actorRole": getattr(log, "actor_role", None) or "system",
        "action": log.action,
        "targetType": log.target_type,
        "targetId": log.target_id,
        "targetLabel": log.target_id,
        "description": log.description or "",
        "ip": log.ip or "",
        "userAgent": log.user_agent or "",
        "level": log.level,
        "createdAt": iso(log.created_at),
        "metadata": log.details or {},
    }
