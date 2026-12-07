"""curriculum9: Curriculum management items and versions

Revision ID: 0026
Revises: 0025
Create Date: 2026-11-27
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0026"
down_revision = "0025"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    # 1. Expand audit_logs.target_id to VARCHAR(64) if needed
    if "audit_logs" in tables:
        audit_cols = {col["name"]: col for col in inspector.get_columns("audit_logs")}
        if "target_id" in audit_cols:
            col_type = audit_cols["target_id"]["type"]
            if hasattr(col_type, "length") and col_type.length and col_type.length < 64:
                op.alter_column(
                    "audit_logs",
                    "target_id",
                    existing_type=sa.String(length=col_type.length),
                    type_=sa.String(length=64),
                    nullable=True,
                )

    # 2. curriculum_items table
    if "curriculum_items" not in tables:
        op.create_table(
            "curriculum_items",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("module_code", sa.String(length=50), nullable=False),
            sa.Column("week_number", sa.Integer(), nullable=False),
            sa.Column("block_type", sa.String(length=20), nullable=False, server_default="learning"),
            sa.Column("item_type", sa.String(length=50), nullable=False),
            sa.Column("item_id", sa.String(length=100), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("ord", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("due_day_of_week", sa.Integer(), nullable=True),
            sa.Column("unlock_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("is_required", sa.Boolean(), nullable=False, server_default="true"),
            sa.Column("estimated_minutes", sa.Integer(), nullable=False, server_default="30"),
            sa.Column("custom_metadata", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="{}"),
            sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        )
        op.create_index(
            "ix_curriculum_items_module_week",
            "curriculum_items",
            ["module_code", "week_number"],
        )
        op.create_index(
            "ix_curriculum_items_block_type",
            "curriculum_items",
            ["block_type"],
        )

    # 3. curriculum_versions table
    if "curriculum_versions" not in tables:
        op.create_table(
            "curriculum_versions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("module_code", sa.String(length=50), nullable=False),
            sa.Column("version_number", sa.Integer(), nullable=False),
            sa.Column("snapshot_data", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
            sa.Column("changelog", sa.Text(), nullable=False, server_default=""),
            sa.Column("published_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("published_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
            sa.UniqueConstraint("module_code", "version_number", name="uq_curriculum_version"),
        )
        op.create_index(
            "ix_curriculum_versions_module_active",
            "curriculum_versions",
            ["module_code", "is_active"],
        )


def downgrade() -> None:
    op.drop_table("curriculum_versions")
    op.drop_table("curriculum_items")
