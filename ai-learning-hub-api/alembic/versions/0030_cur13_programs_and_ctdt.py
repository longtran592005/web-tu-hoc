"""CUR-13: Add programs, program_courses, program_prerequisites, elective groups, modules, enrollments, versions.

Revision ID: 0030
Revises: 0029
Create Date: 2026-12-04
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0030"
down_revision = "0029"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = set(inspector.get_table_names())

    if "programs" not in existing:
        op.create_table(
            "programs",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("code", sa.String(length=64), nullable=False, unique=True),
            sa.Column("name_vi", sa.String(length=255), nullable=False),
            sa.Column("name_en", sa.String(length=255), nullable=True),
            sa.Column("institution", sa.String(length=255), nullable=False),
            sa.Column("major", sa.String(length=255), nullable=False),
            sa.Column("version", sa.Integer(), server_default="1", nullable=False),
            sa.Column("applies_to_cohorts", postgresql.JSON(astext_type=sa.Text()), server_default="[]", nullable=False),
            sa.Column("status", sa.String(length=32), server_default="published", nullable=False),
            sa.Column("source_note", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_programs_code", "programs", ["code"], unique=True)

    if "program_elective_groups" not in existing:
        op.create_table(
            "program_elective_groups",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("program_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("programs.id", ondelete="CASCADE"), nullable=False),
            sa.Column("code", sa.String(length=64), nullable=False),
            sa.Column("name", sa.String(length=255), nullable=False),
            sa.Column("pick_count", sa.Integer(), nullable=False),
            sa.Column("credits_min", sa.Integer(), nullable=False),
            sa.Column("credits_max", sa.Integer(), nullable=False),
            sa.Column("note", sa.Text(), nullable=True),
            sa.UniqueConstraint("program_id", "code", name="uq_program_elective_group_code"),
        )
        op.create_index("ix_program_elective_groups_program_id", "program_elective_groups", ["program_id"])

    if "program_courses" not in existing:
        op.create_table(
            "program_courses",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("program_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("programs.id", ondelete="CASCADE"), nullable=False),
            sa.Column("course_code", sa.String(length=64), nullable=False),
            sa.Column("name_vi", sa.String(length=255), nullable=False),
            sa.Column("name_en", sa.String(length=255), nullable=True),
            sa.Column("credits_total", sa.Integer(), nullable=False),
            sa.Column("credits_theory", sa.Integer(), server_default="0", nullable=False),
            sa.Column("credits_practice", sa.Integer(), server_default="0", nullable=False),
            sa.Column("credits_self", sa.Integer(), server_default="0", nullable=False),
            sa.Column("block", sa.String(length=64), nullable=False),
            sa.Column("requirement", sa.String(length=32), server_default="required", nullable=False),
            sa.Column("elective_group_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("program_elective_groups.id", ondelete="SET NULL"), nullable=True),
            sa.Column("semester_suggested", sa.Integer(), nullable=True),
            sa.Column("is_in_scope", sa.Boolean(), server_default=sa.text("true"), nullable=False),
            sa.Column("is_optional_scope", sa.Boolean(), server_default=sa.text("false"), nullable=False),
            sa.Column("exclude_reason", sa.Text(), nullable=True),
            sa.Column("ord", sa.Integer(), server_default="0", nullable=False),
            sa.Column("source_note", sa.Text(), nullable=True),
            sa.UniqueConstraint("program_id", "course_code", name="uq_program_course_code"),
        )
        op.create_index("ix_program_courses_program_id", "program_courses", ["program_id"])
        op.create_index("ix_program_courses_course_code", "program_courses", ["course_code"])

    if "program_prerequisites" not in existing:
        op.create_table(
            "program_prerequisites",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("program_courses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("requires_course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("program_courses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("kind", sa.String(length=32), server_default="prerequisite", nullable=False),
            sa.UniqueConstraint("course_id", "requires_course_id", name="uq_program_prereq_pair"),
        )
        op.create_index("ix_program_prerequisites_course_id", "program_prerequisites", ["course_id"])
        op.create_index("ix_program_prerequisites_requires_course_id", "program_prerequisites", ["requires_course_id"])

    if "program_course_modules" not in existing:
        op.create_table(
            "program_course_modules",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("program_courses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("module_code", sa.String(length=64), nullable=False),
            sa.Column("coverage", sa.String(length=32), server_default="full", nullable=False),
            sa.Column("note", sa.Text(), nullable=True),
            sa.UniqueConstraint("course_id", "module_code", name="uq_program_course_module"),
        )
        op.create_index("ix_program_course_modules_course_id", "program_course_modules", ["course_id"])
        op.create_index("ix_program_course_modules_module_code", "program_course_modules", ["module_code"])

    if "student_program_enrollments" not in existing:
        op.create_table(
            "student_program_enrollments",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("program_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("programs.id", ondelete="CASCADE"), nullable=False),
            sa.Column("cohort", sa.String(length=32), nullable=True),
            sa.Column("learning_mode", sa.String(length=32), server_default="ctdt", nullable=False),
            sa.Column("start_semester", sa.Integer(), server_default="1", nullable=False),
            sa.Column("current_semester", sa.Integer(), server_default="1", nullable=False),
            sa.Column("status", sa.String(length=32), server_default="active", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("user_id", "program_id", name="uq_student_program_enrollment"),
        )
        op.create_index("ix_student_program_enrollments_user_id", "student_program_enrollments", ["user_id"])
        op.create_index("ix_student_program_enrollments_program_id", "student_program_enrollments", ["program_id"])

    if "student_elective_choices" not in existing:
        op.create_table(
            "student_elective_choices",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("group_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("program_elective_groups.id", ondelete="CASCADE"), nullable=False),
            sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("program_courses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("user_id", "group_id", "course_id", name="uq_student_elective_choice"),
        )
        op.create_index("ix_student_elective_choices_user_id", "student_elective_choices", ["user_id"])
        op.create_index("ix_student_elective_choices_group_id", "student_elective_choices", ["group_id"])
        op.create_index("ix_student_elective_choices_course_id", "student_elective_choices", ["course_id"])

    if "program_versions" not in existing:
        op.create_table(
            "program_versions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("program_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("programs.id", ondelete="CASCADE"), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False),
            sa.Column("snapshot_json", postgresql.JSON(astext_type=sa.Text()), nullable=False),
            sa.Column("note", sa.Text(), nullable=True),
            sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_program_versions_program_id", "program_versions", ["program_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = set(inspector.get_table_names())
    for tbl in (
        "program_versions",
        "student_elective_choices",
        "student_program_enrollments",
        "program_course_modules",
        "program_prerequisites",
        "program_courses",
        "program_elective_groups",
        "programs",
    ):
        if tbl in existing:
            op.drop_table(tbl)
