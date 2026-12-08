"""Cấu hình tập trung cho backend, đọc biến môi trường (12-factor)."""

import json
import os
from functools import lru_cache
from typing import Any, Literal

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Biến môi trường đã kiểm chứng kiểu."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    project_name: str = "AI Learning Hub API"
    api_version: str = "1.0.0-b1"
    environment: Literal["development", "production"] = "development"
    port: int = 8080
    api_prefix: str = "/api/v1"

    # Postgres 16 (URL sync dùng đủ chỗ; async chuyển bằng replace bên dưới).
    database_url_sync: str = Field(
        default="postgresql://alh_user:postgres@localhost:5432/alh",
        validation_alias=AliasChoices("DATABASE_URL", "DATABASE_URL_SYNC"),
    )
    redis_url: str = "redis://localhost:6379/0"

    secret_key: str = Field(
        validation_alias=AliasChoices("SECRET_KEY", "JWT_SECRET_KEY", "JWT_SECRET"),
    )
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7

    cookie_session_name: str = "alh_session"
    cookie_refresh_name: str = "alh_refresh"
    cookie_secure: bool = Field(default_factory=lambda: bool(os.environ.get("VERCEL")))
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    allowed_origins: list[str] = Field(
        default_factory=lambda: [
            origin
            for origin in [
                "http://localhost:3000",
                "http://127.0.0.1:3000",
                f"https://{os.environ['VERCEL_URL']}" if os.environ.get("VERCEL_URL") else "",
                (
                    f"https://{os.environ['VERCEL_PROJECT_PRODUCTION_URL']}"
                    if os.environ.get("VERCEL_PROJECT_PRODUCTION_URL")
                    else ""
                ),
            ]
            if origin
        ],
        validation_alias=AliasChoices("CORS_ORIGINS", "ALLOWED_ORIGINS"),
    )

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_allowed_origins(cls, value: Any) -> list[str]:
        if isinstance(value, str):
            value = value.strip()
            if value.startswith("[") and value.endswith("]"):
                try:
                    loaded = json.loads(value)
                    if isinstance(loaded, list):
                        return [str(x) for x in loaded]
                except Exception:
                    pass
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        if isinstance(value, list):
            return [str(x) for x in value]
        return ["http://localhost:3000", "http://127.0.0.1:3000"]

    # Rate limit / lockout
    login_rate_limit_attempts: int = 5
    login_rate_limit_window_seconds: int = 60
    login_max_attempts: int = 5
    login_lockout_seconds: int = 900
    general_rate_limit_attempts: int = 300
    general_rate_limit_window_seconds: int = 60
    code_submit_rate_limit_attempts: int = 15
    code_submit_rate_limit_window_seconds: int = 60
    ai_message_rate_limit_attempts: int = 30
    ai_message_rate_limit_window_seconds: int = 60

    # SMTP Email Settings (Phase C)
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "noreply@tuhoc.edu.vn"
    smtp_from_name: str = "Hệ thống Tự học ALH"
    smtp_use_tls: bool = False
    mail_dev_mode: bool = True
    mail_outbox_dir: str = Field(
        default_factory=lambda: "/tmp/alh_outbox" if os.environ.get("VERCEL") else "data/outbox",
    )

    # Token đặt lại mật khẩu (dùng 1 lần)
    reset_token_expire_minutes: int = 30

    # Học liệu & Lưu trữ tệp (B2a)
    storage_dir: str = Field(
        default_factory=lambda: "/tmp/alh_storage" if os.environ.get("VERCEL") else "data/storage",
        validation_alias=AliasChoices("STORAGE_DIR"),
    )
    storage_s3_bucket: str = Field(
        default="",
        validation_alias=AliasChoices("STORAGE_S3_BUCKET"),
    )
    storage_s3_endpoint_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices("STORAGE_S3_ENDPOINT_URL"),
    )
    storage_s3_region: str = Field(
        default="",
        validation_alias=AliasChoices("STORAGE_S3_REGION", "AWS_REGION"),
    )
    storage_s3_access_key_id: str = Field(
        default="",
        validation_alias=AliasChoices("STORAGE_S3_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID"),
    )
    storage_s3_secret_access_key: str = Field(
        default="",
        validation_alias=AliasChoices("STORAGE_S3_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY"),
    )
    snapshot_bucket: str = Field(
        default="",
        validation_alias=AliasChoices("SNAPSHOT_BUCKET"),
    )
    snapshot_region: str = Field(
        default="",
        validation_alias=AliasChoices("SNAPSHOT_REGION"),
    )
    restore_control_database_url: str = Field(
        default="",
        validation_alias=AliasChoices("RESTORE_CONTROL_DATABASE_URL"),
    )
    restore_target_database_url: str = Field(
        default="",
        validation_alias=AliasChoices("RESTORE_TARGET_DATABASE_URL"),
    )
    restore_expected_alembic_revision: str = Field(
        default="",
        validation_alias=AliasChoices("RESTORE_EXPECTED_ALEMBIC_REVISION"),
    )
    restore_enabled: bool = Field(
        default=False,
        validation_alias=AliasChoices("RESTORE_ENABLED"),
    )
    restore_work_dir: str = Field(
        default="data/restore-work",
        validation_alias=AliasChoices("RESTORE_WORK_DIR"),
    )
    max_upload_size_bytes: int = Field(
        default=50 * 1024 * 1024,  # 50MB
        validation_alias=AliasChoices("MAX_UPLOAD_SIZE_BYTES"),
    )
    user_storage_quota_bytes: int = Field(
        default=500 * 1024 * 1024,  # 500MB
        validation_alias=AliasChoices("USER_STORAGE_QUOTA_BYTES"),
    )
    allowed_upload_extensions: list[str] = Field(
        default_factory=lambda: [".pdf", ".docx", ".pptx", ".srt", ".vtt", ".mp4", ".webm"],
    )

    # Tracking giờ học & hoàn thành (B2b)
    study_max_coverage_speed_factor: float = 2.0
    study_completion_threshold: float = 0.8

    # YouTube API Integration (YT-FIX)
    youtube_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("YOUTUBE_API_KEY"),
    )

    # AI Advisor LLM Adapter (Google Gemini 2.5 Flash default)
    gemini_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("GEMINI_API_KEY", "GOOGLE_API_KEY"),
    )
    gemini_model: str = Field(
        default="gemini-2.5-flash",
        validation_alias=AliasChoices("GEMINI_MODEL"),
    )

    @property
    def is_production(self) -> bool:
        """True nếu chạy môi trường production (Redis, cookie phải chuẩn)."""
        return self.environment == "production"

    @property
    def database_url_async(self) -> str:
        """URL asyncpg sinh từ URL sync (dùng cho SQLAlchemy async)."""
        url = self.database_url_sync
        if url.startswith("postgresql+asyncpg://"):
            return url
        if url.startswith("postgresql://"):
            return "postgresql+asyncpg://" + url.removeprefix("postgresql://")
        if url.startswith("postgres://"):
            return "postgresql+asyncpg://" + url.removeprefix("postgres://")
        return url


@lru_cache
def get_settings() -> Settings:
    """Cache cài đặt (đọc .env + os.environ)."""
    return Settings()


settings = get_settings()
