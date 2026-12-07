"""
Contract Compliance & Coverage Tests

Kiểm tra đối chiếu 100% giữa Section 0 của docs/API_CONTRACT.md và schema OpenAPI thực tế
sinh ra từ FastAPI app.
"""

from __future__ import annotations

import re
from collections import Counter
from typing import Any

import httpx
import pytest

from app.main import app
from tests.contract_parser import parse_section_0_endpoints, parse_section_0_full

B1_SERVICES = {"auth", "users", "courses", "notifications", "admin"}
# B2a + B-FAST + TEACH: các module THẬT (không còn stub 501) — thêm vào tập skip.
REAL_NOT_STUB_SERVICES = B1_SERVICES | {
    "documents",
    "study",
    "flashcards",
    "quiz",
    "dashboard",
    "ai",
    "forum",
    "gamification",
    "teacher-analytics",
    "analytics",
    "surveys",
    "knowledge",
    "knowledge-graph",
    "placement",
    "roadmap",
    "career",
    "learning-events",
    "notes",
    "calendar",
    "groups",
    "pomodoro",
    "search",
    "contributions",
    "code",
    "essays",
    "curriculum",
    "programs",
    "fields",
    "judge",
}
REAL_SPECIFIC_ENDPOINTS = {
    "/api/v1/pomodoro/settings",
    "/api/v1/pomodoro/summary",
    "/api/v1/knowledge-graph/concepts",
    "/api/v1/knowledge-graph/gaps",
    "/api/v1/code/summary",
    "/api/v1/code/problems",
    "/api/v1/gamification/rewards/me",
    "/api/v1/dev/force-500",
    "/api/v1/teachers/colleagues",
}


def normalize_contract_path(path: str) -> str:
    norm = re.sub(r":[a-zA-Z0-9_]+", "{}", path)
    if not norm.startswith("/api/v1"):
        norm = f"/api/v1{norm}"
    return norm.rstrip("/")


def normalize_openapi_path(path: str) -> str:
    norm = re.sub(r"\{[a-zA-Z0-9_]+\}", "{}", path)
    return norm.rstrip("/")


def get_openapi_endpoints() -> set[tuple[str, str]]:
    endpoints: set[tuple[str, str]] = set()
    schema = app.openapi()
    paths = schema.get("paths", {})
    for path, methods in paths.items():
        norm_path = normalize_openapi_path(path)
        for method in methods:
            if method.upper() not in ("HEAD", "OPTIONS"):
                endpoints.add((method.upper(), norm_path))
    return endpoints


def get_contract_and_openapi_stats() -> dict[str, Any]:
    contract_endpoints = parse_section_0_endpoints()
    openapi_endpoints = get_openapi_endpoints()

    stats_by_module: dict[str, dict[str, Any]] = {}
    matched_openapi: set[tuple[str, str]] = set()

    for service, method, path, _ in contract_endpoints:
        if service not in stats_by_module:
            stats_by_module[service] = {"contract": 0, "matched": 0, "missing": [], "extra": []}
        stats_by_module[service]["contract"] += 1

        norm_contract = normalize_contract_path(path)
        key = (method.upper(), norm_contract)
        if key in openapi_endpoints:
            stats_by_module[service]["matched"] += 1
            matched_openapi.add(key)
        else:
            stats_by_module[service]["missing"].append(f"{method} {path}")

    # Track extra endpoints in OpenAPI
    extra_endpoints = openapi_endpoints - matched_openapi
    # Root health/ready endpoints are system endpoints, not contract modules
    system_endpoints = {("GET", "/health"), ("GET", "/ready"), ("POST", "/api/v1/auth/refresh")}

    return {
        "total_contract": len(contract_endpoints),
        "total_openapi": len(openapi_endpoints),
        "total_matched": len(matched_openapi),
        "extra_system_endpoints": sorted(extra_endpoints - system_endpoints),
        "stats_by_module": stats_by_module,
    }


def test_b1_contract_compliance() -> None:
    """
    Kiểm tra mức độ tuân thủ 100% của 5 module cốt lõi B1:
    - admin (28 endpoints)
    - auth (10 endpoints)
    - users (6 endpoints)
    - courses (9 endpoints)
    - notifications (6 endpoints)
    Mục tiêu: 0 endpoint thiếu (0 missing).
    """
    stats = get_contract_and_openapi_stats()
    module_stats = stats["stats_by_module"]

    b1_missing = {}
    for svc in sorted(B1_SERVICES):
        data = module_stats.get(svc, {"contract": 0, "matched": 0, "missing": []})
        missing = data["missing"]
        if missing:
            b1_missing[svc] = missing

    assert not b1_missing, f"Phát hiện endpoint thiếu trong module B1: {b1_missing}"


def test_full_contract_coverage() -> None:
    """
    Kiểm tra toàn bộ các endpoints qua các service trong docs/API_CONTRACT.md.
    (Bảng mục 0 chuẩn hoá có đúng 346 dòng — đồng bộ OpenAPI thật bởi
    scripts/sync_contract.py ở DATA-1 mục 0.3: 319 dòng cũ + 26 dòng thiếu + 1 dòng
    /study/summary thêm ở mục 2b; endpoint hệ thống /, /health, /ready không thuộc §0).
    Khẳng định toàn bộ 346/346 endpoint duy nhất đều đã được mount trên FastAPI router.
    """
    stats = get_contract_and_openapi_stats()
    assert stats["total_contract"] == 386
    # 386 unique endpoints matched
    assert stats["total_matched"] == 386, f"Chỉ khớp {stats['total_matched']}/386 endpoints"


@pytest.mark.parametrize("service_name", sorted(B1_SERVICES))
def test_each_b1_module_zero_missing(service_name: str) -> None:
    """
    Kiểm tra độc lập từng module B1 đảm bảo không có endpoint nào bị thiếu.
    """
    stats = get_contract_and_openapi_stats()
    svc_data = stats["stats_by_module"].get(service_name, {})
    assert svc_data.get("contract", 0) > 0
    missing = svc_data.get("missing", [])
    assert len(missing) == 0, f"Module {service_name} thiếu: {missing}"


@pytest.mark.asyncio
async def test_all_stub_endpoints_return_501() -> None:
    """
    Duyệt toàn bộ OpenAPI, với mọi endpoint không thuộc B1 (STUB),
    gọi endpoint và khẳng định trả HTTP 501 Not Implemented kèm envelope lỗi chuẩn.
    """
    openapi = app.openapi()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        tested_count = 0
        for path, path_item in openapi.get("paths", {}).items():
            for method, op in path_item.items():
                if method.lower() not in ("get", "post", "put", "patch", "delete"):
                    continue
                tags = [t.lower() for t in op.get("tags", [])]
                is_real = (
                    any(t in REAL_NOT_STUB_SERVICES for t in tags)
                    or path in REAL_SPECIFIC_ENDPOINTS
                )
                # Bỏ qua chính op catch-all `/{full_path:path}` (404 ngoài hợp
                # đồng — B2.0) và các route hệ thống không tag.
                if is_real or path in ("/health", "/ready", "/") or "{full_path" in path:
                    continue

                test_path = re.sub(r"\{[^}]+\}", "dummy", path)
                req_fn = getattr(client, method.lower())
                resp = await req_fn(test_path)
                assert resp.status_code == 501, (
                    f"{method.upper()} {test_path} expected 501, got {resp.status_code}"
                )
                body = resp.json()
                assert body.get("success") is False
                assert body.get("error", {}).get("status") == 501
                tested_count += 1
        # Contract rows minus implemented endpoints (B1, docs, study, B-FAST, TEACH, AI-1, ADAPT, BIG-A, BIG-B).
        assert tested_count >= 3, f"Expected at least 3 stub endpoints tested, got {tested_count}"


def test_contract_status_labels_present() -> None:
    """
    DATA-1 mục 0.3: mọi dòng §0 phải có nhãn Trạng thái hợp lệ.
    """
    rows = parse_section_0_full()
    assert len(rows) == 386
    valid = {"THẬT", "THẬT-TỐI-THIỂU", "STUB 501"}
    bad = [f"{r[0]} {r[1]} {r[2]}: {r[5]!r}" for r in rows if r[5] not in valid]
    assert not bad, f"Dòng thiếu/ sai nhãn Trạng thái: {bad[:5]}"

    counts = Counter(r[5] for r in rows)
    assert counts["STUB 501"] == 3
    assert counts["THẬT"] == 380
    assert counts["THẬT-TỐI-THIỂU"] == 3
    assert counts["THẬT"] + counts["THẬT-TỐI-THIỂU"] == 383
