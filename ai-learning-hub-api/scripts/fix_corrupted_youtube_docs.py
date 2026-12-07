"""Script rà soát và sửa dữ liệu tài liệu YouTube bị lỗi trong CSDL."""

import asyncio
import logging
import sys
from pathlib import Path
from sqlalchemy import text
from app.core.db import SessionLocal
from app.services.youtube import get_verified_youtube_duration, fetch_youtube_oembed

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


async def main() -> None:
    print("=== BẮT ĐẦU RÀ SOÁT VÀ SỬA DỮ LIỆU YOUTUBE TRONG DB ===")

    async with SessionLocal() as session:
        # 1. Đếm bản ghi giả
        res = await session.execute(
            text(
                "SELECT id, title, youtube_id FROM documents "
                "WHERE title LIKE '%Danh sách phát YouTube%' "
                "   OR title LIKE '%YouTube Creator%'"
            )
        )
        fake_docs = res.fetchall()
        fake_count_before = len(fake_docs)
        print(f"Số bản ghi có tiêu đề giả bịa: {fake_count_before}")
        for fd in fake_docs:
            print(f"  - Xóa tài liệu giả: ID={fd[0]}, Title='{fd[1]}'")
            await session.execute(text("DELETE FROM documents WHERE id = :id"), {"id": fd[0]})

        # 2. Rà soát mọi tài liệu YouTube còn lại
        res2 = await session.execute(
            text(
                "SELECT id, title, duration_seconds, youtube_id, external_url FROM documents "
                "WHERE youtube_id IS NOT NULL OR resource_type = 'video' "
                "   OR external_url LIKE '%youtube.com%' OR external_url LIKE '%youtu.be%'"
            )
        )
        yt_docs = res2.fetchall()
        total_yt_before = len(yt_docs)
        print(f"\nTổng số tài liệu YouTube cần kiểm tra thời lượng: {total_yt_before}")

        fixed_duration_count = 0
        unverified_count = 0

        for doc in yt_docs:
            doc_id, title, dur, yid, url = doc[0], doc[1], doc[2], doc[3], doc[4]
            if not yid and url:
                from app.services.youtube import extract_youtube_id
                yid = extract_youtube_id(url)
                if yid:
                    await session.execute(
                        text("UPDATE documents SET youtube_id = :yid WHERE id = :id"),
                        {"yid": yid, "id": doc_id},
                    )

            if yid:
                real_dur = get_verified_youtube_duration(yid)
                if real_dur and real_dur != dur:
                    print(f"  - Cập nhật thời lượng ID={doc_id} ('{title}'): {dur}s -> {real_dur}s")
                    await session.execute(
                        text("UPDATE documents SET duration_seconds = :dur WHERE id = :id"),
                        {"dur": real_dur, "id": doc_id},
                    )
                    fixed_duration_count += 1
                elif not real_dur and (dur is None or dur <= 0):
                    unverified_count += 1

        await session.commit()

        # 3. Đếm lại sau khi sửa
        res_after = await session.execute(
            text(
                "SELECT count(*) FROM documents "
                "WHERE title LIKE '%Danh sách phát YouTube%' "
                "   OR title LIKE '%YouTube Creator%'"
            )
        )
        fake_count_after = res_after.scalar()

        print(f"\n=== KẾT QUẢ SỬA DỮ LIỆU ===")
        print(f"- Số bản ghi giả trước: {fake_count_before} | sau: {fake_count_after}")
        print(f"- Số bản ghi cập nhật thời lượng chuẩn: {fixed_duration_count}")
        print(f"- Số bản ghi chưa xác minh: {unverified_count}")

        # Ghi bằng chứng
        evidence_file = Path("docs/evidence/yt3_db_repair.txt")
        evidence_file.parent.mkdir(parents=True, exist_ok=True)
        evidence_content = (
            f"KẾT QUẢ SỬA DỮ LIỆU YOUTUBE TRONG DATABASE\n"
            f"Thời gian: 2026-11-26\n"
            f"- Số bản ghi giả mạo bị xóa: {fake_count_before}\n"
            f"- Số bản ghi còn lại sau khi xóa: {fake_count_after}\n"
            f"- Số tài liệu video cập nhật thời lượng thật: {fixed_duration_count}\n"
            f"- Số tài liệu chưa xác minh: {unverified_count}\n"
        )
        evidence_file.write_text(evidence_content, encoding="utf-8")
        print("Đã ghi bằng chứng vào docs/evidence/yt3_db_repair.txt")


if __name__ == "__main__":
    asyncio.run(main())
