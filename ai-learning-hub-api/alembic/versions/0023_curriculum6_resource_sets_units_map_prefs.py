"""Curriculum 6: Add resource_sets, resource_units, week_unit_map, and user_module_prefs.

Revision ID: 0023
Revises: 0022
Create Date: 2026-11-26 19:10:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0023"
down_revision: str | None = "0022"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    # 1. resource_sets
    if "resource_sets" not in tables:
        op.create_table(
            "resource_sets",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("module_id", sa.String(50), sa.ForeignKey("curriculum_modules.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("kind", sa.String(32), nullable=False),  # video_series, textbook, docs, system_textbook
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("creator", sa.String(255), nullable=False),
            sa.Column("publisher", sa.String(255), nullable=True),
            sa.Column("url", sa.String(1000), nullable=True),
            sa.Column("language", sa.String(10), server_default="vi", nullable=False),
            sa.Column("level", sa.String(20), server_default="beginner", nullable=False),
            sa.Column("license", sa.String(100), nullable=True),
            sa.Column("edition_year", sa.String(50), nullable=True),
            sa.Column("is_default", sa.Boolean(), server_default=sa.false(), nullable=False),
            sa.Column("num_units", sa.Integer(), server_default="0", nullable=False),
            sa.Column("total_duration_seconds", sa.Integer(), server_default="0", nullable=False),
            sa.Column("embeddable_ratio", sa.Float(), server_default="1.0", nullable=False),
            sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("http_status", sa.Integer(), server_default="200", nullable=False),
            sa.Column("quality_note", sa.Text(), nullable=True),
            sa.Column("weeks_covered", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 2. resource_units
    if "resource_units" not in tables:
        op.create_table(
            "resource_units",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("set_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("resource_sets.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("ord", sa.Integer(), nullable=False),
            sa.Column("kind", sa.String(32), nullable=False),  # video, chapter, page, section
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("locator", sa.String(500), nullable=False),
            sa.Column("duration_seconds", sa.Integer(), server_default="0", nullable=False),
            sa.Column("verified", sa.Boolean(), server_default=sa.true(), nullable=False),
            sa.Column("embeddable", sa.Boolean(), server_default=sa.true(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 3. week_unit_map
    if "week_unit_map" not in tables:
        op.create_table(
            "week_unit_map",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("week_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_module_weeks.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("set_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("resource_sets.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("unit_from", sa.Integer(), server_default="1", nullable=False),
            sa.Column("unit_to", sa.Integer(), server_default="1", nullable=False),
            sa.Column("role", sa.String(20), server_default="primary", nullable=False),
            sa.Column("rationale", sa.Text(), nullable=False),
            sa.Column("reviewed_by", sa.String(100), server_default="agent", nullable=False),
            sa.Column("reviewed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 4. user_module_prefs
    if "user_module_prefs" not in tables:
        op.create_table(
            "user_module_prefs",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("enrollment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_user_enrollments.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("module_id", sa.String(50), sa.ForeignKey("curriculum_modules.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("video_set_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("resource_sets.id", ondelete="SET NULL"), nullable=True),
            sa.Column("textbook_set_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("resource_sets.id", ondelete="SET NULL"), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("enrollment_id", "module_id", name="uq_user_module_prefs"),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "user_module_prefs" in tables:
        op.drop_table("user_module_prefs")
    if "week_unit_map" in tables:
        op.drop_table("week_unit_map")
    if "resource_units" in tables:
        op.drop_table("resource_units")
    if "resource_sets" in tables:
        op.drop_table("resource_sets")
