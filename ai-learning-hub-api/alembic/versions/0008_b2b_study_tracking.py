"""0008 - Server-side study tracking and anti-cheat audit."""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    existing = set(sa.inspect(op.get_bind()).get_table_names())
    if "study_sessions" not in existing:
        op.create_table(
            "study_sessions",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column(
                "user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
            ),
            sa.Column("resource_id", sa.String(100), nullable=False),
            sa.Column("course_id", sa.String(100)),
            sa.Column("resource_type", sa.String(30), nullable=False, server_default="video"),
            sa.Column("duration_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("active_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("covered_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column(
                "started_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column("last_heartbeat_at", sa.DateTime(timezone=True)),
            sa.Column("ended_at", sa.DateTime(timezone=True)),
            sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("suspicious", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("device_key", sa.String(100)),
        )
    if "study_heartbeats" not in existing:
        op.create_table(
            "study_heartbeats",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column(
                "user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
            ),
            sa.Column(
                "session_id",
                sa.UUID(),
                sa.ForeignKey("study_sessions.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("client_event_id", sa.String(100), nullable=False),
            sa.Column(
                "received_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column("client_at", sa.DateTime(timezone=True)),
            sa.Column("counted_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("suspicious_reason", sa.String(255)),
            sa.Column("payload", JSONB()),
            sa.UniqueConstraint("session_id", "client_event_id", name="uq_study_heartbeat_event"),
        )
    if "study_bookmarks" not in existing:
        op.create_table(
            "study_bookmarks",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column(
                "user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
            ),
            sa.Column("resource_id", sa.String(100), nullable=False),
            sa.Column("position_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("note", sa.Text()),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )
    for table, column in (
        ("study_sessions", "user_id"),
        ("study_sessions", "resource_id"),
        ("study_sessions", "course_id"),
        ("study_heartbeats", "user_id"),
        ("study_heartbeats", "session_id"),
        ("study_bookmarks", "user_id"),
    ):
        index_name = f"ix_{table}_{column}"
        indexes = {index["name"] for index in sa.inspect(op.get_bind()).get_indexes(table)}
        if index_name not in indexes:
            op.create_index(index_name, table, [column])


def downgrade() -> None:
    op.drop_table("study_bookmarks")
    op.drop_table("study_heartbeats")
    op.drop_table("study_sessions")
