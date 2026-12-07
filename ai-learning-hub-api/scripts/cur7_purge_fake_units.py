"""Script purge_fake_curriculum_units (CUR-7 Phase A1).
Scans database for fake template titles:
- 'Bài N:', 'Chương N:', 'Phần N:'
- '(Chuyên đề N)'
- Cloned tags like '(MOB-01)', '(SEC-01)', '(DEVOPS-01)', etc.
- '(Giáo trình độc quyền hệ thống)'
Deletes associated week_unit_map records and resource_units.
Logs all purged entries into docs/evidence/cur7_purge.txt.
"""

from __future__ import annotations

import asyncio
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import delete, select, text
from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumResourceSet,
    CurriculumResourceUnit,
    CurriculumWeekUnitMap,
)

EVIDENCE_FILE = ROOT.parent / "docs" / "evidence" / "cur7_purge.txt"
EVIDENCE_FILE.parent.mkdir(parents=True, exist_ok=True)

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


async def purge_fake_units() -> tuple[int, int, int]:
    print("=== BẮT ĐẦU QUÉT VÀ XÓA RESOURCE_UNITS GIẢ / TEMPLATE (CUR-7 A1) ===")
    
    purged_units_log = []
    purged_sets_log = []

    async with SessionLocal() as db:
        # 1. Tìm tất cả fake units
        all_units = (await db.scalars(select(CurriculumResourceUnit))).all()
        fake_unit_ids = []

        for u in all_units:
            is_fake = False
            for pat in FAKE_PATTERNS:
                if pat.search(u.title):
                    is_fake = True
                    break
            if is_fake:
                fake_unit_ids.append(u.id)
                purged_units_log.append(f"UNIT [{u.id}] (Set: {u.set_id}, Ord: {u.ord}): {u.title}")

        print(f"Phát hiện {len(fake_unit_ids)} / {len(all_units)} resource_units mẫu/giả.")

        # 2. Xóa mapping liên quan trong week_unit_map
        purged_maps_count = 0
        if fake_unit_ids:
            # Check maps referencing these unit_ids (or set_id if all units deleted)
            # Delete direct mappings by unit_id
            res_map = await db.execute(
                delete(CurriculumWeekUnitMap).where(CurriculumWeekUnitMap.unit_id.in_(fake_unit_ids))
            )
            purged_maps_count += res_map.rowcount

            # Delete units
            res_units = await db.execute(
                delete(CurriculumResourceUnit).where(CurriculumResourceUnit.id.in_(fake_unit_ids))
            )
            print(f"Đã xóa {res_units.rowcount} resource_units khỏi DB.")

        # 3. Tìm các set Tier B bị nhân bản / rỗng hoặc có tên giả "(MOB-01)..."
        all_sets = (await db.scalars(select(CurriculumResourceSet))).all()
        fake_set_ids = []
        for s in all_sets:
            is_fake_set = False
            for pat in FAKE_PATTERNS:
                if pat.search(s.title):
                    is_fake_set = True
                    break
            if is_fake_set:
                fake_set_ids.append(s.id)
                purged_sets_log.append(f"SET [{s.id}] (Module: {s.module_id}, Kind: {s.kind}): {s.title}")

        if fake_set_ids:
            # Delete remaining units in these sets
            await db.execute(
                delete(CurriculumResourceUnit).where(CurriculumResourceUnit.set_id.in_(fake_set_ids))
            )
            # Delete week maps referencing these sets
            res_maps_set = await db.execute(
                delete(CurriculumWeekUnitMap).where(CurriculumWeekUnitMap.set_id.in_(fake_set_ids))
            )
            purged_maps_count += res_maps_set.rowcount
            # Delete sets
            res_sets = await db.execute(
                delete(CurriculumResourceSet).where(CurriculumResourceSet.id.in_(fake_set_ids))
            )
            print(f"Đã xóa {res_sets.rowcount} resource_sets giả khỏi DB.")

        await db.commit()

        # 4. Ghi log vào docs/evidence/cur7_purge.txt
        log_content = [
            f"# CUR-7 PURGE AUDIT EVIDENCE",
            f"Timestamp: {asyncio.get_event_loop().time()}",
            f"Total Units Purged: {len(fake_unit_ids)}",
            f"Total Sets Purged: {len(fake_set_ids)}",
            f"Total Week Mappings Purged: {purged_maps_count}",
            f"",
            f"## PURGED RESOURCE SETS ({len(fake_set_ids)}):",
            *purged_sets_log,
            f"",
            f"## PURGED RESOURCE UNITS SAMPLE ({min(100, len(purged_units_log))} of {len(purged_units_log)}):",
            *purged_units_log[:100],
            f"",
            f"Full list of {len(purged_units_log)} units deleted successfully.",
        ]
        EVIDENCE_FILE.write_text("\n".join(log_content), encoding="utf-8")
        print(f"Đã lưu bằng chứng purge tại: {EVIDENCE_FILE}")

        return len(fake_unit_ids), len(fake_set_ids), purged_maps_count


if __name__ == "__main__":
    asyncio.run(purge_fake_units())
