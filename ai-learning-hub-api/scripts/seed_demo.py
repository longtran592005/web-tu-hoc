"""DATA-1 mục 2: seed dữ liệu demo phong phú (idempotent) — scripts/seed_demo.py.

Nguồn dữ liệu:
- `seed_data/*.json` (19 file xuất từ mock frontend + sinh kèm PDF demo):
  users/documents/chapters/transcripts/chunks/notes/decks/cards/forum/faqs/
  lecture_notes/notifications/assets/pages...
- Phần synthetic sinh có kiểm soát bằng RNG cục bộ seed cố định (mỗi hàm
  một `random.Random` deterministic → khóa UUID5 ổn định giữa các lần chạy):
  15 sinh viên DH12–15, enrollment, phiên học + heartbeat 30 ngày, lượt làm
  quiz, gamification khớp lịch sử, hội thoại AI, hộp thư giảng viên...

An toàn:
- TỪ CHỐI chạy trên môi trường production.
- Idempotent: mọi bản ghi dùng id xác định (từ JSON hoặc UUID5 từ khóa tự nhiên);
  chạy lại chỉ bỏ qua, không nhân đôi.
- `--reset`: XÓA CHỈ các dòng is_sample=True (14 bảng + tickets) rồi seed lại
  phần thiếu; KHÔNG đụng dữ liệu người dùng thật.
- Không được đụng/duplicate dữ liệu seed_sample_bfast.py:
  doc_c_video_01, deck_c_pointers (c_ptr_*), fq_c_01/fa_c_01, LN doc_c_video_01.

Chạy (trong container): python scripts/seed_demo.py
"""

# ruff: noqa: RUF002, RUF003, PLC0415
from __future__ import annotations

import argparse
import asyncio
import json
import os
import random
import sys
import uuid
import zlib
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from collections.abc import Sequence
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models.models import (
    AiConversation,
    AiMessage,
    AiQuotaUsage,
    Chapter,
    Course,
    Document,
    DocumentConcept,
    DocumentNote,
    Enrollment,
    Flashcard,
    FlashcardDeck,
    ForumAnswer,
    ForumQuestion,
    ForumVote,
    LectureNote,
    LectureNoteVersion,
    Notification,
    QuizAttempt,
    QuizDraft,
    QuizQuestion,
    QuizReviewItem,
    StudentProfile,
    StudyBookmark,
    StudyHeartbeat,
    StudySession,
    TeacherAssignment,
    TeacherInboxTicket,
    TextChunk,
    Transcript,
    User,
    UserGamification,
)
from app.services.markdown import render_markdown
from app.services.sm2 import vn_date_key
from app.services.storage import LocalStorageBackend

SEED_DIR = ROOT / "seed_data"
DEMO_NS = uuid.uuid5(uuid.NAMESPACE_DNS, "alh-data1-demo")

# Id của seed_sample_bfast.py — KHÔNG đụng/duplicate.
BFAST_DOC = "doc_c_video_01"
BFAST_DECK = "deck_c_pointers"
BFAST_FQ = "fq_c_01"

SYN_STUDENTS: list[dict[str, str]] = [
    # DH12 (prefix 23) — 4 SV -> tổng DH12: 3 + 4 = 7 >= 6
    {
        "code": "2300001",
        "name": "Trần Đức Mạnh",
        "className": "DH12-CNTT",
        "cohort": "DH12",
        "email": "2300001@student.alh.edu.vn",
    },
    {
        "code": "2300002",
        "name": "Nguyễn Hải Yến",
        "className": "DH12-CNTT",
        "cohort": "DH12",
        "email": "2300002@student.alh.edu.vn",
    },
    {
        "code": "2300003",
        "name": "Lê Công Danh",
        "className": "DH12-CNTT",
        "cohort": "DH12",
        "email": "2300003@student.alh.edu.vn",
    },
    {
        "code": "2300004",
        "name": "Đỗ Hồng Nhung",
        "className": "DH12-CNTT",
        "cohort": "DH12",
        "email": "2300004@student.alh.edu.vn",
    },
    # DH13 (prefix 24) — 4 SV -> tổng DH13: 4 + 4 = 8 >= 6
    {
        "code": "2400001",
        "name": "Phạm Khánh Duy",
        "className": "DH13-CNTT",
        "cohort": "DH13",
        "email": "2400001@student.alh.edu.vn",
    },
    {
        "code": "2400002",
        "name": "Vương Bảo Lâm",
        "className": "DH13-CNTT",
        "cohort": "DH13",
        "email": "2400002@student.alh.edu.vn",
    },
    {
        "code": "2400003",
        "name": "Đỗ Thảo Vy",
        "className": "DH13-CNTT",
        "cohort": "DH13",
        "email": "2400003@student.alh.edu.vn",
    },
    {
        "code": "2400004",
        "name": "Trịnh Mai Phương",
        "className": "DH13-CNTT",
        "cohort": "DH13",
        "email": "2400004@student.alh.edu.vn",
    },
    # DH14 (prefix 25) — 4 SV -> tổng DH14: 3 + 4 = 7 >= 6
    {
        "code": "2500001",
        "name": "Bùi Tiến Sĩ",
        "className": "DH14-CNTT",
        "cohort": "DH14",
        "email": "2500001@student.alh.edu.vn",
    },
    {
        "code": "2500002",
        "name": "Nguyễn Thùy Dương",
        "className": "DH14-CNTT",
        "cohort": "DH14",
        "email": "2500002@student.alh.edu.vn",
    },
    {
        "code": "2500003",
        "name": "Trịnh Công Thành",
        "className": "DH14-CNTT",
        "cohort": "DH14",
        "email": "2500003@student.alh.edu.vn",
    },
    {
        "code": "2500004",
        "name": "Cao Bảo Trân",
        "className": "DH14-CNTT",
        "cohort": "DH14",
        "email": "2500004@student.alh.edu.vn",
    },
    # DH15 (prefix 26) — 3 SV -> tổng DH15: 4 + 3 = 7 >= 6
    {
        "code": "2600001",
        "name": "Lưu Bích Hạnh",
        "className": "DH15-CNTT",
        "cohort": "DH15",
        "email": "2600001@student.alh.edu.vn",
    },
    {
        "code": "2600002",
        "name": "Đinh Văn Hậu",
        "className": "DH15-CNTT",
        "cohort": "DH15",
        "email": "2600002@student.alh.edu.vn",
    },
    {
        "code": "2600003",
        "name": "Mai Thanh Thảo",
        "className": "DH15-CNTT",
        "cohort": "DH15",
        "email": "2600003@student.alh.edu.vn",
    },
]

ENROLLMENT_POOL = [
    "crs_dsa",
    "crs_db",
    "crs_net",
    "crs_os",
    "crs_c",
    "crs_java",
    "crs_web",
    "crs_py",
    "crs_ai",
]


def local_rng(seed: str) -> random.Random:
    """RNG cục bộ seed cố định theo tên hàm — khóa sinh ra ổn định giữa các
    lần chạy bất kể phần nào bị bỏ qua (điều kiện idempotent)."""
    return random.Random(f"alh-data1-demo|{seed}")


def demo_uuid(key: str) -> uuid.UUID:
    """UUID xác định từ khóa tự nhiên (idempotent giữa các lần chạy)."""
    return uuid.uuid5(DEMO_NS, key)


def load_json(name: str) -> Any:
    return json.loads((SEED_DIR / f"{name}.json").read_text(encoding="utf-8"))


SAMPLE_MODELS = [
    m
    for m in (
        StudySession,
        StudyBookmark,
        Notification,
        Document,
        DocumentNote,
        LectureNote,
        LectureNoteVersion,
        FlashcardDeck,
        Flashcard,
        QuizAttempt,
        AiConversation,
        AiMessage,
        ForumQuestion,
        ForumAnswer,
        TeacherInboxTicket,
    )
    if hasattr(m, "is_sample")
]


async def reset_sample_data() -> None:
    """Xóa CHỈ các dòng is_sample=True (mục đích: làm lại dữ liệu demo sạch)."""
    async with SessionLocal() as db:
        total = 0
        for model in SAMPLE_MODELS:
            res = await db.execute(delete(model).where(model.is_sample.is_(True)))
            total += int(getattr(res, "rowcount", 0) or 0)
        await db.commit()
        print(f"[reset] Đã xóa {total} dòng is_sample (14 bảng + hộp thư GV).")


async def count_sample() -> dict[str, int]:
    """Đếm dòng is_sample=True theo bảng (in đếm trước/sau để chứng minh idempotent)."""
    out: dict[str, int] = {}
    async with SessionLocal() as db:
        for model in SAMPLE_MODELS:
            out[model.__tablename__] = (
                await db.scalar(
                    select(func.count()).select_from(model).where(model.is_sample.is_(True))
                )
            ) or 0
        for model2, label2 in [
            (User, "users(syn)"),
            (Enrollment, "enrollments(syn)"),
            (TeacherAssignment, "teacher_assignments(syn)"),
            (Chapter, "chapters"),
            (Transcript, "transcripts"),
            (TextChunk, "text_chunks"),
            (DocumentConcept, "document_concepts"),
            (QuizReviewItem, "quiz_review_items"),
            (UserGamification, "user_gamification"),
            (StudyHeartbeat, "study_heartbeats"),
            (ForumVote, "forum_votes"),
            (AiQuotaUsage, "ai_quota_usage"),
        ]:
            if label2.endswith("(syn)"):
                q = select(func.count()).select_from(model2)
            else:
                q = select(func.count()).select_from(model2)
            out[label2] = (await db.scalar(q)) or 0
    return out


def make_users_by_code(users: Sequence[User]) -> dict[str, User]:
    return {u.student_code: u for u in users}


async def ensure_synthetic_students(db: AsyncSession, password: str) -> None:
    """15 sinh viên synthetic DH12-15 (idempotent theo student_code)."""
    rng = local_rng("ensure_synthetic_students")
    # DATA-1.1: Xóa các SV synthetic cũ (2600004..2600015) từng sinh dồn hết vào khóa 26 (DH15)
    old_syn_codes = [f"26{i:05d}" for i in range(4, 16)]
    old_users = (await db.scalars(select(User).where(User.student_code.in_(old_syn_codes)))).all()
    for ou in old_users:
        await db.delete(ou)
    if old_users:
        await db.flush()

    for spec in SYN_STUDENTS:
        exists = await db.scalar(select(User).where(User.student_code == spec["code"]))
        if exists is not None:
            continue
        user = User(
            student_code=spec["code"],
            email=spec["email"],
            full_name=spec["name"],
            role="student",
            status="active",
            password=password,
            bio=f"Sinh viên demo lớp {spec['className']} (dữ liệu mẫu DATA-1).",
            daily_study_target_minutes=90,
            weekly_study_target_minutes=600,
            preferred_learning_style=rng.choice(["visual", "mixed", "reading"]),
        )
        db.add(user)
        await db.flush()
        db.add(
            StudentProfile(
                user_id=user.id,
                class_name=spec["className"],
                cohort=spec["cohort"],
                department="CNTT",
                major="Công nghệ thông tin",
            )
        )
        db.add(UserGamification(user_id=user.id, xp=0, level=1, streak_days=0, daily_xp={}))


async def sync_profiles_and_relations(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """Hồ sơ chi tiết (users.json) + enrollment + phân công giảng dạy."""
    rng = local_rng("sync_profiles_and_relations")
    users_json = load_json("users")
    for raw in users_json:
        user = users_by_code.get(raw["code"])
        if user is None:
            continue
        user.bio = raw.get("bio") or user.bio
        user.learning_goal = raw.get("learningGoal") or user.learning_goal
        user.daily_study_target_minutes = raw.get("dailyStudyTargetMinutes") or 90
        user.weekly_study_target_minutes = raw.get("weeklyStudyTargetMinutes") or 600
        user.preferred_learning_style = raw.get("preferredLearningStyle") or "mixed"
        if user.role == "student" and user.student_profile:
            user.student_profile.courses = list(raw.get("enrolledCourseIds") or [])
        if user.role == "teacher" and user.teacher_profile:
            user.teacher_profile.department_name = (
                raw.get("departmentName") or user.teacher_profile.department_name
            )
            user.teacher_profile.assigned_class_names = list(raw.get("assignedClassNames") or [])

    # Enrollment (mọi sinh viên: 13 thật + 15 synthetic; 3–4 môn cho SV synthetic)
    all_student_codes = [c for c, u in users_by_code.items() if u.role == "student"]
    for idx, code in enumerate(all_student_codes):
        user = users_by_code[code]
        if code in [s["code"] for s in SYN_STUDENTS]:
            picks = [
                ENROLLMENT_POOL[(idx + k * 2) % len(ENROLLMENT_POOL)] for k in range(3 + idx % 2)
            ]
            course_ids = list(dict.fromkeys(picks))
        else:
            u_raw: dict[str, Any] = next((r for r in users_json if r["code"] == code), {})
            course_ids = list(u_raw.get("enrolledCourseIds") or [])
        for course_id in course_ids:
            exists = await db.scalar(
                select(Enrollment).where(
                    Enrollment.user_id == user.id, Enrollment.course_id == course_id
                )
            )
            if exists is not None:
                continue
            db.add(
                Enrollment(
                    user_id=user.id,
                    course_id=course_id,
                    class_code=code,
                    progress_percent=round(rng.uniform(5, 85), 1),
                    status="active",
                )
            )

    # Phân công giảng dạy: teacher × courseIds × lớp
    for raw in users_json:
        if raw["role"] != "teacher":
            continue
        teacher = users_by_code.get(raw["code"])
        if teacher is None:
            continue
        classes = list(raw.get("assignedClassNames") or ["DH12-CNTT"])
        for course_id in raw.get("courseIds") or []:
            for class_code in classes:
                exists = await db.scalar(
                    select(TeacherAssignment).where(
                        TeacherAssignment.teacher_id == teacher.id,
                        TeacherAssignment.course_id == course_id,
                        TeacherAssignment.class_code == class_code,
                    )
                )
                if exists is not None:
                    continue
                db.add(
                    TeacherAssignment(
                        teacher_id=teacher.id,
                        course_id=course_id,
                        class_code=class_code,
                        is_sample=True,
                    )
                )


async def seed_documents(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """26 tài liệu từ documents.json (+ PDF thật cho 6 giáo trình)."""
    docs_json = load_json("documents")
    assets = {a["documentId"]: a for a in load_json("document_assets")}
    storage = LocalStorageBackend()
    for raw in docs_json:
        if raw["id"] == BFAST_DOC:
            continue  # seed_sample_bfast.py đã tạo
        exists = await db.scalar(select(Document).where(Document.id == raw["id"]))
        if exists is not None:
            continue
        owner = users_by_code.get(raw["ownerId"])
        if owner is None:
            continue
        resource_type = raw["resourceType"]
        file_url = raw.get("fileUrl")
        external_url = raw.get("externalUrl")
        youtube_id = raw.get("youtubeId")
        total_pages = raw.get("pageCount")
        storage_path = None
        storage_key = None
        file_size = raw.get("fileSizeBytes")
        mime_type = None
        if raw["id"] in assets:
            # 6 giáo trình có PDF thật: chép vào storage + fileUrl trỏ tới bản
            # thật trong frontend public/sample.
            asset = assets[raw["id"]]
            pdf_path = SEED_DIR / asset["asset"]
            slug = raw["id"].replace("doc_", "").replace("_textbook", "")
            key, rel_path, file_size = storage.save(
                pdf_path.read_bytes(), f"giao-trinh-{slug}-mau.pdf", subfolder="documents"
            )
            storage_path, storage_key = rel_path, key
            mime_type = "application/pdf"
            total_pages = asset["pages"]
            file_url = f"/sample/giao-trinh-{slug}-mau.pdf"
        elif resource_type == "youtube":
            file_url = None
            external_url = raw.get("fileUrl") or external_url
            mime_type = "video/mp4"
        elif resource_type in ("pdf", "slide", "docx", "article"):
            mime_type = "application/pdf"
        elif resource_type == "video":
            mime_type = "video/mp4"
        db.add(
            Document(
                id=raw["id"],
                title=raw["title"],
                description=raw.get("description"),
                resource_type=resource_type,
                scope=raw.get("scope", "school"),
                status=raw.get("status", "published"),
                course_id=raw.get("courseId"),
                uploaded_by=owner.id,
                file_url=file_url,
                file_size=file_size,
                storage_path=storage_path,
                storage_key=storage_key,
                mime_type=mime_type,
                external_url=external_url,
                youtube_id=youtube_id,
                duration_seconds=raw.get("durationSeconds"),
                total_pages=total_pages,
                view_count=raw.get("viewCount", 0),
                official_level=raw.get("officialLevel", "none"),
                difficulty=raw.get("difficulty"),
                tags=[t["name"] if isinstance(t, dict) else t for t in raw.get("tags") or []],
                is_sample=True,
                processing_status="ready",
                processing_progress=100,
            )
        )
    await db.flush()

    # 1 tài liệu cộng đồng chờ duyệt (mục 2 DATA-1) — để giảng viên demo luồng duyệt.
    pending_id = "doc_community_pending_01"
    if await db.scalar(select(Document).where(Document.id == pending_id)) is None:
        uploader = next((u for u in users_by_code.values() if u.role == "student"), None)
        asset = next(iter(assets.values()), None)
        if uploader is not None and asset is not None:
            pdf_path = SEED_DIR / asset["asset"]
            slug = "cong-dong-cho-duyet"
            key, rel_path, file_size = storage.save(
                pdf_path.read_bytes(), f"giao-trinh-{slug}-mau.pdf", subfolder="documents"
            )
            db.add(
                Document(
                    id=pending_id,
                    title="[Cộng đồng] Tóm tắt cấu trúc dữ liệu và giải thuật",
                    description="Tài liệu do sinh viên đóng góp, chờ giảng viên duyệt.",
                    resource_type="pdf",
                    scope="community",
                    status="pending_approval",
                    course_id="crs_dsa",
                    uploaded_by=uploader.id,
                    file_url=f"/sample/giao-trinh-{slug}-mau.pdf",
                    file_size=file_size,
                    storage_path=rel_path,
                    storage_key=key,
                    mime_type="application/pdf",
                    total_pages=asset["pages"],
                    view_count=0,
                    official_level="none",
                    tags=["community", "demo"],
                    is_sample=True,
                    processing_status="ready",
                    processing_progress=100,
                )
            )
            await db.flush()

    # đếm tài liệu theo học phần (Course.document_count)
    rows = (
        await db.execute(
            select(Document.course_id, func.count(Document.id))
            .where(Document.deleted_at.is_(None))
            .group_by(Document.course_id)
        )
    ).all()
    for course_id, cnt in rows:
        if course_id:
            course = await db.scalar(select(Course).where(Course.id == course_id))
            if course:
                course.document_count = cnt


def remap_page(mock_page: int, real_pages: int) -> int:
    """Đưa trang mock (theo giáo trình dày 200-300 trang) về trang thật của PDF."""
    if mock_page is None or real_pages <= 3:
        return 2
    body = real_pages - 2  # bỏ bìa + trang ghi chú
    return (mock_page % body) + 2


async def seed_chapters_chunks_transcripts(db: AsyncSession) -> None:
    """Chương (video + PDF), đoạn văn bản theo trang, phụ đề video."""
    # Chapters video (theo giây); bỏ qua chapter PDF (startSeconds null —
    # các chapter PDF được document_chapters_extra.json nạp theo trang)
    for raw in load_json("document_chapters"):
        if raw.get("startSeconds") is None:
            continue
        exists = await db.scalar(
            select(Chapter).where(
                Chapter.document_id == raw["documentId"],
                Chapter.title == raw["title"],
                Chapter.start_seconds == raw["startSeconds"],
            )
        )
        if exists is not None:
            continue
        db.add(
            Chapter(
                id=demo_uuid(f"ch|{raw['documentId']}|{raw['orderIndex']}|{raw['title']}"),
                document_id=raw["documentId"],
                title=raw["title"],
                start_seconds=raw["startSeconds"],
                end_seconds=raw.get("endSeconds"),
                order_index=raw["orderIndex"],
            )
        )
    # Chapters PDF (pageNumber → start_seconds = (page-1)*60 để outline
    # trả đúng pageNumber — outline dùng start_seconds//60 + 1)
    for raw in load_json("document_chapters_extra"):
        exists = await db.scalar(
            select(Chapter).where(
                Chapter.document_id == raw["documentId"],
                Chapter.title == raw["title"],
            )
        )
        if exists is not None:
            continue
        db.add(
            Chapter(
                id=demo_uuid(f"chp|{raw['documentId']}|{raw['orderIndex']}|{raw['title']}"),
                document_id=raw["documentId"],
                title=raw["title"],
                start_seconds=(raw["pageNumber"] - 1) * 60.0,
                order_index=raw["orderIndex"],
            )
        )

    # Text chunks: trang thật của 6 giáo trình (1 chunk/trang) + các chunk mock
    pages_by_doc: dict[str, dict[int, str]] = {}
    for entry in load_json("document_pages"):
        pages_by_doc[entry["documentId"]] = {
            p["pageNumber"]: " ".join(p["text"].split()) for p in entry["pages"]
        }
    chunk_no: dict[str, int] = {}
    seen_page: set[tuple[str, int]] = set()
    for doc_id, pages in sorted(pages_by_doc.items()):
        chunk_no[doc_id] = 0
        for page in sorted(pages):
            seen_page.add((doc_id, page))
            exists = await db.scalar(
                select(TextChunk).where(
                    TextChunk.document_id == doc_id,
                    TextChunk.chunk_index == chunk_no[doc_id],
                    TextChunk.page_number == page,
                )
            )
            if exists is not None:
                chunk_no[doc_id] += 1
                continue
            content = pages[page][:600]
            db.add(
                TextChunk(
                    id=demo_uuid(f"tc|{doc_id}|{chunk_no[doc_id]}|{page}"),
                    document_id=doc_id,
                    chunk_index=chunk_no[doc_id],
                    page_number=page,
                    content=content,
                    token_count=max(1, len(content) // 4),
                )
            )
            chunk_no[doc_id] += 1
    # Chunk mock (10) — remap trang về trang thật + lấy nội dung trang;
    # mỗi trang chỉ giữ 1 chunk (bỏ qua nếu trang đã có chunk thật HOẶC
    # đang chờ trong cùng đợt flush — dedupe bằng seen_page)
    for raw in load_json("document_chunks"):
        doc_id = raw["documentId"]
        real_pages = len(pages_by_doc.get(doc_id, {}))
        page = remap_page(raw.get("pageNumber") or 2, real_pages)
        if (doc_id, page) in seen_page:
            continue
        content = pages_by_doc.get(doc_id, {}).get(page, "")[:600]
        already = await db.scalar(
            select(TextChunk).where(
                TextChunk.document_id == doc_id,
                TextChunk.page_number == page,
            )
        )
        if already is not None or not content:
            continue
        seen_page.add((doc_id, page))
        db.add(
            TextChunk(
                id=demo_uuid(f"tcm|{doc_id}|{raw['chunkIndex']}|{page}"),
                document_id=doc_id,
                chunk_index=raw["chunkIndex"] + 100,
                page_number=page,
                start_seconds=raw.get("startSeconds"),
                end_seconds=raw.get("endSeconds"),
                content=content,
                token_count=max(1, len(content) // 4),
            )
        )

    # Phụ đề (136) — idempotent theo (document, start)
    for raw in load_json("transcripts"):
        exists = await db.scalar(
            select(Transcript).where(
                Transcript.document_id == raw["documentId"],
                Transcript.start_seconds == raw["startSeconds"],
            )
        )
        if exists is not None:
            continue
        db.add(
            Transcript(
                id=demo_uuid(f"tr|{raw['documentId']}|{raw['startSeconds']}"),
                document_id=raw["documentId"],
                start_seconds=raw["startSeconds"],
                end_seconds=raw["endSeconds"],
                text=raw["text"],
                speaker=raw.get("speaker"),
            )
        )

    # Liên kết tài liệu ↔ khái niệm
    concepts = load_json("concepts")
    rng = local_rng("document_concepts")
    docs = sorted(
        (await db.scalars(select(Document).where(Document.deleted_at.is_(None)))).all(),
        key=lambda d: d.id,
    )
    doc_course = {d.id: d.course_id for d in docs}

    # Lấy các liên kết đã có trong DB để tránh trùng PK (document_id, concept_id)
    existing_dc = set(
        (await db.execute(select(DocumentConcept.document_id, DocumentConcept.concept_id))).all()
    )
    seen_docs = {d for d, _ in existing_dc}

    for c in concepts:
        docs_of_course = sorted(
            (d for d, cid in doc_course.items() if cid == c["courseId"]), key=lambda x: x
        )
        if not docs_of_course:
            continue
        pick = zlib.crc32(c["id"].encode("utf-8")) % len(docs_of_course)
        doc_id = docs_of_course[pick]
        if (doc_id, c["id"]) in existing_dc:
            continue
        db.add(
            DocumentConcept(
                document_id=doc_id,
                concept_id=c["id"],
                relevance=round(rng.uniform(0.6, 1.0), 2),
            )
        )
        existing_dc.add((doc_id, c["id"]))
        seen_docs.add(doc_id)

    # DATA-1.1: Đảm bảo 100% tài liệu được liên kết ít nhất 1 khái niệm
    course_to_concepts: dict[str, list[dict[str, Any]]] = {}
    for c in concepts:
        course_to_concepts.setdefault(c["courseId"], []).append(c)

    for doc in docs:
        if doc.id in seen_docs:
            continue
        c_candidates = course_to_concepts.get(doc.course_id) or concepts
        if c_candidates:
            chosen_c = c_candidates[0]
            if (doc.id, chosen_c["id"]) not in existing_dc:
                db.add(
                    DocumentConcept(
                        document_id=doc.id,
                        concept_id=chosen_c["id"],
                        relevance=0.85,
                    )
                )
                existing_dc.add((doc.id, chosen_c["id"]))
                seen_docs.add(doc.id)


def _now() -> datetime:
    return datetime.now(UTC)


async def seed_study_activity(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """≥250 phiên học trong 30 ngày + heartbeat nhất quán (sum ≈ active_seconds)."""
    now = _now()
    students = sorted(
        [u for u in users_by_code.values() if u.role == "student"],
        key=lambda u: u.student_code,
    )
    docs = sorted(
        (await db.scalars(select(Document).where(Document.deleted_at.is_(None)))).all(),
        key=lambda d: d.id,
    )
    docs_by_course: dict[str, list[Document]] = {}
    for d in docs:
        if d.course_id:
            docs_by_course.setdefault(d.course_id, []).append(d)
    made = 0
    for s_idx, student in enumerate(students):
        # 1. Sinh viên mới tinh (chưa có hoạt động) — kiểm tra hệ thống gắn cờ thiếu dữ liệu
        if student.student_code == "2600003":
            continue

        enr = sorted(
            (
                await db.scalars(
                    select(Enrollment).where(
                        Enrollment.user_id == student.id, Enrollment.status == "active"
                    )
                )
            ).all(),
            key=lambda e: e.course_id,
        )
        per_day: dict[str, int] = {}
        for k in range(9 + s_idx % 3):  # 9-11 phiên/sinh viên → ≥250 tổng
            # RNG RIÊNG theo (student, k): khóa sinh ra ổn định ngay cả khi
            # một số phiên bị bỏ qua ở lần chạy sau (không lệch stream).
            srng = local_rng(f"session|{student.student_code}|{k}")

            # 2. Sinh viên vắng mặt 7–14 ngày (nghỉ học)
            if student.student_code == "2300002":
                day_shift = srng.randint(10, 25)
            elif student.student_code == "2400002":
                day_shift = srng.randint(12, 25)
            elif student.student_code == "2500002":
                day_shift = srng.randint(9, 25)
            else:
                day_shift = srng.randint(0, 29)

            started = now - timedelta(
                days=day_shift, hours=srng.randint(8, 20), minutes=srng.randint(0, 50)
            )
            course = srng.choice(enr).course_id if enr else None
            pool = docs_by_course.get(course or "", [])
            if not pool:
                continue
            doc = srng.choice(pool)
            duration = doc.duration_seconds or srng.choice([900, 1200, 1800, 2400])
            duration = max(120, min(duration, 3600))
            active = srng.randint(int(duration * 0.35), duration)
            covered = min(duration, int(active * srng.uniform(0.85, 1.0)))
            key = demo_uuid(f"ss|{student.id}|{doc.id}|{day_shift}|{k}")
            if await db.get(StudySession, key):
                continue
            suspicious = srng.random() < 0.02
            db.add(
                StudySession(
                    id=key,
                    user_id=student.id,
                    resource_id=doc.id,
                    course_id=course,
                    resource_type=doc.resource_type,
                    duration_seconds=duration,
                    active_seconds=active,
                    covered_seconds=covered,
                    started_at=started,
                    last_heartbeat_at=started + timedelta(seconds=active),
                    ended_at=started
                    + timedelta(seconds=max(active, covered) + srng.randint(0, 60)),
                    completed=covered >= duration * settings.study_completion_threshold,
                    suspicious=suspicious,
                    device_key="web",
                    is_sample=True,
                )
            )
            await db.flush()  # bảo đảm session vào DB trước heartbeat (FK)
            # Heartbeat: mỗi 30s một nhịp, counted_seconds cộng lại ≈ active
            remaining = active
            i = 0
            while remaining > 0 and i < 120:
                beat = min(30, remaining)
                h_at = started + timedelta(seconds=i * 30)
                db.add(
                    StudyHeartbeat(
                        id=demo_uuid(f"hb|{key}|{i}"),
                        user_id=student.id,
                        session_id=key,
                        client_event_id=f"{key.hex[:12]}-h{i}",
                        received_at=h_at,
                        client_at=h_at,
                        counted_seconds=beat,
                        suspicious_reason="idle-gap" if suspicious and i == 3 else None,
                    )
                )
                remaining -= beat
                i += 1
            day_key = vn_date_key(started)
            per_day[day_key] = per_day.get(day_key, 0) + active // 60
            made += 1

        # Bookmark video (≥10 tổng): mỗi SV ~1 bookmark trên video
        videos = [
            d
            for pool in docs_by_course.values()
            for d in pool
            if d.resource_type in ("video", "youtube")
        ]
        if videos:
            brng = local_rng(f"bookmark|{student.student_code}")
            video = brng.choice(videos)
            bm_key = demo_uuid(f"bm|{student.id}|{video.id}")
            if not await db.get(StudyBookmark, bm_key):
                db.add(
                    StudyBookmark(
                        id=bm_key,
                        user_id=student.id,
                        resource_id=video.id,
                        position_seconds=brng.randint(30, 900),
                        note=brng.choice(
                            [
                                "Đoạn này thi hay ra — xem lại trước khi thi.",
                                "Công thức quan trọng, ghi vào sổ tay.",
                                "Ví dụ minh họa dễ hiểu, nên xem chậm.",
                            ]
                        ),
                        is_sample=True,
                    )
                )

        # Gamification khớp lịch sử: XP/ngày từ phiên học + quiz + thẻ
        grng = local_rng(f"gamification|{student.student_code}")
        daily: dict[str, int] = {}
        for day_key, minutes in sorted(per_day.items()):
            xp = min(100, minutes // 15 * 10 + grng.choice([0, 15, 15, 30]))
            if xp > 0:
                daily[day_key] = xp
        streak = 0
        probe = now
        while daily.get(vn_date_key(probe)):
            streak += 1
            probe -= timedelta(days=1)
        gam = await db.get(UserGamification, student.id)
        if gam is None:
            gam = UserGamification(user_id=student.id)
            db.add(gam)
        anonymous = student.student_code in ("2600091", "2600310")
        gam.xp = sum(daily.values())
        gam.level = 1 + gam.xp // 100
        gam.streak_days = streak
        today_key = vn_date_key(now)
        yesterday_key = vn_date_key(now - timedelta(days=1))
        gam.last_activity_date = (
            today_key
            if daily.get(today_key)
            else yesterday_key
            if daily.get(yesterday_key)
            else None
        )
        gam.daily_xp = daily
        gam.is_anonymous = anonymous
    print(f"[seed] study sessions tạo mới: {made}")


async def seed_quiz_attempts(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """≥60 lượt làm quiz (≥20 sinh viên, luyện tập + 1 đề thi thử) + review items."""
    now = _now()
    questions = (
        await db.scalars(select(QuizQuestion).order_by(QuizQuestion.quiz_id, QuizQuestion.id))
    ).all()
    by_bank: dict[str, list[QuizQuestion]] = {}
    for q in questions:
        by_bank.setdefault(q.quiz_id, []).append(q)
    if not by_bank:
        from scripts.seed_sample_bfast import seed as seed_bfast

        await seed_bfast()
        questions = (
            await db.scalars(select(QuizQuestion).order_by(QuizQuestion.quiz_id, QuizQuestion.id))
        ).all()
        for q in questions:
            by_bank.setdefault(q.quiz_id, []).append(q)
    if not by_bank:
        print("[seed] Không có câu hỏi quiz trong DB, bỏ qua seed quiz attempts.")
        return
    students = sorted(
        [u for u in users_by_code.values() if u.role == "student"],
        key=lambda u: u.student_code,
    )

    # DATA-1.1: dọn dẹp dữ liệu thừa của quiz_review_items nếu có > 20 dòng
    existing_review_count = (await db.scalar(select(func.count(QuizReviewItem.user_id)))) or 0
    if existing_review_count > 20:
        await db.execute(delete(QuizReviewItem))
        await db.commit()

    made = 0
    review_made = 0
    review_seen: set[tuple[uuid.UUID, str]] = set()
    for idx, student in enumerate(students):
        # 1. Sinh viên mới tinh: không có quiz
        if student.student_code == "2600003":
            continue

        # chọn bank theo enrollment nếu có, else chọn ngẫu nhiên
        enr_course_ids = sorted(
            (
                await db.scalars(
                    select(Enrollment.course_id).where(Enrollment.user_id == student.id)
                )
            ).all()
        )
        own_banks = [b for b in by_bank if b.replace("bank_", "") in set(enr_course_ids)]
        use_banks = own_banks or list(by_bank)

        # 2. Sinh viên điểm giảm sút: tạo 6 bài (3 bài cũ điểm cao, 3 bài gần đây điểm thấp)
        is_declining = student.student_code in ("2300003", "2400003")
        n_attempts = 6 if is_declining else (2 + idx % 3)

        for k in range(n_attempts):
            bank = use_banks[(idx + k) % len(use_banks)]
            mode = "exam" if (idx == 0 and k == 0) else "practice"
            qs = by_bank[bank]
            total_q = min(len(qs), 20 if mode == "exam" else 10)
            selected = qs[:total_q]
            # RNG riêng theo (student, k) — ổn định khi lượt bị bỏ qua
            arng = local_rng(f"quiz|{student.student_code}|{k}")

            if is_declining:
                if k < 3:
                    # 3 bài gần nhất (1-5 ngày trước): điểm thấp (~30-40%)
                    started = now - timedelta(days=1 + k * 2, hours=arng.randint(8, 20))
                    target_correct_rate = 0.35
                else:
                    # 3 bài trước đó (15-22 ngày trước): điểm cao (~85-95%)
                    started = now - timedelta(days=15 + (k - 3) * 2, hours=arng.randint(8, 20))
                    target_correct_rate = 0.90
            elif student.student_code == "2300002":
                started = now - timedelta(days=arng.randint(10, 25), hours=arng.randint(7, 22))
                target_correct_rate = 0.62
            elif student.student_code == "2400002":
                started = now - timedelta(days=arng.randint(12, 25), hours=arng.randint(7, 22))
                target_correct_rate = 0.62
            elif student.student_code == "2500002":
                started = now - timedelta(days=arng.randint(9, 25), hours=arng.randint(7, 22))
                target_correct_rate = 0.62
            else:
                started = now - timedelta(days=arng.randint(0, 25), hours=arng.randint(7, 22))
                target_correct_rate = 0.62

            time_spent = total_q * arng.randint(35, 90)
            answers = []
            correct = 0
            wrong_ids: list[str] = []
            for q in selected:
                if q.options and isinstance(q.options[0], dict):
                    correct_ids = [o["id"] for o in q.options if isinstance(o, dict) and o.get("isCorrect")]
                    wrong = [o["id"] for o in q.options if isinstance(o, dict) and not o.get("isCorrect")]
                else:
                    correct_ids = ["0"]
                    wrong = ["1", "2", "3"]

                if arng.random() < target_correct_rate:
                    chosen = correct_ids
                    is_ok = True
                else:
                    chosen = [arng.choice(wrong)] if wrong else []
                    is_ok = False
                if not is_ok:
                    wrong_ids.append(q.id)
                answers.append(
                    {
                        "questionId": q.id,
                        "selectedOptionIds": chosen,
                        "timeSpentSeconds": arng.randint(20, 90),
                        "flagged": False,
                    }
                )
                correct += 1 if is_ok else 0
            attempt_id = f"qa_demo_{student.student_code}_{k}"
            if await db.get(QuizAttempt, attempt_id):
                continue
            score = round(correct / max(1, total_q) * 10.0, 1)
            db.add(
                QuizAttempt(
                    id=attempt_id,
                    user_id=student.id,
                    course_id=bank.replace("bank_", ""),
                    bank_id=bank,
                    mode=mode,
                    total_questions=total_q,
                    correct_count=correct,
                    score=score,
                    max_score=10.0,
                    time_spent_seconds=time_spent,
                    time_limit_seconds=1800 if mode == "exam" else 0,
                    is_completed=True,
                    is_sample=True,
                    started_at=started,
                    submitted_at=started + timedelta(seconds=time_spent),
                    answers=answers,
                )
            )
            # DATA-1.1: chỉ tạo review_items cho sinh viên chính 2300273 (tối đa 5 câu)
            if student.student_code == "2300273" and review_made < 5:
                for qid in dict.fromkeys(wrong_ids):  # bỏ trùng (PK user+question)
                    if (student.id, qid) in review_seen:
                        continue
                    exists_review = await db.get(QuizReviewItem, (student.id, qid))
                    if exists_review is None:
                        db.add(QuizReviewItem(user_id=student.id, question_id=qid))
                        review_made += 1
                    review_seen.add((student.id, qid))
                    if review_made >= 5:
                        break
            made += 1
    print(f"[seed] quiz attempts tạo mới: {made} / review items: {review_made}")


async def seed_flashcards(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """≥3 deck × 20 thẻ SM-2 + bản copy cho nhiều SV; giữ deck JSON + deck bfast."""
    now = _now()
    decks_json = load_json("flashcard_decks")
    cards_json = load_json("flashcards")
    for raw in decks_json:
        owner = users_by_code.get(raw["ownerCode"])
        if owner is None:
            continue
        if raw["id"] == BFAST_DECK and await db.get(FlashcardDeck, BFAST_DECK):
            continue
        if await db.get(FlashcardDeck, raw["id"]):
            continue
        db.add(
            FlashcardDeck(
                id=raw["id"],
                user_id=owner.id,
                course_id=raw.get("courseId"),
                name=raw["name"],
                description=raw.get("description"),
                color_hex=raw.get("colorHex", "#2563EB"),
                tags=raw.get("tags") or [],
                is_public=raw.get("isPublic", False),
                is_sample=True,
            )
        )
    await db.flush()
    for raw in cards_json:
        deck = await db.get(FlashcardDeck, raw["deckId"])
        has_card = await db.scalar(select(Flashcard).where(Flashcard.id == raw["id"]))
        if deck is None or has_card is not None:
            continue
        db.add(
            Flashcard(
                id=raw["id"],
                deck_id=deck.id,
                user_id=deck.user_id,
                front=raw["front"],
                back=raw["back"],
                hint=raw.get("hint"),
                ease_factor=raw.get("easeFactor", 2.5),
                repetitions=raw.get("repetitions", 0),
                interval_days=raw.get("intervalDays", 0),
                lapses=raw.get("lapses", 0),
                total_reviews=raw.get("totalReviews", 0),
                correct_reviews=raw.get("correctReviews", 0),
                last_reviewed_at=raw.get("lastReviewedAt")
                and datetime.fromisoformat(raw["lastReviewedAt"].replace("Z", "+00:00")),
                due_date=raw.get("dueDate"),
                is_sample=True,
            )
        )

    # Deck demo tổng hợp: 3 deck × 20 thẻ, nội dung rút từ giáo trình thật
    pages_by_doc: dict[str, dict[int, str]] = {}
    for entry in load_json("document_pages"):
        pages_by_doc[entry["documentId"]] = {
            p["pageNumber"]: " ".join(p["text"].split()) for p in entry["pages"]
        }
    textbook_ids = sorted(pages_by_doc)[:3]
    students = sorted(
        [u for u in users_by_code.values() if u.role == "student"],
        key=lambda u: u.student_code,
    )
    deck_specs = []
    for d_idx, doc_id in enumerate(textbook_ids):
        owner = students[d_idx * 2]
        deck_id = f"deck_demo_{doc_id.replace('doc_', '')}"
        deck_specs.append((deck_id, owner, doc_id))
        if await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id)):
            continue
        doc_course_id = await db.scalar(select(Document.course_id).where(Document.id == doc_id))
        db.add(
            FlashcardDeck(
                id=deck_id,
                user_id=owner.id,
                course_id=doc_course_id,
                name=f"Ôn nhanh — {doc_id.replace('doc_', '').upper()}",
                description="Bộ thẻ sinh từ giáo trình demo (DATA-1).",
                color_hex=local_rng(f"deck|{deck_id}").choice(
                    ["#2563EB", "#7C3AED", "#0D9488", "#DC2626"]
                ),
                tags=["demo"],
                is_sample=True,
            )
        )
    await db.flush()
    made_cards = 0
    for deck_id, owner, doc_id in deck_specs:
        pages = pages_by_doc[doc_id]
        # ≥20 thẻ/bộ: băm nhỏ văn bản trang thành nhiều đoạn (giáo trình mẫu chỉ
        # vài trang) để mỗi bộ đủ 20 thẻ như mục tiêu DATA-1.
        segments: list[tuple[int, str]] = []
        for page in sorted(pages):
            text = pages[page]
            words = text.split()
            if len(words) > 40:
                half = len(words) // 2
                segments.append((page, " ".join(words[:half])))
                segments.append((page, " ".join(words[half:])))
            else:
                segments.append((page, text))
        base_pages = sorted(pages)
        while len(segments) < 20 and base_pages:
            page = base_pages[len(segments) % len(base_pages)]
            segments.append((page, pages[page]))
        for i, (page, text) in enumerate(segments[:20], 1):
            front = text[:120] + ("…?" if len(text) > 120 else "?")
            back = text[120:400] or "(xem giáo trình trang tương ứng)"
            card_id = f"card_demo_{doc_id.replace('doc_', '')}_{i}"
            if await db.get(Flashcard, card_id):
                continue
            crng = local_rng(f"card|{card_id}")
            due_shift = crng.choice([-2, -1, 0, 0, 1, 3, 7])
            due = datetime.strptime(vn_date_key(now), "%Y-%m-%d") + timedelta(days=due_shift)
            db.add(
                Flashcard(
                    id=card_id,
                    deck_id=deck_id,
                    user_id=owner.id,
                    front=front,
                    back=back,
                    hint="Trích giáo trình demo, trang " + str(page),
                    ease_factor=round(crng.uniform(2.2, 2.9), 2),
                    repetitions=crng.randint(0, 6),
                    interval_days=crng.choice([0, 1, 3, 6, 10]),
                    lapses=crng.randint(0, 2),
                    total_reviews=crng.randint(1, 12),
                    correct_reviews=crng.randint(0, 9),
                    last_reviewed_at=now - timedelta(days=crng.randint(0, 6)),
                    due_date=due.strftime("%Y-%m-%d"),
                    is_sample=True,
                )
            )
            made_cards += 1
    # Copy deck cho vài SV khác (deck + thẻ riêng theo user)
    copies = 0
    for deck_id, owner, _doc_id in deck_specs:
        deck = await db.get(FlashcardDeck, deck_id)
        if deck is None:
            continue
        course_id = deck.course_id
        other = [
            u
            for u in students
            if u.id != owner.id and (u.student_code not in [s["code"] for s in SYN_STUDENTS])
        ][:2]
        for o_idx, other_user in enumerate(other):
            copy_deck_id = f"{deck_id}_c{o_idx}_{other_user.student_code}"
            if await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == copy_deck_id)):
                continue
            db.add(
                FlashcardDeck(
                    id=copy_deck_id,
                    user_id=other_user.id,
                    course_id=course_id,
                    name=f"{deck.name} (bản chia sẻ)",
                    description=deck.description,
                    color_hex=deck.color_hex,
                    tags=deck.tags,
                    is_sample=True,
                )
            )
            await db.flush()
            originals = (
                await db.scalars(select(Flashcard).where(Flashcard.deck_id == deck_id))
            ).all()
            for card in originals:
                copy_card_id = f"{card.id}_c{o_idx}_{other_user.student_code}"[:64]
                if await db.scalar(select(Flashcard).where(Flashcard.id == copy_card_id)):
                    continue
                db.add(
                    Flashcard(
                        id=copy_card_id,
                        deck_id=copy_deck_id,
                        user_id=other_user.id,
                        front=card.front,
                        back=card.back,
                        hint=card.hint,
                        ease_factor=card.ease_factor,
                        repetitions=0,
                        interval_days=0,
                        due_date=vn_date_key(now),
                        is_sample=True,
                    )
                )
                copies += 1

    # Thẻ quá hạn cho 2 sinh viên trễ hạn/bỏ bài (2500003, 2600002)
    overdue_students = [u for u in students if u.student_code in ("2500003", "2600002")]
    overdue_due = (now - timedelta(days=5)).strftime("%Y-%m-%d")
    for ov_user in overdue_students:
        ov_deck_id = f"deck_ov_{ov_user.student_code}"
        if not await db.get(FlashcardDeck, ov_deck_id):
            db.add(
                FlashcardDeck(
                    id=ov_deck_id,
                    user_id=ov_user.id,
                    course_id="crs_c",
                    name="Bài tập trắc nghiệm / flashcard cần ôn (quá hạn)",
                    description="Thẻ ôn tập demo quá hạn.",
                    color_hex="#EF4444",
                    tags=["overdue", "demo"],
                    is_sample=True,
                )
            )
            await db.flush()
        for idx_c in range(4):
            ov_card_id = f"card_ov_{ov_user.student_code}_{idx_c}"
            if not await db.get(Flashcard, ov_card_id):
                db.add(
                    Flashcard(
                        id=ov_card_id,
                        deck_id=ov_deck_id,
                        user_id=ov_user.id,
                        front=f"Câu hỏi ôn tập {idx_c + 1} (đã quá hạn)?",
                        back=f"Đáp án câu hỏi ôn tập {idx_c + 1}.",
                        due_date=overdue_due,
                        is_sample=True,
                    )
                )
                copies += 1
    print(f"[seed] flashcards tạo mới: {made_cards} + {copies} thẻ copy")


async def seed_forum(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """Câu hỏi/trả lời/bình chọn diễn đàn + accepted + GV xác minh."""
    questions = load_json("forum_questions")
    answers = load_json("forum_answers")
    votes = load_json("forum_votes")
    for raw in questions:
        author = users_by_code.get(raw["authorCode"])
        exists_q = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == raw["id"]))
        if author is None or exists_q is not None or raw["id"] == BFAST_FQ:
            continue
        content = raw["content"]
        db.add(
            ForumQuestion(
                id=raw["id"],
                user_id=author.id,
                course_id=raw.get("courseId"),
                title=raw["title"],
                content_markdown=content,
                content_html=render_markdown(content),
                tags=raw.get("tags") or [],
                view_count=raw.get("viewCount", 0),
                is_sample=True,
                created_at=datetime.fromisoformat(raw["createdAt"].replace("Z", "+00:00")),
            )
        )
    await db.flush()
    accepted_by_question: dict[str, str] = {}
    for raw in answers:
        author = users_by_code.get(raw["authorCode"])
        exists_a = await db.scalar(select(ForumAnswer).where(ForumAnswer.id == raw["id"]))
        if author is None or exists_a is not None:
            continue
        content = raw["content"]
        db.add(
            ForumAnswer(
                id=raw["id"],
                question_id=raw["questionId"],
                user_id=author.id,
                content_markdown=content,
                content_html=render_markdown(content),
                is_accepted=bool(raw.get("isAccepted")),
                is_ai_generated=bool(raw.get("isAiGenerated")),
                is_teacher_verified=bool(raw.get("isTeacherVerified")),
                is_sample=True,
                created_at=datetime.fromisoformat(raw["createdAt"].replace("Z", "+00:00")),
            )
        )
        if raw.get("isAccepted"):
            accepted_by_question[raw["questionId"]] = raw["id"]
    # Bổ sung trả lời để đủ ≥20 (mục tiêu DATA-1) — dữ liệu mẫu, id ổn định.
    total_answers = await db.scalar(select(func.count()).select_from(ForumAnswer))
    sample_questions = (
        await db.scalars(
            select(ForumQuestion)
            .where(ForumQuestion.is_sample.is_(True))
            .order_by(ForumQuestion.id)
        )
    ).all()
    teachers_all = sorted(
        [u for u in users_by_code.values() if u.role == "teacher"],
        key=lambda u: u.student_code or "",
    )
    students_all = sorted(
        [u for u in users_by_code.values() if u.role == "student"],
        key=lambda u: u.student_code or "",
    )
    extra_idx = 0
    while (total_answers or 0) < 22 and sample_questions and teachers_all and students_all:
        q = sample_questions[extra_idx % len(sample_questions)]
        author = (
            teachers_all[extra_idx % len(teachers_all)]
            if extra_idx % 3 == 0
            else students_all[extra_idx % len(students_all)]
        )
        answer_id = f"ans_extra_{q.id}_{extra_idx}"[:64]
        if await db.scalar(select(ForumAnswer).where(ForumAnswer.id == answer_id)) is None:
            content = (
                "Theo mình, có thể chia bài toán thành các bước nhỏ: xác định dữ liệu "
                "vào/ra, chọn cấu trúc dữ liệu phù hợp rồi kiểm thử với ví dụ biên. "
                "Bạn thử áp dụng cho trường hợp cụ thể trong đề rồi so sánh kết quả nhé."
            )
            db.add(
                ForumAnswer(
                    id=answer_id,
                    question_id=q.id,
                    user_id=author.id,
                    content_markdown=content,
                    content_html=render_markdown(content),
                    is_accepted=False,
                    is_ai_generated=False,
                    is_teacher_verified=author.role == "teacher" and extra_idx % 6 == 0,
                    is_sample=True,
                    created_at=_now() - timedelta(days=(extra_idx % 5) + 1),
                )
            )
            total_answers = (total_answers or 0) + 1
        extra_idx += 1
        if extra_idx > 40:
            break
    await db.flush()

    # Câu hỏi có trả lời của GV → tự động chốt accepted (2–3 câu nữa để đủ số)
    for raw in questions:
        q = await db.get(ForumQuestion, raw["id"])
        if q is None or q.accepted_answer_id:
            continue
        gv_ans = (
            await db.scalars(
                select(ForumAnswer).where(
                    ForumAnswer.question_id == q.id,
                    ForumAnswer.is_teacher_verified.is_(True),
                )
            )
        ).first()
        if gv_ans is not None:
            gv_ans.is_accepted = True
            q.accepted_answer_id = gv_ans.id
    for raw in votes:
        voter = users_by_code.get(raw["voterCode"])
        if voter is None:
            continue
        vid = demo_uuid(f"vote|{raw['voterCode']}|{raw['targetType']}|{raw['targetId']}")
        if await db.get(ForumVote, vid):
            continue
        db.add(
            ForumVote(
                id=vid,
                user_id=voter.id,
                target_type=raw["targetType"],
                target_id=raw["targetId"],
                value=int(raw.get("value", 1)),
                is_sample=True,
            )
        )
    # Bình chọn bổ sung cho câu hỏi có nhiều view
    for raw in questions[:12]:
        q = await db.get(ForumQuestion, raw["id"])
        if q is None:
            continue
        for voter_code in [u.student_code for u in users_by_code.values() if u.role == "student"][
            : raw["viewCount"] % 5 + 1
        ]:
            voter = users_by_code[voter_code]
            vid = demo_uuid(f"voteX|{voter_code}|question|{raw['id']}")
            if await db.get(ForumVote, vid):
                continue
            db.add(
                ForumVote(
                    id=vid,
                    user_id=voter.id,
                    target_type="question",
                    target_id=raw["id"],
                    value=1,
                    is_sample=True,
                )
            )
    print(f"[seed] forum accepted: {len(accepted_by_question)} câu trả lời")


async def seed_lecture_notes(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """Bài giảng JSON (3) + bài C/Java/SQL, 2 nháp / 3 xuất bản, 2 bài ≥2 version."""
    notes_json = load_json("lecture_notes")
    versions_json = load_json("lecture_note_versions")
    made = 0
    specs: list[tuple[Any, ...]] = []
    for raw in notes_json:
        author = users_by_code.get(raw["authorCode"])
        doc = await db.scalar(select(Document).where(Document.id == raw["documentId"]))
        if author is None or doc is None:
            continue
        # Nội dung trống trong export → sinh nội dung ngắn theo tài liệu
        content = raw.get("contentMarkdown") or (
            f"## Tóm tắt bài giảng — {doc.title}\n\n"
            f"- Tài liệu tham chiếu: **{doc.title}**.\n"
            "- Ôn lại các khái niệm chính trước khi vào bài mới.\n"
            "- Bài tập về nhà: phần câu hỏi tự kiểm tra cuối tài liệu.\n"
        )
        specs.append(
            (
                raw["documentId"],
                author,
                content,
                raw["status"],
                raw.get("publishedAt"),
                raw.get("updatedAt"),
                [],
            )
        )
    # Bài giảng code (C/Java/SQL) — 2 nháp, 3 xuất bản
    code_notes = [
        (
            "doc_c_textbook",
            "GV0345",
            "# Bài tập C cơ bản\n\n```c\nint main(void) {\n    int *p = malloc(4 * sizeof(int));\n    if (!p) return 1;\n    for (int i = 0; i < 4; i++) p[i] = i * i;\n    free(p);\n    return 0;\n}\n```\n\nYêu cầu: giải thích từng dòng.",
            "published",
        ),
        (
            "doc_java_textbook",
            "GV0345",
            "# OOP với Java\n\n```java\npublic class SinhVien {\n    private String hoTen;\n    public SinhVien(String hoTen) { this.hoTen = hoTen; }\n    public String getHoTen() { return hoTen; }\n}\n```\n\nChú ý đóng gói (encapsulation).",
            "draft",
        ),
        (
            "doc_db_textbook",
            "GV0219",
            "# Truy vấn SQL nâng cao\n\n```sql\nSELECT s.class_name, AVG(q.score) AS diem_tb\nFROM students s JOIN quiz_attempts q ON q.user_id = s.id\nGROUP BY s.class_name HAVING COUNT(*) >= 3;\n```\n\nSo sánh WHERE vs HAVING.",
            "published",
        ),
        (
            "doc_web_textbook",
            "GV0410",
            "# React hooks nâng cao\n\n- `useMemo` tránh tính lại phép tính nặng.\n- `useCallback` giữ tham chiếu hàm cho dependency ổn định.\n\n( Bản nháp — chờ bổ sung ví dụ. )",
            "draft",
        ),
        (
            "doc_net_textbook",
            "GV0410",
            "# Mô hình TCP/IP\n\n1. Tầng ứng dụng: HTTP, DNS.\n2. Tầng vận chuyển: TCP/UDP.\n3. Tầng mạng: IP.\n4. Tầng liên kết: Ethernet, Wi-Fi.",
            "published",
        ),
    ]
    doc_map = {d.id: d for d in (await db.scalars(select(Document))).all()}
    for doc_id, author_code, content, status in code_notes:
        author = users_by_code.get(author_code)
        if author is None or doc_id not in doc_map:
            continue
        specs.append((doc_id, author, content, status, None, None, []))
    made_versions = 0
    for doc_id, author, content, status, published_at, _unused, _ in specs:
        if await db.scalar(select(LectureNote).where(LectureNote.document_id == doc_id)):
            continue
        pub = (
            datetime.fromisoformat(published_at.replace("Z", "+00:00"))
            if published_at
            else (_now() if status == "published" else None)
        )
        ln = LectureNote(
            id=demo_uuid(f"ln|{doc_id}"),
            document_id=doc_id,
            author_id=author.id,
            title=f"Bài giảng — {doc_map[doc_id].title[:80]}",
            content_markdown=content,
            content_html=render_markdown(content),
            status=status,
            published_at=pub,
            is_sample=True,
        )
        db.add(ln)
        await db.flush()
        ver_count = 0
        for v in versions_json:
            if v["documentId"] != doc_id:
                continue
            db.add(
                LectureNoteVersion(
                    id=demo_uuid(f"lnv|{doc_id}|{v['versionNumber']}"),
                    lecture_note_id=ln.id,
                    version_number=v["versionNumber"],
                    content_markdown=v.get("contentMarkdown") or content,
                    content_html=render_markdown(v.get("contentMarkdown") or content),
                    change_summary=v.get("changeSummary") or f"Cập nhật bản {v['versionNumber']}",
                    is_sample=True,
                    created_by=author.id,
                )
            )
            ver_count += 1
            made_versions += 1
        # 2 bài ≥ 2 versions: thêm 2 version cho bài đầu trong specs
        if ver_count == 0 and doc_id in ("doc_dsa_textbook", "doc_c_textbook"):
            for extra_ver in (1, 2):
                db.add(
                    LectureNoteVersion(
                        id=demo_uuid(f"lnvX|{doc_id}|{extra_ver}"),
                        lecture_note_id=ln.id,
                        version_number=extra_ver,
                        content_markdown=content,
                        content_html=render_markdown(content),
                        change_summary="Bản soạn thảo ban đầu"
                        if extra_ver == 1
                        else "Bổ sung ví dụ",
                        is_sample=True,
                        created_by=author.id,
                    )
                )
                made_versions += 1
        made += 1
    print(f"[seed] lecture notes tạo mới: {made} / versions: {made_versions}")


async def seed_notifications(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """12 thông báo từ JSON + 4–8 thông báo mỗi sinh viên."""
    for i, raw in enumerate(load_json("notifications")):
        owner = users_by_code.get(raw["ownerCode"])
        if owner is None:
            continue
        nid = f"noti_seed_{raw['ownerCode']}_{i}"
        if await db.get(Notification, nid):
            continue
        created = datetime.fromisoformat(raw["createdAt"].replace("Z", "+00:00"))
        db.add(
            Notification(
                id=nid,
                user_id=owner.id,
                type=raw["type"],
                title=raw["title"],
                body=raw["body"],
                href=raw.get("link"),
                priority=raw.get("priority", "normal"),
                read=bool(raw.get("isRead")),
                read_at=created if raw.get("isRead") else None,
                is_sample=True,
                created_at=created,
            )
        )
    now = _now()
    templates = [
        ("deadline", "Sắp đến hạn nộp bài tập", "Bài tập tuần này hết hạn sau 2 ngày.", "high"),
        ("flashcard", "Thẻ flashcard đến hạn ôn", "Bạn có thẻ cần ôn hôm nay.", "normal"),
        (
            "quiz",
            "Luyện tập trắc nghiệm",
            "Duy trì chuỗi ngày học bằng 1 lượt luyện tập.",
            "normal",
        ),
        (
            "forum",
            "Câu hỏi của bạn có câu trả lời mới",
            "Diễn đàn vừa có người trả lời câu hỏi của bạn.",
            "normal",
        ),
        ("system", "Chúc bạn học tốt", "Đừng quên mục tiêu học tập hôm nay.", "low"),
        ("deadline", "Nhắc lịch thi", "Kỳ thi cuối kỳ cách đây 3 tuần — bắt đầu ôn nhé.", "normal"),
    ]
    made = 0
    for user in sorted(
        [u for u in users_by_code.values() if u.role == "student"],
        key=lambda u: u.student_code,
    ):
        if user.student_code == "2600003":
            continue
        nrng = local_rng(f"noti|{user.student_code}")
        n = nrng.randint(4, 8)
        for i in range(n):
            ntype, title, body, priority = templates[(hash(user.id) + i) % len(templates)]
            nid = f"noti_demo_{user.student_code}_{i}"
            if await db.get(Notification, nid):
                continue
            created = now - timedelta(days=nrng.randint(0, 13), hours=nrng.randint(0, 20))
            read = i >= n - 2
            db.add(
                Notification(
                    id=nid,
                    user_id=user.id,
                    type=ntype,
                    title=title,
                    body=body,
                    href="/documents",
                    priority=priority,
                    read=read,
                    read_at=created if read else None,
                    is_sample=True,
                    created_at=created,
                )
            )
            made += 1
    print(f"[seed] notifications synthetic: {made}")


async def seed_ai(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """17 FAQ (is_faq, owner admin) + ≥20 hội thoại có trích dẫn chunk + quota."""
    now = _now()
    admin = users_by_code.get("AD0001")
    students = sorted(
        [u for u in users_by_code.values() if u.role == "student"],
        key=lambda u: u.student_code,
    )
    # ---- FAQ ----
    conv_faq = await db.get(AiConversation, "conv_faq_seed")
    if conv_faq is None and admin is not None:
        conv_faq = AiConversation(
            id="conv_faq_seed",
            user_id=admin.id,
            title="Câu hỏi thường gặp (FAQ)",
            is_sample=True,
        )
        db.add(conv_faq)
        await db.flush()
        made_faq = 0
        for i, faq in enumerate(load_json("faqs"), 1):
            db.add(
                AiMessage(
                    id=f"msg_faq_q_{i:02d}",
                    conversation_id=conv_faq.id,
                    role="user",
                    content=faq["question"],
                    is_sample=True,
                    created_at=now - timedelta(days=30, minutes=i),
                )
            )
            db.add(
                AiMessage(
                    id=f"msg_faq_a_{i:02d}",
                    conversation_id=conv_faq.id,
                    role="assistant",
                    content=faq["answer"],
                    is_faq=True,
                    is_sample=True,
                    created_at=now - timedelta(days=30, minutes=i - 1),
                )
            )
            made_faq += 1
        print(f"[seed] FAQ messages: {made_faq} cặp")

    # ---- Hội thoại sinh viên (trích dẫn chunk thật) ----
    chunks = sorted(
        (await db.scalars(select(TextChunk).where(TextChunk.page_number.isnot(None)))).all(),
        key=lambda c: (c.document_id, c.chunk_index),
    )
    docs = {d.id: d for d in (await db.scalars(select(Document))).all()}
    chunk_by_doc: dict[str, list[TextChunk]] = {}
    for c in chunks:
        chunk_by_doc.setdefault(c.document_id, []).append(c)
    questions_bank = [
        "Giải thích khái niệm này cho em bằng ví dụ đơn giản?",
        "Điểm nào trong tài liệu này hay ra thi?",
        "Em vẫn chưa hiểu chỗ này — giúp em với?",
        "So sánh cách làm này với cách khác được không?",
        "Cho em một ví dụ áp dụng thực tế?",
    ]
    made_conv = 0
    for idx, student in enumerate(students):
        if student.student_code == "2600003":
            continue
        n_conv = 1 + idx % 2  # 28 SV → ≥20 hội thoại
        for k in range(n_conv):
            conv_id = f"conv_demo_{student.student_code}_{k}"
            if await db.get(AiConversation, conv_id):
                continue
            # RNG riêng theo (student, k) — ổn định khi hội thoại bị bỏ qua
            crng = local_rng(f"conv|{student.student_code}|{k}")
            doc_id = crng.choice(sorted(chunk_by_doc)) if chunk_by_doc else None
            doc = docs.get(doc_id or "")
            conv = AiConversation(
                id=conv_id,
                user_id=student.id,
                title=f"{(doc.title[:60]) if doc else 'Hỏi đáp AI'}",
                course_id=doc.course_id if doc else None,
                is_sample=True,
                created_at=now - timedelta(days=crng.randint(0, 20), hours=crng.randint(0, 12)),
            )
            db.add(conv)
            await db.flush()
            for m in range(crng.randint(1, 3)):
                picked = crng.choice(chunk_by_doc.get(doc_id or "", [])) if doc_id else None
                snippet = " ".join((picked.content or "").split())[:180] if picked else ""
                citations = []
                if picked:
                    citations.append(
                        {
                            "id": f"cit_{picked.id}_{1}",
                            "kind": "document",
                            "documentId": picked.document_id,
                            "documentTitle": doc.title if doc else picked.document_id,
                            "pageNumber": picked.page_number,
                            "timeSeconds": picked.start_seconds,
                            "snippet": snippet,
                        }
                    )
                created = conv.created_at + timedelta(minutes=m * 4)
                db.add(
                    AiMessage(
                        id=f"msg_demo_{student.student_code}_{k}_{m}_q",
                        conversation_id=conv.id,
                        role="user",
                        content=questions_bank[(idx + k + m) % len(questions_bank)],
                        is_sample=True,
                        created_at=created,
                    )
                )
                db.add(
                    AiMessage(
                        id=f"msg_demo_{student.student_code}_{k}_{m}_a",
                        conversation_id=conv.id,
                        role="assistant",
                        content=(
                            f"Dựa trên {doc.title if doc else 'tài liệu'} trang "
                            f"{picked.page_number if picked else '-'}: {snippet or 'Vui lòng thử lại sau.'}"
                        ),
                        citations=citations,
                        is_sample=True,
                        created_at=created + timedelta(seconds=30),
                    )
                )
            made_conv += 1
        # Quota đã dùng: hôm nay + hôm qua (RNG riêng theo sinh viên)
        qrng = local_rng(f"quota|{student.student_code}")
        for shift in (0, 1):
            day = vn_date_key(now - timedelta(days=shift))
            if await db.get(AiQuotaUsage, (student.id, day)):
                continue
            db.add(
                AiQuotaUsage(
                    user_id=student.id,
                    date=day,
                    used=(qrng.randint(2, 9) if shift == 0 else qrng.randint(0, 20)),
                )
            )
    print(f"[seed] hội thoại AI tạo mới: {made_conv}")


async def seed_teacher_inbox(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """5 ticket hộp thư GV: 2 open, 1 assigned, 1 answered, 1 closed."""
    teachers = sorted(
        [u for u in users_by_code.values() if u.role == "teacher"],
        key=lambda u: u.student_code,
    )
    students = sorted(
        [u for u in users_by_code.values() if u.role == "student"],
        key=lambda u: u.student_code,
    )
    now = _now()
    specs = [
        (
            "tkt_demo_01",
            students[0],
            None,
            "open",
            "Em đang làm bài tập danh sách liên kết nhưng khi in danh sách lại bị mất phần tử đầu — có phải do hàm insert sai con trỏ head ạ?",
            None,
            None,
        ),
        (
            "tkt_demo_02",
            students[1],
            None,
            "open",
            "Dạ thưa thầy, chuẩn hoá 3NF em phân rã xong không biết kiểm tra bảo toàn phụ thuộc kiểu gì?",
            None,
            None,
        ),
        (
            "tkt_demo_03",
            students[2],
            teachers[0],
            "assigned",
            "Em hỏi về thuật toán Dijkstra: khi đồ thị có trọng số âm có thể sửa để vẫn đúng không ạ?",
            None,
            None,
        ),
        (
            "tkt_demo_04",
            students[3],
            teachers[1],
            "answered",
            "Vì sao Wi-Fi dùng CSMA/CA mà không dùng CSMA/CD như Ethernet ạ?",
            "Vì radio không nghe được kênh trong khi phát (half-duplex), nên không phát hiện va chạm trực tiếp được — dùng CSMA/CA tránh va chạm bằng ACK và backoff.",
            teachers[1],
        ),
        (
            "tkt_demo_05",
            students[4],
            teachers[2],
            "closed",
            "Thầy ơi, phần malloc trong C em free hai lần là chương trình lỗi — có cách tránh không ạ?",
            "Sau khi free thì gán lại con trỏ = NULL; free(NULL) là an toàn. Cấu trúc lại code để mỗi khối chỉ free một chỗ.",
            teachers[2],
        ),
    ]
    made = 0
    for tid, student, teacher, status, question, answer, answerer in specs:
        if await db.get(TeacherInboxTicket, tid):
            continue
        trng = local_rng(f"ticket|{tid}")
        created = now - timedelta(days=trng.randint(1, 10), hours=trng.randint(0, 10))
        db.add(
            TeacherInboxTicket(
                id=tid,
                user_id=student.id,
                course_id="crs_c",
                assigned_teacher_id=teacher.id if teacher else None,
                status=status,
                question_text=question,
                answer_text=answer,
                answerer_id=answerer.id if answerer else None,
                created_at=created,
                answered_at=created + timedelta(hours=6) if answerer else None,
                is_sample=True,
            )
        )
        made += 1
    print(f"[seed] teacher inbox tickets: {made}")


async def seed_document_notes(db: AsyncSession, users_by_code: dict[str, User]) -> None:
    """3 ghi chú từ JSON (+ nội dung trang thật) → tổng ≥8 ghi chú."""
    pages_by_doc: dict[str, dict[int, str]] = {}
    for entry in load_json("document_pages"):
        pages_by_doc[entry["documentId"]] = {
            p["pageNumber"]: " ".join(p["text"].split()) for p in entry["pages"]
        }
    made = 0
    for raw in load_json("document_notes"):
        user = users_by_code.get(raw["ownerCode"])
        if user is None:
            continue
        doc_id = raw["documentId"]
        real_pages = len(pages_by_doc.get(doc_id, {}))
        page = remap_page(raw.get("pageNumber") or 2, real_pages)
        note_id = demo_uuid(f"dn|{raw['ownerCode']}|{doc_id}|{page}|{raw['content'][:40]}")
        if await db.get(DocumentNote, note_id):
            continue
        db.add(
            DocumentNote(
                id=note_id,
                user_id=user.id,
                document_id=doc_id,
                content=raw["content"],
                page_number=page,
                selected_text=(pages_by_doc.get(doc_id, {}).get(page) or "")[:160] or None,
                color=raw.get("color", "yellow"),
                is_sample=True,
            )
        )
        made += 1
    # Ghi chú bổ sung để đủ ≥8
    extra = [
        ("2300273", "doc_web_textbook", "Phần REST API — note method idempotent cho ôn thi."),
        ("2300273", "doc_os_textbook", "Chương đồng bộ: nhớ 4 điều kiện bế tắc."),
        ("2400158", "doc_db_textbook", "Chuẩn hoá BCNF — xem ví dụ phân rã trang này."),
        ("2500342", "doc_net_textbook", "Bắt tay ba bước TCP: SYN → SYN-ACK → ACK."),
        ("2400523", "doc_py_textbook", "Ghi chú: NumPy broadcasting không copy dữ liệu."),
        ("2600338", "doc_ai_textbook", "Học máy có giám sát vs không giám sát — chép ví dụ."),
    ]
    for code, doc_id, content in extra:
        user = users_by_code.get(code)
        if user is None:
            continue
        note_id = demo_uuid(f"dnX|{code}|{doc_id}|{content[:30]}")
        if await db.get(DocumentNote, note_id):
            continue
        nrng = local_rng(f"note|{code}|{doc_id}")
        page = nrng.choice(sorted(pages_by_doc.get(doc_id, {1: ""})))
        db.add(
            DocumentNote(
                id=note_id,
                user_id=user.id,
                document_id=doc_id,
                content=content,
                page_number=page,
                selected_text=(pages_by_doc.get(doc_id, {}).get(page) or "")[:120] or None,
                color=nrng.choice(["yellow", "green", "pink"]),
                is_sample=True,
            )
        )
        made += 1
    print(f"[seed] document notes tạo mới: {made}")


async def seed() -> None:
    if settings.is_production:
        print("[seed_demo] TỪ CHỐI chạy trong môi trường production.", file=sys.stderr)
        sys.exit(1)
    password = hash_password(os.environ.get("SEED_PASSWORD") or "123456")
    before = await count_sample()
    print("[seed_demo] ĐẾM TRƯỚC:", json.dumps(before, ensure_ascii=False))
    async with SessionLocal() as db:
        users = (await db.scalars(select(User).order_by(User.student_code))).all()
        users_by_code = make_users_by_code(users)
        await ensure_synthetic_students(db, password)
        await db.flush()
        users = (
            await db.scalars(
                select(User)
                .options(selectinload(User.student_profile), selectinload(User.teacher_profile))
                .order_by(User.student_code)
            )
        ).all()
        users_by_code = make_users_by_code(users)
        await sync_profiles_and_relations(db, users_by_code)
        await db.commit()

        # Seed dữ liệu B-FAST (quiz questions, video bfast...) trước khi liên kết học liệu
        from scripts.seed_sample_bfast import seed as seed_bfast

        await seed_bfast()

        await seed_documents(db, users_by_code)
        await db.commit()
        await seed_chapters_chunks_transcripts(db)
        await db.commit()
        await seed_study_activity(db, users_by_code)
        await db.commit()
        await seed_quiz_attempts(db, users_by_code)
        await db.commit()
        await seed_flashcards(db, users_by_code)
        await db.commit()
        await seed_forum(db, users_by_code)
        await db.commit()
        await seed_lecture_notes(db, users_by_code)
        await db.commit()
        await seed_notifications(db, users_by_code)
        await db.commit()
        await seed_ai(db, users_by_code)
        await db.commit()
        await seed_teacher_inbox(db, users_by_code)
        await seed_document_notes(db, users_by_code)
        await db.commit()

        # DATA-1.1: Đảm bảo toàn bộ bảng mẫu có cờ is_sample=True
        await db.execute(update(Course).values(is_sample=True))
        await db.execute(update(TeacherAssignment).values(is_sample=True))
        await db.execute(update(QuizQuestion).values(is_sample=True))
        await db.execute(update(QuizDraft).values(is_sample=True))
        await db.execute(update(ForumVote).values(is_sample=True))
        await db.commit()
    after = await count_sample()
    print("[seed_demo] ĐẾM SAU:", json.dumps(after, ensure_ascii=False))
    print("[seed_demo] Hoàn tất.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed dữ liệu demo DATA-1 (idempotent).")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Xóa chỉ các dòng is_sample=True trước khi seed lại.",
    )
    args = parser.parse_args()
    if settings.is_production:
        print("[seed_demo] TỪ CHỐI chạy trong môi trường production.", file=sys.stderr)
        sys.exit(2)

    async def run() -> None:
        if args.reset:
            await reset_sample_data()
        await seed()

    asyncio.run(run())


if __name__ == "__main__":
    main()
