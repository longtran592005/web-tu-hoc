"""Persist object-storage paths for essay attachments.

Revision ID: 0032
Revises: 0031
Create Date: 2026-12-08
"""

from __future__ import annotations

import sqlalchemy as sa

from alembic import op

revision = "0032"
down_revision = "0031"
branch_labels = None
depends_on = None


def upgrade() -> None:
    columns = {
        column["name"]
        for column in sa.inspect(op.get_bind()).get_columns("essay_attachments")
    }
    if "storage_path" not in columns:
        op.add_column(
            "essay_attachments",
            sa.Column("storage_path", sa.String(length=500), nullable=True),
        )


def downgrade() -> None:
    columns = {
        column["name"]
        for column in sa.inspect(op.get_bind()).get_columns("essay_attachments")
    }
    if "storage_path" in columns:
        op.drop_column("essay_attachments", "storage_path")
