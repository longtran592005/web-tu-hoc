#!/usr/bin/env python3
"""
Comprehensive Audit of Backend Endpoints (Section A & C)
"""

import json
import re
import urllib.error
import urllib.request
from collections import defaultdict
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
CONTRACT_PATH = BASE_DIR / "docs" / "API_CONTRACT.md"
API_V1_DIR = BASE_DIR / "app" / "api" / "v1"
TESTS_DIR = BASE_DIR / "tests"
FRONTEND_DIR = BASE_DIR.parent / "tuhoc-opencode"


def get_tokens():
    tokens = {}
    accounts = [
        ("student", "2300273", "123456"),
        ("teacher", "GV0219", "123456"),
        ("admin", "AD0001", "123456"),
    ]
    for role, code, pw in accounts:
        req = urllib.request.Request(
            "http://localhost:3000/api/v1/auth/login",
            data=json.dumps({"code": code, "password": pw}).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "X-Requested-With": "XMLHttpRequest",
            },
        )
        try:
            with urllib.request.urlopen(req) as resp:
                set_cookie = resp.headers.get("Set-Cookie", "")
                m = re.search(r"alh_session=([^;]+)", set_cookie)
                if m:
                    tokens[role] = m.group(1)
                    print(f"Logged in as {role}: token {tokens[role][:15]}...")
                else:
                    print(f"No alh_session cookie for {role}")
        except Exception as e:
            print(f"Error logging in as {role}: {e}")
            tokens[role] = None
    return tokens


def parse_contract():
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
        r"^\|\s*`([^`]+)`\s*\|\s*`([A-Z]+)`\s*\|\s*`([^`]+)`\s*\|\s*([^|]+)\|\s*([^|]+)\|",
        re.MULTILINE,
    )
    matches = pattern.findall(section_0_text)
    results = []
    for service, method, path, perm, ai_cost in matches:
        results.append(
            {
                "service": service.strip(),
                "method": method.strip().upper(),
                "path": path.strip(),
                "perm": perm.strip(),
                "ai_cost": ai_cost.strip(),
            }
        )
    return results


def get_openapi():
    with urllib.request.urlopen("http://localhost:3000/openapi.json") as resp:
        return json.loads(resp.read().decode("utf-8"))


def normalize_path(path: str) -> str:
    norm = re.sub(r":[a-zA-Z0-9_]+", "{}", path)
    norm = re.sub(r"\{[a-zA-Z0-9_]+\}", "{}", norm)
    if not norm.startswith("/api/v1"):
        norm = f"/api/v1{norm}"
    return norm.rstrip("/")


def scan_tests():
    endpoint_tests = defaultdict(list)
    for test_file in TESTS_DIR.rglob("*.py"):
        try:
            content = test_file.read_text(encoding="utf-8")
        except Exception:
            continue
        rel_path = test_file.relative_to(BASE_DIR).as_posix()
        # Find paths like /api/v1/... or client.get("...")
        matches = re.findall(
            r'client\.(get|post|put|delete|patch)\(\s*["\']([^"\']+)["\']', content
        )
        for method, path in matches:
            norm_p = normalize_path(path)
            endpoint_tests[(method.upper(), norm_p)].append(rel_path)
    return endpoint_tests


def scan_frontend():
    frontend_calls = defaultdict(list)
    if not FRONTEND_DIR.exists():
        return frontend_calls
    for ext in ["*.ts", "*.tsx"]:
        for f in (FRONTEND_DIR / "src").rglob(ext):
            try:
                content = f.read_text(encoding="utf-8")
            except Exception:
                continue
            rel_path = f.relative_to(FRONTEND_DIR).as_posix()
            matches = re.findall(
                r'http\.(get|post|put|delete|patch)(?:<[^>]+>)?\(\s*[`\'"]([^`\'"]+)[`\'"]', content
            )
            for method, path in matches:
                clean_path = re.sub(r"\$\{[^}]+\}", "{}", path)
                norm_p = normalize_path(clean_path)
                frontend_calls[(method.upper(), norm_p)].append(rel_path)
    return frontend_calls


def probe_endpoint(method, path, tokens):
    url = f"http://localhost:3000{path}"
    test_url = url
    test_url = test_url.replace("{}", "test_id")
    test_url = test_url.replace("{id}", "doc_c_video_01")
    test_url = test_url.replace("{course_id}", "crs_dsa")
    test_url = test_url.replace("{document_id}", "doc_c_video_01")
    test_url = test_url.replace("{deck_id}", "deck_c_pointers")
    test_url = test_url.replace("{card_id}", "card_1")
    test_url = test_url.replace("{question_id}", "q_c_pointer_01")
    test_url = test_url.replace("{attempt_id}", "att_1")
    test_url = test_url.replace("{user_id}", "2300273")
    test_url = test_url.replace("{track_id}", "trk_web")
    test_url = test_url.replace("{group_id}", "grp_1")
    test_url = test_url.replace("{test_id}", "tst_1")
    test_url = test_url.replace("{job_id}", "job_1")
    test_url = test_url.replace("{run_id}", "run_1")
    test_url = test_url.replace("{assignment_id}", "asg_1")
    test_url = test_url.replace("{submission_id}", "sub_1")
    test_url = test_url.replace("{note_id}", "note_1")
    test_url = test_url.replace("{event_id}", "evt_1")
    test_url = test_url.replace("{problem_id}", "prob_1")
    test_url = test_url.replace("{session_id}", "ses_1")

    if "/admin" in path or "manage" in path or "audit" in path:
        token = tokens.get("admin")
    elif "/teacher" in path or "/analytics" in path:
        token = tokens.get("teacher")
    else:
        token = tokens.get("student")

    headers = {
        "X-Requested-With": "XMLHttpRequest",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    data = None
    if method in ("POST", "PUT", "PATCH"):
        headers["Content-Type"] = "application/json"
        data = json.dumps({}).encode("utf-8")

    req = urllib.request.Request(test_url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            body = resp.read().decode("utf-8", errors="ignore")
            return resp.status, body[:200]
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        return e.code, body[:200]
    except Exception as e:
        return 0, str(e)[:200]


def main():
    print("Collecting auth tokens...")
    tokens = get_tokens()
    print("Parsing contract...")
    contract = parse_contract()
    print("Fetching OpenAPI...")
    openapi = get_openapi()
    print("Scanning tests...")
    tests = scan_tests()
    print("Scanning frontend callers...")
    frontend_calls = scan_frontend()

    openapi_ops = {}
    for p, methods in openapi.get("paths", {}).items():
        norm_p = normalize_path(p)
        for m, details in methods.items():
            if m.upper() not in ("HEAD", "OPTIONS"):
                openapi_ops[(m.upper(), norm_p)] = details

    # Hardcoded/incomplete known endpoints
    HARDCODED_ENDPOINTS = {
        "/api/v1/pomodoro/settings",
        "/api/v1/gamification/rewards/me",
        "/api/v1/knowledge-graph/gaps",
        "/api/v1/code/summary",
        "/api/v1/code/problems",
        "/api/v1/dev/force-500",
    }

    audit_results = []
    module_stats = defaultdict(
        lambda: {
            "total": 0,
            "real": 0,
            "stub": 0,
            "real_incomplete": 0,
            "missing_test": 0,
            "endpoints": [],
        }
    )

    print("Auditing 319 endpoints...")
    for item in contract:
        svc = item["service"]
        method = item["method"]
        raw_path = item["path"]
        norm_p = normalize_path(raw_path)
        key = (method, norm_p)

        op = openapi_ops.get(key)
        in_openapi = op is not None
        tags = op.get("tags", []) if op else []
        is_stub_tag = "stub" in tags

        test_files = tests.get(key, [])
        has_tests = len(test_files) > 0

        fe_callers = frontend_calls.get(key, [])

        # Live probe
        code, body = probe_endpoint(method, norm_p, tokens)

        # Classification
        if is_stub_tag or code == 501:
            status = "STUB 501"
            module_stats[svc]["stub"] += 1
        elif not in_openapi:
            status = "CHƯA_CÓ_TRONG_OPENAPI"
            module_stats[svc]["stub"] += 1
        elif (
            norm_p in HARDCODED_ENDPOINTS or "rewards/me" in norm_p or "pomodoro/settings" in norm_p
        ):
            status = "THẬT (GÕ CỨNG/CHƯA ĐỦ)"
            module_stats[svc]["real_incomplete"] += 1
            if not has_tests:
                module_stats[svc]["missing_test"] += 1
        elif not has_tests:
            status = "THẬT (THIẾU TEST)"
            module_stats[svc]["real"] += 1
            module_stats[svc]["missing_test"] += 1
        else:
            status = "THẬT"
            module_stats[svc]["real"] += 1

        module_stats[svc]["total"] += 1
        module_stats[svc]["endpoints"].append(
            {
                "method": method,
                "path": raw_path,
                "status": status,
            }
        )

        audit_results.append(
            {
                "service": svc,
                "method": method,
                "path": raw_path,
                "norm_path": norm_p,
                "status": status,
                "live_http_code": code,
                "tags": tags,
                "test_files": test_files,
                "frontend_callers": fe_callers,
                "live_snippet": body[:80],
            }
        )

    # Summary table
    print("\n" + "=" * 95)
    print(
        f"{'Module':<20} | {'Total':<6} | {'THẬT':<6} | {'STUB 501':<8} | {'GÕ CỨNG/CHƯA ĐỦ':<15} | {'THIẾU TEST':<10}"
    )
    print("=" * 95)
    total_contract = len(audit_results)
    total_real = sum(s["real"] for s in module_stats.values())
    total_stub = sum(s["stub"] for s in module_stats.values())
    total_incomp = sum(s["real_incomplete"] for s in module_stats.values())
    total_missing_test = sum(s["missing_test"] for s in module_stats.values())

    for svc in sorted(module_stats.keys()):
        s = module_stats[svc]
        print(
            f"{svc:<20} | {s['total']:<6} | {s['real']:<6} | {s['stub']:<8} | {s['real_incomplete']:<15} | {s['missing_test']:<10}"
        )
    print("=" * 95)
    print(
        f"{'TỔNG CỘNG':<20} | {total_contract:<6} | {total_real:<6} | {total_stub:<8} | {total_incomp:<15} | {total_missing_test:<10}"
    )

    # Check endpoints frontend calls that are NOT in contract
    contract_keys = {(item["method"], normalize_path(item["path"])) for item in contract}
    fe_not_in_contract = []
    for fe_key, callers in frontend_calls.items():
        if (
            fe_key not in contract_keys
            and not fe_key[1].startswith("/messages")
            and not fe_key[1].startswith("/icons")
        ):
            fe_not_in_contract.append({"method": fe_key[0], "path": fe_key[1], "callers": callers})

    # Check endpoints in contract NOT called by frontend
    contract_not_in_fe = [item for item in audit_results if len(item["frontend_callers"]) == 0]

    out_path = BASE_DIR / "docs" / "audit" / "backend_endpoints_audit.json"
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(
            {
                "summary": {
                    "total_contract": total_contract,
                    "total_real": total_real,
                    "total_stub_501": total_stub,
                    "total_incomplete_or_hardcoded": total_incomp,
                    "total_missing_test": total_missing_test,
                    "module_stats": {
                        k: {
                            x: v[x]
                            for x in ["total", "real", "stub", "real_incomplete", "missing_test"]
                        }
                        for k, v in module_stats.items()
                    },
                },
                "frontend_not_in_contract": fe_not_in_contract,
                "contract_not_called_by_frontend_count": len(contract_not_in_fe),
                "endpoints": audit_results,
            },
            f,
            indent=2,
            ensure_ascii=False,
        )
    print(f"\nSaved detailed audit to {out_path}")


if __name__ == "__main__":
    main()
