"""curriculum7: verified youtube videos, verified links, and specific unit map

Revision ID: 0024
Revises: 0023
Create Date: 2026-11-27
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0024"
down_revision = "0023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    # 1. youtube_videos_verified
    if "youtube_videos_verified" not in tables:
        op.create_table(
            "youtube_videos_verified",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("title", sa.String(500), nullable=False),
            sa.Column("channel_id", sa.String(100), nullable=True),
            sa.Column("channel_title", sa.String(255), nullable=True),
            sa.Column("duration_seconds", sa.Integer(), server_default="0", nullable=False),
            sa.Column("embeddable", sa.Boolean(), server_default=sa.true(), nullable=False),
            sa.Column("privacy_status", sa.String(50), server_default="public", nullable=False),
            sa.Column("status", sa.String(50), server_default="ok", nullable=False),
            sa.Column("rejection_reason", sa.String(255), nullable=True),
            sa.Column("fetched_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 2. link_units_verified
    if "link_units_verified" not in tables:
        op.create_table(
            "link_units_verified",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("url", sa.String(1000), unique=True, nullable=False, index=True),
            sa.Column("http_status", sa.Integer(), server_default="200", nullable=False),
            sa.Column("title", sa.String(500), nullable=False),
            sa.Column("content_hash", sa.String(64), nullable=True),
            sa.Column("toc_json", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False),
            sa.Column("verified_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 3. Add unit_id, ord, rationale_vi to week_unit_map if not present
    if "week_unit_map" in tables:
        columns = {c["name"] for c in inspector.get_columns("week_unit_map")}
        if "unit_id" not in columns:
            op.add_column("week_unit_map", sa.Column("unit_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("resource_units.id", ondelete="CASCADE"), nullable=True, index=True))
        if "ord" not in columns:
            op.add_column("week_unit_map", sa.Column("ord", sa.Integer(), server_default="1", nullable=False))
        if "rationale_vi" not in columns:
            op.add_column("week_unit_map", sa.Column("rationale_vi", sa.Text(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "week_unit_map" in tables:
        columns = {c["name"] for c in inspector.get_columns("week_unit_map")}
        if "rationale_vi" in columns:
            op.drop_column("week_unit_map", "rationale_vi")
        if "ord" in columns:
            op.drop_column("week_unit_map", "ord")
        if "unit_id" in columns:
            op.drop_column("week_unit_map", "unit_id")

    if "link_units_verified" in tables:
        op.drop_table("link_units_verified")
    if "youtube_videos_verified" in tables:
        op.drop_table("youtube_videos_verified")
