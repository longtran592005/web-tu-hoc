"""0004 - B2a document tags and Vietnamese accent-insensitive search."""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    inspector = sa.inspect(op.get_bind())
    columns = {column["name"] for column in inspector.get_columns("documents")}
    if "tags" not in columns:
        op.add_column("documents", sa.Column("tags", sa.JSON(), nullable=True))
    indexes = {index["name"] for index in inspector.get_indexes("documents")}
    if "ix_documents_title_trgm" not in indexes:
        op.create_index(
            "ix_documents_title_trgm",
            "documents",
            ["title"],
            postgresql_using="gin",
            postgresql_ops={"title": "gin_trgm_ops"},
        )


def downgrade() -> None:
    op.drop_index("ix_documents_title_trgm", table_name="documents")
    op.drop_column("documents", "tags")
