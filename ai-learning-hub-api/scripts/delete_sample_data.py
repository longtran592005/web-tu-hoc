"""Lệnh xóa an toàn CHỈ dữ liệu mẫu (is_sample=True) trên hệ thống.

Tuyệt đối KHÔNG đụng vào dữ liệu thật của người dùng (is_sample=False hoặc NULL).
Chạy: python scripts/delete_sample_data.py [--dry-run]
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import text

from app.core.config import settings
from app.core.db import SessionLocal

# Thứ tự xóa an toàn: bảng con trước, bảng cha sau (tránh vi phạm Foreign Key)
TABLE_ORDER = [
    # Tầng 1: lá (phụ thuộc vào messages, tickets, questions, decks...)
    "learning_events",
    "career_matches",
    "career_surveys",
    "roadmap_items",
    "roadmap_paths",
    "placement_results",
    "placement_attempts",
    "concept_mastery",
    "concept_edges",
    "career_survey_questions",
    "career_tracks",
    "roadmap_goals",
    "placement_tests",
    "sus_surveys",
    "ai_usage_logs",
    "ai_cache",
    "rag_gold_questions",
    "forum_votes",
    "ai_messages",
    "teacher_inbox_tickets",
    "forum_answers",
    "document_notes",
    "lecture_note_versions",
    "flashcards",
    "quiz_attempts",
    "notifications",
    "study_bookmarks",
    "study_sessions",
    # Tầng 2: cấp trung (questions, decks, conversations, lecture_notes)
    "ai_conversations",
    "forum_questions",
    "flashcard_decks",
    "lecture_notes",
    "quiz_drafts",
    "quiz_questions",
    "teacher_assignments",
    # Tầng 3: tài liệu & khóa học
    "documents",
    "courses",
]


async def delete_sample_data(dry_run: bool = False) -> dict[str, int]:
    if settings.is_production:
        print("[delete_sample_data] TỪ CHỐI chạy trong môi trường production.", file=sys.stderr)
        sys.exit(1)

    deleted_counts: dict[str, int] = {}
    total_deleted = 0

    async with SessionLocal() as db:
        for table in TABLE_ORDER:
            # Kiểm tra xem bảng có tồn tại và có cột is_sample không
            check = await db.execute(
                text(
                    "SELECT 1 FROM information_schema.columns "
                    "WHERE table_schema = 'public' AND table_name = :tbl AND column_name = 'is_sample'"
                ),
                {"tbl": table},
            )
            if not check.scalar():
                continue

            # Đếm số dòng is_sample = true
            cnt_res = await db.execute(text(f"SELECT count(*) FROM {table} WHERE is_sample = true"))
            sample_count = cnt_res.scalar() or 0

            if dry_run:
                print(f"[dry-run] {table}: {sample_count} dòng mẫu sẽ bị xóa.")
                deleted_counts[table] = sample_count
                total_deleted += sample_count
            else:
                del_res = await db.execute(text(f"DELETE FROM {table} WHERE is_sample = true"))
                affected = getattr(del_res, "rowcount", 0) or 0
                deleted_counts[table] = affected
                total_deleted += affected
                print(f"[delete] Đã xóa {affected} dòng mẫu từ {table}.")

        if not dry_run:
            await db.commit()
            print(
                f"==> HOÀN TẤT: Tổng cộng đã xóa {total_deleted} dòng dữ liệu mẫu (is_sample=True)."
            )
        else:
            print(f"==> DRY-RUN: Tổng cộng {total_deleted} dòng dữ liệu mẫu sẽ bị xóa.")

    return deleted_counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Xóa an toàn dữ liệu mẫu is_sample=True.")
    parser.add_argument(
        "--dry-run", action="store_true", help="Chỉ kiểm tra số lượng, không thực thi xóa."
    )
    args = parser.parse_args()
    asyncio.run(delete_sample_data(dry_run=args.dry_run))


if __name__ == "__main__":
    main()
