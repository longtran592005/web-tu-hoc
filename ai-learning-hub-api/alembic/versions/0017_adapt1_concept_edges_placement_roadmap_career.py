"""0017_adapt1_concept_edges_placement_roadmap_career

Revision ID: 0017
Revises: 0016
Create Date: 2026-11-20

Thêm các bảng phục vụ học thích ứng (ADAPT-1):
- concept_edges: quan hệ giữa các khái niệm (prerequisite, related, contains), có cờ is_sample
- concept_mastery: mức thành thạo và bằng chứng từng khái niệm theo người dùng
- placement_tests / placement_attempts / placement_results: bài kiểm tra đầu vào thích ứng
- roadmap_goals / roadmap_paths / roadmap_items: lộ trình học cá nhân hoá theo luật
- career_tracks / career_survey_questions / career_surveys / career_matches: cố vấn nghề nghiệp
- learning_events: nhật ký sự kiện học tập idempotent theo id
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0017"
down_revision: str | None = "0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. concept_edges
    if "concept_edges" not in existing_tables:
        op.create_table(
            "concept_edges",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("source_concept_id", sa.String(64), sa.ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False),
            sa.Column("target_concept_id", sa.String(64), sa.ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False),
            sa.Column("kind", sa.String(32), nullable=False, server_default="prerequisite"),
            sa.Column("label", sa.String(255), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("source_concept_id", "target_concept_id", "kind", name="uq_concept_edge_source_target_kind"),
        )
        op.create_index("ix_concept_edges_source", "concept_edges", ["source_concept_id"])
        op.create_index("ix_concept_edges_target", "concept_edges", ["target_concept_id"])

    # 2. concept_mastery
    if "concept_mastery" not in existing_tables:
        op.create_table(
            "concept_mastery",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("concept_id", sa.String(64), sa.ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False),
            sa.Column("level", sa.String(32), nullable=False, server_default="not-started"),
            sa.Column("score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("quiz_accuracy", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("quiz_attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("flashcard_retention", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("flashcard_reviews", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("coverage_ratio", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("placement_score", sa.Float(), nullable=True),
            sa.Column("last_activity_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("weak_signals", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("computed_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.UniqueConstraint("user_id", "concept_id", name="uq_concept_mastery_user_concept"),
        )
        op.create_index("ix_concept_mastery_user", "concept_mastery", ["user_id"])

    # 3. placement_tests
    if "placement_tests" not in existing_tables:
        op.create_table(
            "placement_tests",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("course_id", sa.String(64), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("estimated_minutes", sa.Integer(), nullable=False, server_default="20"),
            sa.Column("total_questions", sa.Integer(), nullable=False, server_default="10"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )

    # 4. placement_attempts
    if "placement_attempts" not in existing_tables:
        op.create_table(
            "placement_attempts",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("test_id", sa.String(64), sa.ForeignKey("placement_tests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("status", sa.String(32), nullable=False, server_default="in-progress"),
            sa.Column("current_question_id", sa.String(64), nullable=True),
            sa.Column("answers", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("remaining_seconds", sa.Integer(), nullable=False, server_default="1200"),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )
        op.create_index("ix_placement_attempts_user_test", "placement_attempts", ["user_id", "test_id"])

    # 5. placement_results
    if "placement_results" not in existing_tables:
        op.create_table(
            "placement_results",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("test_id", sa.String(64), sa.ForeignKey("placement_tests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("attempt_id", sa.String(64), nullable=True),
            sa.Column("score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("max_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("percentage", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("level", sa.String(32), nullable=False, server_default="basic"),
            sa.Column("topic_scores", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("weak_topics", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("strong_topics", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("weaknesses", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("estimated_total_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("recommended_weekly_minutes", sa.Integer(), nullable=False, server_default="120"),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )
        op.create_index("ix_placement_results_user_test", "placement_results", ["user_id", "test_id"])

    # 6. roadmap_goals
    if "roadmap_goals" not in existing_tables:
        op.create_table(
            "roadmap_goals",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("label", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("course_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("concept_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("skills", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("suggested_weekly_minutes", sa.Integer(), nullable=False, server_default="420"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )

    # 7. roadmap_paths
    if "roadmap_paths" not in existing_tables:
        op.create_table(
            "roadmap_paths",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("goal", sa.String(64), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("status", sa.String(32), nullable=False, server_default="active"),
            sa.Column("weekly_minutes", sa.Integer(), nullable=False, server_default="300"),
            sa.Column("start_date", sa.String(32), nullable=False),
            sa.Column("target_date", sa.String(32), nullable=True),
            sa.Column("total_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("completed_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("progress_percent", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("skills", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("placement_test_id", sa.String(64), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_roadmap_paths_user", "roadmap_paths", ["user_id"])

    # 8. roadmap_items
    if "roadmap_items" not in existing_tables:
        op.create_table(
            "roadmap_items",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("path_id", sa.String(64), sa.ForeignKey("roadmap_paths.id", ondelete="CASCADE"), nullable=False),
            sa.Column("milestone_week", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("milestone_title", sa.String(255), nullable=True),
            sa.Column("concept_id", sa.String(64), sa.ForeignKey("concepts.id", ondelete="SET NULL"), nullable=True),
            sa.Column("type", sa.String(32), nullable=False, server_default="document"),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("estimated_minutes", sa.Integer(), nullable=False, server_default="30"),
            sa.Column("status", sa.String(32), nullable=False, server_default="todo"),
            sa.Column("order_index", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("target_url", sa.String(512), nullable=True),
            sa.Column("resource_id", sa.String(64), nullable=True),
            sa.Column("course_id", sa.String(64), nullable=True),
            sa.Column("course_name", sa.String(255), nullable=True),
            sa.Column("reason", sa.Text(), nullable=True),
            sa.Column("addresses_weakness", sa.String(255), nullable=True),
            sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("required", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )
        op.create_index("ix_roadmap_items_path", "roadmap_items", ["path_id"])

    # 9. career_tracks
    if "career_tracks" not in existing_tables:
        op.create_table(
            "career_tracks",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("icon", sa.String(64), nullable=True),
            sa.Column("color_hex", sa.String(32), nullable=True),
            sa.Column("core_skills", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("salary_range", sa.String(255), nullable=True),
            sa.Column("demand_level", sa.String(32), nullable=False, server_default="high"),
            sa.Column("typical_roles", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("required_concept_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("order_index", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )

    # 10. career_survey_questions
    if "career_survey_questions" not in existing_tables:
        op.create_table(
            "career_survey_questions",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("question", sa.Text(), nullable=False),
            sa.Column("type", sa.String(32), nullable=False, server_default="single"),
            sa.Column("options", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("order_index", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )

    # 11. career_surveys
    if "career_surveys" not in existing_tables:
        op.create_table(
            "career_surveys",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False),
            sa.Column("status", sa.String(32), nullable=False, server_default="draft"),
            sa.Column("answers", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )
        op.create_index("ix_career_surveys_user", "career_surveys", ["user_id"])

    # 12. career_matches
    if "career_matches" not in existing_tables:
        op.create_table(
            "career_matches",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("track_id", sa.String(64), sa.ForeignKey("career_tracks.id", ondelete="CASCADE"), nullable=False),
            sa.Column("fit_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("interest_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("mastery_score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("reasons", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("missing_skills", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("user_id", "track_id", name="uq_career_match_user_track"),
        )
        op.create_index("ix_career_matches_user", "career_matches", ["user_id"])

    # 13. learning_events
    if "learning_events" not in existing_tables:
        op.create_table(
            "learning_events",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("type", sa.String(64), nullable=False),
            sa.Column("course_id", sa.String(64), nullable=True),
            sa.Column("concept_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
            sa.Column("minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
            sa.Column("processed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )
        op.create_index("ix_learning_events_user_occurred", "learning_events", ["user_id", "occurred_at"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "learning_events" in existing_tables:
        op.drop_table("learning_events")
    if "career_matches" in existing_tables:
        op.drop_table("career_matches")
    if "career_surveys" in existing_tables:
        op.drop_table("career_surveys")
    if "career_survey_questions" in existing_tables:
        op.drop_table("career_survey_questions")
    if "career_tracks" in existing_tables:
        op.drop_table("career_tracks")
    if "roadmap_items" in existing_tables:
        op.drop_table("roadmap_items")
    if "roadmap_paths" in existing_tables:
        op.drop_table("roadmap_paths")
    if "roadmap_goals" in existing_tables:
        op.drop_table("roadmap_goals")
    if "placement_results" in existing_tables:
        op.drop_table("placement_results")
    if "placement_attempts" in existing_tables:
        op.drop_table("placement_attempts")
    if "placement_tests" in existing_tables:
        op.drop_table("placement_tests")
    if "concept_mastery" in existing_tables:
        op.drop_table("concept_mastery")
    if "concept_edges" in existing_tables:
        op.drop_table("concept_edges")
