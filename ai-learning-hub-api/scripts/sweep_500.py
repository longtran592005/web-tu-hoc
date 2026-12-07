#!/usr/bin/env python3
"""DATA-1 mục 0.2: rà toàn bộ endpoint THẬT với id giả / payload sai.

Mục tiêu: không endpoint THẬT nào trả >=500 khi dữ liệu không tồn tại
hoặc payload sai — phải trả 404/422 (hoặc 400) theo envelope hợp đồng.

Cách chạy (backend đang sống trên localhost:8080):
    $env:PYTHONUTF8='1'
    python scripts/sweep_500.py

Đầu ra: docs/audit/sweep_500.json + tóm tắt console.
"""

import http.cookiejar
import json
import re
import urllib.error
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
AUDIT_JSON = BASE_DIR / "docs" / "audit" / "backend_endpoints_audit.json"
OUT_JSON = BASE_DIR / "docs" / "audit" / "sweep_500.json"
API = "http://localhost:8080"

ACCOUNTS = [
    ("student", "2300273", "123456"),
    ("teacher", "GV0219", "123456"),
    ("admin", "AD0001", "123456"),
]

# Giá trị thay cho path param: mô phỏng 3 kiểu lỗi dữ liệu
FAKE_VALUES = {
    "user_id": ("usr_fake123", "00000000-0000-0000-0000-000000000000"),
    "id": ("fake_garbage_01", "11111111-1111-1111-1111-111111111111"),
    "document_id": ("doc_fake_01", "22222222-2222-2222-2222-222222222222"),
    "course_id": ("crs_fake_01", "33333333-3333-3333-3333-333333333333"),
    "deck_id": ("deck_fake_01", "44444444-4444-4444-4444-444444444444"),
    "card_id": ("card_fake_01", "55555555-5555-5555-5555-555555555555"),
    "question_id": ("q_fake_01", "66666666-6666-6666-6666-666666666666"),
    "attempt_id": ("att_fake_01", "77777777-7777-7777-7777-777777777777"),
    "session_id": ("ses_fake_01", "88888888-8888-8888-8888-888888888888"),
    "job_id": ("job_fake_01", "99999999-9999-9999-9999-999999999999"),
    "run_id": ("run_fake_01", "aaaaaaaa-0000-0000-0000-000000000001"),
    "assignment_id": ("asg_fake_01", "aaaaaaaa-0000-0000-0000-000000000002"),
    "submission_id": ("sub_fake_01", "aaaaaaaa-0000-0000-0000-000000000003"),
    "note_id": ("note_fake_01", "aaaaaaaa-0000-0000-0000-000000000004"),
    "event_id": ("evt_fake_01", "aaaaaaaa-0000-0000-0000-000000000005"),
    "problem_id": ("prob_fake_01", "aaaaaaaa-0000-0000-0000-000000000006"),
    "group_id": ("grp_fake_01", "aaaaaaaa-0000-0000-0000-000000000007"),
    "track_id": ("trk_fake_01", "aaaaaaaa-0000-0000-0000-000000000008"),
    "conversation_id": ("conv_fake_01", "aaaaaaaa-0000-0000-0000-000000000009"),
    "message_id": ("msg_fake_01", "aaaaaaaa-0000-0000-0000-00000000000a"),
    "answer_id": ("ans_fake_01", "aaaaaaaa-0000-0000-0000-00000000000b"),
    "test_id": ("tst_fake_01", "aaaaaaaa-0000-0000-0000-00000000000c"),
    "result_id": ("res_fake_01", "aaaaaaaa-0000-0000-0000-00000000000d"),
    "version_id": ("ver_fake_01", "aaaaaaaa-0000-0000-0000-00000000000e"),
    "request_id": ("req_fake_01", "aaaaaaaa-0000-0000-0000-00000000000f"),
}

BAD_JSON_BODY = '{"__sweep_unknown_field__": "x"}'


def login_cookies() -> dict[str, str]:
    """Đăng nhập 3 vai trò, trả về cookie alh_session theo role."""
    cookies: dict[str, str] = {}
    for role, code, pw in ACCOUNTS:
        jar = http.cookiejar.CookieJar()
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        req = urllib.request.Request(
            f"{API}/api/v1/auth/login",
            data=json.dumps({"code": code, "password": pw}).encode("utf-8"),
            headers={"Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest"},
            method="POST",
        )
        try:
            opener.open(req, timeout=10)
            for c in jar:
                if c.name == "alh_session":
                    cookies[role] = c.value
        except Exception as e:  # sweep phải chạy được kể cả khi login lỗi
            print(f"[sweep] login {role} lỗi: {e}")
    return cookies


def build_url(path: str, variant: int) -> str:
    """Thay path param bằng giá trị giả theo variant (0: garbage, 1: UUID lạ)."""
    url = path

    def repl(m: re.Match) -> str:
        name = m.group(1)
        pair = FAKE_VALUES.get(name, ("fake_garbage_01", "11111111-1111-1111-1111-111111111111"))
        return pair[min(variant, len(pair) - 1)]

    return re.sub(r"\{([a-zA-Z0-9_]+)\}", repl, url)


def role_for(path: str, tokens: dict[str, str]) -> str:
    if "/admin" in path:
        return "admin"
    if "/teacher" in path or "/analytics" in path:
        return "teacher"
    if "student" in tokens:
        return "student"
    return next(iter(tokens))


def call(method: str, url: str, session: str, bad_payload: bool):
    headers = {"X-Requested-With": "XMLHttpRequest"}
    if session:
        headers["Cookie"] = f"alh_session={session}"
    data = None
    if method in ("POST", "PUT", "PATCH"):
        headers["Content-Type"] = "application/json"
        data = BAD_JSON_BODY.encode("utf-8") if bad_payload else b"{}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, resp.read().decode("utf-8", errors="ignore")[:160]
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", errors="ignore")[:160]
    except Exception as e:
        return 0, f"connection-error: {e}"


def main() -> None:
    tokens = login_cookies()
    with AUDIT_JSON.open(encoding="utf-8") as f:
        audit = json.load(f)
    real_eps = [e for e in audit["endpoints"] if e["status"] != "STUB 501"]
    print(f"[sweep] endpoint THẬT cần rà: {len(real_eps)}")

    hits: list[dict] = []
    checked = 0
    for ep in real_eps:
        method = ep["method"]
        norm = ep["norm_path"]
        if "{" not in norm and method in ("GET",):
            continue  # id giữ nguyên không có gì để phá
        role = role_for(norm, tokens)
        session = tokens.get(role, "")
        for variant in (0, 1):
            url = f"{API}{build_url(norm, variant)}"
            for bad_payload in (False, True) if method in ("POST", "PUT", "PATCH") else (False,):
                code, body = call(method, url, session, bad_payload)
                checked += 1
                if code >= 500 or code == 0:
                    hits.append(
                        {
                            "service": ep["service"],
                            "method": method,
                            "path": ep["path"],
                            "url": url,
                            "bad_payload": bad_payload,
                            "http": code,
                            "body": body,
                        }
                    )

    with OUT_JSON.open("w", encoding="utf-8") as f:
        json.dump(
            {"checked": checked, "hits_5xx": hits, "hits_count": len(hits)},
            f,
            indent=2,
            ensure_ascii=False,
        )

    print(f"[sweep] đã gọi {checked} ca → {len(hits)} ca >=500")
    seen = set()
    for h in hits:
        key = (h["method"], h["path"])
        if key in seen:
            continue
        seen.add(key)
        print(f"  >=500: {h['method']} {h['path']} (http={h['http']}) {h['body'][:100]}")
    print(f"[sweep] chi tiết: {OUT_JSON}")


if __name__ == "__main__":
    main()
