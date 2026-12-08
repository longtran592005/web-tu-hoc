#!/usr/bin/env python3
"""Export and privately upload a complete, verified local PostgreSQL snapshot."""

from __future__ import annotations

import argparse
import asyncio
import base64
import contextlib
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import uuid
from datetime import UTC, datetime
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit

import asyncpg  # type: ignore[import-untyped]
import boto3  # type: ignore[import-untyped]

from app.services.snapshot_manifest import (
    SNAPSHOT_MANIFEST_VERSION,
    SUPPORTED_POSTGRES_MAJORS,
    SnapshotAsset,
    SnapshotExportError,
    SnapshotExtension,
    SnapshotManifest,
    SnapshotObjectStore,
    SnapshotValidationError,
    validate_snapshot,
)

_REPO_ROOT = Path(__file__).resolve().parents[2]
_S3_SINGLE_PUT_LIMIT = 5_000_000_000
_S3_MULTIPART_LIMIT = 5_000_000_000_000
_S3_PART_SIZE = 64 * 1024**2
# Snapshot schema contract: this is the complete current SQLAlchemy inventory of
# text-like columns. Each field is non-storage unless explicitly overridden below.
_TEXT_COLUMN_MODEL_INVENTORY = {
    "users": "student_code email full_name phone role status password avatar_url bio learning_goal career_interest preferred_learning_style",
    "student_profiles": "class_name cohort department major",
    "teacher_profiles": "department_name",
    "sessions": "token_hash refresh_token_hash user_agent ip",
    "study_sessions": "resource_id course_id resource_type device_key",
    "study_heartbeats": "client_event_id suspicious_reason",
    "study_bookmarks": "resource_id note",
    "audit_logs": "action target_type target_id description level ip user_agent",
    "login_attempts": "code reason ip ua",
    "app_settings": "key",
    "rag_evaluations": "label",
    "rag_gold_questions": "id category corpus_type refusal_type question expected_behavior course_id expected_answer_summary",
    "sus_surveys": "user_id_hash role q_open1 q_open2 q_open3",
    "embeddings": "content",
    "faculties": "id code name name_en short_name description",
    "majors": "id code name faculty faculty_id description",
    "semesters": "code name",
    "courses": "id code name short_name color_hex description cover_url major_id icon",
    "concepts": "id course_id code name name_en description",
    "enrollments": "course_id class_code status",
    "teacher_assignments": "course_id class_code",
    "password_reset_tokens": "token",
    "notifications": "id type title body href priority",
    "documents": "id title description resource_type scope status course_id file_url storage_path storage_key sha256_hash mime_type external_url youtube_id processing_status processing_error difficulty official_level",
    "document_versions": "document_id storage_path storage_key sha256_hash change_summary",
    "document_concepts": "document_id concept_id",
    "processing_jobs": "document_id job_type stage error_message",
    "transcripts": "document_id text speaker",
    "chapters": "document_id title",
    "text_chunks": "document_id content",
    "document_favorites": "document_id",
    "document_notes": "document_id content selected_text color",
    "lecture_notes": "document_id title content_markdown content_html status",
    "lecture_note_versions": "content_markdown content_html change_summary",
    "flashcard_decks": "id course_id name description color_hex source_document_id",
    "flashcards": "id deck_id front back hint due_date",
    "flashcard_reviews": "card_id deck_id",
    "quiz_questions": "id quiz_id course_id chapter_id chapter_title concept_id topic difficulty type content code_snippet code_language correct_answer_text explanation created_by",
    "quiz_attempts": "id course_id bank_id mode",
    "quiz_drafts": "attempt_id",
    "quiz_review_items": "question_id",
    "ai_conversations": "id title course_id",
    "ai_messages": "id conversation_id role content",
    "ai_usage_logs": "course_id route origin model conversation_id",
    "ai_cache": "course_id document_id question_normalized question_raw answer",
    "forum_questions": "id course_id title content_markdown content_html accepted_answer_id",
    "forum_answers": "id question_id content_markdown content_html",
    "forum_votes": "target_type target_id",
    "user_gamification": "last_activity_date",
    "xp_ledger": "event_type event_key ref_id reason",
    "user_badges": "badge_id",
    "teacher_inbox_tickets": "id course_id status question_text answer_text",
    "ai_quota_usage": "date",
    "concept_edges": "source_concept_id target_concept_id kind label",
    "concept_mastery": "concept_id level",
    "placement_tests": "id course_id title description",
    "placement_attempts": "id test_id status current_question_id",
    "placement_results": "test_id attempt_id level",
    "roadmap_goals": "id label description",
    "roadmap_paths": "id goal title description status start_date target_date placement_test_id",
    "roadmap_items": "id path_id milestone_title concept_id type title description status target_url resource_id course_id course_name reason addresses_weakness",
    "career_tracks": "id name description icon color_hex salary_range demand_level",
    "career_survey_questions": "id question type",
    "career_surveys": "status",
    "career_matches": "track_id",
    "learning_events": "id type course_id",
    "personal_notes": "title content target_type target_id target_title course_id course_name position_label highlighted_text color",
    "calendar_events": "id title description type course_id course_name color_hex location resource_id resource_type priority created_by",
    "study_groups": "id name description course_id course_name course_short_name level meeting_schedule meeting_platform meeting_url avatar_url",
    "study_group_members": "group_id role",
    "study_group_messages": "id group_id content",
    "pomodoro_sessions": "id task_label mode course_id",
    "search_history": "query",
    "contributions": "id title description course_id course_name resource_type file_url external_url status review_note",
    "contribution_ratings": "contribution_id",
    "user_quest_claims": "quest_id claimed_date",
    "code_problems": "slug title description_markdown difficulty language solution_code solution_approach statement_md constraints_md input_format output_format reference_solution editorial_md status module_code course_id chapter_id function_name return_type style",
    "code_test_cases": "input_data expected_output sql_setup explanation explanation_md",
    "code_submissions": "language code status compile_error stdout stderr",
    "code_drafts": "language code",
    "code_playground_drafts": "language code custom_input",
    "essay_assignments": "title description course_id chapter_id concept_id status",
    "essay_submissions": "title content_markdown status teacher_feedback reopen_reason",
    "essay_drafts": "content_markdown",
    "essay_attachments": "name kind file_url storage_path",
    "essay_grade_revisions": "kind comment",
    "essay_ai_feedback": "summary",
    "curriculum_tracks": "id code title description prerequisites name_en icon status",
    "curriculum_modules": "id code title description",
    "curriculum_track_modules": "track_id module_id role tier",
    "curriculum_module_weeks": "module_id title",
    "curriculum_week_concepts": "concept_id",
    "curriculum_week_items": "item_type title description ref_type ref_id",
    "curriculum_user_enrollments": "track_id status",
    "curriculum_user_item_progress": "status",
    "curriculum_content_sources": "module_code url title publisher source_type license language status",
    "curriculum_module_resources": "module_id kind url title author license language",
    "curriculum_week_resources": "locator role",
    "curriculum_module_prerequisites": "from_module_id to_module_id kind",
    "resource_sets": "module_id kind title creator publisher url language level license edition_year quality_note",
    "resource_units": "kind title locator",
    "week_unit_map": "role rationale rationale_vi reviewed_by",
    "youtube_videos_verified": "id title channel_id channel_title privacy_status status rejection_reason",
    "link_units_verified": "url title content_hash",
    "user_module_prefs": "module_id",
    "curriculum_items": "module_code block_type item_type item_id title",
    "curriculum_versions": "module_code changelog",
    "field_versions": "track_id status note",
    "onboarding_settings": "id",
    "student_path_overrides": "track_id module_code action reason",
    "programs": "code name_vi name_en institution major status source_note",
    "program_elective_groups": "code name note",
    "program_courses": "course_code name_vi name_en block requirement exclude_reason source_note",
    "program_prerequisites": "kind",
    "program_course_modules": "module_code coverage note",
    "student_program_enrollments": "cohort learning_mode status",
    "program_versions": "note",
}
STORAGE_REFERENCE_FIELD_REGISTRY = {
    (table, column): "non_storage"
    for table, columns in _TEXT_COLUMN_MODEL_INVENTORY.items()
    for column in columns.split()
}
STORAGE_REFERENCE_FIELD_REGISTRY.update(
    {
        ("documents", "uploaded_by"): "non_storage",
        ("documents", "file_size"): "non_storage",
        ("contributions", "file_url"): "external_reference",
        ("documents", "storage_path"): "local_storage",
        ("documents", "file_url"): "local_route",
        ("document_versions", "file_size"): "non_storage",
        ("document_versions", "storage_path"): "local_storage",
        ("essay_attachments", "file_url"): "local_storage",
        ("essay_attachments", "uploaded_at"): "non_storage",
        ("essay_attachments", "storage_path"): "local_storage",
        ("roadmap_items", "path_id"): "non_storage",
        ("study_groups", "avatar_url"): "external_reference",
        ("users", "avatar_url"): "external_reference",
        ("courses", "cover_url"): "external_reference",
        ("documents", "external_url"): "external_reference",
        ("contributions", "external_url"): "external_reference",
        ("curriculum_content_sources", "url"): "external_reference",
        ("curriculum_module_resources", "url"): "external_reference",
        ("resource_sets", "url"): "external_reference",
        ("link_units_verified", "url"): "external_reference",
        ("roadmap_items", "target_url"): "external_reference",
        ("study_groups", "meeting_url"): "external_reference",
        ("curriculum_tracks", "icon"): "external_reference",
        ("courses", "icon"): "external_reference",
        ("career_tracks", "icon"): "external_reference",
    }
)
_LOCAL_STORAGE_URL_PREFIXES = {("essay_attachments", "file_url"): ("/uploads/essays/", "essays")}
# Every mapped JSON/JSONB column is classified here. New model or database
# columns must be registered before discovery can proceed.
JSON_COLUMN_REFERENCE_REGISTRY = {
    ("student_profiles", "courses"): "scan_local_paths",
    ("teacher_profiles", "assigned_class_names"): "scan_local_paths",
    ("admin_profiles", "permissions"): "scan_local_paths",
    ("study_heartbeats", "payload"): "scan_local_paths",
    ("audit_logs", "details"): "scan_local_paths",
    ("app_settings", "value"): "scan_local_paths",
    ("rag_evaluations", "config_snapshot"): "scan_local_paths",
    ("rag_evaluations", "results_summary"): "scan_local_paths",
    ("rag_evaluations", "details"): "scan_local_paths",
    ("rag_gold_questions", "expected_source"): "scan_local_paths",
    ("rag_gold_questions", "expected_keywords"): "scan_local_paths",
    ("courses", "tags"): "scan_local_paths",
    ("notifications", "deep_link"): "scan_local_paths",
    ("notification_preferences", "channels"): "scan_local_paths",
    ("notification_preferences", "rules"): "scan_local_paths",
    ("notification_preferences", "quiet_hours"): "scan_local_paths",
    ("documents", "tags"): "scan_local_paths",
    ("flashcard_decks", "tags"): "scan_local_paths",
    ("quiz_questions", "options"): "scan_local_paths",
    ("quiz_attempts", "answers"): "scan_local_paths",
    ("quiz_drafts", "answers"): "scan_local_paths",
    ("ai_messages", "citations"): "scan_local_paths",
    ("ai_cache", "citations"): "scan_local_paths",
    ("forum_questions", "tags"): "scan_local_paths",
    ("user_gamification", "daily_xp"): "scan_local_paths",
    ("concept_mastery", "weak_signals"): "scan_local_paths",
    ("placement_attempts", "answers"): "scan_local_paths",
    ("placement_results", "topic_scores"): "scan_local_paths",
    ("placement_results", "weak_topics"): "scan_local_paths",
    ("placement_results", "strong_topics"): "scan_local_paths",
    ("placement_results", "weaknesses"): "scan_local_paths",
    ("roadmap_goals", "course_ids"): "scan_local_paths",
    ("roadmap_goals", "concept_ids"): "scan_local_paths",
    ("roadmap_goals", "skills"): "scan_local_paths",
    ("roadmap_paths", "skills"): "scan_local_paths",
    ("career_tracks", "core_skills"): "scan_local_paths",
    ("career_tracks", "typical_roles"): "scan_local_paths",
    ("career_tracks", "required_concept_ids"): "scan_local_paths",
    ("career_survey_questions", "options"): "scan_local_paths",
    ("career_surveys", "answers"): "scan_local_paths",
    ("career_matches", "reasons"): "scan_local_paths",
    ("career_matches", "missing_skills"): "scan_local_paths",
    ("learning_events", "concept_ids"): "scan_local_paths",
    ("learning_events", "payload"): "scan_local_paths",
    ("personal_notes", "tags"): "scan_local_paths",
    ("calendar_events", "reminder_minutes"): "scan_local_paths",
    ("study_groups", "tags"): "scan_local_paths",
    ("contributions", "tags"): "scan_local_paths",
    ("code_problems", "supported_languages"): "scan_local_paths",
    ("code_problems", "starter_code"): "scan_local_paths",
    ("code_problems", "hints"): "scan_local_paths",
    ("code_problems", "tags"): "scan_local_paths",
    ("code_problems", "topic_tags"): "scan_local_paths",
    ("code_problems", "languages_allowed"): "scan_local_paths",
    ("code_problems", "params"): "scan_local_paths",
    ("code_problems", "signature_by_lang"): "scan_local_paths",
    ("code_test_cases", "args_json"): "scan_local_paths",
    ("code_test_cases", "expected_json"): "scan_local_paths",
    ("code_submissions", "results"): "scan_local_paths",
    ("code_submissions", "test_results"): "scan_local_paths",
    ("essay_assignments", "rubric"): "scan_local_paths",
    ("essay_assignments", "required_keywords"): "scan_local_paths",
    ("essay_assignments", "required_sections"): "scan_local_paths",
    ("essay_assignments", "materials"): "scan_local_paths",
    ("essay_submissions", "rubric_scores"): "scan_local_paths",
    ("essay_grade_revisions", "rubric_scores"): "scan_local_paths",
    ("essay_ai_feedback", "strengths"): "scan_local_paths",
    ("essay_ai_feedback", "improvements"): "scan_local_paths",
    ("essay_ai_feedback", "rubric_scores"): "scan_local_paths",
    ("essay_ai_feedback", "suggestions"): "scan_local_paths",
    ("curriculum_tracks", "roles"): "scan_local_paths",
    ("curriculum_tracks", "learning_outcomes"): "scan_local_paths",
    ("curriculum_tracks", "final_project"): "scan_local_paths",
    ("curriculum_module_weeks", "objectives"): "scan_local_paths",
    ("curriculum_week_items", "payload"): "scan_local_paths",
    ("curriculum_user_enrollments", "skipped_module_ids"): "scan_local_paths",
    ("curriculum_user_enrollments", "condensed_module_ids"): "scan_local_paths",
    ("curriculum_user_item_progress", "payload"): "scan_local_paths",
    ("curriculum_week_resources", "matched_keywords"): "scan_local_paths",
    ("resource_sets", "weeks_covered"): "scan_local_paths",
    ("link_units_verified", "toc_json"): "scan_local_paths",
    ("curriculum_items", "custom_metadata"): "scan_local_paths",
    ("curriculum_versions", "snapshot_data"): "scan_local_paths",
    ("field_versions", "snapshot_json"): "scan_local_paths",
    ("onboarding_settings", "rules_json"): "scan_local_paths",
    ("programs", "applies_to_cohorts"): "scan_local_paths",
    ("program_versions", "snapshot_json"): "scan_local_paths",
}
_JSON_LOCAL_STORAGE_KEYS = frozenset({"storage_path", "file_path", "attachment_path"})
_JSON_LOCAL_ROUTE_KEYS = frozenset({"deep_link"})
_JSON_SYMBOLIC_REFERENCE_KEYS = frozenset({"icon"})
_MAJOR_VERSION_RE = re.compile(r"^PostgreSQL\s+(\d+)")
_FILE_REFERENCE_EXTENSIONS = frozenset(
    {
        "7z",
        "avi",
        "csv",
        "doc",
        "docx",
        "gif",
        "jpeg",
        "jpg",
        "json",
        "md",
        "mkv",
        "mov",
        "mp3",
        "mp4",
        "odt",
        "pdf",
        "png",
        "ppt",
        "pptx",
        "rtf",
        "svg",
        "tar",
        "txt",
        "webm",
        "webp",
        "xls",
        "xlsx",
        "xml",
        "zip",
    }
)


def _is_candidate_storage_reference_name(name: str) -> bool:
    normalized_name = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", name).lower()
    tokens = set(normalized_name.split("_"))
    return bool(
        tokens & {"attachment", "file", "image", "media", "path", "upload", "uploaded"}
        or normalized_name == "filename"
    )


def _looks_like_local_storage_path(value: str) -> bool:
    value = value.strip()
    if re.match(r"^[A-Za-z]:[\\/]", value) or value.startswith("\\\\"):
        return True
    parsed = urlsplit(value)
    if parsed.scheme.lower() == "file":
        return True
    if parsed.scheme or parsed.netloc:
        return False
    path = unquote(parsed.path).replace("\\", "/")
    normalized = path.lstrip("/")
    if normalized.lower().startswith("api/"):
        return False
    is_absolute_path = path.startswith("/")
    known_prefix = re.match(
        r"^(?:uploads|storage|documents|document_versions|essays|attachments|files|media|images|avatars)(?:/|$)",
        normalized,
        flags=re.IGNORECASE,
    )
    filename = normalized.rsplit("/", 1)[-1]
    has_file_extension = re.search(r"\.[a-z0-9]{1,10}$", filename, re.IGNORECASE)
    has_directory = "/" in normalized
    has_file_like_basename = _is_file_like_basename(normalized)
    return bool(
        path
        and (
            is_absolute_path
            or known_prefix
            or path.startswith(("./", "../"))
            or (has_directory and has_file_extension)
            or has_file_like_basename
        )
    )


def _is_file_like_basename(value: str) -> bool:
    if "/" in value or "\\" in value:
        return False
    basename = value.strip()
    suffix = basename.rsplit(".", 1)
    return bool(
        len(suffix) == 2
        and suffix[1].lower() in _FILE_REFERENCE_EXTENSIONS
        and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", basename)
    )


def _resolve_legacy_file_reference(table_name: str, column_name: str, value: str) -> str | None:
    field_kind = STORAGE_REFERENCE_FIELD_REGISTRY.get((table_name, column_name))
    if not value or field_kind in {"local_route", "external_reference", None}:
        return None
    if field_kind == "local_storage":
        local_url = _LOCAL_STORAGE_URL_PREFIXES.get((table_name, column_name))
        if local_url is None:
            return _safe_storage_path(value)
        prefix, storage_prefix = local_url
        parsed = urlsplit(value)
        if parsed.scheme or parsed.netloc:
            return None
        if not parsed.path.startswith(prefix):
            if _looks_like_local_storage_path(value):
                raise SnapshotExportError(
                    "Unregistered local storage URL prefix; register this field mapping."
                )
            return None
        filename = unquote(parsed.path.removeprefix(prefix))
        return _safe_storage_path(f"{storage_prefix}/{filename}")
    return None


def _is_external_url(value: str) -> bool:
    parsed = urlsplit(value.strip())
    return bool(parsed.netloc) and parsed.scheme.lower() in {"", "http", "https", "s3", "gs"}


def _extract_json_storage_references(value: object, table_name: str) -> set[str]:
    references: set[str] = set()
    if isinstance(value, dict):
        for key, nested in value.items():
            if isinstance(key, str) and isinstance(nested, str):
                if key in _JSON_LOCAL_ROUTE_KEYS:
                    continue
                field_kind = STORAGE_REFERENCE_FIELD_REGISTRY.get((table_name, key))
                if key in _JSON_LOCAL_STORAGE_KEYS and field_kind is None:
                    references.add(_safe_storage_path(nested))
                elif field_kind == "local_storage":
                    reference = _resolve_legacy_file_reference(table_name, key, nested)
                    if reference is not None:
                        references.add(reference)
                elif field_kind not in {"local_route", "external_reference"}:
                    looks_local = _looks_like_local_storage_path(nested)
                    is_candidate_key = _is_candidate_storage_reference_name(key)
                    is_symbolic_identifier = (
                        key in _JSON_SYMBOLIC_REFERENCE_KEYS and not looks_local
                    )
                    if looks_local or (
                        is_candidate_key
                        and not _is_external_url(nested)
                        and not is_symbolic_identifier
                    ):
                        raise SnapshotExportError(
                            f"Unregistered JSON storage reference key '{key}' in "
                            f"'{table_name}'; register it before exporting."
                        )
                continue
            references.update(_extract_json_storage_references(nested, table_name))
    elif isinstance(value, list):
        for nested in value:
            references.update(_extract_json_storage_references(nested, table_name))
    elif isinstance(value, str) and _looks_like_local_storage_path(value):
        raise SnapshotExportError(
            f"Unregistered JSON storage reference value in '{table_name}'; "
            "register its key before exporting."
        )
    return references


async def _collect_storage_references(connection: Any) -> list[str]:
    text_columns = await connection.fetch(
        """
        SELECT table_schema, table_name, column_name, data_type
        FROM information_schema.columns
        WHERE data_type IN ('text', 'character varying', 'character')
          AND table_schema NOT IN ('pg_catalog', 'information_schema')
          AND table_schema NOT LIKE 'pg_%'
        ORDER BY table_schema, table_name, column_name
        """
    )
    references: set[str] = set()
    for column in text_columns:
        schema = str(column["table_schema"])
        if schema != "public":
            raise SnapshotExportError(
                f"Unclassified text-like schema '{schema}'; register it before exporting."
            )
        table = str(column["table_name"])
        name = str(column["column_name"])
        field_kind = STORAGE_REFERENCE_FIELD_REGISTRY.get((table, name))
        if field_kind is None:
            raise SnapshotExportError(
                f"Unclassified text-like column '{schema}.{table}.{name}'; "
                "register an explicit classification before exporting."
            )
        if field_kind in {"local_route", "external_reference"}:
            continue
        if field_kind == "non_storage":
            continue
        if field_kind != "local_storage":
            raise SnapshotExportError(
                f"Invalid storage-reference classification for '{table}.{name}'."
            )
        schema = str(column["table_schema"]).replace('"', '""')
        quoted_table = table.replace('"', '""')
        quoted_name = name.replace('"', '""')
        rows = await connection.fetch(
            f'SELECT "{quoted_name}" AS path FROM "{schema}"."{quoted_table}" '
            f'WHERE "{quoted_name}" IS NOT NULL'
        )
        for row in rows:
            reference = _resolve_legacy_file_reference(table, name, str(row["path"]))
            if reference is not None:
                references.add(reference)

    json_columns = await connection.fetch(
        """
        SELECT table_schema, table_name, column_name
        FROM information_schema.columns
        WHERE (data_type = 'json' OR udt_name = 'jsonb')
          AND table_schema NOT IN ('pg_catalog', 'information_schema')
          AND table_schema NOT LIKE 'pg_%'
        ORDER BY table_schema, table_name, column_name
        """
    )
    for column in json_columns:
        schema = str(column["table_schema"])
        if schema != "public":
            raise SnapshotExportError(
                f"Unclassified JSON/JSONB schema '{schema}'; register it before exporting."
            )
        schema = schema.replace('"', '""')
        table = str(column["table_name"])
        name = str(column["column_name"])
        classification = JSON_COLUMN_REFERENCE_REGISTRY.get((table, name))
        if classification is None:
            raise SnapshotExportError(
                f"Unclassified JSON/JSONB column '{table}.{name}'; register it before exporting."
            )
        if classification == "non_storage":
            continue
        if classification != "scan_local_paths":
            raise SnapshotExportError(f"Invalid JSON/JSONB classification for '{table}.{name}'.")
        quoted_table = table.replace('"', '""')
        quoted_name = name.replace('"', '""')
        rows = await connection.fetch(
            f'SELECT "{quoted_name}" AS data FROM "{schema}"."{quoted_table}" '
            f'WHERE "{quoted_name}" IS NOT NULL'
        )
        for row in rows:
            data = row["data"]
            if isinstance(data, str):
                data = json.loads(data)
            references.update(_extract_json_storage_references(data, table))
    return sorted(references)


def _safe_storage_path(value: str) -> str:
    if "\\" in value or "\x00" in value or re.match(r"^[A-Za-z]:", value):
        raise SnapshotExportError("A database file reference uses an unsafe path.")
    path = PurePosixPath(value)
    if (
        not value
        or path.is_absolute()
        or any(part in {"", ".", ".."} for part in value.split("/"))
        or path.as_posix() != value
    ):
        raise SnapshotExportError("A database file reference uses an unsafe path.")
    return value


def _parse_storage_url(database_url: str) -> tuple[str, str | None, str | None]:
    try:
        parsed = urlsplit(database_url)
        if parsed.scheme not in {"postgres", "postgresql", "postgresql+asyncpg"}:
            raise ValueError
        query = parse_qsl(parsed.query, keep_blank_values=True)
        password = unquote(parsed.password) if parsed.password is not None else None
        if password is None:
            password = next((value for key, value in query if key.lower() == "password"), None)
        ssl_password = next(
            (value for key, value in query if key.lower() == "sslpassword"),
            None,
        )
        host_and_user = parsed.netloc.rsplit("@", 1)
        netloc = (
            f"{host_and_user[0].split(':', 1)[0]}@{host_and_user[1]}"
            if len(host_and_user) == 2
            else parsed.netloc
        )
        safe_query = [
            (key, value) for key, value in query if key.lower() not in {"password", "sslpassword"}
        ]
        clean_url = urlunsplit(
            (
                "postgresql" if parsed.scheme == "postgresql+asyncpg" else parsed.scheme,
                netloc,
                parsed.path,
                urlencode(safe_query),
                "",
            )
        )
        return clean_url, password, ssl_password
    except (ValueError, TypeError):
        raise SnapshotExportError("The database URL is invalid.") from None


def _app_commit() -> str:
    try:
        result = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=_REPO_ROOT,
            check=True,
            capture_output=True,
        )
    except (OSError, subprocess.CalledProcessError):
        raise SnapshotExportError("Unable to determine the application source commit.") from None
    commit = result.stdout.decode("utf-8").strip()
    if not re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", commit):
        raise SnapshotExportError("The application source commit is invalid.")
    return commit


async def _collect_database_metadata(database_url: str) -> dict[str, Any]:
    try:
        parsed_url = urlsplit(database_url)
        asyncpg_url = urlunsplit(
            (
                "postgresql" if parsed_url.scheme == "postgresql+asyncpg" else parsed_url.scheme,
                parsed_url.netloc,
                parsed_url.path,
                parsed_url.query,
                "",
            )
        )
        connection = await asyncpg.connect(asyncpg_url)
    except Exception:
        raise SnapshotExportError("Unable to connect to the configured source database.") from None

    try:
        version_row = await connection.fetchrow(
            "SELECT version() AS full_version, current_setting('server_version_num') AS version_num"
        )
        if version_row is None:
            raise SnapshotExportError("Unable to read PostgreSQL source version.")
        full_version = str(version_row["full_version"])
        version_match = _MAJOR_VERSION_RE.match(full_version)
        version_num = int(version_row["version_num"])
        postgres_major = version_num // 10000
        if not version_match or int(version_match.group(1)) != postgres_major:
            raise SnapshotExportError("PostgreSQL source version metadata is inconsistent.")
        if postgres_major not in SUPPORTED_POSTGRES_MAJORS:
            raise SnapshotExportError(f"Unsupported PostgreSQL source major: {postgres_major}.")

        extension_rows = await connection.fetch(
            """
            SELECT e.extname AS name, e.extversion AS version, n.nspname AS schema
            FROM pg_extension AS e
            JOIN pg_namespace AS n ON n.oid = e.extnamespace
            ORDER BY e.extname
            """
        )
        schema_rows = await connection.fetch(
            """
            SELECT nspname AS name
            FROM pg_namespace
            WHERE nspname NOT IN ('pg_catalog', 'information_schema')
              AND nspname NOT LIKE 'pg_toast%'
              AND nspname NOT LIKE 'pg_temp_%'
              AND nspname NOT LIKE 'pg_toast_temp_%'
            ORDER BY nspname
            """
        )
        table_rows = await connection.fetch(
            """
            SELECT n.nspname AS schema, c.relname AS name, c.relkind AS kind,
                   COALESCE((
                       SELECT array_agg(a.attname ORDER BY k.ordinality)
                       FROM unnest(pk.conkey) WITH ORDINALITY AS k(attnum, ordinality)
                       JOIN pg_attribute AS a
                         ON a.attrelid = c.oid AND a.attnum = k.attnum
                   ), ARRAY[]::name[]) AS primary_key
            FROM pg_class AS c
            JOIN pg_namespace AS n ON n.oid = c.relnamespace
            LEFT JOIN pg_constraint AS pk ON pk.conrelid = c.oid AND pk.contype = 'p'
            WHERE c.relkind IN ('r', 'p')
              AND n.nspname NOT IN ('pg_catalog', 'information_schema')
              AND n.nspname NOT LIKE 'pg_toast%'
              AND n.nspname NOT LIKE 'pg_temp_%'
              AND n.nspname NOT LIKE 'pg_toast_temp_%'
            ORDER BY n.nspname, c.relname
            """
        )
        sequence_rows = await connection.fetch(
            """
            SELECT n.nspname AS schema, c.relname AS name,
                   s.seqstart AS start_value, s.seqincrement AS increment_by,
                   s.seqmin AS min_value, s.seqmax AS max_value, s.seqcache AS cache_size,
                   s.seqcycle AS cycle
            FROM pg_class AS c
            JOIN pg_namespace AS n ON n.oid = c.relnamespace
            JOIN pg_sequence AS s ON s.seqrelid = c.oid
            WHERE c.relkind = 'S'
              AND n.nspname NOT IN ('pg_catalog', 'information_schema')
              AND n.nspname NOT LIKE 'pg_toast%'
              AND n.nspname NOT LIKE 'pg_temp_%'
              AND n.nspname NOT LIKE 'pg_toast_temp_%'
            ORDER BY n.nspname, c.relname
            """
        )
        foreign_key_rows = await connection.fetch(
            """
            SELECT source_ns.nspname AS schema, source.relname AS table, con.conname AS name,
                   ARRAY(
                       SELECT source_attr.attname
                       FROM unnest(con.conkey) WITH ORDINALITY AS key(attnum, ordinality)
                       JOIN pg_attribute AS source_attr
                         ON source_attr.attrelid = source.oid AND source_attr.attnum = key.attnum
                       ORDER BY key.ordinality
                   ) AS columns,
                   target_ns.nspname AS referenced_schema, target.relname AS referenced_table,
                   ARRAY(
                       SELECT target_attr.attname
                       FROM unnest(con.confkey) WITH ORDINALITY AS key(attnum, ordinality)
                       JOIN pg_attribute AS target_attr
                         ON target_attr.attrelid = target.oid AND target_attr.attnum = key.attnum
                       ORDER BY key.ordinality
                   ) AS referenced_columns
            FROM pg_constraint AS con
            JOIN pg_class AS source ON source.oid = con.conrelid
            JOIN pg_namespace AS source_ns ON source_ns.oid = source.relnamespace
            JOIN pg_class AS target ON target.oid = con.confrelid
            JOIN pg_namespace AS target_ns ON target_ns.oid = target.relnamespace
            WHERE con.contype = 'f'
              AND source_ns.nspname NOT IN ('pg_catalog', 'information_schema')
            ORDER BY source_ns.nspname, source.relname, con.conname
            """
        )
        revision_table = await connection.fetchval("SELECT to_regclass('alembic_version')")
        if revision_table is None:
            raise SnapshotExportError("Source database has no alembic_version table.")
        revisions = await connection.fetch(
            "SELECT version_num FROM alembic_version ORDER BY version_num"
        )
        if len(revisions) != 1 or not revisions[0]["version_num"]:
            raise SnapshotExportError("Source database must have exactly one Alembic revision.")

        references = await _collect_storage_references(connection)

        return {
            "postgres_major": postgres_major,
            "postgres_version": full_version,
            "extensions": [
                {
                    "name": str(row["name"]),
                    "version": str(row["version"]),
                    "schema": str(row["schema"]),
                }
                for row in extension_rows
            ],
            "alembic_revision": str(revisions[0]["version_num"]),
            "schemas": [str(row["name"]) for row in schema_rows],
            "tables": [
                {
                    "schema": str(row["schema"]),
                    "name": str(row["name"]),
                    "kind": (
                        row["kind"].decode("ascii")
                        if isinstance(row["kind"], bytes)
                        else str(row["kind"])
                    ),
                    "primary_key": [str(column) for column in row["primary_key"]],
                }
                for row in table_rows
            ],
            "sequences": [dict(row) for row in sequence_rows],
            "foreign_keys": [
                {
                    "schema": str(row["schema"]),
                    "table": str(row["table"]),
                    "name": str(row["name"]),
                    "columns": [str(column) for column in row["columns"]],
                    "referenced_schema": str(row["referenced_schema"]),
                    "referenced_table": str(row["referenced_table"]),
                    "referenced_columns": [str(column) for column in row["referenced_columns"]],
                }
                for row in foreign_key_rows
            ],
            "storage_references": references,
        }
    except SnapshotExportError:
        raise
    except Exception:
        raise SnapshotExportError("Unable to collect complete source database metadata.") from None
    finally:
        await connection.close()


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        while chunk := source.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def _storage_files(storage_dir: Path) -> list[tuple[Path, str]]:
    if storage_dir.is_symlink():
        raise SnapshotExportError("Snapshot storage directory cannot be a symbolic link.")
    root = storage_dir.resolve()
    if not root.is_dir():
        raise SnapshotExportError("The configured local storage directory does not exist.")
    files: list[tuple[Path, str]] = []
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            raise SnapshotExportError("Snapshot storage cannot contain symbolic links.")
        if path.is_file():
            relative = path.relative_to(root).as_posix()
            files.append((path, _safe_storage_path(relative)))
    return files


def _ensure_disjoint_paths(left: Path, right: Path) -> None:
    left = left.resolve()
    right = right.resolve()
    if left == right or left in right.parents or right in left.parents:
        raise SnapshotExportError(
            "Snapshot output and application storage must be separate directories."
        )


def _copy_storage_files(storage_files: list[tuple[Path, str]], package_dir: Path) -> None:
    for source, relative in storage_files:
        destination = package_dir.joinpath("storage", *PurePosixPath(relative).parts)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)


def _check_storage_references(
    metadata: dict[str, Any], storage_files: list[tuple[Path, str]]
) -> None:
    references = metadata.get("storage_references")
    if not isinstance(references, list):
        raise SnapshotExportError("Source database file-reference metadata is incomplete.")
    available = {relative for _, relative in storage_files}
    for reference in references:
        if not isinstance(reference, str):
            raise SnapshotExportError("Source database has an invalid file reference.")
        safe_reference = _safe_storage_path(reference)
        if safe_reference not in available:
            raise SnapshotExportError("Snapshot storage is missing a database-referenced file.")


def _run_database_dump(database_url: str, dump_path: Path) -> None:
    pg_dump = shutil.which("pg_dump")
    pg_restore = shutil.which("pg_restore")
    if not pg_dump:
        raise SnapshotExportError("pg_dump executable was not found; no snapshot was created.")
    if not pg_restore:
        raise SnapshotExportError(
            "pg_restore executable was not found; snapshot verification is unavailable."
        )
    safe_url, password, ssl_password = _parse_storage_url(database_url)
    environment = os.environ.copy()
    if password is not None:
        environment["PGPASSWORD"] = password
    if ssl_password is not None:
        environment["PGSSLPASSWORD"] = ssl_password
    command = [
        pg_dump,
        "--dbname",
        safe_url,
        "--format=custom",
        "--no-owner",
        "--no-acl",
        "--file",
        str(dump_path),
    ]
    try:
        subprocess.run(command, check=True, capture_output=True, env=environment)
    except (OSError, subprocess.CalledProcessError):
        raise SnapshotExportError("pg_dump failed; no snapshot was uploaded.") from None
    try:
        result = subprocess.run(
            [pg_restore, "--list", str(dump_path)],
            check=True,
            capture_output=True,
            env=environment,
        )
    except (OSError, subprocess.CalledProcessError):
        raise SnapshotExportError("pg_restore could not verify the custom-format dump.") from None
    listing = result.stdout.decode("utf-8", errors="replace")
    if "format: custom" not in listing.lower():
        raise SnapshotExportError("The database dump is not a valid custom-format archive.")


def _build_archive(package_dir: Path, archive_path: Path) -> None:
    with tarfile.open(archive_path, "w:gz") as archive:
        for path in sorted(package_dir.rglob("*")):
            if path.is_file():
                archive.add(path, arcname=path.relative_to(package_dir).as_posix())


def export_snapshot(
    output_dir: Path,
    database_url: str,
    storage_dir: Path,
    object_store: SnapshotObjectStore,
    *,
    expected_revision: str | None = None,
) -> SnapshotManifest:
    """Create, validate, and immutably upload one complete local snapshot."""
    if not expected_revision or not expected_revision.strip():
        raise SnapshotExportError("An expected Alembic revision is required.")
    output_dir = Path(output_dir)
    storage_dir = Path(storage_dir)
    _ensure_disjoint_paths(output_dir, storage_dir)
    if not shutil.which("pg_dump"):
        raise SnapshotExportError("pg_dump executable was not found; no snapshot was created.")
    if not shutil.which("pg_restore"):
        raise SnapshotExportError(
            "pg_restore executable was not found; snapshot verification is unavailable."
        )

    try:
        metadata = asyncio.run(_collect_database_metadata(database_url))
    except SnapshotExportError:
        raise
    except RuntimeError:
        raise SnapshotExportError(
            "Database metadata collection must run outside an active event loop."
        ) from None
    if metadata.get("postgres_major") != 16:
        raise SnapshotExportError("Only PostgreSQL 16 sources are supported.")
    if metadata.get("alembic_revision") != expected_revision:
        raise SnapshotExportError(
            "Source Alembic revision does not match the expected deployed revision."
        )
    storage_files = _storage_files(storage_dir)
    _check_storage_references(metadata, storage_files)
    output_dir.mkdir(parents=True, exist_ok=True)
    snapshot_id = str(uuid.uuid4())
    final_package = output_dir / snapshot_id
    staging_package = output_dir / f".{snapshot_id}.partial"
    archive_path = output_dir / f"{snapshot_id}.tar.gz"
    staging_archive = output_dir / f".{snapshot_id}.partial.tar.gz"
    if final_package.exists() or archive_path.exists():
        raise SnapshotExportError("A snapshot with this identifier already exists.")

    try:
        staging_package.mkdir()
        dump_path = staging_package / "database.dump"
        _run_database_dump(database_url, dump_path)
        metadata_path = staging_package / "database_metadata.json"
        metadata_path.write_text(
            json.dumps(metadata, ensure_ascii=False, sort_keys=True, indent=2) + "\n",
            encoding="utf-8",
        )
        _copy_storage_files(storage_files, staging_package)
        try:
            final_metadata = asyncio.run(_collect_database_metadata(database_url))
        except SnapshotExportError:
            raise
        except RuntimeError:
            raise SnapshotExportError(
                "Database metadata collection must run outside an active event loop."
            ) from None
        if final_metadata != metadata:
            raise SnapshotExportError("Source database metadata changed during snapshot creation.")

        assets: list[SnapshotAsset] = []
        for path in sorted(staging_package.rglob("*")):
            if path.is_file():
                relative = path.relative_to(staging_package).as_posix()
                assets.append(
                    SnapshotAsset(
                        path=relative,
                        size_bytes=path.stat().st_size,
                        sha256=_sha256_file(path),
                    )
                )
        extensions = tuple(
            SnapshotExtension(
                name=str(extension["name"]),
                version=str(extension["version"]),
                schema=str(extension["schema"]),
            )
            for extension in sorted(metadata["extensions"], key=lambda item: item["name"])
        )
        manifest = SnapshotManifest(
            manifest_version=SNAPSHOT_MANIFEST_VERSION,
            snapshot_id=snapshot_id,
            created_at=datetime.now(UTC).isoformat(),
            app_commit=_app_commit(),
            alembic_revision=str(metadata["alembic_revision"]),
            postgres_major=int(metadata["postgres_major"]),
            postgres_version=str(metadata["postgres_version"]),
            extensions=extensions,
            assets=tuple(assets),
        )
        manifest_path = staging_package / "manifest.json"
        manifest_path.write_text(
            json.dumps(manifest.to_dict(), ensure_ascii=False, sort_keys=True, indent=2) + "\n",
            encoding="utf-8",
        )
        manifest = validate_snapshot(staging_package, expected_revision=manifest.alembic_revision)
        _build_archive(staging_package, staging_archive)
        validate_snapshot(staging_archive, expected_revision=manifest.alembic_revision)
        archive_hash = _sha256_file(staging_archive)
        object_store.put_immutable(
            f"snapshots/{snapshot_id}/snapshot.tar.gz",
            staging_archive,
            archive_hash,
        )
        staging_package.rename(final_package)
        staging_archive.rename(archive_path)
        return manifest
    except (SnapshotExportError, SnapshotValidationError):
        raise
    except Exception:
        raise SnapshotExportError("Snapshot creation or private upload failed.") from None
    finally:
        if staging_package.exists():
            shutil.rmtree(staging_package, ignore_errors=True)
        if staging_archive.exists():
            staging_archive.unlink(missing_ok=True)


class S3SnapshotObjectStore:
    """Private S3-compatible snapshot bucket client with create-only writes."""

    def __init__(self, bucket: str, region: str | None = None) -> None:
        if not bucket.strip():
            raise ValueError("A private snapshot bucket is required.")
        try:
            self._client = boto3.client("s3", region_name=region)
        except Exception:
            raise SnapshotExportError(
                "Unable to initialize the private snapshot object store."
            ) from None
        try:
            service_model = self._client.meta.service_model
            conditional_write_supported = all(
                "IfNoneMatch" in service_model.operation_model(operation).input_shape.members
                for operation in ("PutObject", "CompleteMultipartUpload")
            )
        except Exception:
            conditional_write_supported = False
        if not conditional_write_supported:
            raise SnapshotExportError(
                "The installed S3 client lacks conditional create-only writes."
            )
        self._bucket = bucket

    @staticmethod
    def _validate_key(key: str) -> None:
        if (
            "\\" in key
            or "\x00" in key
            or key.startswith("/")
            or any(part in {"", ".", ".."} for part in key.split("/"))
            or re.match(r"^[A-Za-z]:", key)
        ):
            raise ValueError("Snapshot object key is unsafe.")

    def put_immutable(self, key: str, source: Path, sha256: str) -> None:
        self._validate_key(key)
        size = source.stat().st_size
        if size > _S3_MULTIPART_LIMIT:
            raise SnapshotExportError("Snapshot bundle exceeds the private bucket size limit.")
        if _sha256_file(source) != sha256:
            raise SnapshotExportError("Snapshot archive hash changed before upload.")
        try:
            if size <= _S3_SINGLE_PUT_LIMIT:
                checksum = base64.b64encode(bytes.fromhex(sha256)).decode("ascii")
                with source.open("rb") as body:
                    self._client.put_object(
                        Bucket=self._bucket,
                        Key=key,
                        Body=body,
                        ContentLength=size,
                        ContentType="application/gzip",
                        ChecksumSHA256=checksum,
                        Metadata={"sha256": sha256},
                        IfNoneMatch="*",
                    )
            else:
                self._put_multipart(key, source, sha256, size)
        except Exception:
            raise SnapshotExportError("Private immutable snapshot upload failed.") from None

    def _put_multipart(self, key: str, source: Path, sha256: str, size: int) -> None:
        upload_id: str | None = None
        try:
            upload_id = self._client.create_multipart_upload(
                Bucket=self._bucket,
                Key=key,
                ContentType="application/gzip",
                Metadata={"sha256": sha256},
            )["UploadId"]
            parts: list[dict[str, str | int]] = []
            digest = hashlib.sha256()
            part_size = max(_S3_PART_SIZE, (size + 9999) // 10000)
            with source.open("rb") as body:
                part_number = 1
                while chunk := body.read(part_size):
                    digest.update(chunk)
                    result = self._client.upload_part(
                        Bucket=self._bucket,
                        Key=key,
                        UploadId=upload_id,
                        PartNumber=part_number,
                        Body=chunk,
                    )
                    parts.append({"ETag": result["ETag"], "PartNumber": part_number})
                    part_number += 1
            if digest.hexdigest() != sha256:
                raise SnapshotExportError("Snapshot archive changed during multipart upload.")
            self._client.complete_multipart_upload(
                Bucket=self._bucket,
                Key=key,
                UploadId=upload_id,
                MultipartUpload={"Parts": parts},
                IfNoneMatch="*",
            )
        except Exception:
            if upload_id is not None:
                with contextlib.suppress(Exception):
                    self._client.abort_multipart_upload(
                        Bucket=self._bucket,
                        Key=key,
                        UploadId=upload_id,
                    )
            raise

    def get_to_file(self, key: str, destination: Path) -> None:
        self._validate_key(key)
        destination = Path(destination)
        partial = destination.with_name(destination.name + ".partial")
        try:
            destination.parent.mkdir(parents=True, exist_ok=True)
            response = self._client.get_object(Bucket=self._bucket, Key=key)
            body = response["Body"]
            with partial.open("wb") as target:
                while chunk := body.read(1024 * 1024):
                    target.write(chunk)
            body.close()
            partial.replace(destination)
        except Exception:
            partial.unlink(missing_ok=True)
            raise SnapshotExportError("Private snapshot download failed.") from None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create and privately upload a local snapshot.")
    parser.add_argument("--database-url", default=os.environ.get("DATABASE_URL"))
    parser.add_argument(
        "--storage-dir",
        type=Path,
        default=Path(
            os.environ.get(
                "STORAGE_DIR", str(_REPO_ROOT / "ai-learning-hub-api" / "data" / "storage")
            )
        ),
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path(os.environ.get("SNAPSHOT_OUTPUT_DIR", str(_REPO_ROOT / "data" / "snapshots"))),
    )
    parser.add_argument("--bucket", default=os.environ.get("SNAPSHOT_BUCKET"))
    parser.add_argument("--region", default=os.environ.get("AWS_REGION"))
    parser.add_argument(
        "--expected-revision",
        default=os.environ.get("SNAPSHOT_EXPECTED_ALEMBIC_REVISION"),
        help="Required deployed Alembic revision (or SNAPSHOT_EXPECTED_ALEMBIC_REVISION).",
    )
    args = parser.parse_args(argv)
    if not args.database_url:
        parser.error("--database-url or DATABASE_URL is required.")
    if not args.bucket:
        parser.error("--bucket or SNAPSHOT_BUCKET is required.")
    if not args.expected_revision:
        parser.error("--expected-revision or SNAPSHOT_EXPECTED_ALEMBIC_REVISION is required.")
    try:
        store = S3SnapshotObjectStore(args.bucket, args.region)
        manifest = export_snapshot(
            args.output_dir,
            args.database_url,
            args.storage_dir,
            store,
            expected_revision=args.expected_revision,
        )
    except (SnapshotExportError, SnapshotValidationError) as error:
        print(f"Snapshot export failed: {error}", file=sys.stderr)
        return 1
    print(f"Snapshot {manifest.snapshot_id} exported and uploaded.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
