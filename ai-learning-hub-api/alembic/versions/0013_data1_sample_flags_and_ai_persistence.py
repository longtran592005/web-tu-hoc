"""0013 - DATA-1: cờ is_sample cho dữ liệu seed + lưu trạng thái AI vào DB.

Nội dung:
- Cột `is_sample BOOLEAN NOT NULL DEFAULT false` cho các bảng nội dung seed
  (documents, document_notes, flashcard_decks, flashcards, forum_questions,
  forum_answers, study_sessions, notifications, ai_conversations, ai_messages,
  lecture_notes, lecture_note_versions, quiz_attempts, study_bookmarks).
- Bảng `teacher_inbox_tickets`: hộp thư câu hỏi sinh viên -> giảng viên
  (thay cho TEACHER_INBOX in-memory).
- Bảng `ai_quota_usage`: lượt hỏi AI theo ngày (thay cho DAILY_QUOTA_USAGE
  in-memory).

Downgrade bỏ đúng những gì thêm ở trên (không đụng dữ liệu khác).
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

IS_SAMPLE_TABLES = (
    "documents",
    "document_notes",
    "flashcard_decks",
    "flashcards",
    "forum_questions",
    "forum_answers",
    "study_sessions",
    "notifications",
    "ai_conversations",
    "ai_messages",
    "lecture_notes",
    "lecture_note_versions",
    "quiz_attempts",
    "study_bookmarks",
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. Cột is_sample cho các bảng nội dung seed (idempotent).
    for table in IS_SAMPLE_TABLES:
        if table not in existing_tables:
            continue
        cols = {c["name"] for c in inspector.get_columns(table)}
        if "is_sample" not in cols:
            op.add_column(
                table,
                sa.Column(
                    "is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")
                ),
            )

    # 2. Hộp thư giảng viên (teacher inbox) — thay TEACHER_INBOX in-memory.
    if "teacher_inbox_tickets" not in existing_tables:
        op.create_table(
            "teacher_inbox_tickets",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("course_id", sa.String(64), nullable=True),
            sa.Column(
                "assigned_teacher_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("status", sa.String(20), nullable=False, server_default="open"),
            sa.Column("question_text", sa.Text(), nullable=False),
            sa.Column("answer_text", sa.Text(), nullable=True),
            sa.Column(
                "answerer_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column("answered_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        )

    # 3. Quota hỏi AI theo ngày — thay DAILY_QUOTA_USAGE in-memory.
    if "ai_quota_usage" not in existing_tables:
        op.create_table(
            "ai_quota_usage",
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column("date", sa.String(10), primary_key=True),
            sa.Column("used", sa.Integer(), nullable=False, server_default="0"),
        )
    # 4. Cột GV xác minh câu trả lời diễn đàn (khớp mock frontend).
    if "forum_answers" in existing_tables:
        cols_fa = {c["name"] for c in inspector.get_columns("forum_answers")}
        if "is_teacher_verified" not in cols_fa:
            op.add_column(
                "forum_answers",
                sa.Column(
                    "is_teacher_verified",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.text("false"),
                ),
            )


def downgrade() -> None:
    op.drop_column("forum_answers", "is_teacher_verified")
    op.drop_table("ai_quota_usage")
    op.drop_table("teacher_inbox_tickets")
    for table in IS_SAMPLE_TABLES:
        op.drop_column(table, "is_sample")
