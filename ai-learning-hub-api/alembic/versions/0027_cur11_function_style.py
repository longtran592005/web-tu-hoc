"""CUR-11a: function-style code problems.

Adds function_name, params, return_type, style, signature_by_lang to code_problems;
adds args_json, expected_json to code_test_cases.
Idempotent: checks column existence before adding.
"""

import sqlalchemy as sa
from alembic import op

revision = "0027"
down_revision = "0026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # --- code_problems ---
    cp_cols = {col["name"] for col in inspector.get_columns("code_problems")}

    if "function_name" not in cp_cols:
        op.add_column("code_problems", sa.Column("function_name", sa.String(64), server_default="solve", nullable=True))
    if "params" not in cp_cols:
        op.add_column("code_problems", sa.Column("params", sa.JSON(), nullable=True))
    if "return_type" not in cp_cols:
        op.add_column("code_problems", sa.Column("return_type", sa.String(64), server_default="int", nullable=True))
    if "style" not in cp_cols:
        op.add_column("code_problems", sa.Column("style", sa.String(16), server_default="legacy_stdin", nullable=False))
    if "signature_by_lang" not in cp_cols:
        op.add_column("code_problems", sa.Column("signature_by_lang", sa.JSON(), nullable=True))

    # --- code_test_cases ---
    tc_cols = {col["name"] for col in inspector.get_columns("code_test_cases")}

    if "args_json" not in tc_cols:
        op.add_column("code_test_cases", sa.Column("args_json", sa.JSON(), nullable=True))
    if "expected_json" not in tc_cols:
        op.add_column("code_test_cases", sa.Column("expected_json", sa.JSON(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    tc_cols = {col["name"] for col in inspector.get_columns("code_test_cases")}
    if "expected_json" in tc_cols:
        op.drop_column("code_test_cases", "expected_json")
    if "args_json" in tc_cols:
        op.drop_column("code_test_cases", "args_json")

    cp_cols = {col["name"] for col in inspector.get_columns("code_problems")}
    for col in ("signature_by_lang", "style", "return_type", "params", "function_name"):
        if col in cp_cols:
            op.drop_column("code_problems", col)
