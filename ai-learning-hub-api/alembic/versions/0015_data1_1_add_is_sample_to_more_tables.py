"""0015 - DATA-1.1 / TEACH-1: Đảm bảo cờ is_sample đồng bộ trên toàn bộ bảng dữ liệu mẫu.

Nội dung:
- Xác nhận và bổ sung cờ `is_sample` nếu chưa có trên các bảng:
  documents, flashcard_decks, flashcards, forum_questions, forum_answers,
  ai_conversations, study_sessions, quiz_attempts, notifications.
- Do các cột này đã được khởi tạo ở 0013/0014, downgrade của revision này là no-op
  để tránh xung đột khi downgrade xuống 0013.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MORE_IS_SAMPLE_TABLES = (
    "documents",
    "flashcard_decks",
    "flashcards",
    "forum_questions",
    "forum_answers",
    "ai_conversations",
    "study_sessions",
    "quiz_attempts",
    "notifications",
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    for table in MORE_IS_SAMPLE_TABLES:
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
    # No-op: các cột này thuộc quyền sở hữu của 0013, sẽ được drop tại downgrade 0013.
    pass
