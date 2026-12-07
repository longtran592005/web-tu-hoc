"""Seed sample data for B-FAST acceptance test (student 2300273 & teacher GV0219).

Safety check: Refuses to run if environment is production.
"""

import asyncio
import json
import os
import sys
import uuid
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models.models import (
    Chapter,
    Course,
    Document,
    Enrollment,
    Flashcard,
    FlashcardDeck,
    ForumAnswer,
    ForumQuestion,
    LectureNote,
    QuizQuestion,
    StudentProfile,
    TeacherAssignment,
    TeacherProfile,
    TextChunk,
    User,
    UserGamification,
)
from app.services.markdown import render_markdown


async def seed() -> None:
    if settings.is_production:
        print("ERROR: Cannot run sample seed script in PRODUCTION environment!")
        sys.exit(1)

    print("--- Seeding B-FAST sample data ---")
    async with SessionLocal() as db:
        now = datetime.now(UTC)

        # 1. Sinh viên 2300273
        sv = await db.scalar(select(User).where(User.student_code == "2300273"))
        if not sv:
            sv = User(
                student_code="2300273",
                password=hash_password("password123"),
                full_name="Trần Văn Long",
                role="student",
                status="active",
            )
            db.add(sv)
            await db.flush()
            db.add(
                StudentProfile(
                    user_id=sv.id,
                    cohort=12,
                    class_name="DH12-CNTT",
                    faculty="Khoa Công nghệ và Kỹ thuật",
                    major="Công nghệ thông tin",
                )
            )
            db.add(
                UserGamification(
                    user_id=sv.id,
                    xp=120,
                    level=2,
                    streak_days=3,
                    last_activity_date="2026-11-08",
                )
            )
            print(f"Created student {sv.student_code}")

        # 2. Giảng viên GV0219
        gv = await db.scalar(select(User).where(User.student_code == "GV0219"))
        if not gv:
            gv = User(
                student_code="GV0219",
                password=hash_password("password123"),
                full_name="TS. Nguyễn Thị Hồng Nhung",
                role="teacher",
                status="active",
            )
            db.add(gv)
            await db.flush()
            db.add(
                TeacherProfile(
                    user_id=gv.id,
                    department="Khoa Công nghệ và Kỹ thuật",
                    title="Tiến sĩ",
                )
            )
            print(f"Created teacher {gv.student_code}")

        # 3. Môn học crs_c và crs_dsa
        course_c = await db.scalar(select(Course).where(Course.id == "crs_c"))
        if not course_c:
            course_c = Course(
                id="crs_c", code="CS101", name="Lập trình C", faculty="Khoa Công nghệ và Kỹ thuật"
            )
            db.add(course_c)
            await db.flush()

        course_dsa = await db.scalar(select(Course).where(Course.id == "crs_dsa"))
        if not course_dsa:
            course_dsa = Course(
                id="crs_dsa",
                code="CS102",
                name="Cấu trúc dữ liệu và Giải thuật",
                faculty="Khoa Công nghệ và Kỹ thuật",
            )
            db.add(course_dsa)
            await db.flush()

        # 4. Phân công giảng viên & Đăng ký môn học
        ta = await db.scalar(
            select(TeacherAssignment).where(
                TeacherAssignment.teacher_id == gv.id, TeacherAssignment.course_id == "crs_c"
            )
        )
        if not ta:
            db.add(TeacherAssignment(teacher_id=gv.id, course_id="crs_c", class_code="DH12-CNTT"))

        enr = await db.scalar(
            select(Enrollment).where(Enrollment.user_id == sv.id, Enrollment.course_id == "crs_c")
        )
        if not enr:
            db.add(Enrollment(user_id=sv.id, course_id="crs_c"))

        # 5. Học liệu Video mẫu cho Course crs_c (B-FAST demo)
        doc_v = await db.scalar(select(Document).where(Document.id == "doc_c_video_01"))
        if not doc_v:
            doc_v = Document(
                id="doc_c_video_01",
                course_id="crs_c",
                title="Con trỏ và Quản lý bộ nhớ trong C",
                resource_type="video",
                status="published",
                duration_seconds=15,
                storage_path="sample/video-bai-giang-mau.mp4",
                file_url="/sample/video-bai-giang-mau.mp4",
                external_url="https://youtube.com/watch?v=sample_pointer_intro",
                uploaded_by=gv.id,
            )
            db.add(doc_v)
            await db.flush()
        else:
            doc_v.file_url = "/sample/video-bai-giang-mau.mp4"
            doc_v.duration_seconds = 15
            await db.flush()

        # Thêm chương mục nếu chưa có
        has_chapters = await db.scalar(select(Chapter).where(Chapter.document_id == doc_v.id))
        if not has_chapters:
            db.add(
                Chapter(
                    id=uuid.uuid4(),
                    document_id=doc_v.id,
                    title="1. Khái niệm cơ bản về con trỏ",
                    start_seconds=0,
                    end_seconds=180,
                    order_index=1,
                )
            )
            db.add(
                Chapter(
                    id=uuid.uuid4(),
                    document_id=doc_v.id,
                    title="2. Toán tử & và *",
                    start_seconds=180,
                    end_seconds=360,
                    order_index=2,
                )
            )
            db.add(
                Chapter(
                    id=uuid.uuid4(),
                    document_id=doc_v.id,
                    title="3. Cấp phát động với malloc",
                    start_seconds=360,
                    end_seconds=600,
                    order_index=3,
                )
            )

        # Thêm text chunk để hỏi AI retrieval-only tìm ra
        has_chunks = await db.scalar(select(TextChunk).where(TextChunk.document_id == doc_v.id))
        if not has_chunks:
            db.add(
                TextChunk(
                    id=uuid.uuid4(),
                    document_id=doc_v.id,
                    chunk_index=0,
                    content=(
                        "Con trỏ trong C là một biến chứa địa chỉ ô nhớ của một biến khác. "
                        "Toán tử & dùng để lấy địa chỉ của biến, còn toán tử * dùng để truy xuất "
                        "hoặc gán giá trị tại ô nhớ mà con trỏ trỏ tới. Khi cấp phát bộ nhớ "
                        "động bằng malloc hoặc calloc, bắt buộc phải gọi free sau khi sử dụng "
                        "để tránh rò rỉ bộ nhớ (memory leak)."
                    ),
                    start_seconds=30,
                    end_seconds=150,
                )
            )

        # 6. Bài giảng soạn sẵn (Lecture Note) của GV0219
        ln = await db.scalar(select(LectureNote).where(LectureNote.document_id == "doc_c_video_01"))
        if not ln:
            ln_content = (
                "# Hướng dẫn bài học: Con trỏ trong C\n\n"
                "- Con trỏ lưu địa chỉ ô nhớ.\n"
                "- Không trỏ con trỏ vào ô nhớ NULL khi dereference.\n"
                "- Cấp phát `malloc` phải đi đôi với `free`."
            )
            db.add(
                LectureNote(
                    document_id="doc_c_video_01",
                    author_id=gv.id,
                    title="Bài giảng Con trỏ C",
                    status="published",
                    content_markdown=ln_content,
                    content_html=render_markdown(ln_content),
                    published_at=now,
                )
            )

        # 7. Bộ thẻ Flashcard cho sinh viên 2300273
        deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == "deck_c_pointers"))
        if not deck:
            deck = FlashcardDeck(
                id="deck_c_pointers",
                user_id=sv.id,
                course_id="crs_c",
                name="Ôn tập Con trỏ C",
                description=(
                    "Bộ thẻ câu hỏi cốt lõi về con trỏ, toán tử tham chiếu và giải tham chiếu."
                ),
                color_hex="#2563EB",
                tags=["Con trỏ", "Bộ nhớ", "C"],
            )
            db.add(deck)
            await db.flush()

            cards_data = [
                (
                    "Toán tử `&` trong C có tác dụng gì?",
                    "Lấy địa chỉ bộ nhớ của biến (address-of operator).",
                    "Địa chỉ",
                ),
                (
                    "Toán tử `*` khi đứng trước con trỏ có tác dụng gì?",
                    "Giải tham chiếu (dereference) để đọc/ghi giá trị tại ô nhớ.",
                    "Giá trị",
                ),
                (
                    "Hàm nào giải phóng bộ nhớ được cấp phát bởi `malloc()`?",
                    "Hàm `free()` trong thư viện `<stdlib.h>`.",
                    "Giải phóng",
                ),
            ]
            for idx, (f, b, h) in enumerate(cards_data, 1):
                db.add(
                    Flashcard(
                        id=f"c_ptr_{idx}",
                        deck_id=deck.id,
                        user_id=sv.id,
                        front=f,
                        back=b,
                        hint=h,
                        due_date="2026-11-08",
                    )
                )

        # 8. Ngân hàng câu hỏi trắc nghiệm
        seed_json = ROOT / "seed_data" / "quiz_questions.json"
        if seed_json.exists():
            with seed_json.open(encoding="utf-8") as fh:
                data = json.load(fh)
                questions = data.get("questions", [])

            existing_count = await db.scalar(select(func.count(QuizQuestion.id)))
            if not existing_count or existing_count == 0:
                for q in questions:
                    quiz_id = q.get("quizId", "bank_crs_c")
                    course_id = (
                        quiz_id.replace("bank_", "") if quiz_id.startswith("bank_") else None
                    )
                    db.add(
                        QuizQuestion(
                            id=q["id"],
                            quiz_id=quiz_id,
                            course_id=course_id,
                            chapter_id=q.get("chapterId"),
                            chapter_title=q.get("chapterTitle"),
                            concept_id=q.get("conceptId"),
                            topic=q.get("topic"),
                            difficulty=q.get("difficulty", "medium"),
                            type=q.get("type", "single-choice"),
                            content=q["content"],
                            code_snippet=q.get("codeSnippet"),
                            code_language=q.get("codeLanguage"),
                            options=q.get("options", []),
                            correct_answer_text=q.get("correctAnswerText"),
                            explanation=q.get("explanation", ""),
                            points=q.get("points", 1),
                            suggested_seconds=q.get("suggestedSeconds", 60),
                            created_by="teacher",
                            approved=True,
                        )
                    )
                print(f"Loaded {len(questions)} quiz questions")

        # 9. Bài thảo luận diễn đàn mẫu
        fq = await db.scalar(select(ForumQuestion).where(ForumQuestion.id == "fq_c_01"))
        if not fq:
            fq_content = (
                "Khi khai báo con trỏ chưa khởi tạo `int *p;` rồi gán `*p = 10;`, "
                "tại sao chương trình bị lỗi segmentation fault?"
            )
            fq = ForumQuestion(
                id="fq_c_01",
                user_id=sv.id,
                course_id="crs_c",
                title="Lỗi Segmentation fault khi sử dụng con trỏ chưa gán địa chỉ",
                content_markdown=fq_content,
                content_html=render_markdown(fq_content),
                tags=["Con trỏ", "Lỗi C", "Segmentation Fault"],
                view_count=18,
            )
            db.add(fq)
            await db.flush()

            ans_content = (
                "Vì `p` là con trỏ hoang (wild pointer), chứa địa chỉ rác ngẫu nhiên. "
                "Khi ghi giá trị `*p = 10;`, hệ điều hành chặn việc ghi vào vùng nhớ "
                "không thuộc quyền sở hữu của tiến trình và sinh tín hiệu SIGSEGV."
            )
            ans = ForumAnswer(
                id="fa_c_01",
                question_id=fq.id,
                user_id=gv.id,
                content_markdown=ans_content,
                content_html=render_markdown(ans_content),
                is_accepted=True,
            )
            db.add(ans)
            fq.accepted_answer_id = ans.id

        await db.commit()
        print("--- Seed completed successfully ---")


if __name__ == "__main__":
    asyncio.run(seed())
