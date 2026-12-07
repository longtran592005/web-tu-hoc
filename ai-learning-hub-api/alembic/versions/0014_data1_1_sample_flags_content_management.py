"""0014 - DATA-1.1: cờ is_sample cho các bảng quản lý nội dung giảng viên và học phần.

Nội dung:
- Thêm cột `is_sample BOOLEAN NOT NULL DEFAULT false` cho các bảng:
  quiz_questions, quiz_drafts, courses, teacher_assignments, forum_votes.
- Downgrade loại bỏ đúng các cột đã thêm.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NEW_IS_SAMPLE_TABLES = (
    "quiz_questions",
    "quiz_drafts",
    "courses",
    "teacher_assignments",
    "forum_votes",
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    for table in NEW_IS_SAMPLE_TABLES:
        if table not in existing_tables:
            continue
        cols = {c["name"] for c in inspector.get_columns(table)}
        if "is_sample" not in cols:
            op.add_column(
                table,
                sa.Column(
                    "is_sample",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.text("false"),
                ),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    for table in NEW_IS_SAMPLE_TABLES:
        if table in existing_tables:
            cols = {c["name"] for c in inspector.get_columns(table)}
            if "is_sample" in cols:
                op.drop_column(table, "is_sample")
