"""add_user_profile_fields (B1c.2 hồ sơ cá nhân)

Revision ID: 8dbd7d7922ed
Revises: 0001
Create Date: 2026-10-31 09:54:04.821884

Migration xác định: Thêm các cột hồ sơ cá nhân vào bảng users (không dùng inspector guard).
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "8dbd7d7922ed"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_COLUMNS = (
    ("bio", sa.Column("bio", sa.Text(), nullable=True)),
    (
        "learning_goal",
        sa.Column("learning_goal", sa.String(length=500), nullable=True),
    ),
    (
        "career_interest",
        sa.Column("career_interest", sa.String(length=500), nullable=True),
    ),
    (
        "daily_study_target_minutes",
        sa.Column("daily_study_target_minutes", sa.Integer(), nullable=True),
    ),
    (
        "weekly_study_target_minutes",
        sa.Column("weekly_study_target_minutes", sa.Integer(), nullable=True),
    ),
    (
        "preferred_learning_style",
        sa.Column("preferred_learning_style", sa.String(length=20), nullable=True),
    ),
    ("deleted_at", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True)),
)


def upgrade() -> None:
    """Thêm cột hồ sơ cá nhân vào users xác định."""
    for _name, column in _COLUMNS:
        op.add_column("users", column)


def downgrade() -> None:
    """Bỏ cột hồ sơ cá nhân."""
    for name, _column in reversed(_COLUMNS):
        op.drop_column("users", name)
