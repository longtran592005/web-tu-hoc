import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import text

from app.core.db import SessionLocal

TABLE_SOURCES = {
    "users": "18 users.json + 15 syn (DH12-15) + 1 admin AD0001",
    "student_profiles": "Hồ sơ SV theo users.json + syn",
    "teacher_profiles": "4 GV (GV0219, GV0345, GV0410, GV0522)",
    "admin_profiles": "1 Admin AD0001",
    "faculties": "3 khoa (CNTT, Kinh tế, Ngoại ngữ) - seed.py",
    "majors": "10 chuyên ngành - seed.py",
    "semesters": "3 học kỳ - seed.py",
    "courses": "11 môn học (9 demo + 2 bfast/phụ) - seed.py / is_sample=True",
    "teacher_assignments": "14 phân công GV - seed_demo.py / is_sample=True",
    "enrollments": "Đăng ký môn của SV - seed_demo.py",
    "concepts": "76 khái niệm - seed.py",
    "documents": "28 tài liệu (27 demo JSON + 1 bfast video) / is_sample=True",
    "document_concepts": "91 liên kết khái niệm (100% tài liệu được gán)",
    "chapters": "63 chương mục bài giảng - seed_demo.py",
    "transcripts": "136 đoạn transcript - seed_demo.py",
    "text_chunks": "48 đoạn text chunk - seed_demo.py",
    "document_notes": "15 ghi chú tài liệu - seed_demo.py / is_sample=True",
    "lecture_notes": "8 bài giảng - seed_demo.py",
    "lecture_note_versions": "8 phiên bản bài giảng - seed_demo.py",
    "flashcard_decks": "21 bộ thẻ (17 demo + 4 chia sẻ) - seed_demo.py / is_sample=True",
    "flashcards": "209 thẻ học SM-2 - seed_demo.py / is_sample=True",
    "quiz_questions": "168 câu hỏi trắc nghiệm - seed_sample_bfast.py / is_sample=True",
    "quiz_attempts": "90 lượt làm bài luyện tập & thi thử - seed_demo.py / is_sample=True",
    "quiz_drafts": "2 bản nháp đang làm - seed_sample_bfast.py / is_sample=True",
    "quiz_review_items": "5 câu hỏi sai cần ôn (SV 2300273) - seed_demo.py",
    "study_sessions": "293 phiên học trong 30 ngày - seed_demo.py / is_sample=True",
    "study_heartbeats": "10,935 nhịp tim học tập - seed_demo.py",
    "study_bookmarks": "36 dấu trang ghi nhớ - seed_demo.py / is_sample=True",
    "forum_questions": "30 câu hỏi diễn đàn - seed_demo.py / is_sample=True",
    "forum_answers": "21 câu trả lời - seed_demo.py / is_sample=True",
    "forum_votes": "80 lượt bình chọn (>= 30) - seed_demo.py / is_sample=True",
    "notifications": "201 thông báo - seed_demo.py / is_sample=True",
    "ai_conversations": "44 cuộc hội thoại AI - seed_demo.py / is_sample=True",
    "ai_messages": "214 tin nhắn AI (gồm 17 cặp FAQ) - seed_demo.py / is_sample=True",
    "ai_quota_usage": "Quota hỏi AI theo ngày lưu Postgres - ai.py / is_sample=True",
    "teacher_inbox_tickets": "5 phiếu hộp thư giảng viên lưu Postgres - seed_demo.py / is_sample=True",
    "user_gamification": "29 hồ sơ điểm thưởng, chuỗi học tập - seed_demo.py",
}


async def main():
    async with SessionLocal() as db:
        res = await db.execute(
            text(
                "SELECT table_name FROM information_schema.tables "
                "WHERE table_schema = 'public' AND table_type = 'BASE TABLE' "
                "ORDER BY table_name;"
            )
        )
        tables = [r[0] for r in res.fetchall()]
        print("| Bảng | Tổng dòng | is_sample | Nguồn dữ liệu |")
        print("|---|---|---|---|")
        total_rows = 0
        total_sample = 0
        for t in tables:
            cnt_res = await db.execute(text(f'SELECT count(*) FROM "{t}"'))
            cnt = cnt_res.scalar() or 0
            total_rows += cnt

            has_col = await db.execute(
                text(
                    "SELECT column_name FROM information_schema.columns "
                    f"WHERE table_schema = 'public' AND table_name = '{t}' AND column_name = 'is_sample';"
                )
            )
            sample_cnt_str = "-"
            if has_col.fetchone():
                s_res = await db.execute(text(f'SELECT count(*) FROM "{t}" WHERE is_sample = TRUE'))
                s_cnt = s_res.scalar() or 0
                sample_cnt_str = str(s_cnt)
                total_sample += s_cnt

            src = TABLE_SOURCES.get(t, "seed_demo.py / hệ thống")
            print(f"| `{t}` | {cnt} | {sample_cnt_str} | {src} |")
        print(
            f"\nTổng: {len(tables)} bảng, {total_rows} dòng (trong đó {total_sample} dòng is_sample=True)."
        )


asyncio.run(main())
