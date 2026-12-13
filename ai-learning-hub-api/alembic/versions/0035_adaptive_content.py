"""CUR-16 Wave 3: IRT item params, misconceptions, error patterns, verified variants.

Revision ID: 0035
Revises: 0034
Create Date: 2026-12-13
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0035"
down_revision: str | None = "0034"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "item_irt_params",
        sa.Column("item_type", sa.String(length=16), nullable=False),
        sa.Column("item_id", sa.String(length=128), nullable=False),
        sa.Column("difficulty_b", sa.Float(), nullable=False, server_default="0"),
        sa.Column("discrimination_a", sa.Float(), nullable=False, server_default="1"),
        sa.Column("elo_rating", sa.Float(), nullable=False, server_default="1000"),
        sa.Column("exposure_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("correct_rate", sa.Float(), nullable=False, server_default="0.5"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("item_type", "item_id"),
    )

    op.create_table(
        "question_misconceptions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("question_id", sa.String(length=64), nullable=False),
        sa.Column("option_key", sa.String(length=64), nullable=False),
        sa.Column("misconception_code", sa.String(length=64), nullable=False),
        sa.Column("label", sa.String(length=255), nullable=False),
        sa.Column("remediation_concept_id", sa.String(length=64), nullable=True),
        sa.Column("remediation_tip", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["question_id"], ["quiz_questions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("question_id", "option_key", name="uq_question_misconception_opt"),
    )
    op.create_index("ix_question_misconceptions_q", "question_misconceptions", ["question_id"])

    op.create_table(
        "learner_error_patterns",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("concept_id", sa.String(length=64), nullable=True),
        sa.Column("domain", sa.String(length=16), nullable=False, server_default="code"),
        sa.Column("error_code", sa.String(length=64), nullable=False),
        sa.Column("label", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("remediation_tip", sa.Text(), nullable=True),
        sa.Column("count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("resolved", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "domain", "error_code", name="uq_learner_error_pattern"),
    )
    op.create_index("ix_learner_error_patterns_user", "learner_error_patterns", ["user_id"])

    op.create_table(
        "generated_variant_items",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("base_item_type", sa.String(length=24), nullable=False),
        sa.Column("base_item_id", sa.String(length=128), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("concept_id", sa.String(length=64), nullable=True),
        sa.Column("target_difficulty", sa.String(length=16), nullable=False, server_default="medium"),
        sa.Column(
            "content_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column("verifier_status", sa.String(length=16), nullable=False, server_default="pending"),
        sa.Column("verifier_log", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_generated_variants_user", "generated_variant_items", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_generated_variants_user", table_name="generated_variant_items")
    op.drop_table("generated_variant_items")
    op.drop_index("ix_learner_error_patterns_user", table_name="learner_error_patterns")
    op.drop_table("learner_error_patterns")
    op.drop_index("ix_question_misconceptions_q", table_name="question_misconceptions")
    op.drop_table("question_misconceptions")
    op.drop_table("item_irt_params")
