"""0007 - Remove the chapter foreign key to keep the migration graph acyclic."""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    foreign_keys = {constraint["name"] for constraint in inspector.get_foreign_keys("documents")}
    if "documents_chapter_id_fkey" in foreign_keys:
        op.drop_constraint("documents_chapter_id_fkey", "documents", type_="foreignkey")


def downgrade() -> None:
    op.create_foreign_key(
        "documents_chapter_id_fkey",
        "documents",
        "chapters",
        ["chapter_id"],
        ["id"],
        ondelete="SET NULL",
    )
