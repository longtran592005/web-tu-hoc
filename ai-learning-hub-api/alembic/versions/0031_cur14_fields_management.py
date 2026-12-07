"""CUR-14 C1: Add field management columns & tables (field_versions, onboarding_settings, student_path_overrides).

Revision ID: 0031
Revises: 0030
Create Date: 2026-12-04
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0031"
down_revision = "0030"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    track_cols = {c["name"] for c in inspector.get_columns("curriculum_tracks")}
    if "name_en" not in track_cols:
        op.add_column("curriculum_tracks", sa.Column("name_en", sa.String(255), nullable=True))
    if "icon" not in track_cols:
        op.add_column("curriculum_tracks", sa.Column("icon", sa.String(64), nullable=True))
    if "status" not in track_cols:
        op.add_column("curriculum_tracks", sa.Column("status", sa.String(32), server_default="active", nullable=False))
    if "order_index" not in track_cols:
        op.add_column("curriculum_tracks", sa.Column("order_index", sa.Integer(), server_default="0", nullable=False))

    tm_cols = {c["name"] for c in inspector.get_columns("curriculum_track_modules")}
    if "role" not in tm_cols:
        op.add_column("curriculum_track_modules", sa.Column("role", sa.String(32), server_default="core", nullable=False))
    if "tier" not in tm_cols:
        op.add_column("curriculum_track_modules", sa.Column("tier", sa.String(8), server_default="A", nullable=False))

    if "field_versions" not in existing_tables:
        op.create_table(
            "field_versions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("track_id", sa.String(50), sa.ForeignKey("curriculum_tracks.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("version", sa.Integer(), nullable=False),
            sa.Column("status", sa.String(32), server_default="published", nullable=False),
            sa.Column("snapshot_json", sa.JSON(), nullable=False),
            sa.Column("note", sa.Text(), nullable=True),
            sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        )

    if "onboarding_settings" not in existing_tables:
        op.create_table(
            "onboarding_settings",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("max_fields_per_student", sa.Integer(), server_default="2", nullable=False),
            sa.Column("placement_skip_threshold_pct", sa.Integer(), server_default="75", nullable=False),
            sa.Column("require_foundation_before_core", sa.Boolean(), server_default=sa.text("false"), nullable=False),
            sa.Column("rules_json", sa.JSON(), server_default="{}", nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        )

    if "student_path_overrides" not in existing_tables:
        op.create_table(
            "student_path_overrides",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("track_id", sa.String(50), sa.ForeignKey("curriculum_tracks.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("module_code", sa.String(32), nullable=False),
            sa.Column("action", sa.String(32), nullable=False),
            sa.Column("reason", sa.Text(), nullable=True),
            sa.Column("actor_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        )


def downgrade() -> None:
    op.drop_table("student_path_overrides")
    op.drop_table("onboarding_settings")
    op.drop_table("field_versions")
    op.drop_column("curriculum_track_modules", "tier")
    op.drop_column("curriculum_track_modules", "role")
    op.drop_column("curriculum_tracks", "order_index")
    op.drop_column("curriculum_tracks", "status")
    op.drop_column("curriculum_tracks", "icon")
    op.drop_column("curriculum_tracks", "name_en")
