"""CUR-12b: Enable unaccent & pg_trgm extensions + immutable unaccent wrapper + GIN trigram indexes.

Revision ID: 0028
Revises: 0027
Create Date: 2026-12-02
"""

from __future__ import annotations

from alembic import op

revision = "0028"
down_revision = "0027"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent;")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm;")
    op.execute(
        """
        CREATE OR REPLACE FUNCTION alh_unaccent(text) RETURNS text AS $$
            SELECT lower(public.unaccent('public.unaccent', translate(coalesce($1, ''), 'đĐ', 'dD')));
        $$ LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT;
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_code_problems_search_trgm ON code_problems "
        "USING gin ((alh_unaccent(title) || ' ' || alh_unaccent(slug) || ' ' || alh_unaccent(coalesce(statement_md, ''))) gin_trgm_ops);"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_documents_search_trgm ON documents "
        "USING gin ((alh_unaccent(title) || ' ' || alh_unaccent(coalesce(description, ''))) gin_trgm_ops);"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_forum_questions_search_trgm ON forum_questions "
        "USING gin (alh_unaccent(title) gin_trgm_ops);"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_users_fullname_trgm ON users "
        "USING gin (alh_unaccent(full_name) gin_trgm_ops);"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_essay_assignments_search_trgm ON essay_assignments "
        "USING gin ((alh_unaccent(title) || ' ' || alh_unaccent(coalesce(description, ''))) gin_trgm_ops);"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_essay_assignments_search_trgm;")
    op.execute("DROP INDEX IF EXISTS ix_users_fullname_trgm;")
    op.execute("DROP INDEX IF EXISTS ix_forum_questions_search_trgm;")
    op.execute("DROP INDEX IF EXISTS ix_documents_search_trgm;")
    op.execute("DROP INDEX IF EXISTS ix_code_problems_search_trgm;")
    op.execute("DROP FUNCTION IF EXISTS alh_unaccent(text);")
