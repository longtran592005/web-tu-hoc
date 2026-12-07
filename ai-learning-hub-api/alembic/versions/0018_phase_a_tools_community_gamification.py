"""0018_phase_a_tools_community_gamification

Revision ID: 0018
Revises: 0017
Create Date: 2026-11-22

Thêm các bảng phục vụ Phase A (Công cụ cá nhân + Cộng đồng học tập + Gamification):
- personal_notes: Ghi chú cá nhân (Markdown, phân loại, tìm kiếm, xuất Markdown)
- calendar_events: Sự kiện lịch học & deadline (chuẩn RFC 5545, gom bài tập/thi)
- study_groups / study_group_members / study_group_messages: Nhóm học tập, thảo luận, ghép đôi
- pomodoro_settings / pomodoro_sessions: Cài đặt và phiên học Pomodoro chống cộng đúp
- search_history: Lịch sử tìm kiếm toàn cục
- contributions / contribution_ratings: Đóng góp học liệu cộng đồng & giảng viên duyệt
- user_quest_claims: Lịch sử nhận thưởng nhiệm vụ chống nhận đúp
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0018"
down_revision: str | None = "0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. personal_notes
    if "personal_notes" not in existing_tables:
        op.create_table(
            "personal_notes",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("target_type", sa.String(50), nullable=False, server_default="general"),
            sa.Column("target_id", sa.String(255), nullable=True),
            sa.Column("target_title", sa.String(255), nullable=True),
            sa.Column("course_id", sa.String(100), nullable=True),
            sa.Column("course_name", sa.String(255), nullable=True),
            sa.Column("position", sa.Float(), nullable=True),
            sa.Column("position_label", sa.String(100), nullable=True),
            sa.Column("highlighted_text", sa.Text(), nullable=True),
            sa.Column("tags", postgresql.JSONB(), nullable=False, server_default="[]"),
            sa.Column("color", sa.String(30), nullable=False, server_default="yellow"),
            sa.Column("pinned", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("word_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_personal_notes_user_id", "personal_notes", ["user_id"])

    # 2. calendar_events
    if "calendar_events" not in existing_tables:
        op.create_table(
            "calendar_events",
            sa.Column("id", sa.String(100), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("type", sa.String(50), nullable=False, server_default="personal"),
            sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("all_day", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("course_id", sa.String(100), nullable=True),
            sa.Column("course_name", sa.String(255), nullable=True),
            sa.Column("color_hex", sa.String(30), nullable=False, server_default="#3B82F6"),
            sa.Column("location", sa.String(255), nullable=True),
            sa.Column("resource_id", sa.String(100), nullable=True),
            sa.Column("resource_type", sa.String(50), nullable=True),
            sa.Column("reminder_minutes", postgresql.JSONB(), nullable=False, server_default="[]"),
            sa.Column("completed", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("priority", sa.String(20), nullable=False, server_default="normal"),
            sa.Column("created_by", sa.String(20), nullable=False, server_default="user"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_calendar_events_user_id", "calendar_events", ["user_id"])

    # 3. study_groups
    if "study_groups" not in existing_tables:
        op.create_table(
            "study_groups",
            sa.Column("id", sa.String(100), primary_key=True),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=False, server_default=""),
            sa.Column("course_id", sa.String(100), nullable=False),
            sa.Column("course_name", sa.String(255), nullable=False),
            sa.Column("course_short_name", sa.String(50), nullable=False, server_default=""),
            sa.Column("level", sa.String(50), nullable=False, server_default="all"),
            sa.Column("tags", postgresql.JSONB(), nullable=False, server_default="[]"),
            sa.Column("max_members", sa.Integer(), nullable=False, server_default="10"),
            sa.Column("meeting_schedule", sa.String(255), nullable=False, server_default=""),
            sa.Column("meeting_platform", sa.String(50), nullable=False, server_default="google-meet"),
            sa.Column("meeting_url", sa.String(255), nullable=True),
            sa.Column("avatar_url", sa.String(255), nullable=True),
            sa.Column("is_private", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("leader_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_study_groups_leader_id", "study_groups", ["leader_id"])

    # 4. study_group_members
    if "study_group_members" not in existing_tables:
        op.create_table(
            "study_group_members",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("group_id", sa.String(100), sa.ForeignKey("study_groups.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("role", sa.String(20), nullable=False, server_default="member"),
            sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("last_read_at", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("group_id", "user_id", name="uq_study_group_members_group_user"),
        )
        op.create_index("ix_study_group_members_group_id", "study_group_members", ["group_id"])
        op.create_index("ix_study_group_members_user_id", "study_group_members", ["user_id"])

    # 5. study_group_messages
    if "study_group_messages" not in existing_tables:
        op.create_table(
            "study_group_messages",
            sa.Column("id", sa.String(100), primary_key=True),
            sa.Column("group_id", sa.String(100), sa.ForeignKey("study_groups.id", ondelete="CASCADE"), nullable=False),
            sa.Column("author_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_study_group_messages_group_id", "study_group_messages", ["group_id"])
        op.create_index("ix_study_group_messages_author_id", "study_group_messages", ["author_id"])

    # 6. pomodoro_settings
    if "pomodoro_settings" not in existing_tables:
        op.create_table(
            "pomodoro_settings",
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("focus_minutes", sa.Integer(), nullable=False, server_default="25"),
            sa.Column("break_minutes", sa.Integer(), nullable=False, server_default="5"),
            sa.Column("long_break_minutes", sa.Integer(), nullable=False, server_default="15"),
            sa.Column("sessions_before_long_break", sa.Integer(), nullable=False, server_default="4"),
            sa.Column("auto_start_break", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("auto_start_focus", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("sound_enabled", sa.Boolean(), nullable=False, server_default="true"),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # 7. pomodoro_sessions
    if "pomodoro_sessions" not in existing_tables:
        op.create_table(
            "pomodoro_sessions",
            sa.Column("id", sa.String(100), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("task_label", sa.String(255), nullable=False),
            sa.Column("mode", sa.String(50), nullable=False, server_default="focus"),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("ended_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("planned_minutes", sa.Integer(), nullable=False, server_default="25"),
            sa.Column("actual_minutes", sa.Integer(), nullable=False, server_default="25"),
            sa.Column("completed", sa.Boolean(), nullable=False, server_default="true"),
            sa.Column("pause_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("course_id", sa.String(100), nullable=True),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_pomodoro_sessions_user_id", "pomodoro_sessions", ["user_id"])

    # 8. search_history
    if "search_history" not in existing_tables:
        op.create_table(
            "search_history",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("query", sa.String(255), nullable=False),
            sa.Column("result_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_search_history_user_id", "search_history", ["user_id"])

    # 9. contributions
    if "contributions" not in existing_tables:
        op.create_table(
            "contributions",
            sa.Column("id", sa.String(100), primary_key=True),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("description", sa.Text(), nullable=False, server_default=""),
            sa.Column("course_id", sa.String(100), nullable=False),
            sa.Column("course_name", sa.String(255), nullable=False),
            sa.Column("resource_type", sa.String(50), nullable=False, server_default="document"),
            sa.Column("tags", postgresql.JSONB(), nullable=False, server_default="[]"),
            sa.Column("file_url", sa.String(500), nullable=True),
            sa.Column("external_url", sa.String(500), nullable=True),
            sa.Column("status", sa.String(30), nullable=False, server_default="pending"),
            sa.Column("contributor_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("reviewer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("review_note", sa.Text(), nullable=True),
            sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("rating_average", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("rating_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("is_sample", sa.Boolean(), nullable=False, server_default="false"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_contributions_contributor_id", "contributions", ["contributor_id"])

    # 10. contribution_ratings
    if "contribution_ratings" not in existing_tables:
        op.create_table(
            "contribution_ratings",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("contribution_id", sa.String(100), sa.ForeignKey("contributions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("stars", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("contribution_id", "user_id", name="uq_contribution_ratings_contrib_user"),
        )
        op.create_index("ix_contribution_ratings_contribution_id", "contribution_ratings", ["contribution_id"])
        op.create_index("ix_contribution_ratings_user_id", "contribution_ratings", ["user_id"])

    # 11. user_quest_claims
    if "user_quest_claims" not in existing_tables:
        op.create_table(
            "user_quest_claims",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("quest_id", sa.String(100), nullable=False),
            sa.Column("claimed_date", sa.String(10), nullable=False),
            sa.Column("xp_earned", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("quota_earned", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("user_id", "quest_id", "claimed_date", name="uq_user_quest_claims_user_quest_date"),
        )
        op.create_index("ix_user_quest_claims_user_id", "user_quest_claims", ["user_id"])


def downgrade() -> None:
    op.drop_table("user_quest_claims")
    op.drop_table("contribution_ratings")
    op.drop_table("contributions")
    op.drop_table("search_history")
    op.drop_table("pomodoro_sessions")
    op.drop_table("pomodoro_settings")
    op.drop_table("study_group_messages")
    op.drop_table("study_group_members")
    op.drop_table("study_groups")
    op.drop_table("calendar_events")
    op.drop_table("personal_notes")
