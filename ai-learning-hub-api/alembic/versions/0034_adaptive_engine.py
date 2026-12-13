"""CUR-16 Wave 2: adaptive recommendations, living roadmap proposals, resource stats.

Revision ID: 0034
Revises: 0033
Create Date: 2026-12-13
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0034"
down_revision: str | None = "0033"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "adaptive_recommendations",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("kind", sa.String(length=40), nullable=False),
        sa.Column("target_type", sa.String(length=40), nullable=False),
        sa.Column("target_id", sa.String(length=128), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("reason_text", sa.Text(), nullable=False),
        sa.Column(
            "reason_factors",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column("priority_score", sa.Float(), nullable=False, server_default="0"),
        sa.Column(
            "action_payload",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("user_feedback_note", sa.Text(), nullable=True),
        sa.Column("snoozed_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_adaptive_recs_user_status",
        "adaptive_recommendations",
        ["user_id", "status"],
    )
    op.create_index(
        "ix_adaptive_recs_user_target",
        "adaptive_recommendations",
        ["user_id", "kind", "target_id"],
    )

    op.create_table(
        "roadmap_adaptations",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("enrollment_id", sa.UUID(), nullable=False),
        sa.Column("adaptation_type", sa.String(length=40), nullable=False),
        sa.Column(
            "before_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column(
            "after_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="{}",
        ),
        sa.Column("reason_text", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="proposed"),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_roadmap_adaptations_user_enrollment",
        "roadmap_adaptations",
        ["user_id", "enrollment_id"],
    )

    op.create_table(
        "resource_effectiveness_stats",
        sa.Column("resource_set_id", sa.String(length=128), nullable=False),
        sa.Column("module_code", sa.String(length=32), nullable=True),
        sa.Column("language", sa.String(length=16), nullable=True),
        sa.Column("avg_duration_minutes", sa.Float(), nullable=False, server_default="0"),
        sa.Column("sample_size", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("avg_quiz_gain", sa.Float(), nullable=False, server_default="0"),
        sa.Column("completion_rate", sa.Float(), nullable=False, server_default="0"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("resource_set_id"),
    )
    op.create_index(
        "ix_resource_eff_module",
        "resource_effectiveness_stats",
        ["module_code"],
    )


def downgrade() -> None:
    op.drop_index("ix_resource_eff_module", table_name="resource_effectiveness_stats")
    op.drop_table("resource_effectiveness_stats")
    op.drop_index("ix_roadmap_adaptations_user_enrollment", table_name="roadmap_adaptations")
    op.drop_table("roadmap_adaptations")
    op.drop_index("ix_adaptive_recs_user_target", table_name="adaptive_recommendations")
    op.drop_index("ix_adaptive_recs_user_status", table_name="adaptive_recommendations")
    op.drop_table("adaptive_recommendations")
