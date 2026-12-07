"""0001 initial — bảng chính + pgvector embeddings

Revision ID: 0001
Revises:
Create Date: 2026-10-30

Lưu ý: Schema bảng tạo qua metadata.create_all (không gồm các cột hồ sơ thêm ở revision 8dbd7d7922ed
để migration chuỗi hoàn toàn xác định và có thể nâng cấp/hạ cấp lặp lại trên DB trống).
"""

from collections.abc import Sequence

from alembic import op
from app.models import metadata

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_DEFERRED_PROFILE_COLS = {
    "bio",
    "learning_goal",
    "career_interest",
    "daily_study_target_minutes",
    "weekly_study_target_minutes",
    "preferred_learning_style",
    "deleted_at",
}


def upgrade() -> None:
    """Tạo extension vector + toàn bộ bảng ban đầu (chưa có cột profile thêm ở 8dbd7d7922ed)."""
    with op.get_context().autocommit_block():
        op.execute("CREATE EXTENSION IF NOT EXISTS vector;")
        op.execute("CREATE EXTENSION IF NOT EXISTS unaccent;")
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm;")
    users_t = metadata.tables["users"]
    removed = [c for c in list(users_t.columns) if c.name in _DEFERRED_PROFILE_COLS]
    for c in removed:
        users_t._columns.remove(c)
    try:
        metadata.create_all(bind=op.get_bind())
    finally:
        for c in removed:
            users_t.append_column(c)


def downgrade() -> None:
    """Xóa bảng rồi bỏ extension."""
    metadata.drop_all(bind=op.get_bind())
    op.execute("DROP EXTENSION IF EXISTS vector;")
