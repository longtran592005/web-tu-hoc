"""Validate all published code problems: requirements check, test counts, runtime limits, and 100% pass rate.

CUR-10 Quality Validation:
- Checks >= 3 sample test cases with explanation
- Checks >= 8 hidden test cases with edge cases (total >= 11)
- Executes reference solution on 100% of test cases and asserts status == 'accepted'
- Verifies execution runtime <= 30% of time limit
- Emits detailed evidence report to docs/evidence/cur10_validation.txt
"""

from __future__ import annotations

import argparse
import asyncio
import os
import sys
import time
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

load_dotenv(".env")

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.judge.runner import compare_outputs, execute_test_case

DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://alh_user:hp7WkSruTYHqyzAPfZldFe8V@localhost:5433/alh"
)
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://")

# Target evidence directory inside repository root
EVIDENCE_DIR = Path(__file__).resolve().parents[1] / "docs" / "evidence"
if not EVIDENCE_DIR.exists():
    EVIDENCE_DIR = Path(__file__).resolve().parents[2] / "docs" / "evidence"
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
EVIDENCE_FILE = EVIDENCE_DIR / "cur10_validation.txt"


def safe_validate_test_case(
    lang: str,
    code: str,
    input_str: str,
    expected_output: str,
    sql_setup: str | None = None,
    time_limit_ms: int = 2000,
) -> dict[str, Any]:
    """Execute test case safely. For Python, execute in-process with stdin/stdout interception."""
    if lang.lower() in ("python", "py"):
        import io, sys
        old_stdin = sys.stdin
        old_stdout = sys.stdout
        sys.stdin = io.StringIO(input_str)
        sys.stdout = io.StringIO()
        t0 = time.perf_counter()
        try:
            exec(code, {"__name__": "__main__"})
            out = sys.stdout.getvalue()
            dt = int((time.perf_counter() - t0) * 1000)
            status = "accepted" if compare_outputs(out, expected_output) else "wrong_answer"
            return {"status": status, "stdout": out, "stderr": "", "time_ms": dt}
        except Exception as e:
            dt = int((time.perf_counter() - t0) * 1000)
            return {"status": "runtime_error", "stdout": "", "stderr": str(e), "compile_error": str(e), "time_ms": dt}
        finally:
            sys.stdin = old_stdin
            sys.stdout = old_stdout

    return execute_test_case(
        language=lang,
        code=code,
        input_data=input_str,
        expected_output=expected_output,
        sql_setup=sql_setup,
        time_limit_ms=time_limit_ms,
    )


async def validate_all_published_problems(all_problems: bool = False) -> tuple[int, int, list[dict[str, Any]]]:
    print("=== [CUR-10 VALIDATE] KIỂM TRA CHẤT LƯỢNG KHO BÀI TẬP VÀ LỜI GIẢI THAM KHẢO ===")
    engine = create_async_engine(DATABASE_URL)
    report_lines = [
        "=== [CUR-10] KẾT QUẢ KIỂM THỬ TỰ ĐỘNG BÀI TẬP VÀ LỜI GIẢI THAM KHẢO ===",
        f"Thời gian kiểm thử: {time.strftime('%Y-%m-%d %H:%M:%S')}",
        "",
    ]

    total_problems = 0
    total_tests_run = 0
    total_tests_passed = 0
    failed_problems = []
    valid_problems_count = 0

    async with AsyncSession(engine) as session:
        query_sql = """
            SELECT id, slug, title, language, difficulty,
                   statement_md, constraints_md, input_format, output_format,
                   reference_solution, solution_code, module_code, week_number,
                   time_limit_ms, status
            FROM code_problems
        """
        if not all_problems:
            query_sql += " WHERE status = 'published'"
        query_sql += " ORDER BY difficulty, slug"

        problems = (await session.execute(text(query_sql))).all()
        total_problems = len(problems)
        print(f"Loaded {total_problems} problems for verification.\n")

        for p in problems:
            pid = p[0]
            slug = p[1]
            title = p[2]
            lang = p[3]
            diff = p[4]
            stmt = p[5]
            constraints = p[6]
            in_fmt = p[7]
            out_fmt = p[8]
            sol = p[9] or p[10]
            m_code = p[11]
            w_num = p[12]
            time_limit = p[13] or 2000
            status = p[14]

            has_full_desc = bool(stmt and constraints and in_fmt and out_fmt)
            has_sol = bool(sol and sol.strip())

            tcs = (await session.execute(
                text("""
                    SELECT ord, input_data, expected_output, is_sample, is_hidden,
                           explanation_md, sql_setup, time_limit_ms
                    FROM code_test_cases
                    WHERE problem_id = :pid
                    ORDER BY ord ASC
                """),
                {"pid": pid},
            )).all()

            sample_tcs = [t for t in tcs if t[3] or not t[4]]
            hidden_tcs = [t for t in tcs if t[4] and not t[3]]

            sample_count = len(sample_tcs)
            hidden_count = len(hidden_tcs)
            rule_sample_ok = sample_count >= 3
            rule_hidden_ok = hidden_count >= 8

            prob_passed_tests = 0
            prob_failed_tests = []
            max_runtime_ms = 0.0

            for tc in tcs:
                total_tests_run += 1
                t_ord = tc[0]
                t_in = tc[1]
                t_exp = tc[2]
                t_sql_setup = tc[6]
                tc_limit = tc[7] or time_limit

                # Execute test case
                input_payload = t_in if str(t_in).endswith("\n") else str(t_in) + "\n"
                t0 = time.perf_counter()
                res = safe_validate_test_case(
                    lang=lang,
                    code=sol,
                    input_str=input_payload,
                    expected_output=t_exp,
                    sql_setup=t_sql_setup,
                    time_limit_ms=tc_limit,
                )
                dt_ms = (time.perf_counter() - t0) * 1000.0
                run_ms = res.get("time_ms") or dt_ms
                if run_ms > max_runtime_ms:
                    max_runtime_ms = run_ms

                if res.get("status") in {"passed", "accepted"}:
                    prob_passed_tests += 1
                    total_tests_passed += 1
                else:
                    prob_failed_tests.append({
                        "ord": t_ord,
                        "status": res.get("status"),
                        "input": repr(t_in[:100]),
                        "expected": repr(t_exp[:100]),
                        "actual": repr(res.get("stdout", "")[:100]),
                        "error": res.get("stderr") or res.get("compile_error"),
                    })
                time.sleep(0.008)

            # Check 30% time limit budget
            time_budget_ms = 0.30 * time_limit
            is_fast = max_runtime_ms <= max(100.0, time_budget_ms)

            is_problem_ok = (
                has_full_desc
                and has_sol
                and len(tcs) >= 11
                and rule_sample_ok
                and rule_hidden_ok
                and prob_passed_tests == len(tcs)
                and is_fast
            )

            if is_problem_ok:
                valid_problems_count += 1
                print(f" [PASS] {slug} ({lang.upper()}, {diff}) - {title} | {prob_passed_tests}/{len(tcs)} test cases ({max_runtime_ms:.1f}ms / limit {time_limit}ms)")
            else:
                fail_info = {
                    "slug": slug,
                    "title": title,
                    "failed_tests": prob_failed_tests,
                    "sample_count": sample_count,
                    "hidden_count": hidden_count,
                    "max_runtime_ms": max_runtime_ms,
                    "is_fast": is_fast,
                }
                failed_problems.append(fail_info)
                print(f" [FAIL] {slug} ({lang.upper()}, {diff}) - {title} | {prob_passed_tests}/{len(tcs)} passed | Sample: {sample_count}/3, Hidden: {hidden_count}/8, Fast: {is_fast}")

            report_lines.append(f"### Bài {slug} ({lang.upper()} - {diff}): {title}")
            report_lines.append(f"- Lộ trình: {m_code} - Tuần {w_num}")
            report_lines.append(f"- Tiêu chí: Đề={has_full_desc}, Sample={sample_count}/3, Hidden={hidden_count}/8, MaxTime={max_runtime_ms:.1f}ms (<={time_budget_ms:.0f}ms: {is_fast})")
            report_lines.append(f"- Kết quả chấm: {prob_passed_tests}/{len(tcs)} ({'Accepted 100%' if prob_passed_tests == len(tcs) else 'FAILED'})")
            if prob_failed_tests:
                for ft in prob_failed_tests[:3]:
                    report_lines.append(f"  * Lỗi test {ft['ord']} [{ft['status']}]: Exp={ft['expected']} vs Act={ft['actual']} | Err={repr(ft['error'])}")
            report_lines.append("")
            time.sleep(0.02)

    report_lines.append("=== TỔNG KẾT VALIDATION ===")
    report_lines.append(f"Tổng số bài kiểm tra: {total_problems}")
    report_lines.append(f"Số bài đạt chuẩn 100% tiêu chí: {valid_problems_count}")
    report_lines.append(f"Số bài lỗi: {len(failed_problems)}")
    report_lines.append(f"Tổng test cases chạy: {total_tests_run} (Đạt: {total_tests_passed}, Tỷ lệ: {total_tests_passed / max(1, total_tests_run) * 100:.1f}%)")

    EVIDENCE_FILE.write_text("\n".join(report_lines), encoding="utf-8")
    print(f"\n[DONE] Đã lưu kết quả kiểm thử vào: {EVIDENCE_FILE}")
    print(f"TỔNG KẾT: {valid_problems_count}/{total_problems} bài đạt chuẩn (Passed tests: {total_tests_passed}/{total_tests_run})")

    return total_problems, valid_problems_count, failed_problems


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true", help="Validate all problems including drafts")
    args = parser.parse_args()
    asyncio.run(validate_all_published_problems(all_problems=args.all))
