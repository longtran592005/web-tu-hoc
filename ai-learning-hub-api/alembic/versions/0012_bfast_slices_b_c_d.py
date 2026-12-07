"""0012 - B-FAST Slices B, C, D: Flashcards, Quiz, AI Chat, Forum, Gamification."""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    existing = set(sa.inspect(op.get_bind()).get_table_names())

    # 1. Flashcard Decks
    if "flashcard_decks" not in existing:
        op.create_table(
            "flashcard_decks",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column(
                "course_id",
                sa.String(64),
                sa.ForeignKey("courses.id", ondelete="SET NULL"),
                nullable=True,
                index=True,
            ),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("color_hex", sa.String(16), nullable=False, server_default="#2563EB"),
            sa.Column(
                "tags", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"
            ),
            sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column(
                "source_document_id",
                sa.String(64),
                sa.ForeignKey("documents.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 2. Flashcards
    if "flashcards" not in existing:
        op.create_table(
            "flashcards",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column(
                "deck_id",
                sa.String(64),
                sa.ForeignKey("flashcard_decks.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("front", sa.Text(), nullable=False),
            sa.Column("back", sa.Text(), nullable=False),
            sa.Column("hint", sa.Text(), nullable=True),
            sa.Column("ease_factor", sa.Float(), nullable=False, server_default="2.5"),
            sa.Column("repetitions", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("interval_days", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("due_date", sa.String(10), nullable=True, index=True),
            sa.Column("lapses", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("total_reviews", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("correct_reviews", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("suspended", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 3. Flashcard Reviews
    if "flashcard_reviews" not in existing:
        op.create_table(
            "flashcard_reviews",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column(
                "card_id",
                sa.String(64),
                sa.ForeignKey("flashcards.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column(
                "deck_id",
                sa.String(64),
                sa.ForeignKey("flashcard_decks.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("rating", sa.Integer(), nullable=False),
            sa.Column("ease_factor", sa.Float(), nullable=False),
            sa.Column("interval_days", sa.Integer(), nullable=False),
            sa.Column(
                "reviewed_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 4. Quiz Questions
    if "quiz_questions" not in existing:
        op.create_table(
            "quiz_questions",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("quiz_id", sa.String(64), nullable=False, index=True),
            sa.Column(
                "course_id",
                sa.String(64),
                sa.ForeignKey("courses.id", ondelete="SET NULL"),
                nullable=True,
                index=True,
            ),
            sa.Column("chapter_id", sa.String(64), nullable=True),
            sa.Column("chapter_title", sa.String(255), nullable=True),
            sa.Column("concept_id", sa.String(64), nullable=True),
            sa.Column("topic", sa.String(255), nullable=True),
            sa.Column("difficulty", sa.String(16), nullable=False, server_default="medium"),
            sa.Column("type", sa.String(32), nullable=False, server_default="single-choice"),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("code_snippet", sa.Text(), nullable=True),
            sa.Column("code_language", sa.String(32), nullable=True),
            sa.Column(
                "options",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default="[]",
            ),
            sa.Column("correct_answer_text", sa.Text(), nullable=True),
            sa.Column("explanation", sa.Text(), nullable=False, server_default=""),
            sa.Column("points", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("suggested_seconds", sa.Integer(), nullable=False, server_default="60"),
            sa.Column("created_by", sa.String(32), nullable=False, server_default="teacher"),
            sa.Column("approved", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 5. Quiz Attempts
    if "quiz_attempts" not in existing:
        op.create_table(
            "quiz_attempts",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("course_id", sa.String(64), nullable=True, index=True),
            sa.Column("bank_id", sa.String(64), nullable=True),
            sa.Column("mode", sa.String(16), nullable=False, server_default="practice"),
            sa.Column("total_questions", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("score", sa.Float(), nullable=False, server_default="0"),
            sa.Column("max_score", sa.Float(), nullable=False, server_default="0"),
            sa.Column("time_spent_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("time_limit_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column(
                "is_completed", sa.Boolean(), nullable=False, server_default=sa.text("false")
            ),
            sa.Column(
                "started_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column(
                "answers",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default="[]",
            ),
        )

    # 6. Quiz Drafts
    if "quiz_drafts" not in existing:
        op.create_table(
            "quiz_drafts",
            sa.Column("attempt_id", sa.String(64), primary_key=True),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column(
                "answers",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default="{}",
            ),
            sa.Column("current_index", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("remaining_seconds", sa.Integer(), nullable=False, server_default="0"),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 7. Quiz Review Items
    if "quiz_review_items" not in existing:
        op.create_table(
            "quiz_review_items",
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column(
                "question_id",
                sa.String(64),
                sa.ForeignKey("quiz_questions.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 8. AI Conversations
    if "ai_conversations" not in existing:
        op.create_table(
            "ai_conversations",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("title", sa.String(255), nullable=False, server_default="Hội thoại mới"),
            sa.Column("course_id", sa.String(64), nullable=True),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 9. AI Messages
    if "ai_messages" not in existing:
        op.create_table(
            "ai_messages",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column(
                "conversation_id",
                sa.String(64),
                sa.ForeignKey("ai_conversations.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("role", sa.String(16), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column(
                "citations",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default="[]",
            ),
            sa.Column("is_faq", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 10. Forum Questions
    if "forum_questions" not in existing:
        op.create_table(
            "forum_questions",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column(
                "course_id",
                sa.String(64),
                sa.ForeignKey("courses.id", ondelete="SET NULL"),
                nullable=True,
                index=True,
            ),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("content_markdown", sa.Text(), nullable=False),
            sa.Column("content_html", sa.Text(), nullable=False),
            sa.Column(
                "tags", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="[]"
            ),
            sa.Column("view_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("accepted_answer_id", sa.String(64), nullable=True),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 11. Forum Answers
    if "forum_answers" not in existing:
        op.create_table(
            "forum_answers",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column(
                "question_id",
                sa.String(64),
                sa.ForeignKey("forum_questions.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("content_markdown", sa.Text(), nullable=False),
            sa.Column("content_html", sa.Text(), nullable=False),
            sa.Column("is_accepted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column(
                "is_ai_generated", sa.Boolean(), nullable=False, server_default=sa.text("false")
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    # 12. Forum Votes
    if "forum_votes" not in existing:
        op.create_table(
            "forum_votes",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column(
                "user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
            ),
            sa.Column("target_type", sa.String(16), nullable=False),
            sa.Column("target_id", sa.String(64), nullable=False, index=True),
            sa.Column("value", sa.Integer(), nullable=False, server_default="1"),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.UniqueConstraint(
                "user_id", "target_type", "target_id", name="uq_forum_votes_user_target"
            ),
        )

    # 13. Gamification
    if "user_gamification" not in existing:
        op.create_table(
            "user_gamification",
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column("xp", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("level", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("streak_days", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("last_activity_date", sa.String(10), nullable=True),
            sa.Column(
                "daily_xp",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default="{}",
            ),
            sa.Column(
                "is_anonymous", sa.Boolean(), nullable=False, server_default=sa.text("false")
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )


def downgrade() -> None:
    op.drop_table("user_gamification")
    op.drop_table("forum_votes")
    op.drop_table("forum_answers")
    op.drop_table("forum_questions")
    op.drop_table("ai_messages")
    op.drop_table("ai_conversations")
    op.drop_table("quiz_review_items")
    op.drop_table("quiz_drafts")
    op.drop_table("quiz_attempts")
    op.drop_table("quiz_questions")
    op.drop_table("flashcard_reviews")
    op.drop_table("flashcards")
    op.drop_table("flashcard_decks")
