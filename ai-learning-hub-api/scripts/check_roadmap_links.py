"""CUR-15C C2: Verify 100% of curriculum_week_items resolve to existing DB records."""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

from sqlalchemy import select

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal
from app.models.curriculum import CurriculumModule, CurriculumModuleWeek, CurriculumWeekItem
from app.models.models import CodeProblemRecord, Document, EssayAssignmentRecord, FlashcardDeck, QuizQuestion

REPORT_PATH = ROOT / "docs" / "evidence" / "cur15c_roadmap_links.md"


async def check_roadmap_links() -> dict[str, int]:
    async with SessionLocal() as db:
        doc_ids = set((await db.scalars(select(Document.id))).all())
        deck_ids = set((await db.scalars(select(FlashcardDeck.id))).all())
        quiz_ids = set((await db.scalars(select(QuizQuestion.quiz_id).distinct())).all())
        code_ids = set(str(x) for x in (await db.scalars(select(CodeProblemRecord.id))).all())
        code_slugs = set((await db.scalars(select(CodeProblemRecord.slug))).all())
        essay_ids = set(str(x) for x in (await db.scalars(select(EssayAssignmentRecord.id))).all())

        mods = {m.id: m.code for m in (await db.scalars(select(CurriculumModule))).all()}
        weeks = {w.id: mods.get(w.module_id, "MISC") for w in (await db.scalars(select(CurriculumModuleWeek))).all()}

        per_mod: dict[str, list[int]] = {}
        broken_details: list[str] = []
        total = 0
        ok_count = 0
        for it in (await db.scalars(select(CurriculumWeekItem))).all():
            total += 1
            mc = weeks.get(it.week_id, "MISC")
            per_mod.setdefault(mc, [0, 0])
            per_mod[mc][0] += 1
            rt, rid = it.ref_type, it.ref_id
            ok = True
            if rt == "document":
                ok = rid in doc_ids
            elif rt == "flashcard_deck":
                ok = rid in deck_ids
            elif rt == "quiz":
                ok = rid in quiz_ids
            elif rt in ("code_problem", "lab"):
                ok = (rid in code_ids) or (rid in code_slugs)
            elif rt == "essay":
                ok = rid in essay_ids
            if ok:
                ok_count += 1
                per_mod[mc][1] += 1
            else:
                broken_details.append(f"{mc} | {it.id} | {rt}:{rid}")

        lines = [
            "# CUR-15C: Báo cáo kiểm tra liên kết toàn bộ mục lộ trình",
            "",
            f"- Tổng số mục: **{total}** | Mở được: **{ok_count}** | Lỗi: **{total - ok_count}**",
            "",
            "| Học phần | Số mục | Mở được | Lỗi |",
            "|---|---:|---:|---:|",
        ]
        for mc in sorted(per_mod.keys()):
            t_m, ok_m = per_mod[mc]
            lines.append(f"| {mc} | {t_m} | {ok_m} | {t_m - ok_m} |")
        REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
        REPORT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return {"total": total, "ok": ok_count, "broken": total - ok_count}


def main() -> None:
    res = asyncio.run(check_roadmap_links())
    print("CHECK_ROADMAP_LINKS:", res)
    if res["broken"] > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
