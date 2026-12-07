"""0006 - Associate official documents with chapters."""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    columns = {column["name"] for column in inspector.get_columns("documents")}
    if "chapter_id" not in columns:
        op.add_column("documents", sa.Column("chapter_id", sa.UUID(), nullable=True))
    indexes = {index["name"] for index in inspector.get_indexes("documents")}
    if "ix_documents_chapter_id" not in indexes:
        op.create_index("ix_documents_chapter_id", "documents", ["chapter_id"])


def downgrade() -> None:
    op.drop_index("ix_documents_chapter_id", table_name="documents")
    op.drop_column("documents", "chapter_id")
