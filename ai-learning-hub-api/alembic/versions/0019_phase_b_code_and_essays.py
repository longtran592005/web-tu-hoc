"""Phase B: Code practice, Sandbox judge and Essay assignments tables.

Revision ID: 0019
Revises: 0018
Create Date: 2026-11-22 13:55:00
"""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0019"
down_revision: str | None = "0018"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. code_problems
    if "code_problems" not in existing_tables:
        op.create_table(
            "code_problems",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("slug", sa.String(length=100), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("description_markdown", sa.Text(), nullable=False),
            sa.Column("difficulty", sa.String(length=20), nullable=False, server_default="medium"),
            sa.Column("language", sa.String(length=50), nullable=False, server_default="python"),
            sa.Column("supported_languages", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("starter_code", sa.JSON(), nullable=True),
            sa.Column("solution_code", sa.Text(), nullable=True),
            sa.Column("solution_approach", sa.Text(), nullable=True),
            sa.Column("hints", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("tags", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("course_id", sa.String(length=50), nullable=True),
            sa.Column("chapter_id", sa.String(length=50), nullable=True),
            sa.Column("order_index", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_code_problems_slug", "code_problems", ["slug"], unique=True)
        op.create_index("ix_code_problems_course_id", "code_problems", ["course_id"], unique=False)

    # 2. code_test_cases
    if "code_test_cases" not in existing_tables:
        op.create_table(
            "code_test_cases",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("problem_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("code_problems.id", ondelete="CASCADE"), nullable=False),
            sa.Column("index", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("input_data", sa.Text(), nullable=False, server_default=""),
            sa.Column("expected_output", sa.Text(), nullable=False, server_default=""),
            sa.Column("is_hidden", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("weight", sa.Float(), nullable=False, server_default="1.0"),
            sa.Column("time_limit_ms", sa.Integer(), nullable=False, server_default="2000"),
            sa.Column("memory_limit_mb", sa.Integer(), nullable=False, server_default="128"),
            sa.Column("ignore_order", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("sql_setup", sa.Text(), nullable=True),
            sa.Column("explanation", sa.Text(), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_code_test_cases_problem_id", "code_test_cases", ["problem_id"], unique=False)
        op.create_index("ix_code_test_cases_is_hidden", "code_test_cases", ["is_hidden"], unique=False)

    # 3. code_submissions
    if "code_submissions" not in existing_tables:
        op.create_table(
            "code_submissions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("problem_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("code_problems.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("language", sa.String(length=50), nullable=False),
            sa.Column("code", sa.Text(), nullable=False),
            sa.Column("status", sa.String(length=50), nullable=False, server_default="pending"),
            sa.Column("passed_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("total_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("score", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("max_score", sa.Float(), nullable=False, server_default="100.0"),
            sa.Column("total_ms", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("max_memory_kb", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("compile_error", sa.Text(), nullable=True),
            sa.Column("stdout", sa.Text(), nullable=True),
            sa.Column("stderr", sa.Text(), nullable=True),
            sa.Column("results", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("submitted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        )
        op.create_index("ix_code_submissions_problem_id", "code_submissions", ["problem_id"], unique=False)
        op.create_index("ix_code_submissions_user_id", "code_submissions", ["user_id"], unique=False)
        op.create_index("ix_code_submissions_submitted_at", "code_submissions", ["submitted_at"], unique=False)

    # 4. code_drafts
    if "code_drafts" not in existing_tables:
        op.create_table(
            "code_drafts",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("problem_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("code_problems.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("language", sa.String(length=50), nullable=False),
            sa.Column("code", sa.Text(), nullable=False, server_default=""),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("problem_id", "user_id", name="uq_code_drafts_problem_user"),
        )
        op.create_index("ix_code_drafts_problem_id", "code_drafts", ["problem_id"], unique=False)
        op.create_index("ix_code_drafts_user_id", "code_drafts", ["user_id"], unique=False)

    # 5. code_playground_drafts
    if "code_playground_drafts" not in existing_tables:
        op.create_table(
            "code_playground_drafts",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("language", sa.String(length=50), nullable=False, server_default="python"),
            sa.Column("code", sa.Text(), nullable=False, server_default=""),
            sa.Column("custom_input", sa.Text(), nullable=False, server_default=""),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 6. code_hint_usages
    if "code_hint_usages" not in existing_tables:
        op.create_table(
            "code_hint_usages",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("problem_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("code_problems.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("level", sa.Integer(), nullable=False),
            sa.Column("unlocked_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("problem_id", "user_id", "level", name="uq_code_hint_usages"),
        )
        op.create_index("ix_code_hint_usages_problem_id", "code_hint_usages", ["problem_id"], unique=False)
        op.create_index("ix_code_hint_usages_user_id", "code_hint_usages", ["user_id"], unique=False)

    # 7. essay_assignments
    if "essay_assignments" not in existing_tables:
        op.create_table(
            "essay_assignments",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("course_id", sa.String(length=50), nullable=False),
            sa.Column("chapter_id", sa.String(length=50), nullable=True),
            sa.Column("concept_id", sa.String(length=50), nullable=True),
            sa.Column("rubric", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("word_limit_min", sa.Integer(), nullable=False, server_default="100"),
            sa.Column("word_limit_max", sa.Integer(), nullable=False, server_default="2000"),
            sa.Column("required_keywords", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("min_references", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("required_sections", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("materials", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("due_date", sa.DateTime(timezone=True), nullable=False),
            sa.Column("max_score", sa.Float(), nullable=False, server_default="10.0"),
            sa.Column("allow_ai_feedback", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("max_submissions", sa.Integer(), nullable=False, server_default="3"),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="open"),
            sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("published_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        )
        op.create_index("ix_essay_assignments_course_id", "essay_assignments", ["course_id"], unique=False)

    # 8. essay_submissions
    if "essay_submissions" not in existing_tables:
        op.create_table(
            "essay_submissions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("assignment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("essay_assignments.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("title", sa.String(length=255), nullable=False, server_default="Bài làm tự luận"),
            sa.Column("content_markdown", sa.Text(), nullable=False),
            sa.Column("word_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("status", sa.String(length=50), nullable=False, server_default="submitted"),
            sa.Column("final_score", sa.Float(), nullable=True),
            sa.Column("rubric_scores", sa.JSON(), nullable=True),
            sa.Column("teacher_feedback", sa.Text(), nullable=True),
            sa.Column("plagiarism_risk", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("is_reopened", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("reopen_reason", sa.Text(), nullable=True),
            sa.Column("submitted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("graded_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        )
        op.create_index("ix_essay_submissions_assignment_id", "essay_submissions", ["assignment_id"], unique=False)
        op.create_index("ix_essay_submissions_user_id", "essay_submissions", ["user_id"], unique=False)
        op.create_index("ix_essay_submissions_submitted_at", "essay_submissions", ["submitted_at"], unique=False)

    # 9. essay_drafts
    if "essay_drafts" not in existing_tables:
        op.create_table(
            "essay_drafts",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("assignment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("essay_assignments.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("content_markdown", sa.Text(), nullable=False, server_default=""),
            sa.Column("word_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("assignment_id", "user_id", name="uq_essay_drafts_assignment_user"),
        )
        op.create_index("ix_essay_drafts_assignment_id", "essay_drafts", ["assignment_id"], unique=False)
        op.create_index("ix_essay_drafts_user_id", "essay_drafts", ["user_id"], unique=False)

    # 10. essay_attachments
    if "essay_attachments" not in existing_tables:
        op.create_table(
            "essay_attachments",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("assignment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("essay_assignments.id", ondelete="CASCADE"), nullable=False),
            sa.Column("submission_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("essay_submissions.id", ondelete="SET NULL"), nullable=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("name", sa.String(length=255), nullable=False),
            sa.Column("size_kb", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("kind", sa.String(length=20), nullable=False, server_default="pdf"),
            sa.Column("file_url", sa.String(length=500), nullable=False),
            sa.Column("uploaded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        )
        op.create_index("ix_essay_attachments_assignment_id", "essay_attachments", ["assignment_id"], unique=False)
        op.create_index("ix_essay_attachments_submission_id", "essay_attachments", ["submission_id"], unique=False)
        op.create_index("ix_essay_attachments_user_id", "essay_attachments", ["user_id"], unique=False)

    # 11. essay_grade_revisions
    if "essay_grade_revisions" not in existing_tables:
        op.create_table(
            "essay_grade_revisions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("submission_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("essay_submissions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("kind", sa.String(length=20), nullable=False),
            sa.Column("rubric_scores", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("total_score", sa.Float(), nullable=False),
            sa.Column("comment", sa.Text(), nullable=False, server_default=""),
            sa.Column("by_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_essay_grade_revisions_submission_id", "essay_grade_revisions", ["submission_id"], unique=False)

    # 12. essay_ai_feedback
    if "essay_ai_feedback" not in existing_tables:
        op.create_table(
            "essay_ai_feedback",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("submission_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("essay_submissions.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("summary", sa.Text(), nullable=False),
            sa.Column("strengths", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("improvements", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("rubric_scores", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("overall_score", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("suggestions", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column("plagiarism_risk", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("tokens_used", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("from_cache", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )


def downgrade() -> None:
    op.drop_table("essay_ai_feedback")
    op.drop_table("essay_grade_revisions")
    op.drop_table("essay_attachments")
    op.drop_table("essay_drafts")
    op.drop_table("essay_submissions")
    op.drop_table("essay_assignments")
    op.drop_table("code_hint_usages")
    op.drop_table("code_playground_drafts")
    op.drop_table("code_drafts")
    op.drop_table("code_submissions")
    op.drop_table("code_test_cases")
    op.drop_table("code_problems")
