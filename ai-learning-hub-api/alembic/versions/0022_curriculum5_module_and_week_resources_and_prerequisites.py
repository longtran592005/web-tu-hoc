"""Curriculum 5: Add module_resources, week_resources, and module_prerequisites.

Revision ID: 0022
Revises: 0021
Create Date: 2026-11-26 10:25:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0022"
down_revision: str | None = "0021"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    # 1. curriculum_module_resources
    if "curriculum_module_resources" not in tables:
        op.create_table(
            "curriculum_module_resources",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("module_id", sa.String(50), sa.ForeignKey("curriculum_modules.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("kind", sa.String(50), nullable=False),
            sa.Column("url", sa.String(500), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("author", sa.String(255), nullable=True),
            sa.Column("license", sa.String(100), server_default="Open/Academic", nullable=False),
            sa.Column("language", sa.String(10), server_default="vi", nullable=False),
            sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("http_status", sa.Integer(), server_default="200", nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 2. curriculum_week_resources
    if "curriculum_week_resources" not in tables:
        op.create_table(
            "curriculum_week_resources",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("week_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_module_weeks.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("resource_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("curriculum_module_resources.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("locator", sa.String(255), server_default="", nullable=False),
            sa.Column("role", sa.String(20), server_default="primary", nullable=False),
            sa.Column("match_score", sa.Float(), server_default="1.0", nullable=False),
            sa.Column("matched_keywords", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 3. curriculum_module_prerequisites
    if "curriculum_module_prerequisites" not in tables:
        op.create_table(
            "curriculum_module_prerequisites",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("from_module_id", sa.String(50), sa.ForeignKey("curriculum_modules.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("to_module_id", sa.String(50), sa.ForeignKey("curriculum_modules.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("kind", sa.String(20), server_default="requires", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )


def downgrade() -> None:
    op.drop_table("curriculum_module_prerequisites")
    op.drop_table("curriculum_week_resources")
    op.drop_table("curriculum_module_resources")
