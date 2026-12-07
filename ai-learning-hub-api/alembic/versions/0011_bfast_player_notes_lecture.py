"""0011 - B-FAST Slice A: Player notes, favorites, and lecture notes."""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    existing = set(sa.inspect(op.get_bind()).get_table_names())

    if "document_favorites" not in existing:
        op.create_table(
            "document_favorites",
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column(
                "document_id",
                sa.String(64),
                sa.ForeignKey("documents.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )

    if "document_notes" not in existing:
        op.create_table(
            "document_notes",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column(
                "user_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column(
                "document_id",
                sa.String(64),
                sa.ForeignKey("documents.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("timestamp_seconds", sa.Float(), nullable=True),
            sa.Column("page_number", sa.Integer(), nullable=True),
            sa.Column("selected_text", sa.Text(), nullable=True),
            sa.Column("color", sa.String(30), nullable=False, server_default="yellow"),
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

    if "lecture_notes" not in existing:
        op.create_table(
            "lecture_notes",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column(
                "document_id",
                sa.String(64),
                sa.ForeignKey("documents.id", ondelete="CASCADE"),
                nullable=False,
                unique=True,
                index=True,
            ),
            sa.Column(
                "author_id",
                sa.UUID(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("title", sa.String(255), nullable=False, server_default="Bài giảng"),
            sa.Column("content_markdown", sa.Text(), nullable=False, server_default=""),
            sa.Column("content_html", sa.Text(), nullable=False, server_default=""),
            sa.Column("status", sa.String(20), nullable=False, server_default="draft"),
            sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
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

    if "lecture_note_versions" not in existing:
        op.create_table(
            "lecture_note_versions",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column(
                "lecture_note_id",
                sa.UUID(),
                sa.ForeignKey("lecture_notes.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            sa.Column("version_number", sa.Integer(), nullable=False),
            sa.Column("content_markdown", sa.Text(), nullable=False),
            sa.Column("content_html", sa.Text(), nullable=False),
            sa.Column("change_summary", sa.String(255), nullable=True),
            sa.Column(
                "created_by",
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
        )


def downgrade() -> None:
    op.drop_table("lecture_note_versions")
    op.drop_table("lecture_notes")
    op.drop_table("document_notes")
    op.drop_table("document_favorites")
