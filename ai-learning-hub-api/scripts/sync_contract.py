#!/usr/bin/env python3
"""DATA-1 mục 0.3: đồng bộ docs/API_CONTRACT.md §0 với OpenAPI thật.

Backend là gốc: mọi endpoint OpenAPI phải có mặt ở §0 (thêm cái thiếu),
mỗi dòng gắn nhãn Trạng thái: THẬT / THẬT-TỐI-THIỂU (trả 200 rỗng/gõ cứng) / STUB 501.

Chạy: python scripts/sync_contract.py
(ghi đè docs/API_CONTRACT.md — sau đó chép sang kho frontend và chạy
scripts/check_contract_parity.py để xác nhận SHA-256 khớp.)
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app
from tests.contract_parser import parse_section_0_full

sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]

CONTRACT_PATH = Path(__file__).resolve().parents[1] / "docs" / "API_CONTRACT.md"
AUDIT_JSON = Path(__file__).resolve().parents[1] / "docs" / "audit" / "backend_endpoints_audit.json"

# Endpoint THẬT nhưng trả 200 rỗng/gõ cứng (audit AUDIT-1)
HARDCODED = {
    "/api/v1/knowledge-graph/gaps",
    "/api/v1/ai/cache",
    "/api/v1/ai/forum-threads",
}


def norm(p: str) -> str:
    n = re.sub(r"\{[^}]+\}", "{}", p)
    n = re.sub(r":[A-Za-z0-9_]+", "{}", n)
    if not n.startswith("/api/v1"):
        n = f"/api/v1{n}"
    return n.rstrip("/")


def main() -> None:
    content = CONTRACT_PATH.read_text(encoding="utf-8")
    existing = parse_section_0_full()
    have = {(m, norm(p)) for _, m, p, _, _, _ in existing}

    schema = app.openapi()
    ops: dict[tuple[str, str], dict] = {}
    system_paths = {"/", "/health", "/ready"}
    for path, path_item in schema.get("paths", {}).items():
        if path in system_paths:
            continue  # endpoint hệ thống (health/ready/root) không nằm trong §0
        for method, op in (path_item or {}).items():
            if method.upper() not in ("GET", "POST", "PUT", "PATCH", "DELETE"):
                continue
            ops[(method.upper(), norm(path))] = op

    # Trạng thái từ audit JSON (gọi thật) nếu có
    audit_status: dict[tuple[str, str], str] = {}
    if AUDIT_JSON.exists():
        with AUDIT_JSON.open(encoding="utf-8") as f:
            for ep in json.load(f)["endpoints"]:
                audit_status[(ep["method"], ep["norm_path"])] = ep["status"]

    def status_for(_method: str, norm_path: str, tags: list[str]) -> str:
        if "stub" in tags:
            return "STUB 501"
        if norm_path in HARDCODED:
            return "THẬT-TỐI-THIỂU"
        return "THẬT"

    def perm_for(path: str) -> str:
        if "/admin" in path:
            return "Admin"
        if "/teacher" in path or "/analytics" in path:
            return "Teacher/Admin"
        if path.startswith("/auth") or path in ("/school",):
            return "Public"
        return "Student"

    rows = existing[:]
    added = 0
    for (method, norm_path), op in sorted(ops.items()):
        if (method, norm_path) in have:
            continue
        tags = op.get("tags") or []
        service = next((t for t in tags if t != "stub"), tags[0] if tags else "misc")
        path_raw = next(
            (p for p in schema.get("paths", {}) if (method, norm(p)) == (method, norm_path)),
            norm_path.replace("{}", ":id"),
        )
        # Chuẩn hóa theo phong cách §0: không tiền tố /api/v1, param dạng :id
        path_raw = re.sub(r"\{([a-zA-Z0-9_]+)\}", r":\1", path_raw)
        if path_raw.startswith("/api/v1"):
            path_raw = path_raw[len("/api/v1") :]
        ai_cost = "⚡" if service == "ai" else "—"
        st = status_for(method, norm_path, tags)
        rows.append((service, method, path_raw, perm_for(path_raw), ai_cost, st))
        added += 1

    # Gắn lại trạng thái cho toàn bộ dòng (kể cả dòng cũ chưa có cột Trạng thái)
    final_rows = []
    seen: set[tuple[str, str]] = set()
    for service, method, path, perm, ai_cost, _old in rows:
        norm_path = norm(path)
        key = (method, norm_path)
        if key in seen:
            continue
        seen.add(key)
        tags = ops.get(key, {}).get("tags", []) if key in ops else []
        st = status_for(method, norm_path, tags)
        final_rows.append((service, method, path, perm, ai_cost, st))

    # Sắp xếp lại theo service + path cho dễ tra cứu
    final_rows.sort(key=lambda r: (r[0], r[2], r[1]))

    counts = {"THẬT": 0, "THẬT-TỐI-THIỂU": 0, "STUB 501": 0}
    for r in final_rows:
        counts[r[5]] = counts.get(r[5], 0) + 1

    lines = [
        "## 0. Bảng endpoint tổng hợp",
        "",
        f"Đồng bộ với OpenAPI thật ({len(final_rows)} endpoint — sinh bởi "
        f"`scripts/sync_contract.py`; backend là gốc).",
        "",
        "| Service | Method | Path | Quyền | Tốn lượt AI | Trạng thái |",
        "|---|---|---|---|---|---|",
    ]
    for service, method, path, perm, ai_cost, st in final_rows:
        lines.append(f"| `{service}` | `{method}` | `{path}` | {perm} | {ai_cost} | {st} |")
    lines.append("")
    lines.append("---")
    new_section = "\n".join(lines) + "\n"

    pattern = re.compile(r"## 0\. Bảng endpoint tổng hợp\n.*?\n---\n", re.DOTALL)
    if not pattern.search(content):
        raise SystemExit("Không tìm thấy §0 trong hợp đồng để thay thế")
    new_content = pattern.sub(lambda _: new_section, content, count=1)
    CONTRACT_PATH.write_text(new_content, encoding="utf-8", newline="\n")

    print(f"Đã đồng bộ §0: {len(final_rows)} endpoint (thêm {added} dòng mới từ OpenAPI)")
    print(
        f"THẬT: {counts['THẬT']} | THẬT-TỐI-THIỂU: {counts['THẬT-TỐI-THIỂU']} | STUB 501: {counts['STUB 501']}"
    )


if __name__ == "__main__":
    main()
