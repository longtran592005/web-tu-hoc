"""Curriculum 1: Tracks, modules, weeks, enrollments, item progress, content sources.

Revision ID: 0020
Revises: 0019
Create Date: 2026-11-25 18:45:00
"""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0020"
down_revision: str | None = "0019"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. curriculum_tracks
    if "curriculum_tracks" not in existing_tables:
        op.create_table(
            "curriculum_tracks",
            sa.Column("id", sa.String(50), primary_key=True),
            sa.Column("code", sa.String(20), unique=True, nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("roles", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
            sa.Column("learning_outcomes", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
            sa.Column("difficulty", sa.Integer(), nullable=False, server_default="3"),
            sa.Column("prerequisites", sa.Text(), nullable=False, server_default=""),
            sa.Column("final_project", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="{}"),
            sa.Column("standard_weeks", sa.Integer(), nullable=False),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="true"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_curriculum_tracks_code", "curriculum_tracks", ["code"])

    # 2. curriculum_modules
    if "curriculum_modules" not in existing_tables:
        op.create_table(
            "curriculum_modules",
            sa.Column("id", sa.String(50), primary_key=True),
            sa.Column("code", sa.String(20), unique=True, nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=False, server_default=""),
            sa.Column("is_shared", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("total_weeks", sa.Integer(), nullable=False),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="true"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_curriculum_modules_code", "curriculum_modules", ["code"])

    # 3. curriculum_track_modules
    if "curriculum_track_modules" not in existing_tables:
        op.create_table(
            "curriculum_track_modules",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("track_id", sa.String(50), sa.ForeignKey("curriculum_tracks.id", ondelete="CASCADE"), nullable=False),
            sa.Column("module_id", sa.String(50), sa.ForeignKey("curriculum_modules.id", ondelete="CASCADE"), nullable=False),
            sa.Column("order_index", sa.Integer(), nullable=False),
            sa.Column("is_required", sa.Boolean(), nullable=False, server_default="true"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="true"),
        )
        op.create_index("ix_curriculum_track_modules_track_id", "curriculum_track_modules", ["track_id"])
        op.create_index("ix_curriculum_track_modules_module_id", "curriculum_track_modules", ["module_id"])

    # 4. curriculum_module_weeks
    if "curriculum_module_weeks" not in existing_tables:
        op.create_table(
            "curriculum_module_weeks",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("module_id", sa.String(50), sa.ForeignKey("curriculum_modules.id", ondelete="CASCADE"), nullable=False),
            sa.Column("week_no", sa.Integer(), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("objectives", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
            sa.Column("estimated_hours", sa.Integer(), nullable=False, server_default="8"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="true"),
        )
        op.create_index("ix_curriculum_module_weeks_module_id", "curriculum_module_weeks", ["module_id"])

    # 5. curriculum_week_concepts
    if "curriculum_week_concepts" not in existing_tables:
        op.create_table(
            "curriculum_week_concepts",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("week_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_module_weeks.id", ondelete="CASCADE"), nullable=False),
            sa.Column("concept_id", sa.String(100), nullable=False),
            sa.Column("order_index", sa.Integer(), nullable=False, server_default="0"),
        )
        op.create_index("ix_curriculum_week_concepts_week_id", "curriculum_week_concepts", ["week_id"])
        op.create_index("ix_curriculum_week_concepts_concept_id", "curriculum_week_concepts", ["concept_id"])

    # 6. curriculum_week_items
    if "curriculum_week_items" not in existing_tables:
        op.create_table(
            "curriculum_week_items",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("week_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_module_weeks.id", ondelete="CASCADE"), nullable=False),
            sa.Column("order_index", sa.Integer(), nullable=False),
            sa.Column("item_type", sa.String(50), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=False, server_default=""),
            sa.Column("ref_type", sa.String(50), nullable=False, server_default=""),
            sa.Column("ref_id", sa.String(100), nullable=False, server_default=""),
            sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="{}"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="true"),
        )
        op.create_index("ix_curriculum_week_items_week_id", "curriculum_week_items", ["week_id"])

    # 7. curriculum_user_enrollments
    if "curriculum_user_enrollments" not in existing_tables:
        op.create_table(
            "curriculum_user_enrollments",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("track_id", sa.String(50), sa.ForeignKey("curriculum_tracks.id", ondelete="CASCADE"), nullable=False),
            sa.Column("status", sa.String(20), nullable=False, server_default="active"),
            sa.Column("weekly_hours", sa.Integer(), nullable=False, server_default="8"),
            sa.Column("start_date", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("placement_result_id", postgresql.UUID(as_uuid=True), nullable=True),
            sa.Column("skipped_module_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
            sa.Column("condensed_module_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"),
            sa.Column("saved_weeks", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_curriculum_user_enrollments_user_id", "curriculum_user_enrollments", ["user_id"])
        op.create_index("ix_curriculum_user_enrollments_track_id", "curriculum_user_enrollments", ["track_id"])

    # 8. curriculum_user_item_progress
    if "curriculum_user_item_progress" not in existing_tables:
        op.create_table(
            "curriculum_user_item_progress",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("enrollment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_user_enrollments.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("item_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_week_items.id", ondelete="CASCADE"), nullable=False),
            sa.Column("status", sa.String(20), nullable=False, server_default="not_started"),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("score", sa.Float(), nullable=True),
            sa.Column("time_spent_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="{}"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_curriculum_user_item_progress_enrollment_id", "curriculum_user_item_progress", ["enrollment_id"])
        op.create_index("ix_curriculum_user_item_progress_user_id", "curriculum_user_item_progress", ["user_id"])
        op.create_index("ix_curriculum_user_item_progress_item_id", "curriculum_user_item_progress", ["item_id"])

    # 9. curriculum_content_sources
    if "curriculum_content_sources" not in existing_tables:
        op.create_table(
            "curriculum_content_sources",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("item_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_week_items.id", ondelete="CASCADE"), nullable=True),
            sa.Column("module_code", sa.String(20), nullable=True),
            sa.Column("url", sa.String(500), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("publisher", sa.String(255), nullable=False),
            sa.Column("source_type", sa.String(50), nullable=False),
            sa.Column("license", sa.String(100), nullable=False, server_default="official_docs"),
            sa.Column("language", sa.String(10), nullable=False, server_default="vi"),
            sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("status", sa.String(20), nullable=False, server_default="ok"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="true"),
        )
        op.create_index("ix_curriculum_content_sources_item_id", "curriculum_content_sources", ["item_id"])
        op.create_index("ix_curriculum_content_sources_module_code", "curriculum_content_sources", ["module_code"])


def downgrade() -> None:
    pass
