"""Mô hình dữ liệu (users/profiles/session/audit/settings/eval/embeddings)."""

import datetime
import uuid
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base

JSON_TYPE = JSONB().with_variant(JSON(), "sqlite")


def default_uuid() -> uuid.UUID:
    """Hàm default cho cột id."""
    return uuid.uuid4()


class User(Base):
    """Bảng người dùng (mọi vai trò)."""

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    student_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    full_name: Mapped[str] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(32))
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    password: Mapped[str | None] = mapped_column(String(255), nullable=True)
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)
    learning_goal: Mapped[str | None] = mapped_column(String(500), nullable=True)
    career_interest: Mapped[str | None] = mapped_column(String(500), nullable=True)
    daily_study_target_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    weekly_study_target_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    preferred_learning_style: Mapped[str | None] = mapped_column(String(20), nullable=True)
    deleted_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    student_profile: Mapped["StudentProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete"
    )
    teacher_profile: Mapped["TeacherProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete"
    )
    admin_profile: Mapped["AdminProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete"
    )
    sessions: Mapped[list["Session"]] = relationship(back_populates="user", cascade="all, delete")
    audit_logs: Mapped[list["AuditLog"]] = relationship(
        back_populates="actor", foreign_keys="AuditLog.actor_id", cascade="all, delete"
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_active_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class StudentProfile(Base):
    """Hồ sơ học tập của sinh viên."""

    __tablename__ = "student_profiles"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    class_name: Mapped[str] = mapped_column(String(20), nullable=False)
    cohort: Mapped[str] = mapped_column(String(10), nullable=False)
    department: Mapped[str] = mapped_column(String(100), nullable=False, default="CNTT")
    major: Mapped[str | None] = mapped_column(String(100), nullable=True)
    year_enrolled: Mapped[int | None] = mapped_column(Integer, nullable=True)
    courses: Mapped[list[str] | None] = mapped_column(JSON_TYPE, nullable=True)
    user: Mapped[User] = relationship(back_populates="student_profile")


class TeacherProfile(Base):
    """Hồ sơ giảng viên (phòng ban, trạng thái, lớp được phân công)."""

    __tablename__ = "teacher_profiles"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    department_name: Mapped[str] = mapped_column(String(150))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    assigned_class_names: Mapped[list[str]] = mapped_column(JSON_TYPE, nullable=False, default=list)
    user: Mapped[User] = relationship(back_populates="teacher_profile")


class AdminProfile(Base):
    """Hồ sơ admin (quyền riêng biệt)."""

    __tablename__ = "admin_profiles"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    permissions: Mapped[list[str] | None] = mapped_column(JSON_TYPE, nullable=True)
    user: Mapped[User] = relationship(back_populates="admin_profile")


class Session(Base):
    """Phiên đăng nhập (mỗi dòng một lượt login; chứa hash token + refresh)."""

    __tablename__ = "sessions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    token_hash: Mapped[str | None] = mapped_column(String(64), unique=True, index=True)
    refresh_token_hash: Mapped[str | None] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True)
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    user: Mapped[User] = relationship(back_populates="sessions")


class StudySession(Base):
    """Phiên học và số giây đã được máy chủ xác nhận."""

    __tablename__ = "study_sessions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    resource_id: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    course_id: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    resource_type: Mapped[str] = mapped_column(String(30), nullable=False, default="video")
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    active_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    covered_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    started_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_heartbeat_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ended_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    suspicious: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    device_key: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )


class StudyHeartbeat(Base):
    """Heartbeat bất biến để audit và chống gửi lại."""

    __tablename__ = "study_heartbeats"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("study_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    client_event_id: Mapped[str] = mapped_column(String(100), nullable=False)
    received_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    client_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    counted_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    suspicious_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSON_TYPE, nullable=True)
    __table_args__ = (
        UniqueConstraint("session_id", "client_event_id", name="uq_study_heartbeat_event"),
    )


class StudyBookmark(Base):
    """Dấu trang video riêng tư theo người dùng."""

    __tablename__ = "study_bookmarks"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    resource_id: Mapped[str] = mapped_column(String(100), nullable=False)
    position_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class AuditLog(Base):
    """Nhật ký audit cho các tác vụ nhạy cảm."""

    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(50))
    target_type: Mapped[str] = mapped_column(String(50), default="user")
    target_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    level: Mapped[str] = mapped_column(String(20), default="info", nullable=False)
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True)
    details: Mapped[dict[str, Any] | None] = mapped_column(JSON_TYPE, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    actor: Mapped[User | None] = relationship(back_populates="audit_logs", foreign_keys=[actor_id])


class LoginAttempt(Base):
    """Ghi lại mỗi lượt đăng nhập (thành công hay thất bại)."""

    __tablename__ = "login_attempts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    success: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    ua: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class AppSetting(Base):
    """Cấu hình app (AI config, feature flag...)."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[dict[str, Any] | None] = mapped_column(JSON_TYPE, nullable=True)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class RagEvaluation(Base):
    """DEPRECATED (B1c.2): lượt chạy RAG mô phỏng — endpoint chuyển 501 chờ B4.

    Thay bằng logic đánh giá RAG thật (lar database RAG, câu hỏi thật); bảng
    cũ giữ lại để dữ liệu lịch sử không mất khi nâng cấp.
    """

    __tablename__ = "rag_evaluations"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    label: Mapped[str] = mapped_column(String(120))
    timestamp: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    accuracy: Mapped[float] = mapped_column(Float, nullable=False)
    citation_precision: Mapped[float] = mapped_column(Float, nullable=False)
    correct_refusal_rate: Mapped[float] = mapped_column(Float, nullable=False)
    false_refusal_rate: Mapped[float] = mapped_column(Float, nullable=False)
    cache_hit_rate: Mapped[float] = mapped_column(Float, nullable=False)
    avg_latency_ms: Mapped[float] = mapped_column(Float, nullable=False)
    baseline_accuracy: Mapped[float] = mapped_column(Float, nullable=False)
    baseline_avg_latency_ms: Mapped[float] = mapped_column(Float, nullable=False)
    simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    config_snapshot: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    results_summary: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    details: Mapped[list[Any] | None] = mapped_column(JSONB, nullable=True)
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )


class RagGoldQuestion(Base):
    """Bộ 64 câu hỏi vàng chuẩn đánh giá thực nghiệm RAG (AI-1)."""

    __tablename__ = "rag_gold_questions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    corpus_type: Mapped[str] = mapped_column(String(32), nullable=False)
    refusal_type: Mapped[str] = mapped_column(String(32), nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    expected_behavior: Mapped[str] = mapped_column(String(32), nullable=False)
    course_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    expected_source: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    expected_keywords: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    expected_answer_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class SusSurvey(Base):
    """Khảo sát mức độ sử dụng hệ thống SUS Brooke 1986 ẩn danh (AI-1)."""

    __tablename__ = "sus_surveys"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="student")
    q1: Mapped[int] = mapped_column(Integer, nullable=False)
    q2: Mapped[int] = mapped_column(Integer, nullable=False)
    q3: Mapped[int] = mapped_column(Integer, nullable=False)
    q4: Mapped[int] = mapped_column(Integer, nullable=False)
    q5: Mapped[int] = mapped_column(Integer, nullable=False)
    q6: Mapped[int] = mapped_column(Integer, nullable=False)
    q7: Mapped[int] = mapped_column(Integer, nullable=False)
    q8: Mapped[int] = mapped_column(Integer, nullable=False)
    q9: Mapped[int] = mapped_column(Integer, nullable=False)
    q10: Mapped[int] = mapped_column(Integer, nullable=False)
    q_open1: Mapped[str | None] = mapped_column(Text, nullable=True)
    q_open2: Mapped[str | None] = mapped_column(Text, nullable=True)
    q_open3: Mapped[str | None] = mapped_column(Text, nullable=True)
    score: Mapped[float] = mapped_column(Float, nullable=False)
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Embedding(Base):
    """Bảng vector (pgvector) cho RAG.

    Dùng type `pgvector.sqlalchemy.Vector` để migration tạo cột `vector(768)`.
    """

    __tablename__ = "embeddings"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[Any] = mapped_column(Vector(768), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ========================= HỌC PHẦN (module B1) =========================
# Port từ repo B1b.2 (tuhoc-opencode-api) — id UUID, index trùng các query thật.


class Faculty(Base):
    """Khoa đào tạo thuộc Trường Đại học Thái Bình."""

    __tablename__ = "faculties"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(255), nullable=True)
    short_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    majors: Mapped[list["Major"]] = relationship("Major", back_populates="faculty_rel")


class Major(Base):
    """Ngành học (CNTT, QLKT...); id chuỗi tự đặt khớp dữ liệu mock bên frontend."""

    __tablename__ = "majors"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    faculty: Mapped[str] = mapped_column(String(255), default="Khoa Công nghệ và Kỹ thuật")
    faculty_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("faculties.id", ondelete="SET NULL"), nullable=True
    )
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    total_credits: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    faculty_rel: Mapped["Faculty | None"] = relationship("Faculty", back_populates="majors")


class Semester(Base):
    """Học kỳ (is_current đúng 1 dòng)."""

    __tablename__ = "semesters"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    start_date: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    end_date: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class Course(Base):
    """Học phần; id chuỗi (crs_…) khớp khuôn dữ liệu mock bên frontend."""

    __tablename__ = "courses"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    short_name: Mapped[str | None] = mapped_column(String(50), nullable=True)
    color_hex: Mapped[str | None] = mapped_column(String(9), nullable=True)
    credits: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    cover_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    semester_id: Mapped[str | None] = mapped_column(
        ForeignKey("semesters.id", ondelete="RESTRICT"), nullable=True
    )
    major_id: Mapped[str | None] = mapped_column(
        ForeignKey("majors.id", ondelete="RESTRICT"), nullable=True
    )
    icon: Mapped[str | None] = mapped_column(String(32), nullable=True)
    tags: Mapped[list[str] | None] = mapped_column(JSON_TYPE, nullable=True)
    document_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_sample: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, server_default=text("false")
    )
    deleted_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    concepts: Mapped[list["Concept"]] = relationship(back_populates="course", cascade="all, delete")
    enrollments: Mapped[list["Enrollment"]] = relationship(
        back_populates="course", cascade="all, delete"
    )
    teacher_assignments: Mapped[list["TeacherAssignment"]] = relationship(
        back_populates="course", cascade="all, delete"
    )


class Concept(Base):
    """Khái niệm / mục nội dung của học phần (code = slug, name_en giữ tên EN)."""

    __tablename__ = "concepts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    course_id: Mapped[str] = mapped_column(
        ForeignKey("courses.id", ondelete="CASCADE"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(50), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(255), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    course: Mapped[Course] = relationship(back_populates="concepts")

    __table_args__ = (
        UniqueConstraint("course_id", "code", name="uq_concept_course_code"),
        Index("ix_concepts_course_order", "course_id", "order_index"),
    )


class Enrollment(Base):
    """Ghi danh học phần (một student nhiều học phần)."""

    __tablename__ = "enrollments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    course_id: Mapped[str] = mapped_column(
        ForeignKey("courses.id", ondelete="CASCADE"), nullable=False
    )
    class_code: Mapped[str | None] = mapped_column(String(50), nullable=True)
    progress_percent: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    study_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completed_documents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_documents: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    enrolled_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    course: Mapped[Course] = relationship(back_populates="enrollments")

    __table_args__ = (UniqueConstraint("user_id", "course_id", name="uq_enrollment_user_course"),)


class TeacherAssignment(Base):
    """Phân công giảng dạy (teacher + course + lớp)."""

    __tablename__ = "teacher_assignments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    teacher_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    course_id: Mapped[str] = mapped_column(
        ForeignKey("courses.id", ondelete="CASCADE"), nullable=False
    )
    class_code: Mapped[str] = mapped_column(String(50), nullable=False)
    assigned_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, server_default=text("false")
    )

    __table_args__ = (
        UniqueConstraint("teacher_id", "course_id", "class_code", name="uq_teacher_assignment"),
    )
    course: Mapped[Course] = relationship(back_populates="teacher_assignments")


# ========================= ĐẶT LẠI MẬT KHẨU (B1c.2) =========================


class PasswordResetToken(Base):
    """Token đặt lại mật khẩu dùng 1 lần, TTL ngắn, KHÔNG trả về client."""

    __tablename__ = "password_reset_tokens"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    expires_at: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ========================= THÔNG BÁO (module B1) =========================


class Notification(Base):
    """Thông báo (ID chuỗi noti_… khớp khuôn AppNotification bên frontend)."""

    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: f"noti_{uuid.uuid4().hex[:12]}"
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    type: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    href: Mapped[str | None] = mapped_column(String(500), nullable=True)
    priority: Mapped[str] = mapped_column(String(20), default="normal", nullable=False)
    read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    read_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    deep_link: Mapped[dict[str, Any] | None] = mapped_column(JSON_TYPE, nullable=True)
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

    __table_args__ = (Index("ix_notifications_user_unread", "user_id", "read", "created_at"),)


class NotificationPreference(Base):
    """Kênh + quy tắc nhận thông báo của từng người dùng."""

    __tablename__ = "notification_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    channels: Mapped[dict[str, Any]] = mapped_column(
        JSON_TYPE,
        nullable=False,
        server_default='{"inApp": true, "email": true, "browserPush": false}',
    )
    rules: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON_TYPE, nullable=True)
    quiet_hours: Mapped[dict[str, Any] | None] = mapped_column(JSON_TYPE, nullable=True)
    daily_digest: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    reminder_minutes_before: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


# ========================= HỌC LIỆU & TỆP (module B2a) =========================


class Document(Base):
    """Tài liệu / học liệu (PDF, slide, docx, video, link)."""

    __tablename__ = "documents"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Loại học liệu: pdf, video, slide, docx, link
    resource_type: Mapped[str] = mapped_column(String(32), nullable=False)
    # Phạm vi: school, personal, community
    scope: Mapped[str] = mapped_column(String(20), default="school", nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="published", nullable=False
    )  # published, draft, pending_approval, rejected, archived
    course_id: Mapped[str | None] = mapped_column(
        ForeignKey("courses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    semester_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("semesters.id", ondelete="SET NULL"), nullable=True
    )
    chapter_id: Mapped[uuid.UUID | None] = mapped_column(nullable=True)
    uploaded_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    storage_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    storage_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    sha256_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    mime_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    external_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    youtube_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_pages: Mapped[int | None] = mapped_column(Integer, nullable=True)
    view_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    download_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    processing_status: Mapped[str] = mapped_column(
        String(20), default="queued", nullable=False
    )  # queued, extracting, embedding, ready, failed
    processing_progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    processing_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    difficulty: Mapped[str | None] = mapped_column(String(20), nullable=True)
    tags: Mapped[list[str] | None] = mapped_column(JSON_TYPE, nullable=True)
    official_level: Mapped[str] = mapped_column(String(20), default="none", nullable=False)
    deleted_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    uploader: Mapped[User] = relationship(foreign_keys=[uploaded_by])
    course: Mapped["Course | None"] = relationship(foreign_keys=[course_id])
    versions: Mapped[list["DocumentVersion"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )
    concepts: Mapped[list["DocumentConcept"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )
    transcripts: Mapped[list["Transcript"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )
    chapters: Mapped[list["Chapter"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )
    chunks: Mapped[list["TextChunk"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )
    jobs: Mapped[list["ProcessingJob"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index(
            "ix_documents_title_trgm",
            "title",
            postgresql_using="gin",
            postgresql_ops={"title": "gin_trgm_ops"},
        ),
        Index("ix_documents_chapter_id", "chapter_id"),
    )


class DocumentVersion(Base):
    """Lịch sử phiên bản của tài liệu."""

    __tablename__ = "document_versions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    storage_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sha256_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    change_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    document: Mapped[Document] = relationship(back_populates="versions")


class DocumentConcept(Base):
    """Liên kết nhiều-nhiều giữa tài liệu và khái niệm (kiến thức)."""

    __tablename__ = "document_concepts"

    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True
    )
    concept_id: Mapped[str] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), primary_key=True
    )
    relevance: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)

    document: Mapped[Document] = relationship(back_populates="concepts")
    concept: Mapped["Concept"] = relationship()


class ProcessingJob(Base):
    """Hàng đợi và trạng thái tác vụ xử lý tài liệu."""

    __tablename__ = "processing_jobs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    job_type: Mapped[str] = mapped_column(String(50), default="document_processing", nullable=False)
    stage: Mapped[str] = mapped_column(
        String(20), default="queued", nullable=False
    )  # queued, extracting, embedding, ready, failed, cancelled
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_attempts: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    document: Mapped[Document] = relationship(back_populates="jobs")


class Transcript(Base):
    """Phụ đề / lời thoại video có mốc thời gian."""

    __tablename__ = "transcripts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    start_seconds: Mapped[float] = mapped_column(Float, nullable=False)
    end_seconds: Mapped[float] = mapped_column(Float, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    speaker: Mapped[str | None] = mapped_column(String(100), nullable=True)

    document: Mapped[Document] = relationship(back_populates="transcripts")


class Chapter(Base):
    """Chương mục video / tài liệu."""

    __tablename__ = "chapters"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    start_seconds: Mapped[float] = mapped_column(Float, nullable=False)
    end_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    document: Mapped[Document] = relationship(back_populates="chapters")


class TextChunk(Base):
    """Đoạn văn bản sau bóc tách tài liệu phục vụ tìm kiếm & trích dẫn RAG."""

    __tablename__ = "text_chunks"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    page_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    start_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    end_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    token_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    embedding: Mapped[Any | None] = mapped_column(Vector(768), nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    document: Mapped[Document] = relationship(back_populates="chunks")


class DocumentFavorite(Base):
    """Đánh dấu yêu thích tài liệu theo người dùng."""

    __tablename__ = "document_favorites"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class DocumentNote(Base):
    """Ghi chú học liệu theo thời điểm (video) hoặc trang (PDF) của người dùng."""

    __tablename__ = "document_notes"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    timestamp_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    page_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    selected_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    color: Mapped[str] = mapped_column(String(30), default="yellow", nullable=False)
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class LectureNote(Base):
    """Bài giảng đi kèm tài liệu do giảng viên biên soạn."""

    __tablename__ = "lecture_notes"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    author_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(255), default="Bài giảng", nullable=False)
    content_markdown: Mapped[str] = mapped_column(Text, default="", nullable=False)
    content_html: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="draft", nullable=False)
    published_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    versions: Mapped[list["LectureNoteVersion"]] = relationship(
        back_populates="lecture_note", cascade="all, delete-orphan"
    )


class LectureNoteVersion(Base):
    """Lịch sử các phiên bản bài giảng."""

    __tablename__ = "lecture_note_versions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    lecture_note_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("lecture_notes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    content_html: Mapped[str] = mapped_column(Text, nullable=False)
    change_summary: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    lecture_note: Mapped[LectureNote] = relationship(back_populates="versions")


# ==============================================================================
# B-FAST Slices B, C, D: Flashcards, Quiz, AI Chat, Forum, Gamification
# ==============================================================================


class FlashcardDeck(Base):
    """Bộ thẻ flashcard."""

    __tablename__ = "flashcard_decks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    course_id: Mapped[str | None] = mapped_column(
        ForeignKey("courses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    color_hex: Mapped[str] = mapped_column(
        String(16), nullable=False, default="#2563EB", server_default="#2563EB"
    )
    tags: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    is_public: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    source_document_id: Mapped[str | None] = mapped_column(
        ForeignKey("documents.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class Flashcard(Base):
    """Thẻ flashcard ôn tập SM-2."""

    __tablename__ = "flashcards"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    deck_id: Mapped[str] = mapped_column(
        ForeignKey("flashcard_decks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    front: Mapped[str] = mapped_column(Text, nullable=False)
    back: Mapped[str] = mapped_column(Text, nullable=False)
    hint: Mapped[str | None] = mapped_column(Text, nullable=True)
    ease_factor: Mapped[float] = mapped_column(
        Float, nullable=False, default=2.5, server_default="2.5"
    )
    repetitions: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    interval_days: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    last_reviewed_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    due_date: Mapped[str | None] = mapped_column(String(10), nullable=True, index=True)
    lapses: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    total_reviews: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    correct_reviews: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    suspended: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class FlashcardReview(Base):
    """Lịch sử chấm thẻ trong các phiên ôn."""

    __tablename__ = "flashcard_reviews"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    card_id: Mapped[str] = mapped_column(
        ForeignKey("flashcards.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    deck_id: Mapped[str] = mapped_column(
        ForeignKey("flashcard_decks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    ease_factor: Mapped[float] = mapped_column(Float, nullable=False)
    interval_days: Mapped[int] = mapped_column(Integer, nullable=False)
    reviewed_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class QuizQuestion(Base):
    """Ngân hàng câu hỏi trắc nghiệm."""

    __tablename__ = "quiz_questions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    quiz_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    course_id: Mapped[str | None] = mapped_column(
        ForeignKey("courses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    chapter_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    chapter_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    concept_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    topic: Mapped[str | None] = mapped_column(String(255), nullable=True)
    difficulty: Mapped[str] = mapped_column(
        String(16), nullable=False, default="medium", server_default="medium"
    )
    type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="single-choice", server_default="single-choice"
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    code_snippet: Mapped[str | None] = mapped_column(Text, nullable=True)
    code_language: Mapped[str | None] = mapped_column(String(32), nullable=True)
    options: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    correct_answer_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    explanation: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    points: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    suggested_seconds: Mapped[int] = mapped_column(
        Integer, nullable=False, default=60, server_default="60"
    )
    created_by: Mapped[str] = mapped_column(
        String(32), nullable=False, default="teacher", server_default="teacher"
    )
    approved: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, server_default=text("false")
    )


class QuizAttempt(Base):
    """Lượt làm bài trắc nghiệm (luyện tập hoặc thi)."""

    __tablename__ = "quiz_attempts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    course_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    bank_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    mode: Mapped[str] = mapped_column(
        String(16), nullable=False, default="practice", server_default="practice"
    )
    total_questions: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    correct_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0, server_default="0")
    max_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0, server_default="0")
    time_spent_seconds: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    time_limit_seconds: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    is_completed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    started_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    submitted_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    answers: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )


class QuizDraft(Base):
    """Bản nháp câu trả lời khi đang làm bài."""

    __tablename__ = "quiz_drafts"

    attempt_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    answers: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default="{}"
    )
    current_index: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    remaining_seconds: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, server_default=text("false")
    )


class QuizReviewItem(Base):
    """Danh sách câu hỏi cần ôn lại của sinh viên."""

    __tablename__ = "quiz_review_items"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    question_id: Mapped[str] = mapped_column(
        ForeignKey("quiz_questions.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class AiConversation(Base):
    """Hội thoại hỏi đáp AI."""

    __tablename__ = "ai_conversations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(
        String(255), nullable=False, default="Hội thoại mới", server_default="Hội thoại mới"
    )
    course_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class AiMessage(Base):
    """Tin nhắn hỏi đáp AI kèm trích dẫn nguồn."""

    __tablename__ = "ai_messages"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    conversation_id: Mapped[str] = mapped_column(
        ForeignKey("ai_conversations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    citations: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    is_faq: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class AiUsageLog(Base):
    """Nhật ký sử dụng AI phục vụ phân tích chi phí và hiệu năng (AI-1).

    TUYỆT ĐỐI KHÔNG LƯU NỘI DUNG HỘI THOẠI HAY CÂU HỎI CỦA NGƯỜI DÙNG.
    """

    __tablename__ = "ai_usage_logs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    course_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    route: Mapped[str] = mapped_column(String(64), nullable=False)
    origin: Mapped[str] = mapped_column(String(64), nullable=False)
    model: Mapped[str] = mapped_column(String(64), nullable=False)
    tokens_in: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    tokens_out: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    latency_ms: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    cache_hit: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    billed: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    cost_usd: Mapped[float] = mapped_column(
        Float, nullable=False, default=0.0, server_default=text("0.0")
    )
    conversation_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )


class AiCache(Base):
    """Bộ nhớ đệm ngữ nghĩa dùng chung giữa các sinh viên (AI-1)."""

    __tablename__ = "ai_cache"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    course_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    document_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    question_normalized: Mapped[str] = mapped_column(Text, nullable=False, index=True)
    question_raw: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    citations: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    tokens_saved: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1000, server_default=text("1000")
    )
    hit_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default=text("1")
    )
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_hit_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class ForumQuestion(Base):
    """Câu hỏi trên diễn đàn sinh viên."""

    __tablename__ = "forum_questions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    course_id: Mapped[str | None] = mapped_column(
        ForeignKey("courses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    content_html: Mapped[str] = mapped_column(Text, nullable=False)
    tags: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    view_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    accepted_answer_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class ForumAnswer(Base):
    """Câu trả lời trên diễn đàn."""

    __tablename__ = "forum_answers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    question_id: Mapped[str] = mapped_column(
        ForeignKey("forum_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    content_html: Mapped[str] = mapped_column(Text, nullable=False)
    is_accepted: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    is_ai_generated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    # GV đã xác minh nội dung chuyên môn (DATA-1)
    is_teacher_verified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    # Cờ dữ liệu mẫu (seed demo) — DATA-1
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class ForumVote(Base):
    """Bình chọn hữu ích cho câu hỏi/trả lời diễn đàn."""

    __tablename__ = "forum_votes"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    target_type: Mapped[str] = mapped_column(String(16), nullable=False)
    target_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    value: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, server_default=text("false")
    )

    __table_args__ = (
        UniqueConstraint("user_id", "target_type", "target_id", name="uq_forum_votes_user_target"),
    )


class UserGamification(Base):
    """Điểm kinh nghiệm (XP), cấp độ và chuỗi ngày học."""

    __tablename__ = "user_gamification"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    xp: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    level: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    streak_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    longest_streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    last_activity_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    daily_xp: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default="{}"
    )
    is_anonymous: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class XpLedgerEntry(Base):
    """Sổ cái điểm XP bất biến — nguồn chân lý duy nhất cho tổng XP và lịch sử điểm."""

    __tablename__ = "xp_ledger"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    event_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    event_key: Mapped[str] = mapped_column(String(255), nullable=False)
    ref_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

    __table_args__ = (
        UniqueConstraint("user_id", "event_key", name="uq_xp_ledger_user_event_key"),
    )


class UserBadgeRecord(Base):
    """Huy hiệu đã mở khóa của sinh viên (cấp đúng 1 lần)."""

    __tablename__ = "user_badges"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    badge_id: Mapped[str] = mapped_column(String(64), nullable=False)
    earned_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("user_id", "badge_id", name="uq_user_badges_user_badge"),
    )


class TeacherInboxTicket(Base):
    """Hộp thư câu hỏi sinh viên chuyển giảng viên (AI escalate — DATA-1).

    Trạng thái: open -> assigned -> answered -> closed.
    """

    __tablename__ = "teacher_inbox_tickets"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: f"tkt_{uuid.uuid4().hex[:12]}"
    )
    # Sinh viên gửi câu hỏi
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    course_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # Giảng viên được phân công trả lời
    assigned_teacher_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(20), default="open", nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    answer_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    answerer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    answered_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_sample: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )


class AiQuotaUsage(Base):
    """Lượt hỏi AI đã dùng theo ngày (quota 20 câu/ngày — DATA-1).

    Khóa ngày `YYYY-MM-DD` theo giờ Việt Nam (khớp `vn_date_key`).
    """

    __tablename__ = "ai_quota_usage"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    date: Mapped[str] = mapped_column(String(10), primary_key=True)
    used: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")


# =========================================================================
# MỐC 4: HỌC THÍCH ỨNG (ADAPT-1)
# =========================================================================


class ConceptEdge(Base):
    """Cạnh quan hệ giữa hai khái niệm (tiên quyết, liên quan, bao gồm)."""

    __tablename__ = "concept_edges"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    source_concept_id: Mapped[str] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False
    )
    target_concept_id: Mapped[str] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(32), default="prerequisite", nullable=False)
    label: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "source_concept_id",
            "target_concept_id",
            "kind",
            name="uq_concept_edge_source_target_kind",
        ),
        Index("ix_concept_edges_source", "source_concept_id"),
        Index("ix_concept_edges_target", "target_concept_id"),
    )


class ConceptMastery(Base):
    """Mức thành thạo và bằng chứng của từng khái niệm theo người học."""

    __tablename__ = "concept_mastery"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    concept_id: Mapped[str] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False
    )
    level: Mapped[str] = mapped_column(String(32), default="not-started", nullable=False)
    score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    quiz_accuracy: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    quiz_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    flashcard_retention: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    flashcard_reviews: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    coverage_ratio: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    placement_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_activity_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    weak_signals: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    computed_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "concept_id", name="uq_concept_mastery_user_concept"),
        Index("ix_concept_mastery_user", "user_id"),
    )


class PlacementTest(Base):
    """Bài kiểm tra đầu vào thích ứng theo môn."""

    __tablename__ = "placement_tests"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    course_id: Mapped[str] = mapped_column(
        ForeignKey("courses.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    estimated_minutes: Mapped[int] = mapped_column(Integer, default=20, nullable=False)
    total_questions: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class PlacementAttempt(Base):
    """Lượt làm bài kiểm tra đầu vào."""

    __tablename__ = "placement_attempts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    test_id: Mapped[str] = mapped_column(
        ForeignKey("placement_tests.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), default="in-progress", nullable=False)
    current_question_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    answers: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    remaining_seconds: Mapped[int] = mapped_column(Integer, default=1200, nullable=False)
    started_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    completed_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    __table_args__ = (Index("ix_placement_attempts_user_test", "user_id", "test_id"),)


class PlacementResult(Base):
    """Kết quả bài kiểm tra đầu vào."""

    __tablename__ = "placement_results"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    test_id: Mapped[str] = mapped_column(
        ForeignKey("placement_tests.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    attempt_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    percentage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    level: Mapped[str] = mapped_column(String(32), default="basic", nullable=False)
    topic_scores: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    weak_topics: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    strong_topics: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    weaknesses: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    estimated_total_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    recommended_weekly_minutes: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    completed_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    __table_args__ = (Index("ix_placement_results_user_test", "user_id", "test_id"),)


class RoadmapGoal(Base):
    """Định nghĩa mục tiêu lộ trình (qua môn, thực tập web, ...)."""

    __tablename__ = "roadmap_goals"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    label: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    course_ids: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    concept_ids: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    skills: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    suggested_weekly_minutes: Mapped[int] = mapped_column(Integer, default=420, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class RoadmapPath(Base):
    """Lộ trình học tập cá nhân hoá của sinh viên."""

    __tablename__ = "roadmap_paths"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    goal: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)
    weekly_minutes: Mapped[int] = mapped_column(Integer, default=300, nullable=False)
    start_date: Mapped[str] = mapped_column(String(32), nullable=False)
    target_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    total_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completed_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    progress_percent: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    skills: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    placement_test_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (Index("ix_roadmap_paths_user", "user_id"),)


class RoadmapItemRecord(Base):
    """Mục chi tiết trong lộ trình học."""

    __tablename__ = "roadmap_items"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    path_id: Mapped[str] = mapped_column(
        ForeignKey("roadmap_paths.id", ondelete="CASCADE"), nullable=False
    )
    milestone_week: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    milestone_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    concept_id: Mapped[str | None] = mapped_column(
        ForeignKey("concepts.id", ondelete="SET NULL"), nullable=True
    )
    type: Mapped[str] = mapped_column(String(32), default="document", nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    estimated_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="todo", nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    target_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    resource_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    course_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    course_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    addresses_weakness: Mapped[str | None] = mapped_column(String(255), nullable=True)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    required: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    completed_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    __table_args__ = (Index("ix_roadmap_items_path", "path_id"),)


class CareerTrackRecord(Base):
    """Hướng nghề nghiệp gợi ý."""

    __tablename__ = "career_tracks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    icon: Mapped[str | None] = mapped_column(String(64), nullable=True)
    color_hex: Mapped[str | None] = mapped_column(String(32), nullable=True)
    core_skills: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    salary_range: Mapped[str | None] = mapped_column(String(255), nullable=True)
    demand_level: Mapped[str] = mapped_column(String(32), default="high", nullable=False)
    typical_roles: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    required_concept_ids: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class CareerSurveyQuestionRecord(Base):
    """Câu hỏi khảo sát định hướng nghề nghiệp."""

    __tablename__ = "career_survey_questions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    type: Mapped[str] = mapped_column(String(32), default="single", nullable=False)
    options: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class CareerSurveyRecord(Base):
    """Bài khảo sát nghề nghiệp của người học (riêng tư)."""

    __tablename__ = "career_surveys"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False)
    answers: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    completed_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    __table_args__ = (Index("ix_career_surveys_user", "user_id"),)


class CareerMatchRecord(Base):
    """Kết quả khớp hướng nghề của người học."""

    __tablename__ = "career_matches"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    track_id: Mapped[str] = mapped_column(
        ForeignKey("career_tracks.id", ondelete="CASCADE"), nullable=False
    )
    fit_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    interest_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    mastery_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    reasons: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    missing_skills: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("user_id", "track_id", name="uq_career_match_user_track"),
        Index("ix_career_matches_user", "user_id"),
    )


class LearningEventRecord(Base):
    """Nhật ký sự kiện học tập idempotent theo id."""

    __tablename__ = "learning_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[str] = mapped_column(String(64), nullable=False)
    course_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    concept_ids: Mapped[list[Any]] = mapped_column(JSONB, default=list, nullable=False)
    minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    processed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    occurred_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    __table_args__ = (Index("ix_learning_events_user_occurred", "user_id", "occurred_at"),)


# ==============================================================================
# GIAI ĐOẠN A: CÔNG CỤ CÁ NHÂN & CỘNG ĐỒNG (MỐC 6)
# ==============================================================================


class PersonalNote(Base):
    """Ghi chú cá nhân (Mốc 6 / Phase A)."""

    __tablename__ = "personal_notes"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    target_type: Mapped[str] = mapped_column(String(50), nullable=False, default="general")
    target_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    target_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    course_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    course_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    position: Mapped[float | None] = mapped_column(Float, nullable=True)
    position_label: Mapped[str | None] = mapped_column(String(100), nullable=True)
    highlighted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    tags: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    color: Mapped[str] = mapped_column(String(30), nullable=False, default="yellow")
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    word_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class CalendarEventRecord(Base):
    """Sự kiện lịch học & deadline (Mốc 6 / Phase A)."""

    __tablename__ = "calendar_events"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    type: Mapped[str] = mapped_column(String(50), nullable=False, default="personal")
    start_at: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_at: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    all_day: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    course_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    course_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    color_hex: Mapped[str] = mapped_column(String(30), nullable=False, default="#3B82F6")
    location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    resource_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    resource_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    reminder_minutes: Mapped[list[int]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="normal")
    created_by: Mapped[str] = mapped_column(String(20), nullable=False, default="user")
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class StudyGroupRecord(Base):
    """Nhóm học tập (Mốc 6 / Phase A)."""

    __tablename__ = "study_groups"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    course_id: Mapped[str] = mapped_column(String(100), nullable=False)
    course_name: Mapped[str] = mapped_column(String(255), nullable=False)
    course_short_name: Mapped[str] = mapped_column(String(50), nullable=False, default="")
    level: Mapped[str] = mapped_column(String(50), nullable=False, default="all")
    tags: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    max_members: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    meeting_schedule: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    meeting_platform: Mapped[str] = mapped_column(String(50), nullable=False, default="google-meet")
    meeting_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    avatar_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_private: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    leader_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class StudyGroupMemberRecord(Base):
    """Thành viên nhóm học tập."""

    __tablename__ = "study_group_members"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    group_id: Mapped[str] = mapped_column(
        ForeignKey("study_groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="member")
    joined_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_read_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        UniqueConstraint("group_id", "user_id", name="uq_study_group_members_group_user"),
    )


class StudyGroupMessageRecord(Base):
    """Tin nhắn trong nhóm học tập."""

    __tablename__ = "study_group_messages"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    group_id: Mapped[str] = mapped_column(
        ForeignKey("study_groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class PomodoroSettingsRecord(Base):
    """Cài đặt Pomodoro của người dùng."""

    __tablename__ = "pomodoro_settings"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    focus_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    break_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    long_break_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    sessions_before_long_break: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    auto_start_break: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    auto_start_focus: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sound_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class PomodoroSessionRecord(Base):
    """Phiên học Pomodoro."""

    __tablename__ = "pomodoro_sessions"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    task_label: Mapped[str] = mapped_column(String(255), nullable=False)
    mode: Mapped[str] = mapped_column(String(50), nullable=False, default="focus")
    started_at: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    planned_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    actual_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    pause_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    course_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class SearchHistoryRecord(Base):
    """Lịch sử tìm kiếm người dùng."""

    __tablename__ = "search_history"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    query: Mapped[str] = mapped_column(String(255), nullable=False)
    result_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class ContributionRecord(Base):
    """Đóng góp học liệu cộng đồng (Mốc 6 / Phase A)."""

    __tablename__ = "contributions"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    course_id: Mapped[str] = mapped_column(String(100), nullable=False)
    course_name: Mapped[str] = mapped_column(String(255), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(50), nullable=False, default="document")
    tags: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    file_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    external_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="pending"
    )  # 'pending', 'approved', 'rejected', 'revision'
    contributor_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    rating_average: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    rating_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class ContributionRatingRecord(Base):
    """Đánh giá đóng góp học liệu."""

    __tablename__ = "contribution_ratings"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    contribution_id: Mapped[str] = mapped_column(
        ForeignKey("contributions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    stars: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("contribution_id", "user_id", name="uq_contribution_ratings_contrib_user"),
    )


class UserQuestClaim(Base):
    """Lịch sử nhận thưởng nhiệm vụ (chống nhận đúp)."""

    __tablename__ = "user_quest_claims"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    quest_id: Mapped[str] = mapped_column(String(100), nullable=False)
    claimed_date: Mapped[str] = mapped_column(String(10), nullable=False)  # 'YYYY-MM-DD'
    xp_earned: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    quota_earned: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "user_id", "quest_id", "claimed_date", name="uq_user_quest_claims_user_quest_date"
        ),
    )


# ==============================================================================
# PHASE B: CODE PRACTICE, SANDBOX JUDGE & ESSAY ASSIGNMENTS
# ==============================================================================


class CodeProblemRecord(Base):
    """Bài tập luyện code (hỗ trợ Python, JS, SQL, C)."""

    __tablename__ = "code_problems"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    difficulty: Mapped[str] = mapped_column(String(20), nullable=False, default="medium")
    language: Mapped[str] = mapped_column(String(50), nullable=False, default="python")
    supported_languages: Mapped[list[str]] = mapped_column(JSON, default=list)
    starter_code: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    solution_code: Mapped[str | None] = mapped_column(Text, nullable=True)  # Teacher / Admin only
    solution_approach: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )  # Teacher / Admin only
    hints: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    statement_md: Mapped[str | None] = mapped_column(Text, nullable=True)
    constraints_md: Mapped[str | None] = mapped_column(Text, nullable=True)
    input_format: Mapped[str | None] = mapped_column(Text, nullable=True)
    output_format: Mapped[str | None] = mapped_column(Text, nullable=True)
    topic_tags: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    time_limit_ms: Mapped[int] = mapped_column(Integer, default=2000)
    memory_limit_mb: Mapped[int] = mapped_column(Integer, default=256)
    languages_allowed: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    reference_solution: Mapped[str | None] = mapped_column(Text, nullable=True)
    editorial_md: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="published")
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    module_code: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    week_number: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    course_id: Mapped[str | None] = mapped_column(String(50), nullable=True, index=True)
    chapter_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, default=0)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)
    # CUR-11: function-style fields
    function_name: Mapped[str | None] = mapped_column(String(64), nullable=True, default="solve")
    params: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    return_type: Mapped[str | None] = mapped_column(String(64), nullable=True, default="int")
    style: Mapped[str] = mapped_column(String(16), nullable=False, default="legacy_stdin")
    signature_by_lang: Mapped[dict[str, str] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class CodeTestCaseRecord(Base):
    """Test case cho bài tập code (công khai và ẩn)."""

    __tablename__ = "code_test_cases"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    problem_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("code_problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    ord: Mapped[int | None] = mapped_column(Integer, nullable=True)
    input_data: Mapped[str] = mapped_column(Text, nullable=False, default="")
    expected_output: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    weight: Mapped[float] = mapped_column(Float, default=1.0)
    time_limit_ms: Mapped[int] = mapped_column(Integer, default=2000)
    memory_limit_mb: Mapped[int] = mapped_column(Integer, default=128)
    ignore_order: Mapped[bool] = mapped_column(Boolean, default=False)
    sql_setup: Mapped[str | None] = mapped_column(Text, nullable=True)
    explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    explanation_md: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)
    # CUR-11: function-style fields
    args_json: Mapped[list[Any] | None] = mapped_column(JSON, nullable=True)
    expected_json: Mapped[Any | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class CodeSubmissionRecord(Base):
    """Lịch sử nộp bài code và kết quả chấm."""

    __tablename__ = "code_submissions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    problem_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("code_problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    language: Mapped[str] = mapped_column(String(50), nullable=False)
    code: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default="pending")
    passed_count: Mapped[int] = mapped_column(Integer, default=0)
    total_count: Mapped[int] = mapped_column(Integer, default=0)
    score: Mapped[float] = mapped_column(Float, default=0.0)
    max_score: Mapped[float] = mapped_column(Float, default=100.0)
    total_ms: Mapped[int] = mapped_column(Integer, default=0)
    runtime_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_memory_kb: Mapped[int] = mapped_column(Integer, default=0)
    memory_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    compile_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    stdout: Mapped[str | None] = mapped_column(Text, nullable=True)
    stderr: Mapped[str | None] = mapped_column(Text, nullable=True)
    results: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    test_results: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    submitted_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True, nullable=False
    )
    created_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=True
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)


class CodeDraftRecord(Base):
    """Bản thảo code tự lưu của sinh viên."""

    __tablename__ = "code_drafts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    problem_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("code_problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    language: Mapped[str] = mapped_column(String(50), nullable=False)
    code: Mapped[str] = mapped_column(Text, nullable=False, default="")
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("problem_id", "user_id", name="uq_code_drafts_problem_user"),
    )


class CodePlaygroundDraftRecord(Base):
    """Bản thảo sân chơi code tự do."""

    __tablename__ = "code_playground_drafts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    language: Mapped[str] = mapped_column(String(50), nullable=False, default="python")
    code: Mapped[str] = mapped_column(Text, nullable=False, default="")
    custom_input: Mapped[str] = mapped_column(Text, nullable=False, default="")
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class CodeHintUsageRecord(Base):
    """Ghi nhận việc mở gợi ý theo tầng."""

    __tablename__ = "code_hint_usages"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    problem_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("code_problems.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    level: Mapped[int] = mapped_column(Integer, nullable=False)
    unlocked_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("problem_id", "user_id", "level", name="uq_code_hint_usages"),
    )


class EssayAssignmentRecord(Base):
    """Bài tập tự luận kèm rubric chấm điểm."""

    __tablename__ = "essay_assignments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    course_id: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    chapter_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    concept_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    rubric: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    word_limit_min: Mapped[int] = mapped_column(Integer, default=100)
    word_limit_max: Mapped[int] = mapped_column(Integer, default=2000)
    required_keywords: Mapped[list[str]] = mapped_column(JSON, default=list)
    min_references: Mapped[int] = mapped_column(Integer, default=1)
    required_sections: Mapped[list[str]] = mapped_column(JSON, default=list)
    materials: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    due_date: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    max_score: Mapped[float] = mapped_column(Float, default=10.0)
    allow_ai_feedback: Mapped[bool] = mapped_column(Boolean, default=True)
    max_submissions: Mapped[int] = mapped_column(Integer, default=3)
    status: Mapped[str] = mapped_column(String(20), default="open")  # 'open' | 'closed'
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    published_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)


class EssaySubmissionRecord(Base):
    """Bài làm tự luận của sinh viên."""

    __tablename__ = "essay_submissions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("essay_assignments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version: Mapped[int] = mapped_column(Integer, default=1)
    title: Mapped[str] = mapped_column(String(255), nullable=False, default="Bài làm tự luận")
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    word_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(
        String(50), default="submitted"
    )  # 'draft', 'submitted', 'ai-graded', 'graded', 'reopened'
    final_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    rubric_scores: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    teacher_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    plagiarism_risk: Mapped[float] = mapped_column(Float, default=0.0)
    is_reopened: Mapped[bool] = mapped_column(Boolean, default=False)
    reopen_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitted_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True, nullable=False
    )
    graded_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)


class EssayDraftRecord(Base):
    """Bản thảo bài tự luận tự lưu."""

    __tablename__ = "essay_drafts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("essay_assignments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False, default="")
    word_count: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("assignment_id", "user_id", name="uq_essay_drafts_assignment_user"),
    )


class EssayAttachmentRecord(Base):
    """Tệp đính kèm bài tự luận."""

    __tablename__ = "essay_attachments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("essay_assignments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    submission_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("essay_submissions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    size_kb: Mapped[int] = mapped_column(Integer, default=0)
    kind: Mapped[str] = mapped_column(String(20), default="pdf")
    file_url: Mapped[str] = mapped_column(String(500), nullable=False)
    storage_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    uploaded_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)


class EssayGradeRevisionRecord(Base):
    """Lịch sử chấm điểm bài tự luận (AI đề xuất, giảng viên chỉnh sửa, chốt điểm)."""

    __tablename__ = "essay_grade_revisions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    submission_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("essay_submissions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(20), nullable=False)  # 'ai' | 'teacher' | 'final'
    rubric_scores: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    total_score: Mapped[float] = mapped_column(Float, nullable=False)
    comment: Mapped[str] = mapped_column(Text, nullable=False, default="")
    by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class EssayAiFeedbackRecord(Base):
    """Phản hồi AI theo rubric cho bài tự luận."""

    __tablename__ = "essay_ai_feedback"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    submission_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("essay_submissions.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    strengths: Mapped[list[str]] = mapped_column(JSON, default=list)
    improvements: Mapped[list[str]] = mapped_column(JSON, default=list)
    rubric_scores: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    overall_score: Mapped[float] = mapped_column(Float, default=0.0)
    suggestions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    plagiarism_risk: Mapped[float] = mapped_column(Float, default=0.0)
    tokens_used: Mapped[int] = mapped_column(Integer, default=0)
    from_cache: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


__all__ = [
    "AdminProfile",
    "AiConversation",
    "AiMessage",
    "AiQuotaUsage",
    "AppSetting",
    "AuditLog",
    "Base",
    "CalendarEventRecord",
    "CareerMatchRecord",
    "CareerSurveyQuestionRecord",
    "CareerSurveyRecord",
    "CareerTrackRecord",
    "Chapter",
    "CodeDraftRecord",
    "CodeHintUsageRecord",
    "CodePlaygroundDraftRecord",
    "CodeProblemRecord",
    "CodeSubmissionRecord",
    "CodeTestCaseRecord",
    "Concept",
    "ConceptEdge",
    "ConceptMastery",
    "ContributionRatingRecord",
    "ContributionRecord",
    "Course",
    "CurriculumContentSource",
    "CurriculumModule",
    "CurriculumModuleWeek",
    "CurriculumTrack",
    "CurriculumTrackModule",
    "CurriculumUserEnrollment",
    "CurriculumUserItemProgress",
    "CurriculumWeekConcept",
    "CurriculumWeekItem",
    "Document",
    "DocumentConcept",
    "DocumentFavorite",
    "DocumentNote",
    "DocumentVersion",
    "Embedding",
    "Enrollment",
    "EssayAiFeedbackRecord",
    "EssayAssignmentRecord",
    "EssayAttachmentRecord",
    "EssayDraftRecord",
    "EssayGradeRevisionRecord",
    "EssaySubmissionRecord",
    "Faculty",
    "Flashcard",
    "FlashcardDeck",
    "FlashcardReview",
    "ForumAnswer",
    "ForumQuestion",
    "ForumVote",
    "LearningEventRecord",
    "LectureNote",
    "LectureNoteVersion",
    "LoginAttempt",
    "Major",
    "Notification",
    "NotificationPreference",
    "PasswordResetToken",
    "PersonalNote",
    "PlacementAttempt",
    "PlacementResult",
    "PlacementTest",
    "PomodoroSessionRecord",
    "PomodoroSettingsRecord",
    "ProcessingJob",
    "QuizAttempt",
    "QuizDraft",
    "QuizQuestion",
    "QuizReviewItem",
    "RagEvaluation",
    "RoadmapGoal",
    "RoadmapItemRecord",
    "RoadmapPath",
    "SearchHistoryRecord",
    "Semester",
    "Session",
    "StudentProfile",
    "StudyGroupMemberRecord",
    "StudyGroupMessageRecord",
    "StudyGroupRecord",
    "TeacherAssignment",
    "TeacherInboxTicket",
    "TeacherProfile",
    "TextChunk",
    "Transcript",
    "User",
    "UserGamification",
    "UserQuestClaim",
]

from app.models.curriculum import (
    CurriculumContentSource,
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumTrack,
    CurriculumTrackModule,
    CurriculumUserEnrollment,
    CurriculumUserItemProgress,
    CurriculumWeekConcept,
    CurriculumWeekItem,
)

