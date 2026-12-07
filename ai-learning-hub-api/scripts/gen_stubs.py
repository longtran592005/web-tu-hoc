"""Sinh `app/api/v1/stubs_contract.py`: mount 501 cho endpoint chưa triển khai.

Nguồn thật: `docs/API_CONTRACT.md` (bản copy của frontend, Section 0).
Theo yêu cầu B1c.2:
- Các endpoint ngoài phạm vi B1 phải được MOUNT rõ ràng (để OpenAPI liệt kê
  đủ 319 endpoint của hợp đồng) và trả 501 — không dùng handler giả 200.
- Endpoint B1 thật (auth/users/courses/notifications/admin) KHÔNG được trùng.

Chạy lại sau mỗi lần đổi hợp đồng: python scripts/gen_stubs.py
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.api.v1 import (
    admin,
    ai,
    analytics,
    auth,
    career,
    courses,
    dashboard,
    documents,
    flashcards,
    forum,
    gamification,
    knowledge_graph,
    learning_events,
    notifications,
    placement,
    quiz,
    roadmap,
    study,
    surveys,
    users,
)

CONTRACT = ROOT / "docs" / "API_CONTRACT.md"
OUT = ROOT / "app" / "api" / "v1" / "stubs_contract.py"

ROUTE_RE = re.compile(r"\| `([a-z-]+)` \| `(GET|POST|PUT|PATCH|DELETE)` \| `([^`]+)` \|")


def normalize_path(raw: str) -> str:
    """`/documents/:id/study` -> `/documents/{id}/study` (bỏ đi đuôi /.)."""
    path = raw.strip().rstrip("/")
    counts: dict[str, int] = {}

    def _sub(match: re.Match[str]) -> str:
        name = match.group(1)
        counts[name] = counts.get(name, 0) + 1
        return "{%s}" % (name if counts[name] == 1 else f"{name}_{counts[name]}")

    path = re.sub(r":([a-zA-Z0-9_]+)", _sub, path)
    if not path.startswith("/"):
        path = f"/{path}"
    return path


def get_existing_routes() -> set[tuple[str, str]]:
    """Tập (METHOD, normalized_path) đã được hiện thực ở app/api/v1/*.py."""
    existing: set[tuple[str, str]] = set()
    for mod in (
        auth,
        users,
        courses,
        notifications,
        admin,
        documents,
        study,
        flashcards,
        quiz,
        dashboard,
        ai,
        forum,
        gamification,
        knowledge_graph,
        placement,
        roadmap,
        career,
        learning_events,
        analytics,
        surveys,
    ):
        for route in mod.router.routes:
            for m in route.methods:
                if m.upper() in ("GET", "POST", "PUT", "PATCH", "DELETE"):
                    path_norm = re.sub(r"\{[a-zA-Z0-9_]+\}", "{}", route.path.rstrip("/"))
                    existing.add((m.upper(), path_norm))
    return existing


def param_names(path: str) -> list[str]:
    return re.findall(r"\{([a-zA-Z0-9_]+)\}", path)


def slug(service: str, method: str, path: str) -> str:
    """Tên hàm stub ổn định: service + method + path (không ký tự lạ)."""
    fragment = re.sub(r"\{([a-zA-Z0-9_]+)\}", r"\1", path).strip("/")
    fragment = fragment.replace("/", "_").replace("-", "_")
    return re.sub(r"[^a-zA-Z0-9_]", "_", f"{service}_{method.lower()}_{fragment}")


from tests.contract_parser import parse_section_0_full


def parse_rows() -> list[tuple[str, str, str]]:
    """Lấy danh sách các endpoint có trạng thái 'STUB 501' trong Section 0 hợp đồng."""
    rows = parse_section_0_full()
    stubs: list[tuple[str, str, str]] = []
    seen: set[tuple[str, str]] = set()
    for service, method, path, _perm, _ai, status in rows:
        if status != "STUB 501":
            continue
        norm_p = normalize_path(path)
        key = (method, norm_p)
        if key in seen:
            raise SystemExit(f"Hợp đồng trùng lặp stub: {method} {norm_p} ({service})")
        seen.add(key)
        stubs.append((service, method, norm_p))
    return stubs


HEADER = '''"""AUTO-GENERATED — KHÔNG sửa tay. Chạy `python scripts/gen_stubs.py`.

Mount 501 cho mọi endpoint hợp đồng CHƯA triển khai ở B1 (theo yêu cầu B1c.2):
- OpenAPI liệt kê đủ endpoint; gọi thật đều nhận 501 enveloped (STUB_ENDPOINT).
- Endpoint B1 thật (auth/users/courses/notifications/admin) không nằm ở đây.
- Tag `stub` để test duyệt OpenAPI bắt được các ca 501.
"""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.core.errors import error_response

router = APIRouter(tags=["stub"])
'''

BODY = '''    """Stub 501 — endpoint ngoài phạm vi B1 (kế hoạch giai đoạn sau)."""
    _ = {args}
    endpoint = "{path}"
    return error_response(
        501,
        "STUB_ENDPOINT",
        "Chức năng chưa triển khai ở phạm vi B1 (kế hoạch giai đoạn sau).",
        details={{"endpoint": endpoint, "method": "{method}"}},
    )
'''


def main() -> None:
    rows = parse_rows()
    print(f"Hợp đồng: {len(rows)} endpoint unique")
    existing_routes = get_existing_routes()
    print(f"Đã hiện thực trong B1 modules: {len(existing_routes)} endpoints")
    lines = [HEADER]
    emitted = 0
    for service, method, path in rows:
        path_norm = re.sub(r"\{[a-zA-Z0-9_]+\}", "{}", path)
        if (method.upper(), path_norm) in existing_routes:
            continue
        params = param_names(path)
        args = ", ".join(["request", *params]) if params else "request"
        name = f"stub_{slug(service, method, path)}"
        method_lower = method.lower()
        decorator = f'@router.{method_lower}("{path}")'
        lines.append(f"{decorator}\nasync def {name}(\n    request: Request,\n")
        for p in params:
            lines.append(f"    {p}: str,\n")
        lines.append(") -> JSONResponse:\n")
        lines.append(BODY.format(args=args, path=path, method=method))
        lines.append("\n\n")
        emitted += 1
    lines.append(f"# Đã sinh {emitted} stub 501 cho endpoint ngoài phạm vi B1.\n")
    OUT.write_text("".join(lines), encoding="utf-8", newline="\n")
    print(f"Đã ghi {OUT.name}: {emitted} stub routes")


if __name__ == "__main__":
    main()
