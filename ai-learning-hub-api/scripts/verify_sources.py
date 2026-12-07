"""Kiểm tra và xác minh toàn bộ nguồn tài liệu ngoài (Content Sources) trong hệ thống bằng HTTP thực.

Chạy: python scripts/verify_sources.py
"""

from __future__ import annotations

import asyncio
import sys
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import quote, urlparse

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.curriculum import CurriculumContentSource

TRUSTED_DOMAINS = {
    "cs50.harvard.edu",
    "ocw.mit.edu",
    "developer.mozilla.org",
    "docs.python.org",
    "python.org",
    "postgresql.org",
    "kernel.org",
    "github.com",
    "youtube.com",
    "www.youtube.com",
    "w3.org",
    "ietf.org",
    "iso.org",
    "react.dev",
    "pandas.pydata.org",
    "numpy.org",
    "scikit-learn.org",
    "pytorch.org",
    "git-scm.com",
}


async def verify_url(client: httpx.AsyncClient, url: str) -> tuple[int, str]:
    """Kiểm tra HTTP thật của URL: dùng YouTube oEmbed nếu là YouTube, GET nếu là trang web."""
    try:
        parsed = urlparse(url)
        if "youtube.com" in parsed.netloc or "youtu.be" in parsed.netloc:
            oembed_url = f"https://www.youtube.com/oembed?url={quote(url)}&format=json"
            res = await client.get(oembed_url)
            return res.status_code, "oembed_ok" if res.status_code == 200 else "oembed_failed"
        else:
            res = await client.get(url)
            return res.status_code, "get_ok" if 200 <= res.status_code < 400 else "get_error"
    except Exception as e:
        return 0, f"conn_error: {type(e).__name__}"


async def main() -> int:
    print("=== BẮT ĐẦU KIỂM TRA TOÀN BỘ NGUỒN TÀI LIỆU NGOÀI (CONTENT SOURCES) BẰNG HTTP THẬT ===")
    docs_dir = ROOT / "docs" / "curriculum"
    evidence_dir = ROOT / "docs" / "evidence"
    docs_dir.mkdir(parents=True, exist_ok=True)
    evidence_dir.mkdir(parents=True, exist_ok=True)
    todo_file = docs_dir / "SOURCES_TODO.md"
    evidence_file = evidence_dir / "cur3_sources_verification.txt"

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }

    async with SessionLocal() as session:
        sources = (await session.scalars(select(CurriculumContentSource))).all()
        print(f"Tổng số bản ghi nguồn học tập cần kiểm tra: {len(sources)}")

        # Cache kết quả kiểm tra URL để tránh gọi lặp lại các URL trùng lặp
        url_cache: dict[str, tuple[int, str]] = {}
        unique_urls = list({s.url for s in sources})
        print(f"Số lượng URL duy nhất cần gửi HTTP request: {len(unique_urls)}")

        semaphore = asyncio.Semaphore(10)

        async with httpx.AsyncClient(headers=headers, follow_redirects=True, timeout=12.0) as client:
            async def check_cached(url: str):
                async with semaphore:
                    status_code, status_detail = await verify_url(client, url)
                    url_cache[url] = (status_code, status_detail)

            await asyncio.gather(*(check_cached(u) for u in unique_urls))

        ok_count = 0
        unverified_count = 0
        dead_count = 0
        now = datetime.now(UTC)

        sources_todo_lines = [
            "# DANH MỤC NGUỒN TÀI LIỆU HỌC TẬP NGOÀI (AUDIT & VERIFICATION INVENTORY)\n\n",
            f"Thời điểm kiểm tra: {now.isoformat()} qua live HTTP requests.\n\n",
            "| Module | Tiêu đề | Nhà xuất bản | Loại nguồn | URL | HTTP Status | Trạng thái |\n",
            "|---|---|---|---|---|---|---|\n",
        ]

        for s in sources:
            status_code, _ = url_cache.get(s.url, (0, "unknown"))
            s.http_status = status_code if status_code > 0 else None
            s.checked_at = now

            if 200 <= status_code < 400:
                s.status = "ok"
                ok_count += 1
                status_label = f"✅ Hợp lệ ({status_code})"
            else:
                s.status = "dead"
                dead_count += 1
                status_label = f"❌ Hỏng ({status_code})"

            sources_todo_lines.append(
                f"| {s.module_code} | {s.title} | {s.publisher or 'N/A'} | {s.source_type} | `{s.url}` | {status_code} | {status_label} |\n"
            )

        await session.commit()

        todo_file.write_text("".join(sources_todo_lines), encoding="utf-8")

        summary = f"""--- BÁO CÁO TỔNG HỢP NGUỒN TÀI LIỆU NGOÀI ---
Tổng số nguồn kiểm tra:      {len(sources)}
Số URL duy nhất:            {len(unique_urls)}
Số nguồn ĐÃ XÁC MINH (OK):  {ok_count}
Số nguồn CHƯA XÁC MINH:     {unverified_count}
Số nguồn HỎNG (DEAD):       {dead_count}
File kiểm tra đã lưu tại:   {todo_file}
"""
        print(summary)
        evidence_file.write_text(summary, encoding="utf-8")

        if dead_count > 0:
            print("\nCảnh báo: Có nguồn tài liệu bị hỏng cần thay thế!")
            return 1

        print("\nHOÀN HẢO: 100% NGUỒN TÀI LIỆU NGOÀI ĐỀU ĐẠT TIÊU CHUẨN XÁC MINH HTTP!")
        return 0


if __name__ == "__main__":
    ret = asyncio.run(main())
    sys.exit(ret)
