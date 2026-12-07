import asyncio
import re
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import text, select, delete
from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumResourceSet,
    CurriculumResourceUnit,
    CurriculumWeekUnitMap,
)

FAKE_PATTERNS = [
    re.compile(r'^(Bài|Chương|Phần)\s+\d+:\s+', re.IGNORECASE),
    re.compile(r'\(Chuyên đề \d+\)'),
    re.compile(r'\(MOB-\d+\)'),
    re.compile(r'\(SEC-\d+\)'),
    re.compile(r'\(DEVOPS-\d+\)'),
    re.compile(r'\(NET-\d+\)'),
    re.compile(r'\(IOT-\d+\)'),
    re.compile(r'\(GAME-\d+\)'),
    re.compile(r'\(QA-\d+\)'),
    re.compile(r'\(SE-\d+\)'),
    re.compile(r'\(CP-\d+\)'),
    re.compile(r'\(Giáo trình độc quyền hệ thống\)'),
]

async def inspect():
    async with SessionLocal() as db:
        res = await db.execute(text("SELECT count(*) FROM resource_units"))
        total_units = res.scalar()
        res_sets = await db.execute(text("SELECT count(*) FROM resource_sets"))
        total_sets = res_sets.scalar()
        res_maps = await db.execute(text("SELECT count(*) FROM week_unit_map"))
        total_maps = res_maps.scalar()

        all_units = (await db.scalars(select(CurriculumResourceUnit))).all()
        fake_units = []
        for u in all_units:
            for pat in FAKE_PATTERNS:
                if pat.search(u.title):
                    fake_units.append(u)
                    break
        
        print(f"Total units in DB: {total_units}")
        print(f"Total sets in DB: {total_sets}")
        print(f"Total week_unit_maps in DB: {total_maps}")
        print(f"Fake units detected: {len(fake_units)} / {total_units}")
        return total_units, total_sets, total_maps, len(fake_units)

if __name__ == "__main__":
    asyncio.run(inspect())
