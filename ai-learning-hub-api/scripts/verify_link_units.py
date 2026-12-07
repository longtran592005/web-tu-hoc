"""Script verify_link_units (CUR-7 Phase A3).
Verifies external textbook and documentation links:
- Checks HTTP 200 status.
- Extracts real page <title> and main headings (TOC).
- Computes SHA256 hash of content.
- Saves verified metadata into link_units_verified table.
"""

from __future__ import annotations

import asyncio
import hashlib
import re
import sys
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import html
import httpx
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumResourceSet,
    CurriculumResourceUnit,
    VerifiedLinkUnit,
)


def extract_page_metadata(html_text: str) -> tuple[str, list[dict[str, str]], str]:
    """Extracts <title>, headings for TOC, and SHA256 hash from HTML without bs4."""
    content_hash = hashlib.sha256(html_text.encode("utf-8", errors="ignore")).hexdigest()
    
    # Title extraction
    title_match = re.search(r"<title[^>]*>(.*?)</title>", html_text, re.IGNORECASE | re.DOTALL)
    title = html.unescape(title_match.group(1)).strip() if title_match else ""
    title = re.sub(r"\s+", " ", title)

    # Headings extraction
    headings = []
    heading_matches = re.findall(r"<(h[1-3])(?:\s+id=[\"']([^\"']*)[\"'])?[^>]*>(.*?)</\1>", html_text, re.IGNORECASE | re.DOTALL)
    for tag, hid, htext in heading_matches[:30]:
        clean_text = re.sub(r"<[^>]+>", "", htext)
        clean_text = html.unescape(clean_text).strip()
        clean_text = re.sub(r"\s+", " ", clean_text)
        if clean_text:
            headings.append({"tag": tag.lower(), "text": clean_text, "id": hid or ""})

    return title, headings, content_hash


async def verify_link(client: httpx.AsyncClient, url: str) -> dict[str, Any]:
    """Performs HTTP GET to verify URL, extract title, and TOC."""
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
    try:
        resp = await client.get(url, headers=headers, follow_redirects=True, timeout=15.0)
        status_code = resp.status_code
        if status_code == 200:
            title, toc, chash = extract_page_metadata(resp.text)
            return {
                "url": str(resp.url),
                "http_status": 200,
                "title": title or url,
                "content_hash": chash,
                "toc": toc,
                "error": None,
            }
        else:
            return {
                "url": url,
                "http_status": status_code,
                "title": "",
                "content_hash": "",
                "toc": [],
                "error": f"HTTP {status_code}",
            }
    except Exception as e:
        return {
            "url": url,
            "http_status": 0,
            "title": "",
            "content_hash": "",
            "toc": [],
            "error": str(e),
        }


async def verify_and_sync_link_units(concurrency: int = 5) -> dict[str, int]:
    """Verifies all external link and textbook units in DB and saves to link_units_verified."""
    print("=== BẮT ĐẦU XÁC MINH LINK / TEXTBOOK UNITS (CUR-7 A3) ===")
    async with SessionLocal() as db:
        # 1. Tìm tất cả units có locator là URL http(s) và set không phải video_series
        link_units = (await db.scalars(
            select(CurriculumResourceUnit).join(
                CurriculumResourceSet, CurriculumResourceUnit.set_id == CurriculumResourceSet.id
            ).where(CurriculumResourceSet.kind.in_(["textbook", "docs", "system_textbook"]))
        )).all()

        urls: dict[str, list[CurriculumResourceUnit]] = {}
        for u in link_units:
            loc = (u.locator or "").strip()
            if loc.startswith("http://") or loc.startswith("https://"):
                urls.setdefault(loc, []).append(u)

        print(f"Tổng số URL tài liệu duy nhất cần xác minh: {len(urls)}")

        # 2. Check existing in link_units_verified
        existing = (await db.scalars(
            select(VerifiedLinkUnit).where(VerifiedLinkUnit.url.in_(list(urls.keys())))
        )).all()
        already_verified = {r.url: r for r in existing if r.http_status == 200}
        to_fetch = [u for u in urls.keys() if u not in already_verified]
        print(f"Đã có xác minh hợp lệ: {len(already_verified)}. Cần kiểm tra: {len(to_fetch)}")

        verified_count = len(already_verified)
        failed_count = 0

        semaphore = asyncio.Semaphore(concurrency)

        async def worker(url: str, client: httpx.AsyncClient):
            nonlocal verified_count, failed_count
            async with semaphore:
                res = await verify_link(client, url)
                async with SessionLocal() as inner_db:
                    stmt = pg_insert(VerifiedLinkUnit).values(
                        id=uuid.uuid4(),
                        url=url,
                        http_status=res["http_status"],
                        title=res["title"],
                        content_hash=res["content_hash"],
                        toc_json=res["toc"],
                        verified_at=datetime.now(UTC),
                    ).on_conflict_do_update(
                        index_elements=[VerifiedLinkUnit.url],
                        set_={
                            "http_status": res["http_status"],
                            "title": res["title"],
                            "content_hash": res["content_hash"],
                            "toc_json": res["toc"],
                            "verified_at": datetime.now(UTC),
                        }
                    )
                    await inner_db.execute(stmt)
                    await inner_db.commit()

                if res["http_status"] == 200:
                    verified_count += 1
                else:
                    failed_count += 1

        async with httpx.AsyncClient() as client:
            tasks = [worker(url, client) for url in to_fetch]
            if tasks:
                await asyncio.gather(*tasks)

        print(f"=== KẾT QUẢ XÁC MINH LINK: {verified_count} hợp lệ (HTTP 200), {failed_count} thất bại ===")
        return {"total": len(urls), "verified": verified_count, "failed": failed_count}


if __name__ == "__main__":
    asyncio.run(verify_and_sync_link_units())
