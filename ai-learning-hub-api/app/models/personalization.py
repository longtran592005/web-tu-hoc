"""Mô hình dữ liệu Cá nhân hóa (CUR-16 Waves 1–3): Learner Model, Adaptive Engine, Content."""

from __future__ import annotations

import datetime
import uuid
from typing import Any

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.models import Base, default_uuid


class LearnerConceptState(Base):
    """Trạng thái thành thạo xác suất (BKT + Elo + độ tin cậy) theo từng khái niệm."""

    __tablename__ = "learner_concept_states"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    concept_id: Mapped[str] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False
    )
    p_know: Mapped[float] = mapped_column(Float, default=0.2, nullable=False)
    p_learn: Mapped[float] = mapped_column(Float, default=0.15, nullable=False)
    p_slip: Mapped[float] = mapped_column(Float, default=0.10, nullable=False)
    p_guess: Mapped[float] = mapped_column(Float, default=0.20, nullable=False)
    elo_rating: Mapped[float] = mapped_column(Float, default=1000.0, nullable=False)
    elo_rd: Mapped[float] = mapped_column(Float, default=350.0, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, default=0.1, nullable=False)
    confidence_label: Mapped[str] = mapped_column(String(16), default="low", nullable=False)
    observation_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    source_types: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    stability_days: Mapped[float] = mapped_column(Float, default=7.0, nullable=False)
    last_practiced_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    model_version: Mapped[str] = mapped_column(String(32), default="bkt-elo-v1", nullable=False)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("user_id", "concept_id", name="uq_learner_concept_state_user_concept"),
        Index("ix_learner_concept_states_user", "user_id"),
        Index("ix_learner_concept_states_user_pknow", "user_id", "p_know"),
    )


class LearnerConceptHistory(Base):
    """Nhật ký append-only thay đổi thành thạo khái niệm (dùng cho biểu đồ & AUC offline)."""

    __tablename__ = "learner_concept_history"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    concept_id: Mapped[str] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False
    )
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    source_id: Mapped[str] = mapped_column(String(128), nullable=False)
    observed_correct: Mapped[float] = mapped_column(Float, nullable=False)
    predicted_p_know: Mapped[float] = mapped_column(Float, nullable=False)
    p_know_after: Mapped[float] = mapped_column(Float, nullable=False)
    elo_before: Mapped[float] = mapped_column(Float, default=1000.0, nullable=False)
    elo_after: Mapped[float] = mapped_column(Float, default=1000.0, nullable=False)
    delta_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "concept_id",
            "event_type",
            "source_id",
            name="uq_learner_history_idempotent",
        ),
        Index("ix_learner_concept_history_user_created", "user_id", "created_at"),
        Index("ix_learner_concept_history_user_concept", "user_id", "concept_id"),
    )


class LearnerBehaviorProfile(Base):
    """Hồ sơ hành vi học tập (không dán nhãn người dùng, chỉ dùng gợi ý thời điểm/độ dài)."""

    __tablename__ = "learner_behavior_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    preferred_hours_hist: Mapped[list[int]] = mapped_column(JSONB, default=list, nullable=False)
    avg_session_minutes: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    completion_rate: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    avg_response_seconds: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    abandon_rate: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    modality_completion: Mapped[dict[str, Any]] = mapped_column(
        JSONB, default=dict, nullable=False
    )
    active_days_30d: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class LearnerGoal(Base):
    """Mục tiêu và ràng buộc học tập cá nhân hóa (đầu vào cho bộ lập kế hoạch & NBA)."""

    __tablename__ = "learner_goals"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    goal_type: Mapped[str] = mapped_column(String(32), default="pass_course", nullable=False)
    target_role: Mapped[str | None] = mapped_column(String(120), nullable=True)
    target_track_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    target_course_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    weekly_hours: Mapped[int] = mapped_column(Integer, default=6, nullable=False)
    deadline_date: Mapped[datetime.date | None] = mapped_column(Date, nullable=True)
    self_level: Mapped[str] = mapped_column(String(24), default="beginner", nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(16), default="vi", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (Index("ix_learner_goals_user_active", "user_id", "is_active"),)


class AdaptiveRecommendation(Base):
    """Đề xuất thích ứng (Việc nên làm tiếp theo, ôn tập, đổi học liệu) kèm lý do (B1, F2)."""

    __tablename__ = "adaptive_recommendations"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    target_type: Mapped[str] = mapped_column(String(40), nullable=False)
    target_id: Mapped[str] = mapped_column(String(128), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    reason_text: Mapped[str] = mapped_column(Text, nullable=False)
    reason_factors: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    priority_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    action_payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    user_feedback_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    snoozed_until: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    expires_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    decided_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("ix_adaptive_recs_user_status", "user_id", "status"),
        Index("ix_adaptive_recs_user_target", "user_id", "kind", "target_id"),
    )


class RoadmapAdaptation(Base):
    """Đề xuất thay đổi lộ trình sống (bỏ qua động, chèn bài bù, dời lịch) — B2."""

    __tablename__ = "roadmap_adaptations"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    enrollment_id: Mapped[uuid.UUID] = mapped_column(nullable=False)
    adaptation_type: Mapped[str] = mapped_column(String(40), nullable=False)
    before_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    after_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    reason_text: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="proposed", nullable=False)
    decided_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("ix_roadmap_adaptations_user_enrollment", "user_id", "enrollment_id"),
    )


class ResourceEffectivenessStat(Base):
    """Hiệu quả quan sát được của từng bộ học liệu (ẩn danh, không dùng VARK) — B3."""

    __tablename__ = "resource_effectiveness_stats"

    resource_set_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    module_code: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    avg_duration_minutes: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    sample_size: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    avg_quiz_gain: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    completion_rate: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class ItemIrtParams(Base):
    """Tham số IRT 2PL & Elo song song cho câu quiz / bài code (C1, C2)."""

    __tablename__ = "item_irt_params"

    item_type: Mapped[str] = mapped_column(String(16), primary_key=True)
    item_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    difficulty_b: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    discrimination_a: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    elo_rating: Mapped[float] = mapped_column(Float, default=1000.0, nullable=False)
    exposure_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct_rate: Mapped[float] = mapped_column(Float, default=0.5, nullable=False)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class QuestionMisconception(Base):
    """Ánh xạ phương án nhiễu câu trắc nghiệm sang hiểu nhầm cụ thể (C4)."""

    __tablename__ = "question_misconceptions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    question_id: Mapped[str] = mapped_column(
        ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    option_key: Mapped[str] = mapped_column(String(64), nullable=False)
    misconception_code: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(255), nullable=False)
    remediation_concept_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    remediation_tip: Mapped[str | None] = mapped_column(Text, nullable=True)

    __table_args__ = (
        UniqueConstraint("question_id", "option_key", name="uq_question_misconception_opt"),
    )


class LearnerErrorPattern(Base):
    """Mẫu lỗi / hiểu nhầm lặp lại của người học (C4)."""

    __tablename__ = "learner_error_patterns"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    concept_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    domain: Mapped[str] = mapped_column(String(16), default="code", nullable=False)
    error_code: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    remediation_tip: Mapped[str | None] = mapped_column(Text, nullable=True)
    count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    last_seen_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    resolved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "domain", "error_code", name="uq_learner_error_pattern"),
    )


class GeneratedVariantItem(Base):
    """Biến thể bài tập sinh theo độ khó người dùng & đã qua kiểm chứng tự động (C5)."""

    __tablename__ = "generated_variant_items"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    base_item_type: Mapped[str] = mapped_column(String(24), nullable=False)
    base_item_id: Mapped[str] = mapped_column(String(128), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    concept_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    target_difficulty: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    content_json: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    verifier_status: Mapped[str] = mapped_column(String(16), default="pending", nullable=False)
    verifier_log: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class WeeklyReflection(Base):
    """Đối thoại phản tư hàng tuần (D4)."""

    __tablename__ = "weekly_reflections"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    week_start: Mapped[datetime.date] = mapped_column(Date, nullable=False)
    summary_json: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    user_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("user_id", "week_start", name="uq_weekly_reflection_user_week"),
    )


class ExperimentAssignment(Base):
    """Phân nhóm thực nghiệm A/B (control_fixed vs treatment_adaptive) — Wave 6."""

    __tablename__ = "experiment_assignments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    experiment_key: Mapped[str] = mapped_column(String(64), nullable=False)
    arm: Mapped[str] = mapped_column(String(32), nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    assigned_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint("user_id", "experiment_key", name="uq_experiment_user_key"),
    )


class EvalTestSnapshot(Base):
    """Điểm kiểm tra trước / sau dùng đo tiến bộ thực nghiệm (luôn lọc is_synthetic=False)."""

    __tablename__ = "eval_test_snapshots"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=default_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    phase: Mapped[str] = mapped_column(String(16), nullable=False)
    score_percent: Mapped[float] = mapped_column(Float, nullable=False)
    concept_scores: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (Index("ix_eval_snapshots_user_phase", "user_id", "phase"),)
