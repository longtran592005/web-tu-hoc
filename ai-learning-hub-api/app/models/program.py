"""SQLAlchemy models for CUR-13 University Curriculum (CTĐT) programs, courses, prerequisites, and enrollments."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Program(Base):
    __tablename__ = "programs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name_vi: Mapped[str] = mapped_column(String(255), nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(255), nullable=True)
    institution: Mapped[str] = mapped_column(String(255), nullable=False)
    major: Mapped[str] = mapped_column(String(255), nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    applies_to_cohorts: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="published", nullable=False)
    source_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class ProgramElectiveGroup(Base):
    __tablename__ = "program_elective_groups"
    __table_args__ = (UniqueConstraint("program_id", "code", name="uq_program_elective_group_code"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    program_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("programs.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    pick_count: Mapped[int] = mapped_column(Integer, nullable=False)
    credits_min: Mapped[int] = mapped_column(Integer, nullable=False)
    credits_max: Mapped[int] = mapped_column(Integer, nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)


class ProgramCourse(Base):
    __tablename__ = "program_courses"
    __table_args__ = (UniqueConstraint("program_id", "course_code", name="uq_program_course_code"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    program_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("programs.id", ondelete="CASCADE"), nullable=False, index=True)
    course_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    name_vi: Mapped[str] = mapped_column(String(255), nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(255), nullable=True)
    credits_total: Mapped[int] = mapped_column(Integer, nullable=False)
    credits_theory: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    credits_practice: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    credits_self: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    block: Mapped[str] = mapped_column(String(64), nullable=False)
    requirement: Mapped[str] = mapped_column(String(32), default="required", nullable=False)
    elective_group_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("program_elective_groups.id", ondelete="SET NULL"), nullable=True)
    semester_suggested: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_in_scope: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_optional_scope: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    exclude_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    ord: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    source_note: Mapped[str | None] = mapped_column(Text, nullable=True)


class ProgramPrerequisite(Base):
    __tablename__ = "program_prerequisites"
    __table_args__ = (UniqueConstraint("course_id", "requires_course_id", name="uq_program_prereq_pair"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("program_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    requires_course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("program_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(32), default="prerequisite", nullable=False)


class ProgramCourseModule(Base):
    __tablename__ = "program_course_modules"
    __table_args__ = (UniqueConstraint("course_id", "module_code", name="uq_program_course_module"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("program_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    module_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    coverage: Mapped[str] = mapped_column(String(32), default="full", nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)


class StudentProgramEnrollment(Base):
    __tablename__ = "student_program_enrollments"
    __table_args__ = (UniqueConstraint("user_id", "program_id", name="uq_student_program_enrollment"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    program_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("programs.id", ondelete="CASCADE"), nullable=False, index=True)
    cohort: Mapped[str | None] = mapped_column(String(32), nullable=True)
    learning_mode: Mapped[str] = mapped_column(String(32), default="ctdt", nullable=False)
    start_semester: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    current_semester: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class StudentElectiveChoice(Base):
    __tablename__ = "student_elective_choices"
    __table_args__ = (UniqueConstraint("user_id", "group_id", "course_id", name="uq_student_elective_choice"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    group_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("program_elective_groups.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("program_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ProgramVersion(Base):
    __tablename__ = "program_versions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    program_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("programs.id", ondelete="CASCADE"), nullable=False, index=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
