"""0002 — đồng bộ bảng module B1c.2 theo models hiện tại

Revision ID: 0002
Revises: 8dbd7d7922ed
Create Date: 2026-11-01

Volume cũ (volume trước B1c.2) chưa có bảng module học tập/thông báo:
majors, semesters, courses, concepts, enrollments, teacher_assignments,
password_reset_tokens, notifications, notification_preferences. Migration này
đồng bộ schema DB về models hiện tại bằng metadata.create_all (checkfirst
mặc định: bảng đã có → bỏ qua; không sửa bảng có sẵn).

Cùng triết lý với 0001: schema sinh từ SQLAlchemy models ⇒ alembic check
không drift. Cột mới trên bảng CÓ SẠCH sẽ được thêm bằng migration riêng có
guard (như 8dbd7d7922ed).
"""

from collections.abc import Sequence

from alembic import op
from app.models import metadata

revision: str = "0002"
down_revision: str | None = "8dbd7d7922ed"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Tạo các bảng thiếu (reset-token, notifications, học tập, phân công)."""
    metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    """Drop các bảng thuộc nhóm module B1c.2 (giữ bảng cũ của 0001)."""
    metadata.drop_all(
        bind=op.get_bind(),
        tables=[
            # metadata.tables chỉ chứa bảng theo models hiện tại
            table
            for name, table in metadata.tables.items()
            if name
            in (
                "notification_preferences",
                "notifications",
                "password_reset_tokens",
                "teacher_assignments",
                "enrollments",
                "concepts",
                "courses",
                "semesters",
                "majors",
            )
        ],
    )
