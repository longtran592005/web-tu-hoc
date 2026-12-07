"""Script verify_youtube_units (CUR-7 Phase A2).
Verifies YouTube video units using YouTube Data API v3 (videos.list):
- Batches of up to 50 video IDs to optimize API quota.
- Extracts exact title, channelId, channelTitle, duration_seconds, embeddable, privacyStatus.
- Rejects non-embeddable, private/unlisted, or deleted videos.
- Saves verified metadata into youtube_videos_verified table.
"""

from __future__ import annotations

import asyncio
import os
import re
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import httpx
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumResourceSet,
    CurriculumResourceUnit,
    VerifiedYouTubeVideo,
)

from dotenv import load_dotenv
load_dotenv()
load_dotenv(ROOT / ".env")

YOUTUBE_API_URL = "https://www.googleapis.com/youtube/v3/videos"


def parse_iso8601_duration(duration_str: str) -> int:
    """Parses ISO 8601 duration e.g. PT1H2M10S -> total seconds."""
    if not duration_str:
        return 0
    pattern = re.compile(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?")
    match = pattern.match(duration_str)
    if not match:
        return 0
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return hours * 3600 + minutes * 60 + seconds


def extract_video_id(url_or_locator: str) -> str | None:
    """Extracts 11-char YouTube video ID from various URL formats or locators."""
    if not url_or_locator:
        return None
    url_or_locator = str(url_or_locator).strip()
    if len(url_or_locator) == 11 and re.match(r"^[A-Za-z0-9_-]{11}$", url_or_locator):
        return url_or_locator
    match = re.search(r"(?:v=|\/embed\/|\/watch\?v=|youtu\.be\/|\/v\/)([A-Za-z0-9_-]{11})", url_or_locator)
    if match:
        return match.group(1)
    return None


async def fetch_youtube_videos_batch(video_ids: list[str], api_key: str) -> list[dict[str, Any]]:
    """Calls YouTube videos.list for up to 50 video IDs."""
    if not video_ids or not api_key:
        return []
    params = {
        "part": "snippet,contentDetails,status",
        "id": ",".join(video_ids),
        "key": api_key,
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(YOUTUBE_API_URL, params=params)
        if resp.status_code != 200:
            print(f"[ERROR] YouTube API call failed: {resp.status_code} {resp.text}")
            return []
        data = resp.json()
        return data.get("items", [])


async def verify_and_sync_youtube_videos(batch_size: int = 50) -> dict[str, int]:
    """Scans all YouTube units in database, verifies via YouTube Data API, and upserts into DB."""
    api_key = os.environ.get("YOUTUBE_API_KEY") or getattr(settings, "youtube_api_key", "")
    if not api_key:
        print("[WARNING] YOUTUBE_API_KEY not found in settings or environment. Verification aborted.")
        return {"total": 0, "verified": 0, "rejected": 0}

    print("=== BẮT ĐẦU XÁC MINH YOUTUBE DATA API (CUR-7 A2) ===")

    async with SessionLocal() as db:
        # 1. Thu thập tất cả video_ids từ resource_units và resource_sets
        video_units = (await db.scalars(
            select(CurriculumResourceUnit).join(
                CurriculumResourceSet, CurriculumResourceUnit.set_id == CurriculumResourceSet.id
            ).where(CurriculumResourceSet.kind == "video_series")
        )).all()

        id_map: dict[str, list[CurriculumResourceUnit]] = {}
        for u in video_units:
            vid = extract_video_id(u.locator)
            if vid:
                id_map.setdefault(vid, []).append(u)

        distinct_ids = list(id_map.keys())
        print(f"Tổng số video ID duy nhất cần xác minh: {len(distinct_ids)}")

        # 2. Kiểm tra xem video nào đã có trong youtube_videos_verified
        existing_records = (await db.scalars(
            select(VerifiedYouTubeVideo).where(VerifiedYouTubeVideo.id.in_(distinct_ids))
        )).all()
        already_verified = {r.id: r for r in existing_records}

        to_fetch = [vid for vid in distinct_ids if vid not in already_verified]
        print(f"Đã có trong cache verified: {len(already_verified)}. Cần gọi API mới: {len(to_fetch)}")

        verified_count = len([r for r in existing_records if r.status == "verified"])
        rejected_count = len([r for r in existing_records if r.status == "rejected"])

        # 3. Gọi theo batch 50
        for i in range(0, len(to_fetch), batch_size):
            chunk = to_fetch[i : i + batch_size]
            items = await fetch_youtube_videos_batch(chunk, api_key)
            found_ids = set()

            for item in items:
                vid = item["id"]
                found_ids.add(vid)
                snippet = item.get("snippet", {})
                content_details = item.get("contentDetails", {})
                status_info = item.get("status", {})

                title = snippet.get("title", "")
                channel_id = snippet.get("channelId", "")
                channel_title = snippet.get("channelTitle", "")
                duration_sec = parse_iso8601_duration(content_details.get("duration", ""))
                embeddable = status_info.get("embeddable", False)
                privacy_status = status_info.get("privacyStatus", "")

                # Kiểm tra hợp lệ
                is_valid = embeddable and (privacy_status == "public")
                status = "verified" if is_valid else "rejected"
                rejection = None
                if not embeddable:
                    rejection = "Not embeddable"
                elif privacy_status != "public":
                    rejection = f"Privacy status is {privacy_status}"

                stmt = pg_insert(VerifiedYouTubeVideo).values(
                    id=vid,
                    title=title,
                    channel_id=channel_id,
                    channel_title=channel_title,
                    duration_seconds=duration_sec,
                    embeddable=embeddable,
                    privacy_status=privacy_status,
                    status=status,
                    rejection_reason=rejection,
                    fetched_at=datetime.now(UTC),
                ).on_conflict_do_update(
                    index_elements=[VerifiedYouTubeVideo.id],
                    set_={
                        "title": title,
                        "channel_id": channel_id,
                        "channel_title": channel_title,
                        "duration_seconds": duration_sec,
                        "embeddable": embeddable,
                        "privacy_status": privacy_status,
                        "status": status,
                        "rejection_reason": rejection,
                        "fetched_at": datetime.now(UTC),
                    }
                )
                await db.execute(stmt)

                if is_valid:
                    verified_count += 1
                    # Cập nhật luôn title và duration chuẩn xác từ API vào resource_units
                    for unit in id_map.get(vid, []):
                        unit.title = title
                        unit.duration_seconds = duration_sec
                else:
                    rejected_count += 1

            # Các ID không được trả về từ API -> video bị xóa / không tồn tại
            missing_ids = set(chunk) - found_ids
            for mid in missing_ids:
                stmt = pg_insert(VerifiedYouTubeVideo).values(
                    id=mid,
                    title="[DELETED OR NOT FOUND]",
                    channel_id="",
                    channel_title="",
                    duration_seconds=0,
                    embeddable=False,
                    privacy_status="deleted",
                    status="rejected",
                    rejection_reason="Video not found or deleted on YouTube",
                    fetched_at=datetime.now(UTC),
                ).on_conflict_do_update(
                    index_elements=[VerifiedYouTubeVideo.id],
                    set_={
                        "status": "rejected",
                        "rejection_reason": "Video not found or deleted on YouTube",
                        "fetched_at": datetime.now(UTC),
                    }
                )
                await db.execute(stmt)
                rejected_count += 1

            await db.commit()
            print(f"Đã xử lý {min(i + batch_size, len(to_fetch))} / {len(to_fetch)} video...")

        print(f"=== KẾT QUẢ XÁC MINH YOUTUBE: {verified_count} verified, {rejected_count} rejected ===")
        return {"total": len(distinct_ids), "verified": verified_count, "rejected": rejected_count}


if __name__ == "__main__":
    asyncio.run(verify_and_sync_youtube_videos())
