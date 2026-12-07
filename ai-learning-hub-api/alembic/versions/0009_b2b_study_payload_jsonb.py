"""0009 - Align study heartbeat payload with the JSONB model."""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column(
        "study_heartbeats",
        "payload",
        existing_type=sa.JSON(),
        type_=JSONB(),
        postgresql_using="payload::jsonb",
    )


def downgrade() -> None:
    op.alter_column(
        "study_heartbeats",
        "payload",
        existing_type=JSONB(),
        type_=sa.JSON(),
        postgresql_using="payload::json",
    )
