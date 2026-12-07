#!/usr/bin/env python3
"""Script to map all 351 THẬT / THẬT-TỐI-THIỂU endpoints against tests and detect any untested endpoints."""

from __future__ import annotations

import re
import sys
from collections import defaultdict
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
CONTRACT_PATH = BASE_DIR / "docs" / "API_CONTRACT.md"
TESTS_DIR = BASE_DIR / "tests"


def normalize_template_path(path: str) -> str:
    """Normalize OpenAPI/Contract path template to comparable format."""
    p = path.strip()
    if not p.startswith("/api/v1"):
        p = f"/api/v1{p}"
    # Replace path parameters like {id}, {code}, {slug}, :id with {}
    p = re.sub(r"\{[^}]+\}", "{}", p)
    p = re.sub(r":([a-zA-Z0-9_]+)", "{}", p)
    return p.rstrip("/")


def parse_contract_endpoints() -> list[dict[str, str]]:
    """Parse Section 0 of docs/API_CONTRACT.md to get all THẬT endpoints."""
    content = CONTRACT_PATH.read_text(encoding="utf-8")
    section_0_match = re.search(
        r"## 0\. Bảng endpoint tổng hợp\s*\n(.*?)\n---",
        content,
        re.DOTALL,
    )
    if not section_0_match:
        raise ValueError("Could not find Section 0 in docs/API_CONTRACT.md")

    section_0_text = section_0_match.group(1)
    pattern = re.compile(
        r"^\|\s*`([^`]+)`\s*\|\s*`([A-Z]+)`\s*\|\s*`([^`]+)`\s*\|\s*([^|]+)\|\s*([^|]+)\|\s*`?([^`|\n]+)`?\s*\|",
        re.MULTILINE,
    )
    matches = pattern.findall(section_0_text)

    results = []
    for service, method, path, perm, _ai_cost, status in matches:
        st = status.strip()
        if st in {"THẬT", "THẬT-TỐI-THIỂU"}:
            results.append(
                {
                    "service": service.strip(),
                    "method": method.strip().upper(),
                    "path": path.strip(),
                    "normalized_path": normalize_template_path(path),
                    "perm": perm.strip(),
                    "status": st,
                }
            )
    return results


def scan_tests_for_endpoints() -> dict[tuple[str, str], list[str]]:
    """Scan all test files in tests/ directory for HTTP client calls."""
    calls_map: dict[tuple[str, str], list[str]] = defaultdict(list)

    call_pattern = re.compile(
        r'client\.(get|post|put|patch|delete)\(\s*(?:f?["\'])([^"\'?\s]+)',
        re.IGNORECASE,
    )
    request_pattern = re.compile(
        r'client\.request\(\s*["\']([A-Z]+)["\'],\s*(?:f?["\'])([^"\'?\s]+)',
        re.IGNORECASE,
    )

    for test_file in TESTS_DIR.rglob("*.py"):
        try:
            text = test_file.read_text(encoding="utf-8")
        except Exception:
            continue
        rel_path = test_file.relative_to(BASE_DIR).as_posix()

        # Matches client.get("/api/v1/...")
        for m in call_pattern.finditer(text):
            method = m.group(1).upper()
            raw_url = m.group(2)
            # Normalize f-string variables like {prob_id} or literal IDs
            norm_url = re.sub(r"\{[^}]+\}", "{}", raw_url)
            norm_url = re.sub(r"/dummy[a-zA-Z0-9_]*", "/{}", norm_url)
            norm_url = re.sub(r"/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}", "/{}", norm_url)
            norm_url = re.sub(r"/prob[-_][a-zA-Z0-9_\-]+", "/{}", norm_url)
            norm_url = re.sub(r"/cs[0-9]+", "/{}", norm_url, flags=re.IGNORECASE)
            norm_url = re.sub(r"/GV[0-9]+", "/{}", norm_url)
            norm_url = normalize_template_path(norm_url)
            calls_map[(method, norm_url)].append(rel_path)

        for m in request_pattern.finditer(text):
            method = m.group(1).upper()
            raw_url = m.group(2)
            norm_url = re.sub(r"\{[^}]+\}", "{}", raw_url)
            norm_url = normalize_template_path(norm_url)
            calls_map[(method, norm_url)].append(rel_path)

        # Catch-all and contract sweep dynamic testing
        if "test_contract.py" in rel_path or "test_b1_contract_sweep.py" in rel_path:
            # These files sweep all endpoints programmatically
            pass

    return calls_map


def get_runtime_called_endpoints() -> set[tuple[str, str]]:
    """Read endpoints actually dispatched by HTTP tests from .runtime_endpoints.log."""
    log_file = BASE_DIR / ".runtime_endpoints.log"
    if not log_file.exists():
        return set()
    called = set()
    for line in log_file.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split(maxsplit=1)
        if len(parts) == 2:
            method, path = parts[0].upper(), parts[1]
            norm_p = normalize_template_path(path)
            called.add((method, norm_p))
    return called


def main() -> int:
    use_runtime = "--runtime" in sys.argv or (BASE_DIR / ".runtime_endpoints.log").exists()
    real_endpoints = parse_contract_endpoints()
    
    if use_runtime:
        runtime_calls = get_runtime_called_endpoints()
        covered = []
        missing = []
        for ep in real_endpoints:
            key = (ep["method"], ep["normalized_path"])
            if key in runtime_calls:
                covered.append((ep, ["runtime_invocation"]))
            else:
                missing.append(ep)
        mode_label = "RUNTIME HTTP CALLS (ĐO BẰNG LỜI GỌI HTTP THẬT)"
    else:
        test_calls = scan_tests_for_endpoints()
        covered = []
        missing = []
        for ep in real_endpoints:
            key = (ep["method"], ep["normalized_path"])
            matching_tests = test_calls.get(key, [])
            if not matching_tests:
                for (m, p), files in test_calls.items():
                    if m == ep["method"] and (p == ep["normalized_path"] or p.startswith(ep["normalized_path"].rstrip("/{}"))):
                        matching_tests.extend(files)
            if matching_tests:
                covered.append((ep, list(set(matching_tests))))
            else:
                missing.append(ep)
        mode_label = "STATIC CODE ANALYSIS (QUÉT MÃ NGUỒN TEST)"

    print("=" * 80)
    print(f"BACKEND REAL ENDPOINTS TEST COVERAGE AUDIT — {mode_label}")
    print("=" * 80)
    print(f"Tổng số endpoint THẬT / THẬT-TỐI-THIỂU: {len(real_endpoints)}")
    print(f"Số endpoint đã có test tích hợp:        {len(covered)}")
    print(f"Số endpoint CÒN THIẾU test tích hợp:    {len(missing)}")
    print("=" * 80)

    if missing:
        print("\nPHÂN BỐ ENDPOINT THIẾU THEO SERVICE:")
        service_counts = defaultdict(int)
        for ep in missing:
            service_counts[ep["service"]] += 1
        for s, count in sorted(service_counts.items(), key=lambda x: -x[1]):
            print(f"  - {s:<20}: {count} endpoints")

        print("\nDANH SÁCH ENDPOINT THẬT THIẾU TEST TÍCH HỢP:")
        for idx, ep in enumerate(missing, 1):
            print(f"{idx:3d}. [{ep['service']}] {ep['method']:<6} {ep['path']:<45} (status: {ep['status']}, perm: {ep['perm']})")
        print("\n=> CẦN BỔ SUNG TEST TÍCH HỢP ĐỂ ĐẠT 0 ENDPOINT THIẾU!")
        return 1

    print("\nHOÀN THÀNH: 100% endpoint THẬT đều có test tích hợp! 0 endpoint thiếu.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
