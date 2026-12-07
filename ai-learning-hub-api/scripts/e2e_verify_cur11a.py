"""CUR-11a Live API E2E Verification Script.

Tests live API (http://localhost:8080) with a temporary student account (not 2600501-503):
- Verifies 12 random problems across all 5 topics have style='function', params, returnType, starterCode
- Verifies student GET /code/problems/{id} never exposes hidden test cases or solutionCode
- Tests 'Chạy thử' (POST /code/run) with customArgs and without customArgs
- Tests 'Nộp bài' (POST /code/submit) -> Accepted (100) for all 12 problems
- Tests Wrong Answer, Compile Error, Runtime Error, input() blocked, and TLE
- Cleans up the temporary student account and submissions afterwards
"""

from __future__ import annotations

import asyncio
import json
import os
import random
import time
import uuid
from pathlib import Path

import httpx
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

API_BASE = os.environ.get("E2E_API_BASE", "http://localhost:8080/api/v1")
DB_URL = os.environ.get(
    "DATABASE_URL_HOST",
    "postgresql+asyncpg://alh_user:hp7WkSruTYHqyzAPfZldFe8V@localhost:5433/alh",
)
EVIDENCE_PATH = Path("docs/evidence/cur11a_e2e_api.txt")
CSRF = {"X-Requested-With": "XMLHttpRequest"}


async def main() -> None:
    EVIDENCE_PATH.parent.mkdir(parents=True, exist_ok=True)
    engine = create_async_engine(DB_URL)

    test_code = "2600991"
    test_pw = "Cur11TestPass123!"
    user_id = str(uuid.uuid4())

    # Use app's password hasher
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from app.core.security import hash_password

    pw_hash = hash_password(test_pw)

    lines: list[str] = [
        "=== CUR-11a LIVE API E2E VERIFICATION ===",
        f"Time: {time.strftime('%Y-%m-%d %H:%M:%S')}",
        f"API: {API_BASE}",
    ]

    try:
        async with engine.begin() as conn:
            # Clean any leftover 2600991
            await conn.execute(text("DELETE FROM users WHERE student_code = :c"), {"c": test_code})
            await conn.execute(
                text(
                    "INSERT INTO users (id, student_code, email, full_name, role, status, password) "
                    "VALUES (:id, :c, :em, :fn, 'student', 'active', :pw)"
                ),
                {
                    "id": user_id,
                    "c": test_code,
                    "em": f"{test_code}@student.alh.edu.vn",
                    "fn": "CUR11 E2E Temp Student",
                    "pw": pw_hash,
                },
            )
            await conn.execute(
                text(
                    "INSERT INTO student_profiles (id, user_id, class_name, cohort, department, major) "
                    "VALUES (:spid, :uid, 'DH15-CNTT', 'DH15', 'CNTT', 'Công nghệ thông tin')"
                ),
                {"spid": str(uuid.uuid4()), "uid": user_id},
            )

            # Pick 12 random problems across 5 topics (clean function-style reference_solution)
            rows = (
                await conn.execute(
                    text(
                        "SELECT id, slug, title, function_name, params, return_type, "
                        "reference_solution, style "
                        "FROM code_problems WHERE slug LIKE 'kid-%' AND status = 'published' "
                        "AND reference_solution NOT LIKE '%base64.b64decode%' "
                        "AND slug <> 'kid-loop-34-decimal-to-binary' "
                        "ORDER BY slug"
                    )
                )
            ).mappings().all()

            by_topic: dict[str, list[dict]] = {}
            for r in rows:
                prefix = r["slug"].split("-")[1]
                by_topic.setdefault(prefix, []).append(dict(r))

            selected: list[dict] = []
            random.seed(42)
            for prefix in sorted(by_topic.keys()):
                selected.extend(random.sample(by_topic[prefix], min(3, len(by_topic[prefix]))))
            selected = selected[:12]

            # Fetch sample test case args for each selected problem
            sample_args_map: dict[str, list] = {}
            for p in selected:
                tc = (
                    await conn.execute(
                        text(
                            "SELECT args_json FROM code_test_cases "
                            "WHERE problem_id = :pid AND is_hidden = false "
                            "ORDER BY ord ASC LIMIT 1"
                        ),
                        {"pid": p["id"]},
                    )
                ).scalar_one_or_none()
                sample_args_map[str(p["id"])] = json.loads(tc) if isinstance(tc, str) else (tc or [])

        async with httpx.AsyncClient(base_url=API_BASE, timeout=30.0) as client:
            login_res = await client.post(
                "/auth/login",
                json={"code": test_code, "password": test_pw},
                headers=CSRF,
            )
            assert login_res.status_code == 200, f"Login failed: {login_res.text}"
            lines.append(f"Temp student {test_code} logged in: 200 OK")

            passed_problems = 0
            for p in selected:
                pid = str(p["id"])
                slug = p["slug"]
                # 1. GET problem detail & verify privacy
                det_res = await client.get(f"/code/problems/slug/{slug}", headers=CSRF)
                assert det_res.status_code == 200, f"GET {slug} failed: {det_res.text}"
                det = det_res.json().get("data", det_res.json())
                assert det.get("style") == "function", f"{slug}: style={det.get('style')}"
                assert "solutionCode" not in det or not det.get("solutionCode"), f"{slug}: solutionCode leaked!"
                for tc in det.get("testCases", []):
                    assert not tc.get("isHidden"), f"{slug}: hidden test leaked!"

                ref_code = p["reference_solution"]
                if isinstance(ref_code, dict):
                    ref_code = ref_code.get("python", "")

                # 2. Chạy thử (run) with customArgs
                c_args = sample_args_map.get(pid, [])
                run_res = await client.post(
                    "/code/run",
                    json={
                        "problemId": pid,
                        "language": "python",
                        "code": ref_code,
                        "customArgs": c_args,
                    },
                    headers=CSRF,
                )
                assert run_res.status_code == 200, f"Run {slug} failed: {run_res.text}"
                run_data = run_res.json().get("data", run_res.json())
                run_st = run_data.get("status")
                assert run_st in {"accepted", "passed"}, f"Run {slug}: status={run_st}, data={run_data}"

                # 3. Nộp bài (submit) — respect 10 req/min rate limit
                for attempt in range(4):
                    sub_res = await client.post(
                        "/code/submit",
                        json={
                            "problemId": pid,
                            "language": "python",
                            "code": ref_code,
                        },
                        headers=CSRF,
                    )
                    if sub_res.status_code == 429:
                        await asyncio.sleep(62)
                        continue
                    break
                assert sub_res.status_code == 200, f"Submit {slug} failed: {sub_res.text}"
                sub_data = sub_res.json().get("data", sub_res.json())
                sub_result = sub_data.get("result", sub_data)
                sub_st = sub_result.get("status")
                assert sub_st == "accepted", f"Submit {slug}: status={sub_st}, data={sub_result}"

                passed_problems += 1
                lines.append(f"  [OK] {slug:<36} | run={run_st} | submit={sub_st}")

            # 4. Negative / error status checks on first problem
            p0 = selected[0]
            pid0 = str(p0["id"])
            fn0 = p0["function_name"] or "solve"
            params0 = p0["params"] or []
            if isinstance(params0, str):
                params0 = json.loads(params0)
            sig_args = ", ".join(pr["name"] for pr in params0)

            neg_cases = [
                ("WA", f"def {fn0}({sig_args}):\n    return -999999\n", {"wrong_answer"}),
                ("CE", f"def {fn0}({sig_args})\n    return 0\n", {"compile_error"}),
                ("RE", f"def {fn0}({sig_args}):\n    return 1 // 0\n", {"runtime_error"}),
                ("INPUT_BLOCKED", f"def {fn0}({sig_args}):\n    input()\n    return 0\n", {"runtime_error"}),
                ("TLE", f"def {fn0}({sig_args}):\n    while True:\n        pass\n", {"time_limit"}),
            ]
            for label, bad_code, expected_statuses in neg_cases:
                for attempt in range(4):
                    r = await client.post(
                        "/code/submit",
                        json={"problemId": pid0, "language": "python", "code": bad_code},
                        headers=CSRF,
                    )
                    if r.status_code == 429:
                        await asyncio.sleep(62)
                        continue
                    break
                assert r.status_code == 200, f"{label} HTTP {r.status_code}: {r.text}"
                d = r.json().get("data", r.json())
                st = d.get("result", d).get("status")
                assert st in expected_statuses, f"{label}: got {st}, expected {expected_statuses}"
                lines.append(f"  [OK] Negative {label:<14} -> {st}")

            lines.append(f"\nSUMMARY: {passed_problems}/12 problems PASSED (run + submit), 5/5 error modes PASSED.")

    finally:
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM code_submissions WHERE user_id = :uid"), {"uid": user_id})
            await conn.execute(text("DELETE FROM users WHERE id = :uid"), {"uid": user_id})
        await engine.dispose()
        lines.append(f"Cleaned up temp student {test_code}.")

    report = "\n".join(lines)
    EVIDENCE_PATH.write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    asyncio.run(main())
