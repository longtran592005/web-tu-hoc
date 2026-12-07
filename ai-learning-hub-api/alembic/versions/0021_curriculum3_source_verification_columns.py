"""Curriculum 3: Add source verification columns http_status and checked_at.

Revision ID: 0021
Revises: 0020
Create Date: 2026-11-25 22:11:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "0021"
down_revision: str | None = "0020"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("curriculum_content_sources")}

    if "http_status" not in cols:
        op.add_column("curriculum_content_sources", sa.Column("http_status", sa.Integer(), nullable=True))
    if "checked_at" not in cols:
        op.add_column("curriculum_content_sources", sa.Column("checked_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("curriculum_content_sources", "checked_at")
    op.drop_column("curriculum_content_sources", "http_status")
