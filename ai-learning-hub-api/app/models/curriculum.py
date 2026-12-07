"""Mô hình dữ liệu cho Hệ thống Khóa học theo Lĩnh vực (Curriculum Track System)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


class CurriculumTrack(Base):
    """Lĩnh vực đào tạo chuyên sâu (12 lĩnh vực chuẩn CNTT)."""

    __tablename__ = "curriculum_tracks"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)  # vd: trk_web, trk_aiml
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)  # vd: WEB, AIML
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    roles: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    learning_outcomes: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    difficulty: Mapped[int] = mapped_column(Integer, default=3, nullable=False)  # 1..5
    prerequisites: Mapped[str] = mapped_column(Text, default="", nullable=False)
    final_project: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    standard_weeks: Mapped[int] = mapped_column(Integer, nullable=False)  # tổng tuần chuẩn
    name_en: Mapped[str | None] = mapped_column(String(255), nullable=True)
    icon: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="active", server_default="active", nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC), nullable=False)

    track_modules: Mapped[list[CurriculumTrackModule]] = relationship(
        "CurriculumTrackModule", back_populates="track", cascade="all, delete-orphan", order_by="CurriculumTrackModule.order_index"
    )
    enrollments: Mapped[list[CurriculumUserEnrollment]] = relationship(
        "CurriculumUserEnrollment", back_populates="track", cascade="all, delete-orphan"
    )


class CurriculumModule(Base):
    """Học phần chuyên biệt hoặc nền tảng dùng chung (FND-01..10, WEB-01..05,...)."""

    __tablename__ = "curriculum_modules"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)  # vd: mod_fnd_01, mod_web_01
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)  # vd: FND-01, WEB-01
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_shared: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # True nếu là FND-01..FND-10
    total_weeks: Mapped[int] = mapped_column(Integer, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC), nullable=False)

    weeks: Mapped[list[CurriculumModuleWeek]] = relationship(
        "CurriculumModuleWeek", back_populates="module", cascade="all, delete-orphan", order_by="CurriculumModuleWeek.week_no"
    )
    track_modules: Mapped[list[CurriculumTrackModule]] = relationship(
        "CurriculumTrackModule", back_populates="module", cascade="all, delete-orphan"
    )
    resources: Mapped[list[CurriculumModuleResource]] = relationship(
        "CurriculumModuleResource", back_populates="module", cascade="all, delete-orphan"
    )
    resource_sets: Mapped[list[CurriculumResourceSet]] = relationship(
        "CurriculumResourceSet", back_populates="module", cascade="all, delete-orphan"
    )


class CurriculumTrackModule(Base):
    """Quan hệ N-N có thứ tự giữa Lĩnh vực và Học phần."""

    __tablename__ = "curriculum_track_modules"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    track_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_tracks.id", ondelete="CASCADE"), index=True, nullable=False)
    module_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_modules.id", ondelete="CASCADE"), index=True, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False)
    is_required: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="core", server_default="core", nullable=False)
    tier: Mapped[str] = mapped_column(String(8), default="A", server_default="A", nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    track: Mapped[CurriculumTrack] = relationship("CurriculumTrack", back_populates="track_modules")
    module: Mapped[CurriculumModule] = relationship("CurriculumModule", back_populates="track_modules")


class CurriculumModuleWeek(Base):
    """Một tuần học cụ thể của học phần."""

    __tablename__ = "curriculum_module_weeks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_modules.id", ondelete="CASCADE"), index=True, nullable=False)
    week_no: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    objectives: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    estimated_hours: Mapped[int] = mapped_column(Integer, default=8, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    module: Mapped[CurriculumModule] = relationship("CurriculumModule", back_populates="weeks")
    concepts: Mapped[list[CurriculumWeekConcept]] = relationship(
        "CurriculumWeekConcept", back_populates="week", cascade="all, delete-orphan", order_by="CurriculumWeekConcept.order_index"
    )
    items: Mapped[list[CurriculumWeekItem]] = relationship(
        "CurriculumWeekItem", back_populates="week", cascade="all, delete-orphan", order_by="CurriculumWeekItem.order_index"
    )
    resources: Mapped[list[CurriculumWeekResource]] = relationship(
        "CurriculumWeekResource", back_populates="week", cascade="all, delete-orphan"
    )


class CurriculumWeekConcept(Base):
    """Liên kết giữa tuần học và các khái niệm kiến thức (conceptId)."""

    __tablename__ = "curriculum_week_concepts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    week_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_module_weeks.id", ondelete="CASCADE"), index=True, nullable=False)
    concept_id: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    week: Mapped[CurriculumModuleWeek] = relationship("CurriculumModuleWeek", back_populates="concepts")


class CurriculumWeekItem(Base):
    """Các mục học trong một tuần (BÀI GIẢNG → FLASHCARD → TRẮC NGHIỆM → CODE/LAB → TỰ LUẬN)."""

    __tablename__ = "curriculum_week_items"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    week_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_module_weeks.id", ondelete="CASCADE"), index=True, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    item_type: Mapped[str] = mapped_column(String(50), nullable=False)  # lecture, flashcard_deck, quiz, code, lab, essay, reading, video
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    ref_type: Mapped[str] = mapped_column(String(50), default="", nullable=False)  # document, flashcard_deck, quiz, code_problem, essay, lab
    ref_id: Mapped[str] = mapped_column(String(100), default="", nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    week: Mapped[CurriculumModuleWeek] = relationship("CurriculumModuleWeek", back_populates="items")
    sources: Mapped[list[CurriculumContentSource]] = relationship(
        "CurriculumContentSource", back_populates="item", cascade="all, delete-orphan"
    )
    progress_records: Mapped[list[CurriculumUserItemProgress]] = relationship(
        "CurriculumUserItemProgress", back_populates="item", cascade="all, delete-orphan"
    )


class CurriculumUserEnrollment(Base):
    """Sinh viên đăng ký theo học một lộ trình lĩnh vực."""

    __tablename__ = "curriculum_user_enrollments"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    track_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_tracks.id", ondelete="CASCADE"), index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)  # active, paused, archived, completed
    weekly_hours: Mapped[int] = mapped_column(Integer, default=8, nullable=False)
    start_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    placement_result_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    skipped_module_ids: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    condensed_module_ids: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    saved_weeks: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC), nullable=False)

    track: Mapped[CurriculumTrack] = relationship("CurriculumTrack", back_populates="enrollments")
    item_progresses: Mapped[list[CurriculumUserItemProgress]] = relationship(
        "CurriculumUserItemProgress", back_populates="enrollment", cascade="all, delete-orphan"
    )
    module_preferences: Mapped[list[CurriculumUserModulePref]] = relationship(
        "CurriculumUserModulePref", back_populates="enrollment", cascade="all, delete-orphan"
    )


class CurriculumUserItemProgress(Base):
    """Ghi nhận tiến độ và hoàn thành từng mục học của sinh viên."""

    __tablename__ = "curriculum_user_item_progress"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    enrollment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_user_enrollments.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    item_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_week_items.id", ondelete="CASCADE"), index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="not_started", nullable=False)  # not_started, in_progress, completed
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    score: Mapped[float | None] = mapped_column(Float, nullable=True)
    time_spent_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC), nullable=False)

    enrollment: Mapped[CurriculumUserEnrollment] = relationship("CurriculumUserEnrollment", back_populates="item_progresses")
    item: Mapped[CurriculumWeekItem] = relationship("CurriculumWeekItem", back_populates="progress_records")


class CurriculumContentSource(Base):
    """Nguồn tài liệu học tập bên ngoài được xác minh (video, giáo trình, docs)."""

    __tablename__ = "curriculum_content_sources"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_week_items.id", ondelete="CASCADE"), index=True, nullable=True)
    module_code: Mapped[str | None] = mapped_column(String(20), index=True, nullable=True)
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    publisher: Mapped[str] = mapped_column(String(255), nullable=False)
    source_type: Mapped[str] = mapped_column(String(50), nullable=False)  # video, playlist, textbook, official_docs, course
    license: Mapped[str] = mapped_column(String(100), default="official_docs", nullable=False)
    language: Mapped[str] = mapped_column(String(10), default="vi", nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    http_status: Mapped[int | None] = mapped_column(Integer, nullable=True)
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="ok", nullable=False)  # ok, dead, no_embed, unverified
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    item: Mapped[CurriculumWeekItem | None] = relationship("CurriculumWeekItem", back_populates="sources")


class CurriculumModuleResource(Base):
    """Tài liệu môn học cấp học phần (giáo trình, video playlist, doc, cheatsheet)."""

    __tablename__ = "curriculum_module_resources"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_modules.id", ondelete="CASCADE"), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(50), nullable=False)  # textbook, video_playlist, doc, cheatsheet
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    author: Mapped[str | None] = mapped_column(String(255), nullable=True)
    license: Mapped[str] = mapped_column(String(100), default="Open/Academic", nullable=False)
    language: Mapped[str] = mapped_column(String(10), default="vi", nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    http_status: Mapped[int | None] = mapped_column(Integer, default=200, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC), nullable=False)

    module: Mapped[CurriculumModule] = relationship("CurriculumModule", back_populates="resources")
    week_allocations: Mapped[list[CurriculumWeekResource]] = relationship(
        "CurriculumWeekResource", back_populates="resource", cascade="all, delete-orphan"
    )


class CurriculumWeekResource(Base):
    """Phân bổ cụ thể tài liệu môn học vào từng tuần (video số mấy, chương mấy, match score)."""

    __tablename__ = "curriculum_week_resources"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    week_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_module_weeks.id", ondelete="CASCADE"), index=True, nullable=False)
    resource_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_module_resources.id", ondelete="CASCADE"), index=True, nullable=False)
    locator: Mapped[str] = mapped_column(String(255), default="", nullable=False)  # video_id, page/chapter, anchor
    role: Mapped[str] = mapped_column(String(20), default="primary", nullable=False)  # primary, supplement
    match_score: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    matched_keywords: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)

    week: Mapped[CurriculumModuleWeek] = relationship("CurriculumModuleWeek", back_populates="resources")
    resource: Mapped[CurriculumModuleResource] = relationship("CurriculumModuleResource", back_populates="week_allocations")


class CurriculumModulePrerequisite(Base):
    """Quan hệ môn tiên quyết giữa các học phần (requires, recommended)."""

    __tablename__ = "curriculum_module_prerequisites"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    from_module_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_modules.id", ondelete="CASCADE"), index=True, nullable=False)
    to_module_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_modules.id", ondelete="CASCADE"), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(20), default="requires", nullable=False)  # requires, recommended
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)

    from_module: Mapped[CurriculumModule] = relationship("CurriculumModule", foreign_keys=[from_module_id])
    to_module: Mapped[CurriculumModule] = relationship("CurriculumModule", foreign_keys=[to_module_id])


class CurriculumResourceSet(Base):
    """Bộ học liệu hoàn chỉnh cho học phần (chuỗi video, giáo trình ngoài, tài liệu, giáo trình hệ thống)."""

    __tablename__ = "resource_sets"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_modules.id", ondelete="CASCADE"), index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)  # video_series, textbook, docs, system_textbook
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    creator: Mapped[str] = mapped_column(String(255), nullable=False)  # channel name or author
    publisher: Mapped[str | None] = mapped_column(String(255), nullable=True)
    url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    language: Mapped[str] = mapped_column(String(10), default="vi", nullable=False)  # vi, en
    level: Mapped[str] = mapped_column(String(20), default="beginner", nullable=False)  # beginner, intermediate, advanced
    license: Mapped[str | None] = mapped_column(String(100), nullable=True)
    edition_year: Mapped[str | None] = mapped_column(String(50), nullable=True)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    num_units: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    embeddable_ratio: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    http_status: Mapped[int] = mapped_column(Integer, default=200, nullable=False)
    quality_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    weeks_covered: Mapped[list[int]] = mapped_column(JSONB, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC), nullable=False)

    module: Mapped[CurriculumModule] = relationship("CurriculumModule", back_populates="resource_sets")
    units: Mapped[list[CurriculumResourceUnit]] = relationship(
        "CurriculumResourceUnit", back_populates="resource_set", cascade="all, delete-orphan", order_by="CurriculumResourceUnit.ord"
    )
    week_mappings: Mapped[list[CurriculumWeekUnitMap]] = relationship(
        "CurriculumWeekUnitMap", back_populates="resource_set", cascade="all, delete-orphan"
    )


class CurriculumResourceUnit(Base):
    """Một đơn vị học liệu cụ thể trong bộ (1 video lẻ, 1 chương, 1 trang)."""

    __tablename__ = "resource_units"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    set_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("resource_sets.id", ondelete="CASCADE"), index=True, nullable=False)
    ord: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)  # video, chapter, page, section
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    locator: Mapped[str] = mapped_column(String(500), nullable=False)  # video_id, url_anchor, page_range
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    embeddable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)

    resource_set: Mapped[CurriculumResourceSet] = relationship("CurriculumResourceSet", back_populates="units")


class CurriculumWeekUnitMap(Base):
    """Ánh xạ cụ thể tuần học với đơn vị học liệu (unit_id cụ thể hoặc dải đơn vị)."""

    __tablename__ = "week_unit_map"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    week_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_module_weeks.id", ondelete="CASCADE"), index=True, nullable=False)
    set_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("resource_sets.id", ondelete="CASCADE"), index=True, nullable=False)
    unit_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("resource_units.id", ondelete="CASCADE"), index=True, nullable=True)
    ord: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit_from: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit_to: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="primary", nullable=False)  # primary, supplement
    rationale: Mapped[str] = mapped_column(Text, nullable=False)
    rationale_vi: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[str] = mapped_column(String(100), default="agent", nullable=False)
    reviewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)

    week: Mapped[CurriculumModuleWeek] = relationship("CurriculumModuleWeek")
    resource_set: Mapped[CurriculumResourceSet] = relationship("CurriculumResourceSet", back_populates="week_mappings")
    unit: Mapped[CurriculumResourceUnit | None] = relationship("CurriculumResourceUnit")


class VerifiedYouTubeVideo(Base):
    """Bảng lưu trữ thông tin video YouTube đã xác minh qua YouTube Data API."""

    __tablename__ = "youtube_videos_verified"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # video_id
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    channel_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    channel_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    embeddable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    privacy_status: Mapped[str] = mapped_column(String(50), default="public", nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="ok", nullable=False)  # ok, rejected, deleted
    rejection_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)


class VerifiedLinkUnit(Base):
    """Bảng lưu trữ liên kết tài liệu/giáo trình ngoài đã xác minh HTTP 200 và mục lục."""

    __tablename__ = "link_units_verified"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    url: Mapped[str] = mapped_column(String(1000), unique=True, index=True, nullable=False)
    http_status: Mapped[int] = mapped_column(Integer, default=200, nullable=False)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    content_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    toc_json: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)


class CurriculumUserModulePref(Base):
    """Tùy chọn nguồn học tập sinh viên đã chọn cho từng học phần."""

    __tablename__ = "user_module_prefs"
    __table_args__ = (
        UniqueConstraint("enrollment_id", "module_id", name="uq_user_module_prefs"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    enrollment_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("curriculum_user_enrollments.id", ondelete="CASCADE"), index=True, nullable=False)
    module_id: Mapped[str] = mapped_column(String(50), ForeignKey("curriculum_modules.id", ondelete="CASCADE"), index=True, nullable=False)
    video_set_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("resource_sets.id", ondelete="SET NULL"), nullable=True)
    textbook_set_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("resource_sets.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC), nullable=False)

    enrollment: Mapped[CurriculumUserEnrollment] = relationship("CurriculumUserEnrollment", back_populates="module_preferences")
    module: Mapped[CurriculumModule] = relationship("CurriculumModule")
    video_set: Mapped[CurriculumResourceSet | None] = relationship("CurriculumResourceSet", foreign_keys=[video_set_id])
    textbook_set: Mapped[CurriculumResourceSet | None] = relationship("CurriculumResourceSet", foreign_keys=[textbook_set_id])


class CurriculumItemRecord(Base):
    """Mục bài học/thực hành trong tuần của lộ trình học tập (CUR-9)."""

    __tablename__ = "curriculum_items"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_code: Mapped[str] = mapped_column(String(50), index=True, nullable=False)
    week_number: Mapped[int] = mapped_column(Integer, nullable=False)
    block_type: Mapped[str] = mapped_column(String(20), default="learning", index=True, nullable=False)  # 'learning' | 'practice'
    item_type: Mapped[str] = mapped_column(String(50), nullable=False)  # 'lecture' | 'document' | 'video' | 'textbook' | 'flashcard' | 'quiz' | 'essay' | 'code_problem'
    item_id: Mapped[str] = mapped_column(String(100), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    ord: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    due_day_of_week: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1..7 (Thứ 2..Chủ nhật)
    unlock_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_required: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    estimated_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    custom_metadata: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC), nullable=False)


class CurriculumVersionRecord(Base):
    """Bản lưu phiên bản xuất bản của lộ trình học phần (CUR-9)."""

    __tablename__ = "curriculum_versions"
    __table_args__ = (
        UniqueConstraint("module_code", "version_number", name="uq_curriculum_version"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_code: Mapped[str] = mapped_column(String(50), index=True, nullable=False)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot_data: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    changelog: Mapped[str] = mapped_column(Text, default="", nullable=False)
    published_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


