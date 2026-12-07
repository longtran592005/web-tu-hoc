"""0016 - AI-1: AI Usage Logs, Semantic Cache, RAG Gold Questions, SUS Surveys.

Thêm các bảng phục vụ:
- `ai_usage_logs`: Lưu nhật ký phân luồng, token, chi phí, độ trễ (KHÔNG LƯU NỘI DUNG).
- `ai_cache`: Bộ nhớ đệm ngữ nghĩa chia sẻ câu hỏi thường gặp giữa các sinh viên.
- `rag_gold_questions`: Tập 64 câu hỏi vàng đánh giá thực nghiệm RAG.
- `sus_surveys`: Khảo sát trải nghiệm SUS Brooke 1986 ẩn danh.
- Cột mở rộng trên `rag_evaluations`: config_snapshot, results_summary, details, is_sample.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0016"
down_revision: str | None = "0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. Bảng ai_usage_logs
    if "ai_usage_logs" not in existing_tables:
        op.create_table(
            "ai_usage_logs",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("course_id", sa.String(64), nullable=True),
            sa.Column("route", sa.String(64), nullable=False),
            sa.Column("origin", sa.String(64), nullable=False),
            sa.Column("model", sa.String(64), nullable=False),
            sa.Column("tokens_in", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("tokens_out", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("latency_ms", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("cache_hit", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("billed", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("cost_usd", sa.Float(), nullable=False, server_default=sa.text("0.0")),
            sa.Column("conversation_id", sa.String(64), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_ai_usage_logs_user_id", "ai_usage_logs", ["user_id"])
        op.create_index("ix_ai_usage_logs_course_id", "ai_usage_logs", ["course_id"])
        op.create_index("ix_ai_usage_logs_created_at", "ai_usage_logs", ["created_at"])
        op.create_index("ix_ai_usage_logs_conversation_id", "ai_usage_logs", ["conversation_id"])

    # 2. Bảng ai_cache
    if "ai_cache" not in existing_tables:
        op.create_table(
            "ai_cache",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("course_id", sa.String(64), nullable=True),
            sa.Column("document_id", sa.String(64), nullable=True),
            sa.Column("question_normalized", sa.Text(), nullable=False),
            sa.Column("question_raw", sa.Text(), nullable=False),
            sa.Column("answer", sa.Text(), nullable=False),
            sa.Column("citations", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("tokens_saved", sa.Integer(), nullable=False, server_default=sa.text("1000")),
            sa.Column("hit_count", sa.Integer(), nullable=False, server_default=sa.text("1")),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("last_hit_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_ai_cache_question_normalized", "ai_cache", ["question_normalized"])
        op.create_index("ix_ai_cache_course_id", "ai_cache", ["course_id"])
        op.create_index("ix_ai_cache_document_id", "ai_cache", ["document_id"])

    # 3. Bảng rag_gold_questions
    if "rag_gold_questions" not in existing_tables:
        op.create_table(
            "rag_gold_questions",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("category", sa.String(32), nullable=False),
            sa.Column("corpus_type", sa.String(32), nullable=False),
            sa.Column("refusal_type", sa.String(32), nullable=False),
            sa.Column("question", sa.Text(), nullable=False),
            sa.Column("expected_behavior", sa.String(32), nullable=False),
            sa.Column("course_id", sa.String(64), nullable=True),
            sa.Column("expected_source", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
            sa.Column("expected_keywords", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("expected_answer_summary", sa.Text(), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_rag_gold_questions_category", "rag_gold_questions", ["category"])
        op.create_index("ix_rag_gold_questions_corpus_type", "rag_gold_questions", ["corpus_type"])

    # 4. Bảng sus_surveys
    if "sus_surveys" not in existing_tables:
        op.create_table(
            "sus_surveys",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id_hash", sa.String(64), nullable=False),
            sa.Column("role", sa.String(20), nullable=False, server_default="student"),
            sa.Column("q1", sa.Integer(), nullable=False),
            sa.Column("q2", sa.Integer(), nullable=False),
            sa.Column("q3", sa.Integer(), nullable=False),
            sa.Column("q4", sa.Integer(), nullable=False),
            sa.Column("q5", sa.Integer(), nullable=False),
            sa.Column("q6", sa.Integer(), nullable=False),
            sa.Column("q7", sa.Integer(), nullable=False),
            sa.Column("q8", sa.Integer(), nullable=False),
            sa.Column("q9", sa.Integer(), nullable=False),
            sa.Column("q10", sa.Integer(), nullable=False),
            sa.Column("q_open1", sa.Text(), nullable=True),
            sa.Column("q_open2", sa.Text(), nullable=True),
            sa.Column("q_open3", sa.Text(), nullable=True),
            sa.Column("score", sa.Float(), nullable=False),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_sus_surveys_user_id_hash", "sus_surveys", ["user_id_hash"])

    # 5. Mở rộng rag_evaluations
    if "rag_evaluations" in existing_tables:
        eval_cols = {c["name"] for c in inspector.get_columns("rag_evaluations")}
        if "config_snapshot" not in eval_cols:
            op.add_column("rag_evaluations", sa.Column("config_snapshot", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
        if "results_summary" not in eval_cols:
            op.add_column("rag_evaluations", sa.Column("results_summary", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
        if "details" not in eval_cols:
            op.add_column("rag_evaluations", sa.Column("details", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
        if "is_sample" not in eval_cols:
            op.add_column("rag_evaluations", sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("false")))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "rag_evaluations" in existing_tables:
        eval_cols = {c["name"] for c in inspector.get_columns("rag_evaluations")}
        if "is_sample" in eval_cols:
            op.drop_column("rag_evaluations", "is_sample")
        if "details" in eval_cols:
            op.drop_column("rag_evaluations", "details")
        if "results_summary" in eval_cols:
            op.drop_column("rag_evaluations", "results_summary")
        if "config_snapshot" in eval_cols:
            op.drop_column("rag_evaluations", "config_snapshot")

    if "sus_surveys" in existing_tables:
        op.drop_table("sus_surveys")
    if "rag_gold_questions" in existing_tables:
        op.drop_table("rag_gold_questions")
    if "ai_cache" in existing_tables:
        op.drop_table("ai_cache")
    if "ai_usage_logs" in existing_tables:
        op.drop_table("ai_usage_logs")
