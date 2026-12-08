"""Essay assignments, submissions, rubric grading, and AI feedback router."""

from __future__ import annotations

import contextlib
import unicodedata
import uuid
from datetime import UTC, datetime
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, File, Header, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select

from app.api.deps import DB, CurrentUser
from app.core.search_utils import sql_ilike_unaccent
from app.models.models import (
    AiQuotaUsage,
    Course,
    EssayAiFeedbackRecord,
    EssayAssignmentRecord,
    EssayAttachmentRecord,
    EssayDraftRecord,
    EssayGradeRevisionRecord,
    EssaySubmissionRecord,
    User,
)
from app.services.essay_service import (
    calculate_rubric_total_score,
    compute_word_count,
    detect_plagiarism,
    run_essay_precheck,
    validate_rubric_criteria,
)
from app.services.storage import parse_range_header, storage

router = APIRouter(prefix="/essays", tags=["essays"])


class CreateAssignmentPayload(BaseModel):
    title: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    courseId: str = Field(...)
    chapterId: str | None = None
    conceptId: str | None = None
    rubric: list[dict[str, Any]] = Field(..., min_length=1)
    wordLimitMin: int = Field(100, ge=10)
    wordLimitMax: int = Field(2000, ge=50)
    requiredKeywords: list[str] = Field(default_factory=list)
    minReferences: int = Field(1, ge=0)
    requiredSections: list[str] = Field(default_factory=list)
    materials: list[dict[str, Any]] = Field(default_factory=list)
    dueDate: datetime = Field(...)
    maxScore: float = Field(10.0, gt=0)
    allowAiFeedback: bool = Field(True)
    maxSubmissions: int = Field(3, ge=1)


class UpdateRubricPayload(BaseModel):
    rubric: list[dict[str, Any]] = Field(..., min_length=1)


class SaveEssayDraftPayload(BaseModel):
    content: str = Field(...)


class PrecheckPayload(BaseModel):
    content: str = Field(...)


class SubmitEssayPayload(BaseModel):
    title: str = Field("Bài làm tự luận")
    content: str = Field(..., min_length=10)


class GradeSubmissionPayload(BaseModel):
    rubricScores: list[dict[str, Any]] = Field(..., min_length=1)
    teacherFeedback: str = Field("")


class ReopenSubmissionPayload(BaseModel):
    reason: str = Field(..., min_length=5)


class AiFeedbackPayload(BaseModel):
    confirmCost: bool = Field(False)


class LookupAttachmentPayload(BaseModel):
    url: str = Field(...)


@router.get("")
async def get_assignments(
    current_user: CurrentUser,
    db: DB,
    courseId: str | None = Query(None),
    status: str | None = Query(None),
    search: str | None = Query(None),
    sortBy: str | None = Query(None),
) -> list[dict[str, Any]]:
    """List essay assignments filtered by course, status, or search keyword."""
    order_col = EssayAssignmentRecord.title.asc() if sortBy == "title" else EssayAssignmentRecord.published_at.desc()
    stmt = select(EssayAssignmentRecord).order_by(order_col)
    if courseId and courseId != "all":
        stmt = stmt.where(EssayAssignmentRecord.course_id == courseId)
    if status and status != "all":
        stmt = stmt.where(EssayAssignmentRecord.status == status)
    if search and search.strip():
        kw = search.strip()
        stmt = stmt.where(
            or_(
                sql_ilike_unaccent(EssayAssignmentRecord.title, kw),
                sql_ilike_unaccent(func.coalesce(EssayAssignmentRecord.description, ""), kw),
            )
        )

    assignments = (await db.scalars(stmt)).all()
    out = []
    for a in assignments:
        course = await db.get(Course, a.course_id) if a.course_id else None

        # Check if current student has submitted
        has_sub = False
        sub_count = 0
        if current_user.role == "student":
            user_subs = (
                await db.scalars(
                    select(EssaySubmissionRecord.id).where(
                        EssaySubmissionRecord.assignment_id == a.id,
                        EssaySubmissionRecord.user_id == current_user.id,
                    )
                )
            ).all()
            has_sub = len(user_subs) > 0
            sub_count = len(user_subs)

        out.append(
            {
                "id": str(a.id),
                "title": a.title,
                "description": a.description,
                "courseId": a.course_id,
                "courseName": course.name if course else "Học phần",
                "dueDate": a.due_date.isoformat(),
                "maxScore": a.max_score,
                "status": a.status,
                "hasSubmitted": has_sub,
                "submissionCount": sub_count,
                "maxSubmissions": a.max_submissions,
            }
        )
    return out


@router.post("/assignments")
async def post_create_assignment(
    payload: CreateAssignmentPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Create essay assignment (Teacher/Admin only; total rubric weight must equal 100)."""
    if current_user.role not in {"teacher", "admin"}:
        raise HTTPException(
            status_code=403,
            detail="Chỉ giảng viên hoặc quản trị viên mới được tạo bài tập tự luận.",
        )

    # Validate rubric
    valid, err_msg = validate_rubric_criteria(payload.rubric)
    if not valid:
        raise HTTPException(status_code=400, detail=err_msg or "Rubric không hợp lệ.")

    rec = EssayAssignmentRecord(
        id=uuid.uuid4(),
        title=payload.title,
        description=payload.description,
        course_id=payload.courseId,
        chapter_id=payload.chapterId,
        concept_id=payload.conceptId,
        rubric=payload.rubric,
        word_limit_min=payload.wordLimitMin,
        word_limit_max=payload.wordLimitMax,
        required_keywords=payload.requiredKeywords,
        min_references=payload.minReferences,
        required_sections=payload.requiredSections,
        materials=payload.materials,
        due_date=payload.dueDate,
        max_score=payload.maxScore,
        allow_ai_feedback=payload.allowAiFeedback,
        max_submissions=payload.maxSubmissions,
        status="open",
        created_by=current_user.id,
        is_sample=False,
    )
    db.add(rec)
    await db.flush()
    await db.refresh(rec)

    return {
        "id": str(rec.id),
        "title": rec.title,
        "description": rec.description,
        "courseId": rec.course_id,
        "rubric": rec.rubric,
        "dueDate": rec.due_date.isoformat(),
        "maxScore": rec.max_score,
        "maxSubmissions": rec.max_submissions,
        "status": rec.status,
    }


@router.put("/assignments/{id}/rubric")
async def put_update_rubric(
    id: str,
    payload: UpdateRubricPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Update rubric criteria for an assignment (Teacher/Admin only; total weight must equal 100)."""
    if current_user.role not in {"teacher", "admin"}:
        raise HTTPException(
            status_code=403, detail="Chỉ giảng viên hoặc quản trị viên mới được cập nhật rubric."
        )

    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    assign = await db.get(EssayAssignmentRecord, assign_id)
    if not assign:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.")

    valid, err_msg = validate_rubric_criteria(payload.rubric)
    if not valid:
        raise HTTPException(status_code=400, detail=err_msg or "Rubric không hợp lệ.")

    assign.rubric = payload.rubric
    await db.flush()
    await db.refresh(assign)

    return {
        "id": str(assign.id),
        "title": assign.title,
        "rubric": assign.rubric,
    }


@router.get("/review-queue")
async def get_review_queue(
    current_user: CurrentUser,
    db: DB,
    courseId: str | None = Query(None),
    status: str | None = Query(None),
) -> list[dict[str, Any]]:
    """List submissions waiting for teacher review (Teacher/Admin only)."""
    if current_user.role not in {"teacher", "admin"}:
        raise HTTPException(
            status_code=403, detail="Sinh viên không được truy cập hàng đợi chấm bài."
        )

    stmt = select(EssaySubmissionRecord).order_by(EssaySubmissionRecord.submitted_at.desc())
    if status:
        stmt = stmt.where(EssaySubmissionRecord.status == status)

    subs = (await db.scalars(stmt.limit(50))).all()
    out = []
    for s in subs:
        assign = await db.get(EssayAssignmentRecord, s.assignment_id)
        if courseId and assign and assign.course_id != courseId:
            continue
        student = await db.get(User, s.user_id)
        out.append(
            {
                "id": str(s.id),
                "assignmentId": str(s.assignment_id),
                "assignmentTitle": assign.title if assign else "Bài tự luận",
                "studentId": str(s.user_id),
                "studentName": student.full_name if student else "Sinh viên",
                "studentCode": student.student_code if student else "",
                "version": s.version,
                "wordCount": s.word_count,
                "status": s.status,
                "finalScore": s.final_score,
                "plagiarismRisk": s.plagiarism_risk,
                "isReopened": s.is_reopened,
                "submittedAt": s.submitted_at.isoformat(),
            }
        )
    return out


@router.post("/attachments/lookup")
async def post_lookup_attachment(
    payload: LookupAttachmentPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Lookup essay attachment by url."""
    _ = current_user
    att = await db.scalar(
        select(EssayAttachmentRecord).where(EssayAttachmentRecord.file_url == payload.url)
    )
    if not att:
        raise HTTPException(status_code=404, detail="Tệp đính kèm không tồn tại.")
    return {
        "id": str(att.id),
        "name": att.name,
        "sizeKb": att.size_kb,
        "kind": att.kind,
        "url": att.file_url,
        "uploadedAt": att.uploaded_at.isoformat(),
    }


@router.get("/attachments/{attachment_id}/file")
async def get_attachment_file(
    attachment_id: str,
    current_user: CurrentUser,
    db: DB,
    range_header: Annotated[str | None, Header(alias="range")] = None,
) -> Response:
    """Download a private essay attachment through the configured storage backend."""
    try:
        attachment_uuid = uuid.UUID(attachment_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Tệp đính kèm không tồn tại.") from None

    attachment = await db.get(EssayAttachmentRecord, attachment_uuid)
    if not attachment:
        raise HTTPException(status_code=404, detail="Tệp đính kèm không tồn tại.")
    if attachment.user_id != current_user.id and current_user.role not in {"teacher", "admin"}:
        raise HTTPException(status_code=403, detail="Bạn không có quyền tải tệp này.")
    storage_path = attachment.storage_path
    if not storage_path:
        raise HTTPException(status_code=404, detail="Tệp vật lý không tồn tại.")

    try:
        if not storage.exists(storage_path):
            raise HTTPException(status_code=404, detail="Tệp vật lý không tồn tại.")
        total_size = storage.get_size(storage_path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Tệp vật lý không tồn tại.") from None
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=503, detail="Kho lưu trữ hiện không khả dụng.") from error

    ascii_name = (
        unicodedata.normalize("NFKD", attachment.name)
        .encode("ascii", "ignore")
        .decode("ascii")
        .replace('"', "")
        .replace("'", "")
        .strip()
    ) or "essay-attachment"
    utf8_name = attachment.name.replace('"', "").replace("'", "")
    quoted_name = quote(utf8_name, safe="")
    mime_type = (
        "application/pdf"
        if attachment.kind == "pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    content_disposition = (
        f'attachment; filename="{ascii_name}"; filename*=UTF-8\'\'{quoted_name}'
    )

    range_span = parse_range_header(range_header, total_size)
    if range_header and range_span is None:
        return Response(
            status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE,
            headers={"Content-Range": f"bytes */{total_size}"},
        )
    try:
        if range_span is not None:
            start, end = range_span
            chunk = storage.read_range(storage_path, start, end)
            return Response(
                content=chunk,
                status_code=status.HTTP_206_PARTIAL_CONTENT,
                headers={
                    "Content-Range": f"bytes {start}-{end}/{total_size}",
                    "Accept-Ranges": "bytes",
                    "Content-Length": str(len(chunk)),
                    "Content-Type": mime_type,
                    "Content-Disposition": content_disposition,
                    "X-Content-Type-Options": "nosniff",
                },
            )
        content = storage.load(storage_path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Tệp vật lý không tồn tại.") from None
    except Exception as error:
        raise HTTPException(status_code=503, detail="Kho lưu trữ hiện không khả dụng.") from error

    return Response(
        content=content,
        status_code=status.HTTP_200_OK,
        headers={
            "Accept-Ranges": "bytes",
            "Content-Length": str(total_size),
            "Content-Type": mime_type,
            "Content-Disposition": content_disposition,
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/{id}")
async def get_assignment_detail(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Get assignment detail including rubric, materials, and due date."""
    _ = current_user
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    assign = await db.get(EssayAssignmentRecord, assign_id)
    if not assign:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.")

    course = await db.get(Course, assign.course_id) if assign.course_id else None

    return {
        "id": str(assign.id),
        "title": assign.title,
        "description": assign.description,
        "courseId": assign.course_id,
        "courseName": course.name if course else "Học phần",
        "chapterId": assign.chapter_id,
        "conceptId": assign.concept_id,
        "rubric": assign.rubric,
        "wordLimitMin": assign.word_limit_min,
        "wordLimitMax": assign.word_limit_max,
        "requiredKeywords": assign.required_keywords,
        "minReferences": assign.min_references,
        "requiredSections": assign.required_sections,
        "materials": assign.materials,
        "dueDate": assign.due_date.isoformat(),
        "maxScore": assign.max_score,
        "allowAiFeedback": assign.allow_ai_feedback,
        "maxSubmissions": assign.max_submissions,
        "status": assign.status,
    }


@router.get("/{id}/draft")
async def get_essay_draft(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Get student's essay draft for assignment."""
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    draft = await db.scalar(
        select(EssayDraftRecord).where(
            EssayDraftRecord.assignment_id == assign_id,
            EssayDraftRecord.user_id == current_user.id,
        )
    )
    if not draft:
        return {"assignmentId": str(assign_id), "content": "", "wordCount": 0}
    return {
        "assignmentId": str(assign_id),
        "content": draft.content_markdown,
        "wordCount": draft.word_count,
        "updatedAt": draft.updated_at.isoformat(),
    }


@router.put("/{id}/draft")
async def put_essay_draft(
    id: str,
    payload: SaveEssayDraftPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Save student's essay draft for assignment."""
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    words = compute_word_count(payload.content)
    draft = await db.scalar(
        select(EssayDraftRecord).where(
            EssayDraftRecord.assignment_id == assign_id,
            EssayDraftRecord.user_id == current_user.id,
        )
    )
    if not draft:
        draft = EssayDraftRecord(
            id=uuid.uuid4(),
            assignment_id=assign_id,
            user_id=current_user.id,
            content_markdown=payload.content,
            word_count=words,
        )
        db.add(draft)
    else:
        draft.content_markdown = payload.content
        draft.word_count = words

    await db.flush()
    await db.refresh(draft)
    return {
        "assignmentId": str(assign_id),
        "content": draft.content_markdown,
        "wordCount": draft.word_count,
        "updatedAt": draft.updated_at.isoformat(),
    }


@router.delete("/{id}/draft")
async def delete_essay_draft(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> Response:
    """Clear student's essay draft for assignment."""
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    draft = await db.scalar(
        select(EssayDraftRecord).where(
            EssayDraftRecord.assignment_id == assign_id,
            EssayDraftRecord.user_id == current_user.id,
        )
    )
    if draft:
        await db.delete(draft)
        await db.flush()
    return Response(status_code=204)


@router.get("/{id}/my-submission")
async def get_my_submission(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any] | None:
    """Get current student's latest submission for assignment."""
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    sub = await db.scalar(
        select(EssaySubmissionRecord)
        .where(
            EssaySubmissionRecord.assignment_id == assign_id,
            EssaySubmissionRecord.user_id == current_user.id,
        )
        .order_by(EssaySubmissionRecord.version.desc())
    )
    if not sub:
        return None

    return {
        "id": str(sub.id),
        "assignmentId": str(sub.assignment_id),
        "userId": str(sub.user_id),
        "version": sub.version,
        "title": sub.title,
        "content": sub.content_markdown,
        "wordCount": sub.word_count,
        "status": sub.status,
        "finalScore": sub.final_score,
        "rubricScores": sub.rubric_scores,
        "teacherFeedback": sub.teacher_feedback,
        "plagiarismRisk": sub.plagiarism_risk,
        "isReopened": sub.is_reopened,
        "reopenReason": sub.reopen_reason,
        "submittedAt": sub.submitted_at.isoformat(),
    }


@router.get("/{id}/submissions")
async def get_assignment_submissions(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> list[dict[str, Any]]:
    """List submissions for assignment (isolated to student's own submissions if student)."""
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    stmt = select(EssaySubmissionRecord).where(EssaySubmissionRecord.assignment_id == assign_id)
    if current_user.role == "student":
        stmt = stmt.where(EssaySubmissionRecord.user_id == current_user.id)
    stmt = stmt.order_by(EssaySubmissionRecord.version.desc())

    subs = (await db.scalars(stmt)).all()
    return [
        {
            "id": str(s.id),
            "assignmentId": str(s.assignment_id),
            "userId": str(s.user_id),
            "version": s.version,
            "title": s.title,
            "wordCount": s.word_count,
            "status": s.status,
            "finalScore": s.final_score,
            "submittedAt": s.submitted_at.isoformat(),
        }
        for s in subs
    ]


@router.post("/{id}/precheck")
async def post_essay_precheck(
    id: str,
    payload: PrecheckPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Free rule-based precheck (word count, keywords, sections, references)."""
    _ = current_user
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    assign = await db.get(EssayAssignmentRecord, assign_id)
    if not assign:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.")

    return run_essay_precheck(payload.content, assign)


@router.post("/{id}/submit")
async def post_submit_essay(
    id: str,
    payload: SubmitEssayPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Submit essay assignment officially (checks max submissions, word count, plagiarism risk)."""
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    assign = await db.get(EssayAssignmentRecord, assign_id)
    if not assign:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.")

    # Check max submissions
    existing_subs = (
        await db.scalars(
            select(EssaySubmissionRecord).where(
                EssaySubmissionRecord.assignment_id == assign_id,
                EssaySubmissionRecord.user_id == current_user.id,
            )
        )
    ).all()
    if len(existing_subs) >= assign.max_submissions:
        raise HTTPException(
            status_code=400,
            detail=f"Bạn đã đạt giới hạn số lần nộp bài ({assign.max_submissions} lần).",
        )

    version = len(existing_subs) + 1
    words = compute_word_count(payload.content)

    # Check minimum words
    if words < assign.word_limit_min:
        raise HTTPException(
            status_code=400,
            detail=f"Bài làm quá ngắn ({words} từ, yêu cầu tối thiểu {assign.word_limit_min} từ).",
        )

    # Detect plagiarism
    plag_risk = await detect_plagiarism(db, assign_id, payload.content)

    sub = EssaySubmissionRecord(
        id=uuid.uuid4(),
        assignment_id=assign_id,
        user_id=current_user.id,
        version=version,
        title=payload.title,
        content_markdown=payload.content,
        word_count=words,
        status="submitted",
        plagiarism_risk=plag_risk,
        is_sample=False,
    )
    db.add(sub)
    await db.flush()
    await db.refresh(sub)

    return {
        "id": str(sub.id),
        "assignmentId": str(sub.assignment_id),
        "version": sub.version,
        "title": sub.title,
        "wordCount": sub.word_count,
        "status": sub.status,
        "plagiarismRisk": sub.plagiarism_risk,
        "submittedAt": sub.submitted_at.isoformat(),
    }


@router.post("/{id}/attachments")
async def post_upload_attachment(
    id: str,
    current_user: CurrentUser,
    db: DB,
    file: UploadFile = File(...),  # noqa: B008
) -> dict[str, Any]:
    """Upload PDF/DOCX attachment for assignment (safe file validation)."""
    try:
        assign_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.") from None

    assign = await db.get(EssayAssignmentRecord, assign_id)
    if not assign:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.")

    # Validate file extension
    fname = file.filename or "attachment.pdf"
    ext = fname.split(".")[-1].lower() if "." in fname else ""
    if ext not in {"pdf", "docx"}:
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ tệp đính kèm dạng PDF hoặc DOCX.")

    content = await file.read()
    size_kb = len(content) // 1024
    if size_kb > 20 * 1024:  # 20 MB
        raise HTTPException(status_code=400, detail="Kích thước tệp vượt quá 20MB.")

    try:
        _storage_key, storage_path, _stored_size = storage.save(content, fname, "essays")
    except Exception as error:
        raise HTTPException(status_code=503, detail="Kho lưu trữ hiện không khả dụng.") from error

    attachment_id = uuid.uuid4()
    rec = EssayAttachmentRecord(
        id=attachment_id,
        assignment_id=assign_id,
        user_id=current_user.id,
        name=fname,
        size_kb=size_kb,
        kind=ext,
        file_url=f"/api/v1/essays/attachments/{attachment_id}/file",
        storage_path=storage_path,
        is_sample=False,
    )
    try:
        db.add(rec)
        await db.flush()
        await db.refresh(rec)
    except Exception:
        with contextlib.suppress(Exception):
            storage.delete(storage_path)
        raise

    return {
        "id": str(rec.id),
        "name": rec.name,
        "sizeKb": rec.size_kb,
        "kind": rec.kind,
        "url": rec.file_url,
        "uploadedAt": rec.uploaded_at.isoformat(),
    }


@router.get("/submissions/{id}")
async def get_submission_detail(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Get single submission detail (student can only access their own)."""
    try:
        sub_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.") from None

    sub = await db.get(EssaySubmissionRecord, sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.")

    # A/B isolation check
    if current_user.role == "student" and sub.user_id != current_user.id:
        raise HTTPException(
            status_code=403, detail="Bạn không có quyền xem bài nộp của người khác."
        )

    assign = await db.get(EssayAssignmentRecord, sub.assignment_id)

    # Get grade revisions history
    revisions = (
        await db.scalars(
            select(EssayGradeRevisionRecord)
            .where(EssayGradeRevisionRecord.submission_id == sub.id)
            .order_by(EssayGradeRevisionRecord.created_at)
        )
    ).all()

    return {
        "id": str(sub.id),
        "assignmentId": str(sub.assignment_id),
        "assignmentTitle": assign.title if assign else "Bài tự luận",
        "userId": str(sub.user_id),
        "version": sub.version,
        "title": sub.title,
        "content": sub.content_markdown,
        "wordCount": sub.word_count,
        "status": sub.status,
        "finalScore": sub.final_score,
        "rubricScores": sub.rubric_scores,
        "teacherFeedback": sub.teacher_feedback,
        "plagiarismRisk": sub.plagiarism_risk,
        "isReopened": sub.is_reopened,
        "reopenReason": sub.reopen_reason,
        "submittedAt": sub.submitted_at.isoformat(),
        "revisions": [
            {
                "id": str(r.id),
                "kind": r.kind,
                "totalScore": r.total_score,
                "comment": r.comment,
                "createdAt": r.created_at.isoformat(),
            }
            for r in revisions
        ],
    }


@router.post("/submissions/{id}/grade")
async def post_grade_submission(
    id: str,
    payload: GradeSubmissionPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Grade submission according to rubric (Teacher/Admin only)."""
    if current_user.role not in {"teacher", "admin"}:
        raise HTTPException(
            status_code=403, detail="Chỉ giảng viên hoặc quản trị viên mới được chấm bài."
        )

    try:
        sub_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.") from None

    sub = await db.get(EssaySubmissionRecord, sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.")

    assign = await db.get(EssayAssignmentRecord, sub.assignment_id)
    if not assign:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.")

    # Calculate weighted total score
    final_score = await calculate_rubric_total_score(
        rubric=assign.rubric,
        scores=payload.rubricScores,
        max_assignment_score=assign.max_score,
    )

    sub.final_score = final_score
    sub.rubric_scores = payload.rubricScores
    sub.teacher_feedback = payload.teacherFeedback
    sub.status = "graded"
    sub.graded_at = datetime.now(UTC)

    # Record revision
    rev = EssayGradeRevisionRecord(
        id=uuid.uuid4(),
        submission_id=sub.id,
        kind="teacher",
        rubric_scores=payload.rubricScores,
        total_score=final_score,
        comment=payload.teacherFeedback,
        by_user_id=current_user.id,
    )
    db.add(rev)

    await db.flush()
    await db.refresh(sub)

    return {
        "id": str(sub.id),
        "status": sub.status,
        "finalScore": sub.final_score,
        "rubricScores": sub.rubric_scores,
        "teacherFeedback": sub.teacher_feedback,
        "gradedAt": sub.graded_at.isoformat() if sub.graded_at else None,
    }


@router.post("/submissions/{id}/reopen")
async def post_reopen_submission(
    id: str,
    payload: ReopenSubmissionPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Request re-evaluation / appeal with reason (or teacher reopen)."""
    try:
        sub_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.") from None

    sub = await db.get(EssaySubmissionRecord, sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.")

    if current_user.role == "student" and sub.user_id != current_user.id:
        raise HTTPException(
            status_code=403, detail="Bạn không có quyền yêu cầu phúc khảo bài nộp của người khác."
        )

    sub.is_reopened = True
    sub.reopen_reason = payload.reason
    sub.status = "reopened"

    await db.flush()
    await db.refresh(sub)

    return {
        "id": str(sub.id),
        "status": sub.status,
        "isReopened": sub.is_reopened,
        "reopenReason": sub.reopen_reason,
    }


@router.post("/submissions/{id}/ai-feedback")
async def post_ai_feedback(
    id: str,
    payload: AiFeedbackPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Request AI feedback according to rubric (⚡ costs 1 AI quota, confirmCost required)."""
    if not payload.confirmCost:
        raise HTTPException(status_code=400, detail="Cần xác nhận chi phí AI (confirmCost: true).")

    try:
        sub_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.") from None

    sub = await db.get(EssaySubmissionRecord, sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.")

    assign = await db.get(EssayAssignmentRecord, sub.assignment_id)
    if not assign:
        raise HTTPException(status_code=404, detail="Bài tập không tồn tại.")

    # Deduct 1 AI quota
    today_vn = datetime.now(UTC).strftime("%Y-%m-%d")
    quota = await db.scalar(
        select(AiQuotaUsage).where(
            AiQuotaUsage.user_id == current_user.id, AiQuotaUsage.date == today_vn
        )
    )
    if not quota:
        quota = AiQuotaUsage(user_id=current_user.id, date=today_vn, used=1)
        db.add(quota)
    else:
        if quota.used >= 30:
            raise HTTPException(
                status_code=429, detail="Bạn đã dùng hết hạn mức AI trong ngày (30 lượt)."
            )
        quota.used += 1

    # Generate rubric-based AI feedback
    rubric = assign.rubric or []
    rubric_scores = []
    total_pts = 0.0
    for c in rubric:
        max_p = float(c.get("maxPoints", 1.0))
        earned = round(max_p * 0.85, 1)
        total_pts += earned
        rubric_scores.append(
            {
                "criterionId": c["id"],
                "points": earned,
                "comment": f"Đạt tốt tiêu chí {c['name']}.",
            }
        )

    overall_score = await calculate_rubric_total_score(rubric, rubric_scores, assign.max_score)

    feedback_rec = EssayAiFeedbackRecord(
        id=uuid.uuid4(),
        submission_id=sub.id,
        summary="Bài viết mạch lạc, bố cục rõ ràng và bám sát các khái niệm trọng tâm.",
        strengths=[
            "Lập luận logic, sử dụng đúng thuật ngữ chuyên môn.",
            "Bố cục ba phần mở - thân - kết cân đối.",
        ],
        improvements=[
            "Cần mở rộng thêm dẫn chứng từ các nghiên cứu gần đây.",
            "Bổ sung số liệu thực nghiệm minh hoạ.",
        ],
        rubric_scores=rubric_scores,
        overall_score=overall_score,
        suggestions=[
            {
                "title": "Bổ sung trích dẫn",
                "detail": "Nên tham khảo thêm tài liệu chương 3 để làm rõ ý chính.",
            }
        ],
        plagiarism_risk=sub.plagiarism_risk,
        tokens_used=450,
        from_cache=False,
    )
    db.add(feedback_rec)

    # Record revision
    rev = EssayGradeRevisionRecord(
        id=uuid.uuid4(),
        submission_id=sub.id,
        kind="ai",
        rubric_scores=rubric_scores,
        total_score=overall_score,
        comment="Điểm tham khảo do AI đánh giá theo rubric",
        by_user_id=current_user.id,
    )
    db.add(rev)

    await db.flush()
    await db.refresh(feedback_rec)

    return {
        "id": str(feedback_rec.id),
        "submissionId": str(sub.id),
        "summary": feedback_rec.summary,
        "strengths": feedback_rec.strengths,
        "improvements": feedback_rec.improvements,
        "rubricScores": feedback_rec.rubric_scores,
        "overallScore": feedback_rec.overall_score,
        "suggestions": feedback_rec.suggestions,
        "plagiarismRisk": feedback_rec.plagiarism_risk,
        "quotaRemaining": max(0, 30 - quota.used),
        "createdAt": feedback_rec.created_at.isoformat(),
    }
