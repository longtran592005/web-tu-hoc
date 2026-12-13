"""CUR-16 Wave 1: personalization core tables (additive-only).

Revision ID: 0033
Revises: 0032
Create Date: 2026-12-13
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0033"
down_revision: str | None = "0032"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "learner_concept_states",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("concept_id", sa.String(length=64), nullable=False),
        sa.Column("p_know", sa.Float(), nullable=False, server_default="0.2"),
        sa.Column("p_learn", sa.Float(), nullable=False, server_default="0.15"),
        sa.Column("p_slip", sa.Float(), nullable=False, server_default="0.1"),
        sa.Column("p_guess", sa.Float(), nullable=False, server_default="0.2"),
        sa.Column("elo_rating", sa.Float(), nullable=False, server_default="1000"),
        sa.Column("elo_rd", sa.Float(), nullable=False, server_default="350"),
        sa.Column("confidence", sa.Float(), nullable=False, server_default="0.1"),
        sa.Column("confidence_label", sa.String(length=16), nullable=False, server_default="low"),
        sa.Column("observation_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "source_types",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column("stability_days", sa.Float(), nullable=False, server_default="7"),
        sa.Column("last_practiced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("model_version", sa.String(length=32), nullable=False, server_default="bkt-elo-v1"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["concept_id"], ["concepts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "concept_id", name="uq_learner_concept_state_user_concept"),
    )
    op.create_index("ix_learner_concept_states_user", "learner_concept_states", ["user_id"])
    op.create_index(
        "ix_learner_concept_states_user_pknow",
        "learner_concept_states",
        ["user_id", "p_know"],
    )

    op.create_table(
        "learner_concept_history",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("concept_id", sa.String(length=64), nullable=False),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("source_id", sa.String(length=128), nullable=False),
        sa.Column("observed_correct", sa.Float(), nullable=False),
        sa.Column("predicted_p_know", sa.Float(), nullable=False),
        sa.Column("p_know_after", sa.Float(), nullable=False),
        sa.Column("elo_before", sa.Float(), nullable=False, server_default="1000"),
        sa.Column("elo_after", sa.Float(), nullable=False, server_default="1000"),
        sa.Column("delta_reason", sa.Text(), nullable=True),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["concept_id"], ["concepts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "user_id",
            "concept_id",
            "event_type",
            "source_id",
            name="uq_learner_history_idempotent",
        ),
    )
    op.create_index(
        "ix_learner_concept_history_user_created",
        "learner_concept_history",
        ["user_id", "created_at"],
    )
    op.create_index(
        "ix_learner_concept_history_user_concept",
        "learner_concept_history",
        ["user_id", "concept_id"],
    )

    op.create_table(
        "learner_behavior_profiles",
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column(
            "preferred_hours_hist",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column("avg_session_minutes", sa.Float(), nullable=False, server_default="0"),
        sa.Column("completion_rate", sa.Float(), nullable=False, server_default="0"),
        sa.Column("avg_response_seconds", sa.Float(), nullable=False, server_default="0"),
        sa.Column("abandon_rate", sa.Float(), nullable=False, server_default="0"),
        sa.Column(
            "modality_completion",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column("active_days_30d", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )

    op.create_table(
        "learner_goals",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("goal_type", sa.String(length=32), nullable=False, server_default="pass_course"),
        sa.Column("target_role", sa.String(length=120), nullable=True),
        sa.Column("target_track_code", sa.String(length=32), nullable=True),
        sa.Column("target_course_id", sa.String(length=64), nullable=True),
        sa.Column("weekly_hours", sa.Integer(), nullable=False, server_default="6"),
        sa.Column("deadline_date", sa.Date(), nullable=True),
        sa.Column("self_level", sa.String(length=24), nullable=False, server_default="beginner"),
        sa.Column("preferred_language", sa.String(length=16), nullable=False, server_default="vi"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_learner_goals_user_active", "learner_goals", ["user_id", "is_active"])


def downgrade() -> None:
    op.drop_index("ix_learner_goals_user_active", table_name="learner_goals")
    op.drop_table("learner_goals")
    op.drop_table("learner_behavior_profiles")
    op.drop_index("ix_learner_concept_history_user_concept", table_name="learner_concept_history")
    op.drop_index("ix_learner_concept_history_user_created", table_name="learner_concept_history")
    op.drop_table("learner_concept_history")
    op.drop_index("ix_learner_concept_states_user_pknow", table_name="learner_concept_states")
    op.drop_index("ix_learner_concept_states_user", table_name="learner_concept_states")
    op.drop_table("learner_concept_states")
