"""Báo cáo đối chiếu hợp đồng §0 ↔ OpenAPI: số endpoint THẬT vs STUB 501 theo module.

Đếm theo tag thật trong OpenAPI (router thật không gắn tag "stub"; 4 stub B4 trong
admin gắn tag "stub"). Chạy: python scripts/contract_report.py
"""

from __future__ import annotations

import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app
from tests.contract_parser import parse_section_0_endpoints, parse_section_0_full

sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]

B1_MODULES = ("auth", "users", "courses", "notifications", "admin")


def collect_openapi_ops() -> tuple[dict[tuple[str, str], bool], int]:
    """(method, path-chuẩn-hóa) → tag "stub"? kèm tổng số operation OpenAPI."""
    schema: dict[str, Any] = app.openapi()
    flags: dict[tuple[str, str], bool] = {}
    total = 0
    for path, path_item in schema.get("paths", {}).items():
        for method, op in (path_item or {}).items():
            if method.upper() not in ("GET", "POST", "PUT", "PATCH", "DELETE"):
                continue
            total += 1
            norm = re.sub(r"\{[^}]+\}", "{}", path).rstrip("/")
            flags[(method.upper(), norm)] = "stub" in ((op.get("tags") or []) if op else [])
    return flags, total


def main() -> None:
    endpoints = parse_section_0_endpoints()
    flags, total_openapi = collect_openapi_ops()

    # DATA-1 0.3: số liệu theo 3 nhãn Trạng thái trong cột 6 của §0
    full_rows = parse_section_0_full()
    label_counts = Counter(r[5] for r in full_rows)

    rows: dict[str, dict[str, int]] = {}
    for service, method, path, _perm in endpoints:
        norm = re.sub(r":[A-Za-z0-9_]+", "{}", path)
        if not norm.startswith("/api/v1"):
            norm = f"/api/v1{norm}"
        norm = norm.rstrip("/")
        row = rows.setdefault(service, {"contract": 0, "real": 0, "stub": 0, "missing": 0})
        row["contract"] += 1
        present = (method.upper(), norm) in flags
        if not present:
            row["missing"] += 1
        elif flags[(method.upper(), norm)]:
            row["stub"] += 1
        else:
            row["real"] += 1

    print("=" * 100)
    print("BÁO CÁO HỢP ĐỒNG §0 ↔ OPENAPI — SỐ ENDPOINT THẬT vs STUB 501 THEO MODULE")
    print("=" * 100)
    print(
        f"Hợp đồng §0: {len(endpoints)} dòng | endpoints OpenAPI: {total_openapi} "
        f"(319 hợp đồng + extra hệ thống/UI)"
    )
    print("-" * 100)
    print(
        "Nhãn Trạng thái §0: "
        f"THẬT={label_counts.get('THẬT', 0)} | "
        f"THẬT-TỐI-THIỂU={label_counts.get('THẬT-TỐI-THIỂU', 0)} | "
        f"STUB 501={label_counts.get('STUB 501', 0)}"
    )
    print("-" * 100)
    print(
        f"{'Module':<18} | {'Hợp đồng':>8} | {'THẬT':>5} | {'STUB 501':>8} | {'Thiếu':>5} | Ghi chú"
    )
    total_real = total_stub = total_missing = 0
    for svc in sorted(rows):
        row = rows[svc]
        total_real += row["real"]
        total_stub += row["stub"]
        total_missing += row["missing"]
        if svc in B1_MODULES:
            note = "thật — logic nghiệp vụ + test qua DB (B1)"
        elif svc == "study":
            note = "thật — tracking giờ học (B2b)"
        elif svc == "documents":
            note = "thật — học liệu & bài giảng (B2a+B-FAST)"
        else:
            note = "stub 501 (B2+)"
        line = (
            f"{svc:<18} | {row['contract']:>8} | {row['real']:>5} | {row['stub']:>8} | "
            f"{row['missing']:>5} | {note}"
        )
        print(line)

    print("-" * 100)
    print(
        f"{'TỔNG':<18} | {len(endpoints):>8} | {total_real:>5} | {total_stub:>8} | "
        f"{total_missing:>5} |"
    )
    print("=" * 100)
    print(
        '4 stub B4 trong admin (ai/config/impact + evaluation) gắn tag "stub" — tính là STUB 501.'
    )


if __name__ == "__main__":
    main()
