"""curriculum9: LeetCode-style code practice model extensions

Revision ID: 0025
Revises: 0024
Create Date: 2026-11-27
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0025"
down_revision = "0024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # 1. code_problems columns
    cp_cols = {col["name"] for col in inspector.get_columns("code_problems")}
    if "statement_md" not in cp_cols:
        op.add_column("code_problems", sa.Column("statement_md", sa.Text(), nullable=True))
    if "constraints_md" not in cp_cols:
        op.add_column("code_problems", sa.Column("constraints_md", sa.Text(), nullable=True))
    if "input_format" not in cp_cols:
        op.add_column("code_problems", sa.Column("input_format", sa.Text(), nullable=True))
    if "output_format" not in cp_cols:
        op.add_column("code_problems", sa.Column("output_format", sa.Text(), nullable=True))
    if "topic_tags" not in cp_cols:
        op.add_column("code_problems", sa.Column("topic_tags", sa.JSON(), nullable=True))
    if "time_limit_ms" not in cp_cols:
        op.add_column("code_problems", sa.Column("time_limit_ms", sa.Integer(), server_default="2000", nullable=False))
    if "memory_limit_mb" not in cp_cols:
        op.add_column("code_problems", sa.Column("memory_limit_mb", sa.Integer(), server_default="256", nullable=False))
    if "languages_allowed" not in cp_cols:
        op.add_column("code_problems", sa.Column("languages_allowed", sa.JSON(), nullable=True))
    if "reference_solution" not in cp_cols:
        op.add_column("code_problems", sa.Column("reference_solution", sa.Text(), nullable=True))
    if "editorial_md" not in cp_cols:
        op.add_column("code_problems", sa.Column("editorial_md", sa.Text(), nullable=True))
    if "status" not in cp_cols:
        op.add_column("code_problems", sa.Column("status", sa.String(32), server_default="published", nullable=False))
    if "author_id" not in cp_cols:
        op.add_column("code_problems", sa.Column("author_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True))
    if "module_code" not in cp_cols:
        op.add_column("code_problems", sa.Column("module_code", sa.String(32), nullable=True))
        op.create_index("ix_code_problems_module_code", "code_problems", ["module_code"])
    if "week_number" not in cp_cols:
        op.add_column("code_problems", sa.Column("week_number", sa.Integer(), nullable=True))
        op.create_index("ix_code_problems_week_number", "code_problems", ["week_number"])

    # Backfill statement_md, languages_allowed, topic_tags, reference_solution from existing columns
    op.execute("""
        UPDATE code_problems
        SET statement_md = COALESCE(statement_md, description_markdown),
            languages_allowed = COALESCE(languages_allowed, supported_languages),
            topic_tags = COALESCE(topic_tags, tags),
            reference_solution = COALESCE(reference_solution, solution_code),
            editorial_md = COALESCE(editorial_md, solution_approach),
            author_id = COALESCE(author_id, created_by)
        WHERE statement_md IS NULL OR languages_allowed IS NULL
    """)

    # 2. code_test_cases columns
    tc_cols = {col["name"] for col in inspector.get_columns("code_test_cases")}
    if "ord" not in tc_cols:
        op.add_column("code_test_cases", sa.Column("ord", sa.Integer(), nullable=True))
    if "explanation_md" not in tc_cols:
        op.add_column("code_test_cases", sa.Column("explanation_md", sa.Text(), nullable=True))

    op.execute("""
        UPDATE code_test_cases
        SET ord = COALESCE(ord, index),
            explanation_md = COALESCE(explanation_md, explanation)
        WHERE ord IS NULL OR explanation_md IS NULL
    """)

    # 3. code_submissions columns
    sub_cols = {col["name"] for col in inspector.get_columns("code_submissions")}
    if "runtime_ms" not in sub_cols:
        op.add_column("code_submissions", sa.Column("runtime_ms", sa.Integer(), nullable=True))
    if "memory_kb" not in sub_cols:
        op.add_column("code_submissions", sa.Column("memory_kb", sa.Integer(), nullable=True))
    if "test_results" not in sub_cols:
        op.add_column("code_submissions", sa.Column("test_results", sa.JSON(), nullable=True))
    if "created_at" not in sub_cols:
        op.add_column("code_submissions", sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True))

    op.execute("""
        UPDATE code_submissions
        SET runtime_ms = COALESCE(runtime_ms, total_ms),
            memory_kb = COALESCE(memory_kb, max_memory_kb),
            test_results = COALESCE(test_results, results),
            created_at = COALESCE(created_at, submitted_at)
        WHERE runtime_ms IS NULL OR created_at IS NULL
    """)


def downgrade() -> None:
    pass
