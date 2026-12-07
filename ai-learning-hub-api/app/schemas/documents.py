"""Pydantic schemas cho module tài liệu / học liệu."""

from typing import Literal

from pydantic import BaseModel, Field


class DocumentBase(BaseModel):
    title: str
    description: str | None = None
    resource_type: str = Field(default="pdf", alias="resourceType")
    scope: str = "school"
    course_id: str | None = Field(default=None, alias="courseId")
    difficulty: str | None = None
    official_level: str = Field(default="none", alias="officialLevel")

    model_config = {"populate_by_name": True}


class DocumentCreateLink(BaseModel):
    url: str
    title: str | None = None
    description: str | None = None
    course_id: str | None = Field(default=None, alias="courseId")
    type: Literal["youtube", "link"] = "youtube"
    scope: str = "school"
    duration_seconds: int | None = Field(default=None, alias="durationSeconds")

    model_config = {"populate_by_name": True}


class DocumentResponse(BaseModel):
    id: str
    title: str
    description: str | None = None
    resource_type: str = Field(alias="resourceType")
    scope: str
    status: str
    course_id: str | None = Field(default=None, alias="courseId")
    uploaded_by: str = Field(alias="uploadedBy")
    file_url: str | None = Field(default=None, alias="fileUrl")
    file_size: int | None = Field(default=None, alias="fileSize")
    sha256_hash: str | None = Field(default=None, alias="sha256Hash")
    youtube_id: str | None = Field(default=None, alias="youtubeId")
    duration_seconds: int | None = Field(default=None, alias="durationSeconds")
    total_pages: int | None = Field(default=None, alias="totalPages")
    current_version: int = Field(default=1, alias="currentVersion")
    processing_status: str = Field(default="queued", alias="processingStatus")
    processing_progress: int = Field(default=0, alias="processingProgress")
    processing_error: str | None = Field(default=None, alias="processingError")
    created_at: str = Field(alias="createdAt")
    updated_at: str = Field(alias="updatedAt")

    model_config = {"populate_by_name": True}


class ProcessingStateResponse(BaseModel):
    document_id: str = Field(alias="documentId")
    stage: str
    progress: int
    error: str | None = None

    model_config = {"populate_by_name": True}
