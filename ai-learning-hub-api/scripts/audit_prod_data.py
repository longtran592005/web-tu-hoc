"""CUR-14 A1: Audit every PostgreSQL table in production/live DB against audit_expectations.yaml."""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal

EXPECTATIONS_PATH = ROOT / "scripts" / "audit_expectations.yaml"


async def collect_table_audit(db: AsyncSession) -> list[dict[str, Any]]:
    cfg = yaml.safe_load(EXPECTATIONS_PATH.read_text(encoding="utf-8"))
    expected_map: dict[str, dict[str, Any]] = cfg.get("tables", {})

    rows = (
        await db.execute(
            text("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename")
        )
    ).scalars().all()

    results: list[dict[str, Any]] = []
    for tbl in rows:
        cnt = int((await db.execute(text(f'SELECT COUNT(*) FROM "{tbl}"'))).scalar() or 0)
        meta = expected_map.get(tbl, {})
        category = meta.get("category", "CHƯA PHÂN LOẠI")
        min_rows = int(meta.get("min_rows", 0))
        group = meta.get("group", "-")
        if category in {"NỘI DUNG", "THAM CHIẾU"}:
            if cnt == 0 and min_rows > 0:
                status = "RỖNG"
            elif cnt < min_rows:
                status = f"THIẾU ({cnt}/{min_rows})"
            else:
                status = "ĐẠT"
        else:
            status = "OK"
        results.append(
            {
                "table": tbl,
                "rows": cnt,
                "category": category,
                "min_rows": min_rows,
                "group": group,
                "status": status,
            }
        )
    return results


def format_markdown(results: list[dict[str, Any]], title: str) -> str:
    content_bad = [r for r in results if r["category"] in {"NỘI DUNG", "THAM CHIẾU"} and r["status"] != "ĐẠT"]
    lines = [
        f"# {title}",
        "",
        f"- Tổng số bảng: **{len(results)}**",
        f"- Bảng `NỘI DUNG`/`THAM CHIẾU` rỗng hoặc dưới ngưỡng: **{len(content_bad)}**",
        "",
        "| Bảng | Số dòng | Phân loại | Ngưỡng tối thiểu | Trạng thái | Nhóm |",
        "|---|---:|---|---:|---|---|",
    ]
    for r in results:
        lines.append(
            f"| `{r['table']}` | {r['rows']} | {r['category']} | {r['min_rows']} | {r['status']} | {r['group']} |"
        )
    return "\n".join(lines) + "\n"


async def _main_async(out_path: Path | None, title: str) -> int:
    async with SessionLocal() as db:
        results = await collect_table_audit(db)
    md = format_markdown(results, title)
    print(md)
    if out_path is not None:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(md, encoding="utf-8")
        print(f"[audit_prod_data] Wrote {out_path}")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--title", default="CUR-14 A1: Kiểm toán dữ liệu Production")
    args = parser.parse_args()
    raise SystemExit(asyncio.run(_main_async(args.out, args.title)))


if __name__ == "__main__":
    main()
