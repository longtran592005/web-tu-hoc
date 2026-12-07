"""Unit tests for CUR-7 verification schema, parsers, and data integrity."""

import pytest
from app.models.curriculum import (
    CurriculumWeekUnitMap,
    VerifiedLinkUnit,
    VerifiedYouTubeVideo,
)
from scripts.cur7_purge_fake_units import FAKE_PATTERNS
from scripts.verify_youtube_units import extract_video_id, parse_iso8601_duration


def test_schema_verified_youtube_video_columns():
    cols = {c.name for c in VerifiedYouTubeVideo.__table__.columns}
    assert "id" in cols
    assert "title" in cols
    assert "channel_id" in cols
    assert "channel_title" in cols
    assert "duration_seconds" in cols
    assert "embeddable" in cols
    assert "privacy_status" in cols
    assert "status" in cols
    assert "rejection_reason" in cols
    assert "fetched_at" in cols


def test_schema_verified_link_unit_columns():
    cols = {c.name for c in VerifiedLinkUnit.__table__.columns}
    assert "id" in cols
    assert "url" in cols
    assert "http_status" in cols
    assert "title" in cols
    assert "content_hash" in cols
    assert "toc_json" in cols
    assert "verified_at" in cols


def test_schema_week_unit_map_cur7_columns():
    cols = {c.name for c in CurriculumWeekUnitMap.__table__.columns}
    assert "unit_id" in cols
    assert "ord" in cols
    assert "rationale_vi" in cols


def test_parse_iso8601_duration():
    assert parse_iso8601_duration("PT1H2M10S") == 3730
    assert parse_iso8601_duration("PT15M33S") == 933
    assert parse_iso8601_duration("PT45S") == 45
    assert parse_iso8601_duration("PT2H") == 7200
    assert parse_iso8601_duration("") == 0
    assert parse_iso8601_duration("invalid") == 0


def test_extract_video_id():
    assert extract_video_id("dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_video_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_video_id("https://youtu.be/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_video_id("https://www.youtube.com/embed/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_video_id("") is None
    assert extract_video_id("https://example.com") is None


def test_fake_patterns_detection():
    # Should flag fake template titles
    assert any(pat.search("Bài 1: Khái niệm cơ bản (Chuyên đề 1)") for pat in FAKE_PATTERNS)
    assert any(pat.search("Chương 2: Cấu trúc điều khiển") for pat in FAKE_PATTERNS)
    assert any(pat.search("Phần 3: Kỹ năng chuyên sâu") for pat in FAKE_PATTERNS)
    assert any(pat.search("Lập trình Android nâng cao (MOB-01)") for pat in FAKE_PATTERNS)
    assert any(pat.search("Giáo trình Linux (DEVOPS-01)") for pat in FAKE_PATTERNS)
    assert any(pat.search("Tài liệu (Giáo trình độc quyền hệ thống)") for pat in FAKE_PATTERNS)

    # Should NOT flag genuine titles
    assert not any(pat.search("C++ Tutorial for Beginners - Full Course") for pat in FAKE_PATTERNS)
    assert not any(pat.search("Con trỏ trong C++ - Bài giảng chi tiết") for pat in FAKE_PATTERNS)
    assert not any(pat.search("CS50 2023 - Lecture 4 - Memory") for pat in FAKE_PATTERNS)
