"""CUR-12c: Add xp_ledger, user_badges, and user_gamification.longest_streak.

Revision ID: 0029
Revises: 0028
Create Date: 2026-12-03
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_cols = {c["name"] for c in inspector.get_columns("user_gamification")}
    if "longest_streak" not in existing_cols:
        op.add_column(
            "user_gamification",
            sa.Column("longest_streak", sa.Integer(), server_default="0", nullable=False),
        )
    op.execute("UPDATE user_gamification SET longest_streak = streak_days WHERE longest_streak < streak_days;")

    existing_tables = set(inspector.get_table_names())
    if "xp_ledger" not in existing_tables:
        op.create_table(
            "xp_ledger",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("event_type", sa.String(length=64), nullable=False),
            sa.Column("event_key", sa.String(length=255), nullable=False),
            sa.Column("ref_id", sa.String(length=255), nullable=True),
            sa.Column("points", sa.Integer(), nullable=False),
            sa.Column("reason", sa.Text(), server_default="", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("user_id", "event_key", name="uq_xp_ledger_user_event_key"),
        )
        op.create_index("ix_xp_ledger_user_id", "xp_ledger", ["user_id"])
        op.create_index("ix_xp_ledger_event_type", "xp_ledger", ["event_type"])
        op.create_index("ix_xp_ledger_created_at", "xp_ledger", ["created_at"])

    if "user_badges" not in existing_tables:
        op.create_table(
            "user_badges",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("badge_id", sa.String(length=64), nullable=False),
            sa.Column("earned_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("user_id", "badge_id", name="uq_user_badges_user_badge"),
        )
        op.create_index("ix_user_badges_user_id", "user_badges", ["user_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())
    if "user_badges" in existing_tables:
        op.drop_index("ix_user_badges_user_id", table_name="user_badges")
        op.drop_table("user_badges")
    if "xp_ledger" in existing_tables:
        op.drop_index("ix_xp_ledger_created_at", table_name="xp_ledger")
        op.drop_index("ix_xp_ledger_event_type", table_name="xp_ledger")
        op.drop_index("ix_xp_ledger_user_id", table_name="xp_ledger")
        op.drop_table("xp_ledger")
    existing_cols = {c["name"] for c in inspector.get_columns("user_gamification")}
    if "longest_streak" in existing_cols:
        op.drop_column("user_gamification", "longest_streak")
