"""API Quản lý học liệu, tệp, phiên bản và theo dõi xử lý nền."""

import contextlib
import json
import logging
import unicodedata
import uuid
from datetime import UTC, datetime
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import (
    APIRouter,
    BackgroundTasks,
    File,
    Form,
    Header,
    Query,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import and_, delete, func, or_, select

from app.api.deps import DB, CurrentUser
from app.core.config import settings
from app.core.errors import APIError
from app.models.curriculum import CurriculumResourceUnit
from app.models.models import (
    AiUsageLog,
    Chapter,
    Concept,
    Course,
    Document,
    DocumentConcept,
    DocumentFavorite,
    DocumentNote,
    DocumentVersion,
    Enrollment,
    LectureNote,
    LectureNoteVersion,
    Notification,
    ProcessingJob,
    StudyBookmark,
    StudyHeartbeat,
    StudySession,
    TeacherAssignment,
    TeacherProfile,
    TextChunk,
    Transcript,
    User,
)
from app.schemas.documents import DocumentCreateLink
from app.services.markdown import render_markdown
from app.services.ssrf import SSRFValidationError, safe_fetch_link_preview
from app.services.storage import parse_range_header, storage
from app.services.upload_security import (
    calculate_sha256,
    detect_mime_and_validate,
)
from app.services.youtube import (
    YouTubeError,
    extract_youtube_id,
    fetch_youtube_oembed,
    fetch_youtube_preview,
    get_verified_youtube_duration,
    parse_youtube_url_meta,
)
from app.worker.tasks import execute_processing_job

router = APIRouter(prefix="/documents", tags=["documents"])
logger = logging.getLogger(__name__)


async def _teacher_has_course_access(db: DB, user: User, course_id: str | None) -> bool:
    if user.role == "admin":
        return True
    if user.role != "teacher" or not course_id:
        return False
    result = await db.execute(
        select(TeacherAssignment.id).where(
            TeacherAssignment.teacher_id == user.id,
            TeacherAssignment.course_id == course_id,
        )
    )
    if result.scalar_one_or_none() is not None:
        return True
    profile = await db.scalar(select(TeacherProfile).where(TeacherProfile.user_id == user.id))
    return bool(profile and course_id in (profile.assigned_class_names or []))


async def _ensure_upload_scope(db: DB, user: User, scope: str, course_id: str | None) -> str:
    if scope not in {"school", "personal", "community"}:
        raise APIError(422, "INVALID_SCOPE", "Phạm vi tài liệu không hợp lệ.")
    if scope == "personal":
        return "published"
    if not await _teacher_has_course_access(db, user, course_id):
        if user.role == "student":
            return "published" if scope == "school" else "pending_approval"
        raise APIError(
            403,
            "COURSE_ASSIGNMENT_REQUIRED",
            "Giảng viên chỉ được quản lý học liệu trong môn được phân công.",
        )
    return "published" if scope == "school" else "pending_approval"


async def _check_personal_quota(
    db: DB, user: User, file_size: int, replacing_document_id: str | None = None
) -> None:
    conditions = [
        Document.uploaded_by == user.id,
        Document.scope == "personal",
        Document.deleted_at.is_(None),
    ]
    if replacing_document_id:
        conditions.append(Document.id != replacing_document_id)
    used = await db.scalar(
        select(func.coalesce(func.sum(Document.file_size), 0)).where(
            *conditions,
        )
    )
    if int(used or 0) + file_size > settings.user_storage_quota_bytes:
        raise APIError(
            413,
            "PERSONAL_STORAGE_QUOTA_EXCEEDED",
            "Tài liệu cá nhân vượt hạn mức dung lượng.",
        )


def _check_doc_access(doc: Document, user: User) -> None:
    """Kiểm tra quyền truy cập tài liệu cá nhân / phân quyền."""
    if doc.deleted_at is not None:
        raise APIError(404, "NOT_FOUND", "Tài liệu không tồn tại hoặc đã bị xoá.")

    if user.role == "admin":
        return

    # Tài liệu cá nhân: chỉ người tải lên mới được xem
    if doc.scope == "personal" and doc.uploaded_by != user.id:
        raise APIError(
            403,
            "PERMISSION_DENIED",
            "Bạn không có quyền truy cập tài liệu cá nhân của người khác.",
        )


@router.post("/upload", status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    db: DB,
    user: CurrentUser,
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile, File(...)],
    subtitle: Annotated[UploadFile | None, File()] = None,
    meta: Annotated[str | None, Form()] = None,
) -> dict[str, Any]:
    """Tải lên tệp tài liệu mới (PDF, DOCX, PPTX, Video) với xác thực an toàn."""
    content = await file.read()
    file_size = len(content)
    filename = file.filename or "uploaded_file"

    resource_type, mime_type = detect_mime_and_validate(filename, content, file_size)

    meta_dict: dict[str, Any] = {}
    if meta:
        with contextlib.suppress(Exception):
            meta_dict = json.loads(meta)

    title = meta_dict.get("title") or filename
    raw_course_id = meta_dict.get("courseId") or meta_dict.get("course_id")
    scope = meta_dict.get("scope", "school")
    difficulty = meta_dict.get("difficulty")
    official_level = meta_dict.get("officialLevel", "none")
    tags = meta_dict.get("tags")

    # Kiểm tra khóa ngoại course_id
    course_id: str | None = None
    if raw_course_id:
        c_res = await db.execute(select(Course.id).where(Course.id == raw_course_id))
        if c_res.scalar_one_or_none():
            course_id = raw_course_id
    status_value = await _ensure_upload_scope(db, user, scope, course_id)
    if scope == "personal":
        await _check_personal_quota(db, user, file_size)

    sha256 = calculate_sha256(content)
    duplicate = await db.scalar(
        select(Document.id).where(
            Document.uploaded_by == user.id,
            Document.sha256_hash == sha256,
            Document.deleted_at.is_(None),
        )
    )
    if duplicate:
        logger.warning(
            "Duplicate document content detected: user=%s document=%s", user.id, duplicate
        )
    doc_id = f"doc_{uuid.uuid4().hex[:12]}"
    storage_key, rel_path, _ = storage.save(content, filename, subfolder=doc_id)

    if subtitle is not None:
        sub_content = await subtitle.read()
        if sub_content:
            storage.save(sub_content, subtitle.filename or "sub.srt", subfolder=f"{doc_id}/sub")

    doc = Document(
        id=doc_id,
        title=title,
        description=meta_dict.get("description"),
        resource_type=resource_type,
        scope=scope,
        status=status_value,
        course_id=course_id,
        uploaded_by=user.id,
        file_url=f"/api/v1/documents/{doc_id}/file",
        file_size=file_size,
        storage_path=rel_path,
        storage_key=storage_key,
        sha256_hash=sha256,
        mime_type=mime_type,
        difficulty=difficulty,
        official_level=official_level,
        tags=tags if isinstance(tags, list) else None,
        current_version=1,
        processing_status="queued",
        processing_progress=0,
    )
    db.add(doc)

    ver = DocumentVersion(
        id=uuid.uuid4(),
        document_id=doc_id,
        version_number=1,
        storage_path=rel_path,
        storage_key=storage_key,
        file_size=file_size,
        sha256_hash=sha256,
        change_summary="Phiên bản tải lên đầu tiên",
        created_by=user.id,
    )
    db.add(ver)

    job = ProcessingJob(
        id=uuid.uuid4(),
        document_id=doc_id,
        stage="queued",
        progress=0,
    )
    db.add(job)
    await db.commit()
    await db.refresh(doc)

    background_tasks.add_task(execute_processing_job, job.id)

    return {
        "id": doc.id,
        "title": doc.title,
        "resourceType": doc.resource_type,
        "scope": doc.scope,
        "status": doc.status,
        "duplicateWarning": bool(duplicate),
        "courseId": doc.course_id,
        "uploadedBy": str(doc.uploaded_by),
        "fileUrl": doc.file_url,
        "fileSize": doc.file_size,
        "sha256Hash": doc.sha256_hash,
        "currentVersion": doc.current_version,
        "processingStatus": doc.processing_status,
        "processing": {
            "documentId": doc.id,
            "jobId": str(job.id),
            "stage": job.stage,
            "progress": job.progress,
        },
    }


@router.post("/link", status_code=status.HTTP_201_CREATED)
async def add_link_document(
    payload: DocumentCreateLink,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Thêm tài liệu liên kết ngoài hoặc YouTube."""
    url = payload.url.strip()
    youtube_id = extract_youtube_id(url)
    doc_id = f"doc_{uuid.uuid4().hex[:12]}"

    course_id: str | None = None
    if payload.course_id:
        c_res = await db.execute(select(Course.id).where(Course.id == payload.course_id))
        if c_res.scalar_one_or_none():
            course_id = payload.course_id
    status_value = await _ensure_upload_scope(db, user, payload.scope, course_id)

    if youtube_id:
        oembed = fetch_youtube_oembed(youtube_id)
        # SERVER QUYẾT ĐỊNH THỜI LƯỢNG (DÙNG YOUTUBE API V3 NẾU CÓ HOẶC FALLBACK)
        server_duration = get_verified_youtube_duration(youtube_id)
        title = payload.title or oembed["title"]
        resource_type = "video"
        doc = Document(
            id=doc_id,
            title=title,
            description=payload.description,
            resource_type=resource_type,
            scope=payload.scope,
            status=status_value,
            course_id=course_id,
            uploaded_by=user.id,
            external_url=url,
            youtube_id=youtube_id,
            duration_seconds=server_duration,
            processing_status="ready",
            processing_progress=100,
        )
    else:
        title = payload.title or url
        resource_type = "link"
        doc = Document(
            id=doc_id,
            title=title,
            description=payload.description,
            resource_type=resource_type,
            scope=payload.scope,
            status="published",
            course_id=course_id,
            uploaded_by=user.id,
            external_url=url,
            processing_status="ready",
            processing_progress=100,
        )

    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    return {
        "id": doc.id,
        "title": doc.title,
        "resourceType": doc.resource_type,
        "scope": doc.scope,
        "courseId": doc.course_id,
        "uploadedBy": str(doc.uploaded_by),
        "externalUrl": doc.external_url,
        "youtubeId": doc.youtube_id,
        "durationSeconds": doc.duration_seconds,
        "processingStatus": doc.processing_status,
    }


@router.post("/preview/youtube")
async def preview_youtube(url_data: dict[str, str]) -> dict[str, Any]:
    """Xem trước thông tin video hoặc playlist YouTube từ URL."""
    url = url_data.get("url", "")
    try:
        meta = parse_youtube_url_meta(url) if url else {}
    except ValueError as exc:
        raise APIError(400, "INVALID_YOUTUBE_URL", str(exc)) from exc

    if not meta.get("video_id") and not meta.get("playlist_id"):
        raise APIError(400, "INVALID_YOUTUBE_URL", "URL YouTube không hợp lệ.")
    try:
        return fetch_youtube_preview(url)
    except YouTubeError as exc:
        raise APIError(exc.status_code, exc.code, exc.message) from exc
    except ValueError as exc:
        raise APIError(400, "INVALID_YOUTUBE_URL", str(exc)) from exc


@router.patch("/{document_id}/duration")
async def update_document_duration(
    document_id: str,
    payload: dict[str, Any],
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Cập nhật thời lượng học liệu khi client đo được từ trình phát (1 <= d <= 43200)."""
    duration = payload.get("durationSeconds")
    if duration is None or not isinstance(duration, (int, float)) or duration < 1 or duration > 43200:
        raise APIError(422, "INVALID_DURATION", "Thời lượng phải từ 1 đến 43200 giây.")

    doc = await db.get(Document, document_id)
    if not doc or doc.deleted_at is not None:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    # Cho phép nếu là admin, teacher, hoặc chính người tải lên
    # Hoặc nếu tài liệu hiện chưa có thời lượng hợp lệ
    if user.role not in ("admin", "teacher") and doc.uploaded_by != user.id and doc.duration_seconds and doc.duration_seconds > 0:
        raise APIError(403, "FORBIDDEN", "Không có quyền sửa thời lượng của tài liệu này.")

    doc.duration_seconds = int(duration)
    await db.commit()
    await db.refresh(doc)
    return {
        "id": doc.id,
        "durationSeconds": doc.duration_seconds,
    }


@router.get("")
async def list_documents(
    db: DB,
    user: CurrentUser,
    course_id: Annotated[str | None, Query(alias="courseId")] = None,
    resource_type: Annotated[str | None, Query(alias="resourceType")] = None,
    scope: str | None = None,
    difficulty: str | None = None,
    official_level: Annotated[str | None, Query(alias="officialLevel")] = None,
    q: str | None = None,
    search: str | None = None,
    tag: str | None = None,
    sort: str = Query(default="createdAt", pattern="^(createdAt|title|fileSize)$"),
    order: str = Query(default="desc", pattern="^(asc|desc)$"),
    sort_by: Annotated[str | None, Query(alias="sortBy")] = None,
    sort_dir: Annotated[str | None, Query(alias="sortDir")] = None,
    page: int = Query(default=1, ge=1),
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 20,
) -> dict[str, Any]:
    """Liệt kê danh sách tài liệu với phân quyền nghiêm ngặt."""
    from app.core.search_utils import sql_ilike_unaccent
    effective_q = q or search
    if sort_by in {"recent", "createdAt"}:
        sort = "createdAt"
    elif sort_by == "title":
        sort = "title"
    elif sort_by in {"size", "fileSize"}:
        sort = "fileSize"
    if sort_dir in {"asc", "desc"}:
        order = sort_dir
    query = select(Document).where(Document.deleted_at.is_(None))

    if user.role == "student":
        query = query.where(
            or_(
                Document.scope == "school",
                Document.uploaded_by == user.id,
                (Document.scope == "community") & (Document.status == "published"),
            )
        )
    elif user.role == "teacher":
        assignments = await db.scalars(
            select(TeacherAssignment.course_id).where(TeacherAssignment.teacher_id == user.id)
        )
        assigned = set(assignments)
        profile = await db.scalar(select(TeacherProfile).where(TeacherProfile.user_id == user.id))
        if profile:
            assigned.update(profile.assigned_class_names or [])
        query = query.where(
            or_(
                Document.uploaded_by == user.id,
                and_(
                    Document.course_id.in_(assigned),
                    Document.status == "published",
                    Document.scope.in_(["school", "community"]),
                ),
            )
        )

    if course_id and course_id != "all":
        query = query.where(Document.course_id == course_id)
    if resource_type and resource_type != "all":
        query = query.where(Document.resource_type == resource_type)
    if scope and scope != "all":
        query = query.where(Document.scope == scope)
    if difficulty and difficulty != "all":
        query = query.where(Document.difficulty == difficulty)
    if official_level and official_level != "all":
        query = query.where(Document.official_level == official_level)
    if effective_q and effective_q.strip():
        kw = effective_q.strip()
        query = query.where(
            or_(
                sql_ilike_unaccent(Document.title, kw),
                sql_ilike_unaccent(func.coalesce(Document.description, ""), kw),
            )
        )
    if tag:
        query = query.where(Document.tags.contains([tag]))

    count_query = select(func.count()).select_from(query.subquery())
    total_count = (await db.execute(count_query)).scalar_one()

    offset = (page - 1) * page_size
    sort_column = {
        "createdAt": Document.created_at,
        "title": Document.title,
        "fileSize": Document.file_size,
    }[sort]
    query = (
        query.order_by(sort_column.asc() if order == "asc" else sort_column.desc())
        .offset(offset)
        .limit(page_size)
    )
    docs = (await db.execute(query)).scalars().all()

    items = [
        {
            "id": d.id,
            "title": d.title,
            "description": d.description,
            "resourceType": d.resource_type,
            "scope": d.scope,
            "status": d.status,
            "officialLevel": d.official_level,
            "courseId": d.course_id,
            "uploadedBy": str(d.uploaded_by),
            "fileUrl": d.file_url,
            "fileSize": d.file_size,
            "sha256Hash": d.sha256_hash,
            "youtubeId": d.youtube_id,
            "durationSeconds": d.duration_seconds,
            "chapterId": str(d.chapter_id) if d.chapter_id else None,
            "tags": d.tags or [],
            "totalPages": d.total_pages,
            "currentVersion": d.current_version,
            "processingStatus": d.processing_status,
            "processingProgress": d.processing_progress,
            "createdAt": d.created_at.isoformat() if d.created_at else None,
            "updatedAt": d.updated_at.isoformat() if d.updated_at else None,
            "isSample": bool(getattr(d, "is_sample", False)),
        }
        for d in docs
    ]

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "pageSize": page_size,
    }


@router.get("/videos")
async def list_videos(db: DB, user: CurrentUser) -> list[dict[str, Any]]:
    """Liệt kê video mà người dùng có thể phát."""
    result = await db.execute(
        select(Document)
        .where(
            Document.resource_type == "video",
            Document.deleted_at.is_(None),
            or_(Document.scope != "personal", Document.uploaded_by == user.id),
        )
        .order_by(Document.created_at.desc())
    )
    return [
        {
            "id": doc.id,
            "title": doc.title,
            "courseId": doc.course_id,
            "fileUrl": doc.file_url,
            "externalUrl": doc.external_url,
            "youtubeId": doc.youtube_id,
            "durationSeconds": doc.duration_seconds,
            "processingStatus": doc.processing_status,
        }
        for doc in result.scalars()
    ]


@router.get("/tags")
async def list_document_tags(db: DB, user: CurrentUser) -> list[dict[str, Any]]:
    """Liệt kê tag và số lần dùng trong tài liệu người dùng được xem."""
    result = await db.execute(
        select(Document).where(
            Document.deleted_at.is_(None),
            or_(Document.scope != "personal", Document.uploaded_by == user.id),
        )
    )
    counts: dict[str, int] = {}
    for doc in result.scalars():
        for tag in doc.tags or []:
            counts[tag] = counts.get(tag, 0) + 1
    return [
        {"id": tag, "name": tag, "slug": tag.lower().replace(" ", "-"), "usageCount": count}
        for tag, count in sorted(counts.items())
    ]


async def _document_for_management(db: DB, document_id: str, user: User) -> Document:
    doc = await db.scalar(select(Document).where(Document.id == document_id))
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")
    if user.role != "admin" and (
        doc.uploaded_by != user.id and not await _teacher_has_course_access(db, user, doc.course_id)
    ):
        raise APIError(403, "PERMISSION_DENIED", "Bạn không có quyền quản lý tài liệu này.")
    return doc


def _version_payload(version: DocumentVersion, doc: Document) -> dict[str, Any]:
    return {
        "id": str(version.id),
        "documentId": doc.id,
        "version": version.version_number,
        "note": version.change_summary or "",
        "createdAt": version.created_at.isoformat() if version.created_at else None,
        "fileSizeBytes": version.file_size or 0,
        "isCurrent": version.version_number == doc.current_version,
    }


@router.post("/official-metadata")
async def set_official_metadata(
    payload: dict[str, Any], db: DB, user: CurrentUser
) -> dict[str, Any]:
    """Gán mức chính thống, môn, chương và khái niệm cho học liệu."""
    document_id = payload.get("documentId")
    if not isinstance(document_id, str):
        raise APIError(422, "INVALID_DOCUMENT_ID", "documentId là bắt buộc.")
    doc = await _document_for_management(db, document_id, user)
    if user.role == "student":
        raise APIError(
            403,
            "PERMISSION_DENIED",
            "Sinh viên không được quản lý học liệu chính thống.",
        )
    if "officialLevel" in payload:
        doc.official_level = str(payload["officialLevel"])
    if "isOfficial" in payload:
        doc.scope = "school" if bool(payload["isOfficial"]) else "community"
        doc.status = "published" if doc.scope == "school" else "pending_approval"
    chapter_id = payload.get("chapterId")
    if chapter_id is not None:
        try:
            chapter_uuid = uuid.UUID(str(chapter_id))
        except ValueError:
            raise APIError(422, "INVALID_CHAPTER_ID", "chapterId không hợp lệ.") from None
        chapter = await db.scalar(select(Chapter).where(Chapter.id == chapter_uuid))
        if not chapter or chapter.document_id != doc.id:
            raise APIError(404, "CHAPTER_NOT_FOUND", "Chương không thuộc tài liệu.")
        doc.chapter_id = chapter_uuid
    concept_ids = payload.get("conceptIds")
    if isinstance(concept_ids, list):
        await db.execute(delete(DocumentConcept).where(DocumentConcept.document_id == doc.id))
        for concept_id in concept_ids:
            concept = await db.scalar(select(Concept).where(Concept.id == str(concept_id)))
            if concept and concept.course_id == doc.course_id:
                db.add(DocumentConcept(document_id=doc.id, concept_id=concept.id))
    await db.commit()
    await db.refresh(doc)
    return await get_document(document_id, db, user)


@router.post("/versions")
async def publish_version(payload: dict[str, Any], db: DB, user: CurrentUser) -> dict[str, Any]:
    """Tạo bản ghi phiên bản mới, giữ toàn bộ lịch sử phiên bản cũ."""
    document_id = payload.get("documentId")
    if not isinstance(document_id, str):
        raise APIError(422, "INVALID_DOCUMENT_ID", "documentId là bắt buộc.")
    doc = await _document_for_management(db, document_id, user)
    doc.current_version += 1
    version = DocumentVersion(
        id=uuid.uuid4(),
        document_id=doc.id,
        version_number=doc.current_version,
        storage_path=doc.storage_path,
        storage_key=doc.storage_key,
        file_size=doc.file_size,
        sha256_hash=doc.sha256_hash,
        change_summary=str(payload.get("note") or "Cập nhật metadata"),
        created_by=user.id,
    )
    db.add(version)
    await db.commit()
    await db.refresh(version)
    return _version_payload(version, doc)


@router.get("/versions")
async def list_versions(
    db: DB, user: CurrentUser, document_id: Annotated[str, Query(alias="documentId")]
) -> list[dict[str, Any]]:
    """Liệt kê lịch sử phiên bản mới nhất trước."""
    doc = await _document_for_management(db, document_id, user)
    result = await db.execute(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == doc.id)
        .order_by(DocumentVersion.version_number.desc())
    )
    return [_version_payload(version, doc) for version in result.scalars()]


@router.post("/{document_id}/toggle-visibility")
async def toggle_visibility(document_id: str, db: DB, user: CurrentUser) -> dict[str, Any]:
    """Ẩn/hiện tài liệu chính thống do người có quyền quản lý."""
    doc = await _document_for_management(db, document_id, user)
    if user.role == "student":
        raise APIError(403, "PERMISSION_DENIED", "Sinh viên không được ẩn học liệu.")
    doc.status = "archived" if doc.status == "published" else "published"
    await db.commit()
    return await get_document(document_id, db, user)


@router.get("/without-lecture-notes")
async def list_without_lecture_notes(db: DB, user: CurrentUser) -> dict[str, Any]:
    """Danh sách học liệu chưa có bài giảng đi kèm (cho giảng viên/admin)."""
    if user.role not in ("teacher", "admin"):
        raise APIError(403, "PERMISSION_DENIED", "Chỉ giảng viên hoặc quản trị viên mới xem được.")
    subq = select(LectureNote.document_id)
    query = (
        select(Document)
        .where(
            Document.deleted_at.is_(None),
            Document.scope == "school",
            Document.id.not_in(subq),
        )
        .order_by(Document.created_at.desc())
        .limit(50)
    )
    docs = (await db.scalars(query)).all()
    return {"success": True, "data": [_serialize_document(d) for d in docs]}


@router.get("/{document_id}")
async def get_document(
    document_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Lấy chi tiết metadata một tài liệu."""
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        unit = await _get_resource_unit_by_id(db, document_id)
        if unit is not None:
            payload = _serialize_resource_unit_as_document(unit)
            payload.update(
                {
                    "fileSize": None,
                    "sha256Hash": None,
                    "hasLectureNotes": False,
                    "contentMarkdown": None,
                    "isAiGenerated": False,
                    "currentVersion": 1,
                    "chapterId": None,
                    "tags": [],
                    "processingStatus": "ready",
                    "processingProgress": 100,
                    "processingError": None,
                    "updatedAt": payload["createdAt"],
                }
            )
            return payload
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    _check_doc_access(doc, user)

    # Cho frontend biết có bài giảng hay không để KHÔNG gọi endpoint
    # `/lecture-notes` khi chắc chắn 404 (tránh lỗi console 404 vô ích).
    note_stmt = select(LectureNote.id).where(LectureNote.document_id == doc.id)
    if user.role == "student":
        note_stmt = note_stmt.where(LectureNote.status == "published")
    has_lecture_notes = (await db.scalar(note_stmt.limit(1))) is not None

    content_markdown: str | None = None
    if doc.resource_type in {"article", "text", "markdown", "lecture", "docs"}:
        doc_chunks = (
            await db.scalars(
                select(TextChunk)
                .where(TextChunk.document_id == doc.id)
                .order_by(TextChunk.chunk_index.asc())
            )
        ).all()
        if doc_chunks:
            content_markdown = "\n\n".join(c.content for c in doc_chunks if c.content)

    tags_list = list(doc.tags or [])
    return {
        "id": doc.id,
        "title": doc.title,
        "description": doc.description,
        "resourceType": doc.resource_type,
        "scope": doc.scope,
        "status": doc.status,
        "officialLevel": doc.official_level,
        "courseId": doc.course_id,
        "uploadedBy": str(doc.uploaded_by),
        "fileUrl": doc.file_url,
        "externalUrl": doc.external_url,
        "fileSize": doc.file_size,
        "sha256Hash": doc.sha256_hash,
        "youtubeId": doc.youtube_id,
        "durationSeconds": doc.duration_seconds,
        "totalPages": doc.total_pages,
        "hasLectureNotes": has_lecture_notes,
        "contentMarkdown": content_markdown,
        "isAiGenerated": "ai-authored" in tags_list,
        "currentVersion": doc.current_version,
        "chapterId": str(doc.chapter_id) if doc.chapter_id else None,
        "tags": tags_list,
        "processingStatus": doc.processing_status,
        "processingProgress": doc.processing_progress,
        "processingError": doc.processing_error,
        "createdAt": doc.created_at.isoformat() if doc.created_at else None,
        "updatedAt": doc.updated_at.isoformat() if doc.updated_at else None,
        "isSample": bool(getattr(doc, "is_sample", False)),
    }


@router.get("/{document_id}/file")
async def serve_document_file(
    document_id: str,
    db: DB,
    user: CurrentUser,
    range: Annotated[str | None, Header(alias="range")] = None,
) -> Response:
    """Phát tệp học liệu với hỗ trợ HTTP Range (206) và bảo mật nosniff."""
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    _check_doc_access(doc, user)

    if not doc.storage_path or not storage.exists(doc.storage_path):
        raise APIError(404, "NOT_FOUND", "Tệp vật lý không tồn tại trên hệ thống.")

    total_size = storage.get_size(doc.storage_path)
    mime_type = doc.mime_type or "application/octet-stream"
    # Tên file ASCII an toàn cho header (tiếng Việt → bỏ dấu); kèm filename*
    # UTF-8 (RFC 5987) để giữ nguyên tên hiển thị.
    ascii_name = (
        unicodedata.normalize("NFKD", doc.title)
        .encode("ascii", "ignore")
        .decode("ascii")
        .replace('"', "")
        .replace("'", "")
        .strip()
    )
    if not ascii_name:
        ascii_name = "tai-lieu"
    utf8_name = doc.title.replace('"', "").replace("'", "")
    quoted_utf8 = quote(utf8_name, safe="")

    range_span = parse_range_header(range, total_size)
    if range and range_span is None:
        return Response(
            status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE,
            headers={"Content-Range": f"bytes */{total_size}"},
        )
    if range_span is not None:
        start, end = range_span
        chunk_data = storage.read_range(doc.storage_path, start, end)
        headers = {
            "Content-Range": f"bytes {start}-{end}/{total_size}",
            "Accept-Ranges": "bytes",
            "Content-Length": str(len(chunk_data)),
            "Content-Type": mime_type,
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": (
                f"inline; filename=\"{ascii_name}\"; filename*=UTF-8''{quoted_utf8}"
            ),
        }
        return Response(
            content=chunk_data,
            status_code=status.HTTP_206_PARTIAL_CONTENT,
            headers=headers,
        )

    file_bytes = storage.load(doc.storage_path)
    headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(total_size),
        "Content-Type": mime_type,
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": (
            f"inline; filename=\"{ascii_name}\"; filename*=UTF-8''{quoted_utf8}"
        ),
    }
    return Response(
        content=file_bytes,
        status_code=status.HTTP_200_OK,
        headers=headers,
    )


@router.get("/{document_id}/processing")
async def get_document_processing_state(
    document_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Lấy trạng thái xử lý tài liệu."""
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    _check_doc_access(doc, user)

    job_result = await db.execute(
        select(ProcessingJob)
        .where(ProcessingJob.document_id == document_id)
        .order_by(ProcessingJob.created_at.desc())
    )
    job = job_result.scalar_one_or_none()

    stage = job.stage if job else doc.processing_status
    progress = job.progress if job else doc.processing_progress
    error = job.error_message if job else doc.processing_error

    return {
        "documentId": doc.id,
        "stage": stage,
        "progress": progress,
        "error": error,
    }


@router.post("/{document_id}/retry")
@router.post("/{document_id}/retry-processing")
async def retry_document_processing(
    document_id: str,
    db: DB,
    user: CurrentUser,
    background_tasks: BackgroundTasks,
) -> dict[str, Any]:
    """Kích hoạt lại xử lý tài liệu bị lỗi (giảng viên / uploader / admin)."""
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    if (
        user.role != "admin"
        and doc.uploaded_by != user.id
        and not await _teacher_has_course_access(db, user, doc.course_id)
    ):
        raise APIError(403, "PERMISSION_DENIED", "Bạn không có quyền retry xử lý tài liệu này.")

    job = ProcessingJob(
        id=uuid.uuid4(),
        document_id=doc.id,
        stage="queued",
        progress=0,
    )
    doc.processing_status = "queued"
    doc.processing_progress = 0
    doc.processing_error = None
    db.add(job)
    await db.commit()

    background_tasks.add_task(execute_processing_job, job.id)

    return {
        "documentId": doc.id,
        "jobId": str(job.id),
        "stage": "queued",
    }


@router.post("/{document_id}/versions", status_code=status.HTTP_202_ACCEPTED)
async def upload_new_version(
    document_id: str,
    db: DB,
    user: CurrentUser,
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile, File(...)],
    change_summary: Annotated[str | None, Form()] = None,
) -> dict[str, Any]:
    """Tải lên phiên bản mới cho tài liệu (giữ lịch sử phiên bản cũ)."""
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    if (
        user.role != "admin"
        and doc.uploaded_by != user.id
        and not await _teacher_has_course_access(db, user, doc.course_id)
    ):
        raise APIError(403, "PERMISSION_DENIED", "Bạn không có quyền sửa đổi tài liệu này.")

    content = await file.read()
    file_size = len(content)
    filename = file.filename or "new_version"
    _, mime_type = detect_mime_and_validate(filename, content, file_size)
    if doc.scope == "personal":
        await _check_personal_quota(db, user, file_size, replacing_document_id=doc.id)

    sha256 = calculate_sha256(content)
    new_version_num = doc.current_version + 1
    storage_key, rel_path, _ = storage.save(
        content, filename, subfolder=f"{doc.id}/v{new_version_num}"
    )

    doc.current_version = new_version_num
    doc.storage_path = rel_path
    doc.storage_key = storage_key
    doc.file_size = file_size
    doc.sha256_hash = sha256
    doc.mime_type = mime_type
    doc.processing_status = "queued"
    doc.processing_progress = 0

    ver = DocumentVersion(
        id=uuid.uuid4(),
        document_id=doc.id,
        version_number=new_version_num,
        storage_path=rel_path,
        storage_key=storage_key,
        file_size=file_size,
        sha256_hash=sha256,
        change_summary=change_summary or f"Cập nhật phiên bản {new_version_num}",
        created_by=user.id,
    )
    db.add(ver)

    job = ProcessingJob(
        id=uuid.uuid4(),
        document_id=doc.id,
        stage="queued",
        progress=0,
    )
    db.add(job)
    await db.commit()

    background_tasks.add_task(execute_processing_job, job.id)

    return {
        "documentId": doc.id,
        "version": new_version_num,
        "storagePath": rel_path,
        "jobId": str(job.id),
    }


@router.delete("/{document_id}")
async def delete_document(
    document_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Xoá mềm tài liệu. Sinh viên KHÔNG được phép xoá tài liệu chính thức (school)."""
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    if user.role == "student" and doc.scope == "school":
        raise APIError(
            403,
            "PERMISSION_DENIED",
            "Sinh viên không có quyền chỉnh sửa hoặc xoá tài liệu nhà trường.",
        )

    if (
        user.role != "admin"
        and doc.uploaded_by != user.id
        and not await _teacher_has_course_access(db, user, doc.course_id)
    ):
        raise APIError(403, "PERMISSION_DENIED", "Bạn không có quyền xoá tài liệu này.")

    doc.deleted_at = datetime.now(UTC)
    await db.commit()

    return {"message": "Tài liệu đã được xoá thành công."}


def _serialize_document(doc: Document) -> dict[str, Any]:
    return {
        "id": doc.id,
        "title": doc.title,
        "description": doc.description,
        "resourceType": doc.resource_type,
        "scope": doc.scope,
        "status": doc.status,
        "officialLevel": doc.official_level,
        "courseId": doc.course_id,
        "uploadedBy": str(doc.uploaded_by),
        "fileUrl": doc.file_url,
        "fileSize": doc.file_size,
        "externalUrl": doc.external_url,
        "youtubeId": doc.youtube_id,
        "videoSource": "youtube" if doc.youtube_id else ("file" if doc.file_url else "external"),
        "durationSeconds": doc.duration_seconds,
        "totalPages": doc.total_pages,
        "viewCount": doc.view_count,
        "createdAt": doc.created_at.isoformat() if doc.created_at else None,
    }


async def _get_resource_unit_by_id(db: DB, raw_id: str) -> CurriculumResourceUnit | None:
    try:
        unit_uuid = uuid.UUID(raw_id)
    except ValueError:
        return None
    return await db.scalar(
        select(CurriculumResourceUnit).where(CurriculumResourceUnit.id == unit_uuid)
    )


def _serialize_resource_unit_as_document(unit: CurriculumResourceUnit) -> dict[str, Any]:
    locator = (unit.locator or "").strip()
    is_video = unit.kind == "video"
    youtube_id: str | None = None
    external_url: str | None = locator or None
    if is_video and locator and "/" not in locator and not locator.startswith("http"):
        youtube_id = locator
        external_url = f"https://www.youtube.com/watch?v={locator}"
    elif is_video and locator:
        youtube_id = extract_youtube_id(locator)
    resource_type = "video" if is_video else ("pdf" if locator.lower().endswith(".pdf") else "external")
    return {
        "id": str(unit.id),
        "title": unit.title,
        "description": None,
        "resourceType": resource_type,
        "scope": "official",
        "status": "ready",
        "officialLevel": "official",
        "courseId": None,
        "uploadedBy": "system",
        "fileUrl": None,
        "fileSize": None,
        "externalUrl": external_url,
        "youtubeId": youtube_id,
        "videoSource": "youtube" if youtube_id else "external",
        "durationSeconds": unit.duration_seconds,
        "totalPages": None,
        "viewCount": 0,
        "createdAt": unit.created_at.isoformat() if unit.created_at else None,
    }


# ==============================================================================
# B-FAST Lát A: Player Data, Outline, Notes, Favorites, Link Preview, Lecture Notes
# ==============================================================================


@router.post("/preview/link")
async def preview_link(payload: dict[str, Any]) -> dict[str, Any]:
    """Trích xuất thông tin cơ bản của liên kết web có bảo vệ SSRF."""
    url = str(payload.get("url") or "").strip()
    if not url:
        raise APIError(422, "URL_REQUIRED", "url là bắt buộc.")
    try:
        preview = await safe_fetch_link_preview(url)
        return {
            "success": True,
            "data": preview,
        }
    except SSRFValidationError:
        raise
    except Exception as exc:
        logger.warning("Lỗi trích xuất preview link %s: %s", url, exc)
        raise APIError(400, "PREVIEW_FAILED", f"Không thể lấy thông tin trang: {exc}") from exc


@router.get("/{document_id}/player")
async def get_player_data(
    document_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Tập hợp dữ liệu cần thiết cho trình xem video trong 1 lượt gọi."""
    doc = await db.scalar(
        select(Document).where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    unit: CurriculumResourceUnit | None = None
    if not doc:
        unit = await _get_resource_unit_by_id(db, document_id)
        if unit is None:
            raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    chapters = (
        (
            await db.scalars(
                select(Chapter).where(Chapter.document_id == document_id).order_by(Chapter.order_index)
            )
        ).all()
        if doc
        else []
    )
    transcripts = (
        (
            await db.scalars(
                select(Transcript)
                .where(Transcript.document_id == document_id)
                .order_by(Transcript.start_seconds)
            )
        ).all()
        if doc
        else []
    )
    notes = (
        await db.scalars(
            select(DocumentNote)
            .where(DocumentNote.document_id == document_id, DocumentNote.user_id == user.id)
            .order_by(DocumentNote.timestamp_seconds.asc())
        )
    ).all()
    bookmarks = (
        await db.scalars(
            select(StudyBookmark).where(
                StudyBookmark.resource_id == document_id,
                StudyBookmark.user_id == user.id,
            )
        )
    ).all()
    last_session = await db.scalar(
        select(StudySession)
        .where(StudySession.resource_id == document_id, StudySession.user_id == user.id)
        .order_by(StudySession.started_at.desc())
    )

    progress_payload = None
    saved_pos = 0
    progress_pct = 0.0
    dur = (doc.duration_seconds if doc else (unit.duration_seconds if unit else 0)) or 0
    if last_session:
        dur = last_session.duration_seconds or dur
        pct = round((last_session.covered_seconds / max(1, dur)) * 100, 1)
        progress_pct = pct

        last_hb = await db.scalar(
            select(StudyHeartbeat)
            .where(StudyHeartbeat.session_id == last_session.id)
            .order_by(StudyHeartbeat.received_at.desc())
        )
        if last_hb and last_hb.payload and isinstance(last_hb.payload, dict):
            saved_pos = int(
                last_hb.payload.get("position") or last_hb.payload.get("positionSeconds") or 0
            )
        elif last_session.covered_seconds:
            saved_pos = last_session.covered_seconds

        progress_payload = {
            "videoId": document_id,
            "userId": str(user.id),
            "positionSeconds": saved_pos,
            "watchedSeconds": last_session.active_seconds,
            "coveragePercent": pct,
            "segments": [],
            "completed": last_session.completed,
            "lastWatchedAt": (
                last_session.last_heartbeat_at or last_session.started_at
            ).isoformat(),
            "durationSeconds": dur,
            "bookmarks": [],
        }

    return {
        "success": True,
        "data": {
            "document": (
                _serialize_document(doc)
                if doc
                else _serialize_resource_unit_as_document(unit)  # type: ignore[arg-type]
            ),
            "chapters": [
                {
                    "id": str(c.id),
                    "title": c.title,
                    "startSeconds": c.start_seconds,
                    "endSeconds": c.end_seconds,
                    "orderIndex": c.order_index,
                    "index": (c.order_index or 1) - 1,
                    "keyPoints": [],
                }
                for c in chapters
            ],
            "transcript": [
                {
                    "id": str(t.id),
                    "startSeconds": t.start_seconds,
                    "endSeconds": t.end_seconds,
                    "text": t.text,
                }
                for t in transcripts
            ],
            "insights": [],
            "faqs": [],
            "notes": [
                {
                    "id": str(n.id),
                    "content": n.content,
                    "timeSeconds": n.timestamp_seconds or 0,
                    "createdAt": n.created_at.isoformat(),
                }
                for n in notes
            ],
            "bookmarks": [
                {
                    "id": str(b.id),
                    "resourceId": b.resource_id,
                    "videoId": b.resource_id,
                    "positionSeconds": b.position_seconds,
                    "timeSeconds": b.position_seconds,
                    "note": b.note,
                    "label": b.note or "Điểm ghi nhớ",
                }
                for b in bookmarks
            ],
            "progress": progress_payload,
            "savedPosition": saved_pos,
            "progressPercent": progress_pct,
            "durationSeconds": dur,
        },
    }


@router.get("/{document_id}/outline")
async def get_document_outline(
    document_id: str,
    db: DB,
    _user: CurrentUser,
) -> dict[str, Any]:
    """Mục lục / outline của tài liệu."""
    doc = await db.scalar(
        select(Document).where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    chapters = (
        await db.scalars(
            select(Chapter).where(Chapter.document_id == document_id).order_by(Chapter.order_index)
        )
    ).all()
    items = [
        {
            "id": str(c.id),
            "title": c.title,
            "startSeconds": c.start_seconds,
            "pageNumber": int(c.start_seconds // 60) + 1,
            "level": 1,
        }
        for c in chapters
    ]
    return {"success": True, "data": items}


@router.get("/{document_id}/search")
async def search_in_document(
    document_id: str,
    db: DB,
    _user: CurrentUser,
    q: str = Query(default="", min_length=1),
) -> dict[str, Any]:
    """Tìm kiếm nội dung trong các đoạn văn bản của một tài liệu."""
    doc = await db.scalar(
        select(Document).where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    chunks = (
        await db.scalars(
            select(TextChunk)
            .where(TextChunk.document_id == document_id, TextChunk.content.ilike(f"%{q}%"))
            .order_by(TextChunk.chunk_index)
            .limit(20)
        )
    ).all()
    hits = [
        {
            "id": str(c.id),
            "pageNumber": c.page_number,
            "startSeconds": c.start_seconds,
            "content": c.content[:300],
            "relevance": 1.0,
        }
        for c in chunks
    ]
    return {"success": True, "data": hits}


# --- Notes & Video Notes ---


@router.get("/{document_id}/notes")
async def list_document_notes(
    document_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Danh sách ghi chú cá nhân của người dùng trên học liệu này."""
    notes = (
        await db.scalars(
            select(DocumentNote)
            .where(DocumentNote.document_id == document_id, DocumentNote.user_id == user.id)
            .order_by(DocumentNote.created_at.desc())
        )
    ).all()
    return {
        "success": True,
        "data": [
            {
                "id": str(n.id),
                "documentId": n.document_id,
                "content": n.content,
                "timeSeconds": n.timestamp_seconds,
                "pageNumber": n.page_number,
                "selectedText": n.selected_text,
                "color": n.color,
                "createdAt": n.created_at.isoformat(),
                "updatedAt": n.updated_at.isoformat(),
            }
            for n in notes
        ],
    }


@router.post("/{document_id}/notes")
async def create_document_note(
    document_id: str,
    payload: dict[str, Any],
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Tạo ghi chú mới trên tài liệu."""
    doc = await db.scalar(
        select(Document).where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    content = str(payload.get("content") or "").strip()
    if not content:
        raise APIError(422, "CONTENT_REQUIRED", "Nội dung ghi chú không được để trống.")

    time_sec = float(payload["timeSeconds"]) if payload.get("timeSeconds") is not None else None
    pg_num = int(payload["pageNumber"]) if payload.get("pageNumber") is not None else None
    sel_text = str(payload.get("selectedText") or payload.get("anchorText") or "") or None

    note = DocumentNote(
        user_id=user.id,
        document_id=document_id,
        content=content,
        timestamp_seconds=time_sec,
        page_number=pg_num,
        selected_text=sel_text,
        color=str(payload.get("color") or "yellow"),
    )
    db.add(note)
    await db.commit()
    await db.refresh(note)
    return {
        "success": True,
        "data": {
            "id": str(note.id),
            "documentId": note.document_id,
            "content": note.content,
            "timeSeconds": note.timestamp_seconds,
            "pageNumber": note.page_number,
            "color": note.color,
            "createdAt": note.created_at.isoformat(),
        },
    }


@router.patch("/notes/{note_id}")
async def update_document_note(
    note_id: str,
    payload: dict[str, Any],
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Chỉnh sửa ghi chú cá nhân."""
    try:
        note_uuid = uuid.UUID(note_id)
    except ValueError as exc:
        raise APIError(422, "INVALID_ID", "note_id không hợp lệ.") from exc

    note = await db.scalar(select(DocumentNote).where(DocumentNote.id == note_uuid))
    if not note or note.user_id != user.id:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy ghi chú.")

    if "content" in payload:
        note.content = str(payload["content"]).strip()
    if "color" in payload:
        note.color = str(payload["color"])
    note.updated_at = datetime.now(UTC)
    await db.commit()
    return {
        "success": True,
        "data": {
            "id": str(note.id),
            "content": note.content,
            "color": note.color,
            "updatedAt": note.updated_at.isoformat(),
        },
    }


@router.delete("/notes/{note_id}")
async def delete_document_note(
    note_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Xoá ghi chú cá nhân."""
    try:
        note_uuid = uuid.UUID(note_id)
    except ValueError as exc:
        raise APIError(422, "INVALID_ID", "note_id không hợp lệ.") from exc

    note = await db.scalar(select(DocumentNote).where(DocumentNote.id == note_uuid))
    if not note or note.user_id != user.id:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy ghi chú.")

    await db.delete(note)
    await db.commit()
    return {"success": True, "message": "Ghi chú đã được xoá."}


@router.post("/{document_id}/video-notes")
async def create_video_note(
    document_id: str,
    payload: dict[str, Any],
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Alias cho tạo ghi chú video có mốc thời gian."""
    return await create_document_note(document_id, payload, db, user)


@router.patch("/video-notes/{note_id}")
async def update_video_note(
    note_id: str,
    payload: dict[str, Any],
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Alias cho cập nhật ghi chú video."""
    return await update_document_note(note_id, payload, db, user)


@router.delete("/video-notes/{note_id}")
async def delete_video_note(
    note_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Alias cho xoá ghi chú video."""
    return await delete_document_note(note_id, db, user)


# --- Favorite ---


@router.post("/{document_id}/favorite")
async def toggle_favorite(
    document_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Bật / tắt trạng thái yêu thích học liệu."""
    doc = await db.scalar(
        select(Document).where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    fav = await db.scalar(
        select(DocumentFavorite).where(
            DocumentFavorite.document_id == document_id,
            DocumentFavorite.user_id == user.id,
        )
    )
    if fav:
        await db.delete(fav)
        await db.commit()
        return {"success": True, "data": {"documentId": document_id, "isFavorite": False}}

    new_fav = DocumentFavorite(user_id=user.id, document_id=document_id)
    db.add(new_fav)
    await db.commit()
    return {"success": True, "data": {"documentId": document_id, "isFavorite": True}}


# --- Lecture Notes & Versions ---


@router.get("/{document_id}/lecture-notes")
async def get_lecture_notes(
    document_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Lấy nội dung bài giảng đi kèm tài liệu."""
    note = await db.scalar(select(LectureNote).where(LectureNote.document_id == document_id))
    if not note:
        raise APIError(404, "NOT_FOUND", "Tài liệu này chưa có bài giảng.")

    # Sinh viên chỉ được xem bản đã xuất bản
    if user.role == "student" and note.status != "published":
        raise APIError(404, "NOT_FOUND", "Bài giảng chưa được xuất bản.")

    return {
        "success": True,
        "data": {
            "id": str(note.id),
            "documentId": note.document_id,
            "title": note.title,
            "contentMarkdown": note.content_markdown,
            "contentHtml": note.content_html,
            "status": note.status,
            "publishedAt": note.published_at.isoformat() if note.published_at else None,
            "updatedAt": note.updated_at.isoformat(),
        },
    }


@router.put("/{document_id}/lecture-notes")
async def save_lecture_notes(
    document_id: str,
    payload: dict[str, Any],
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Lưu bản nháp bài giảng (chỉ giảng viên môn học hoặc admin)."""
    if user.role == "student":
        raise APIError(403, "PERMISSION_DENIED", "Sinh viên không được phép biên soạn bài giảng.")

    doc = await db.scalar(
        select(Document).where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    if user.role != "admin" and not await _teacher_has_course_access(db, user, doc.course_id):
        raise APIError(
            403,
            "PERMISSION_DENIED",
            "Giảng viên chỉ được soạn bài giảng cho môn của mình.",
        )

    markdown_text = str(payload.get("contentMarkdown") or payload.get("content") or "")
    title = str(payload.get("title") or "Bài giảng")
    sanitized_html = render_markdown(markdown_text)

    note = await db.scalar(select(LectureNote).where(LectureNote.document_id == document_id))
    if note:
        note.title = title
        note.content_markdown = markdown_text
        note.content_html = sanitized_html
        note.updated_at = datetime.now(UTC)
    else:
        note = LectureNote(
            document_id=document_id,
            author_id=user.id,
            title=title,
            content_markdown=markdown_text,
            content_html=sanitized_html,
            status="draft",
        )
        db.add(note)

    await db.commit()
    await db.refresh(note)
    return {
        "success": True,
        "data": {
            "id": str(note.id),
            "documentId": note.document_id,
            "title": note.title,
            "contentMarkdown": note.content_markdown,
            "contentHtml": note.content_html,
            "status": note.status,
            "updatedAt": note.updated_at.isoformat(),
        },
    }


@router.post("/{document_id}/lecture-notes/publish")
async def publish_lecture_notes(
    document_id: str,
    payload: dict[str, Any],
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Xuất bản bài giảng và ghi lại lịch sử phiên bản."""
    if user.role == "student":
        raise APIError(403, "PERMISSION_DENIED", "Sinh viên không có quyền xuất bản bài giảng.")

    doc = await db.scalar(
        select(Document).where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy tài liệu.")

    if user.role != "admin" and not await _teacher_has_course_access(db, user, doc.course_id):
        raise APIError(403, "PERMISSION_DENIED", "Không có quyền trên môn học này.")

    note = await db.scalar(select(LectureNote).where(LectureNote.document_id == document_id))
    if not note:
        raise APIError(404, "NOT_FOUND", "Chưa có nội dung bài giảng để xuất bản.")

    # Cập nhật markdown nếu có gửi kèm trong payload
    if payload.get("contentMarkdown"):
        note.content_markdown = str(payload["contentMarkdown"])
        note.content_html = render_markdown(note.content_markdown)

    now = datetime.now(UTC)
    note.status = "published"
    note.published_at = now
    note.updated_at = now

    v_count = await db.scalar(
        select(func.count(LectureNoteVersion.id)).where(
            LectureNoteVersion.lecture_note_id == note.id
        )
    )
    new_version_num = int(v_count or 0) + 1

    version = LectureNoteVersion(
        lecture_note_id=note.id,
        version_number=new_version_num,
        content_markdown=note.content_markdown,
        content_html=note.content_html,
        change_summary=str(payload.get("changeSummary") or f"Phiên bản {new_version_num}"),
        created_by=user.id,
    )
    db.add(version)

    # Producer thông báo (DATA-1): mọi sinh viên đang ghi danh môn học nhận
    # noti "lecture_published" ngay trong cùng transaction xuất bản.
    if doc.course_id:
        enrolled_users = (
            await db.scalars(
                select(Enrollment.user_id).where(
                    Enrollment.course_id == doc.course_id,
                    Enrollment.status == "active",
                )
            )
        ).all()
        for student_id in set(enrolled_users):
            db.add(
                Notification(
                    user_id=student_id,
                    type="lecture_published",
                    title="Bài giảng mới đã được xuất bản",
                    body=f'Bài giảng "{note.title}" trong tài liệu "{doc.title}" đã sẵn sàng.',
                    href=f"/documents/{document_id}",
                    priority="normal",
                )
            )

    await db.commit()
    await db.refresh(version)

    return {
        "success": True,
        "data": {
            "document": {
                "id": str(note.id),
                "documentId": note.document_id,
                "title": note.title,
                "contentMarkdown": note.content_markdown,
                "contentHtml": note.content_html,
                "status": note.status,
                "publishedAt": note.published_at.isoformat(),
            },
            "version": {
                "id": str(version.id),
                "versionNumber": version.version_number,
                "changeSummary": version.change_summary,
                "createdAt": version.created_at.isoformat(),
            },
        },
    }


@router.get("/{document_id}/lecture-notes/versions")
async def list_lecture_note_versions(
    document_id: str,
    db: DB,
    _user: CurrentUser,
) -> dict[str, Any]:
    """Danh sách các phiên bản của bài giảng."""
    note = await db.scalar(select(LectureNote).where(LectureNote.document_id == document_id))
    if not note:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy bài giảng.")

    versions = (
        await db.scalars(
            select(LectureNoteVersion)
            .where(LectureNoteVersion.lecture_note_id == note.id)
            .order_by(LectureNoteVersion.version_number.desc())
        )
    ).all()
    return {
        "success": True,
        "data": [
            {
                "id": str(v.id),
                "versionNumber": v.version_number,
                "changeSummary": v.change_summary,
                "createdAt": v.created_at.isoformat(),
            }
            for v in versions
        ],
    }


@router.post("/{document_id}/lecture-notes/versions/{version_id}/restore")
async def restore_lecture_note_version(
    document_id: str,
    version_id: str,
    db: DB,
    user: CurrentUser,
) -> dict[str, Any]:
    """Khôi phục nội dung bài giảng về phiên bản cũ."""
    if user.role == "student":
        raise APIError(403, "PERMISSION_DENIED", "Sinh viên không có quyền khôi phục phiên bản.")

    try:
        ver_uuid = uuid.UUID(version_id)
    except ValueError as exc:
        raise APIError(422, "INVALID_ID", "version_id không hợp lệ.") from exc

    note = await db.scalar(select(LectureNote).where(LectureNote.document_id == document_id))
    if not note:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy bài giảng.")

    ver = await db.scalar(
        select(LectureNoteVersion).where(
            LectureNoteVersion.id == ver_uuid,
            LectureNoteVersion.lecture_note_id == note.id,
        )
    )
    if not ver:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy phiên bản cần khôi phục.")

    note.content_markdown = ver.content_markdown
    note.content_html = ver.content_html
    note.updated_at = datetime.now(UTC)
    await db.commit()

    return {
        "success": True,
        "data": {
            "id": str(note.id),
            "documentId": note.document_id,
            "title": note.title,
            "contentMarkdown": note.content_markdown,
            "contentHtml": note.content_html,
            "status": note.status,
            "updatedAt": note.updated_at.isoformat(),
        },
    }


@router.get("/{document_id}/ai-summary")
@router.post("/{document_id}/ai-summary")
async def get_document_ai_summary(
    document_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Tóm tắt nội dung học liệu tự động (AI-1)."""
    doc = await db.scalar(select(Document).where(Document.id == document_id))
    if not doc:
        raise APIError(404, "NOT_FOUND", "Không tìm thấy học liệu.")

    chunks = (
        await db.scalars(
            select(TextChunk)
            .where(TextChunk.document_id == doc.id)
            .order_by(TextChunk.chunk_index.asc())
            .limit(6)
        )
    ).all()

    points = []
    for c in chunks[:3]:
        clean = " ".join(c.content.split())[:140]
        points.append(f"• {clean}...")

    summary_text = (
        f"**Tóm tắt tài liệu: {doc.title}**\n\n"
        + ("\n".join(points) if points else "Tài liệu học tập chuẩn hóa của môn học.")
        + "\n\n💡 *Tập trung nắm vững các định nghĩa và ví dụ áp dụng thực tế.*"
    )

    # Ghi AiUsageLog
    log = AiUsageLog(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        course_id=doc.course_id,
        route="document-summary",
        origin="document-retrieval",
        model="retrieval",
        tokens_in=150,
        tokens_out=180,
        latency_ms=90,
        cache_hit=False,
        billed=False,
        cost_usd=0.0,
        conversation_id=None,
        is_sample=False,
    )
    db.add(log)
    await db.commit()

    return {
        "success": True,
        "data": {
            "documentId": doc.id,
            "title": doc.title,
            "summary": summary_text,
            "keyPoints": [p.lstrip("• ") for p in points],
            "readingTimeMinutes": max(1, len(chunks) * 2),
            "generatedAt": datetime.now(UTC).isoformat(),
        },
    }
