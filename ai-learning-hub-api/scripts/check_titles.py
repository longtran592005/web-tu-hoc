"""CUR-15C C1: Verify all resource_unit & roadmap titles match verified sources (0 mismatches)."""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

from sqlalchemy import select

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumResourceUnit,
    CurriculumWeekItem,
    VerifiedLinkUnit,
    VerifiedYouTubeVideo,
)
from app.models.models import Document


async def check_titles() -> dict[str, int]:
    async with SessionLocal() as db:
        yt_map = {v.id: v.title for v in (await db.scalars(select(VerifiedYouTubeVideo))).all()}
        link_map = {lv.url: lv.title for lv in (await db.scalars(select(VerifiedLinkUnit))).all()}
        doc_map = {d.id: d.title for d in (await db.scalars(select(Document))).all()}
        week_titles = {w.title for w in (await db.scalars(select(CurriculumModuleWeek))).all()}

        yt_mismatch = 0
        link_mismatch = 0
        week_title_as_video = 0
        for ru in (await db.scalars(select(CurriculumResourceUnit))).all():
            if ru.locator in yt_map:
                if ru.title != yt_map[ru.locator]:
                    yt_mismatch += 1
                if ru.title in week_titles:
                    week_title_as_video += 1
            elif ru.locator in link_map and ru.title != link_map[ru.locator]:
                link_mismatch += 1

        doc_title_mismatch = 0
        for it in (await db.scalars(select(CurriculumWeekItem))).all():
            if it.ref_type == "document" and it.ref_id in doc_map and doc_map[it.ref_id] != it.title:
                doc_title_mismatch += 1

        return {
            "yt_mismatch": yt_mismatch,
            "link_mismatch": link_mismatch,
            "week_title_as_video": week_title_as_video,
            "doc_title_mismatch": doc_title_mismatch,
        }


def main() -> None:
    res = asyncio.run(check_titles())
    print("CHECK_TITLES:", res)
    if any(v > 0 for v in res.values()):
        sys.exit(1)


if __name__ == "__main__":
    main()
