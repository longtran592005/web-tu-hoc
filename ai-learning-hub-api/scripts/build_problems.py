"""Build and seed code problems from YAML definitions with dual reference solution validation.

CUR-10 Quality Principles:
1. Expected outputs generated 100% by running reference_solution A, verified against independent reference_solution B.
2. If outputs mismatch on ANY test case, problem is marked status='draft' and recorded to docs/evidence/cur10_mismatch.txt.
3. Test cases generated via deterministic generator (seed=42) or explicit test_cases: >= 3 sample + >= 8 hidden.
4. Idempotent database synchronization into code_problems and code_test_cases.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import random
import sys
import time
import uuid
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

load_dotenv(".env")

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.judge.runner import compare_outputs, execute_test_case, normalize_output

DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://alh_user:hp7WkSruTYHqyzAPfZldFe8V@localhost:5433/alh"
)
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://")

EVIDENCE_DIR = Path(__file__).resolve().parents[2] / "docs" / "evidence"
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
MISMATCH_FILE = EVIDENCE_DIR / "cur10_mismatch.txt"
BUILD_SUMMARY_FILE = EVIDENCE_DIR / "cur10_build_summary.txt"


def run_test_generator(generator_code: str) -> list[dict[str, Any]]:
    """Execute generator script with fixed seed to produce test cases deterministically."""
    random.seed(42)
    local_scope: dict[str, Any] = {"random": random}
    global_scope: dict[str, Any] = {"random": random}
    exec(generator_code, global_scope, local_scope)

    if "generate_tests" in local_scope:
        tests = local_scope["generate_tests"]()
    elif "test_cases" in local_scope:
        tests = local_scope["test_cases"]
    elif "TEST_CASES" in local_scope:
        tests = local_scope["TEST_CASES"]
    else:
        raise ValueError("Generator must define generate_tests() function or test_cases list.")

    if not isinstance(tests, list):
        raise TypeError("Generated tests must be a list of dictionaries.")
    return tests


def validate_test_case_distribution(test_cases: list[dict[str, Any]]) -> tuple[int, int]:
    """Check that problem has at least 3 sample test cases and at least 8 hidden test cases."""
    samples = sum(1 for t in test_cases if t.get("is_sample") or not t.get("is_hidden", True))
    hidden = sum(1 for t in test_cases if t.get("is_hidden", False) and not t.get("is_sample", False))
    return samples, hidden


def run_reference_solution_in_process(code: str, input_str: str) -> dict[str, Any]:
    """Execute pure Python reference solution in-process with stdin/stdout interception."""
    import io, sys
    old_stdin = sys.stdin
    old_stdout = sys.stdout
    sys.stdin = io.StringIO(input_str)
    sys.stdout = io.StringIO()
    try:
        scope = {"__name__": "__main__"}
        exec(code, scope)
        out = sys.stdout.getvalue()
        return {"status": "passed", "stdout": out, "stderr": "", "time_ms": 1}
    except Exception as e:
        return {"status": "runtime_error", "stdout": "", "stderr": str(e), "compile_error": str(e), "time_ms": 1}
    finally:
        sys.stdin = old_stdin
        sys.stdout = old_stdout


def safe_execute_solution(lang: str, code: str, input_str: str, time_limit_ms: int = 2000) -> dict[str, Any]:
    if lang.lower() in ("python", "py"):
        try:
            return run_reference_solution_in_process(code, input_str)
        except Exception:
            pass
    return execute_test_case(
        language=lang,
        code=code,
        input_data=input_str,
        expected_output="",
        time_limit_ms=time_limit_ms,
    )


async def evaluate_problem(
    data: dict[str, Any], mismatch_log: list[str]
) -> tuple[dict[str, Any], list[dict[str, Any]], bool, str]:
    """Execute reference_a and reference_b across all test cases.

    Returns (processed_problem_data, processed_test_cases, is_valid, reason).
    """
    slug = data.get("slug", "unknown")
    ref_a = data.get("reference_a") or data.get("reference_solution") or ""
    ref_b = data.get("reference_b") or ""
    lang_a = data.get("reference_a_lang", "python")
    lang_b = data.get("reference_b_lang", "python")

    # 1. Obtain test cases
    if data.get("generator"):
        try:
            raw_tests = run_test_generator(data["generator"])
        except Exception as e:
            reason = f"Generator execution failed: {e}"
            mismatch_log.append(f"[{slug}] {reason}")
            return data, [], False, reason
    elif data.get("test_cases"):
        raw_tests = data["test_cases"]
    else:
        reason = "No generator or test_cases provided"
        mismatch_log.append(f"[{slug}] {reason}")
        return data, [], False, reason

    # 2. Check test case counts
    num_samples, num_hidden = validate_test_case_distribution(raw_tests)
    if num_samples < 3 or num_hidden < 8:
        # If explicitly not enough, warn but evaluate
        pass

    # 3. Run dual solutions on all tests
    verified_tests: list[dict[str, Any]] = []
    has_mismatch = False
    mismatch_reason = ""

    for idx, tc in enumerate(raw_tests, start=1):
        input_data = str(tc.get("input", "")).rstrip("\n")
        # Ensure input has trailing newline for stdin readers
        input_with_nl = input_data + "\n" if not input_data.endswith("\n") else input_data

        # Run Reference A
        res_a = safe_execute_solution(
            lang=lang_a,
            code=ref_a,
            input_str=input_with_nl,
            time_limit_ms=data.get("time_limit_ms", 2000),
        )
        if res_a.get("status") not in {"passed", "accepted"}:
            has_mismatch = True
            mismatch_reason = f"Reference A failed on test {idx} ({res_a.get('status')}): {res_a.get('stderr') or res_a.get('compile_error')}"
            mismatch_log.append(f"[{slug}] Test {idx}: {mismatch_reason}\nInput: {repr(input_data)}")
            break

        out_a = res_a.get("stdout", "")

        # Run Reference B if provided
        if ref_b.strip():
            res_b = safe_execute_solution(
                lang=lang_b,
                code=ref_b,
                input_str=input_with_nl,
                time_limit_ms=data.get("time_limit_ms", 2000),
            )
            if res_b.get("status") not in {"passed", "accepted"}:
                has_mismatch = True
                mismatch_reason = f"Reference B failed on test {idx} ({res_b.get('status')}): {res_b.get('stderr') or res_b.get('compile_error')}"
                mismatch_log.append(f"[{slug}] Test {idx}: {mismatch_reason}\nInput: {repr(input_data)}")
                break

            out_b = res_b.get("stdout", "")

            # Compare outputs
            if not compare_outputs(out_a, out_b):
                has_mismatch = True
                mismatch_reason = f"Output mismatch on test {idx}: A={repr(normalize_output(out_a))} vs B={repr(normalize_output(out_b))}"
                mismatch_log.append(
                    f"[{slug}] Test {idx} MISMATCH:\n"
                    f"  Input: {repr(input_data)}\n"
                    f"  Out A ({lang_a}): {repr(normalize_output(out_a))}\n"
                    f"  Out B ({lang_b}): {repr(normalize_output(out_b))}\n"
                )
                break
        else:
            # Single reference without B cannot be published under rule 1.1
            has_mismatch = True
            mismatch_reason = "Missing independent reference_b for dual validation"
            mismatch_log.append(f"[{slug}] {mismatch_reason}")
            break

        is_sample = bool(tc.get("is_sample", False) or (idx <= 3 and not tc.get("is_hidden", False)))
        verified_tests.append({
            "ord": idx,
            "input": input_data,
            "expected": normalize_output(out_a),
            "is_sample": is_sample,
            "is_hidden": not is_sample,
            "explanation": tc.get("explanation") or tc.get("explanation_md", ""),
            "weight": tc.get("weight", 1.0),
        })
        time.sleep(0.015)

    is_published = not has_mismatch and len(verified_tests) >= 11 and num_samples >= 3 and num_hidden >= 8
    data["status"] = "published" if is_published else "draft"
    data["reference_solution"] = ref_a
    data["solution_code"] = ref_a
    data["solution_approach"] = data.get("solution_approach") or f"Lời giải chuẩn hóa thuật toán cho bài {slug}."

    return data, verified_tests, is_published, mismatch_reason


async def save_problem_to_db(session: AsyncSession, p: dict[str, Any], test_cases: list[dict[str, Any]]) -> None:
    """Idempotently insert or update code problem and its test cases."""
    slug = p["slug"]

    # Check existing problem
    existing = (await session.execute(
        text("SELECT id FROM code_problems WHERE slug = :slug"), {"slug": slug}
    )).fetchone()

    prob_id = existing[0] if existing else uuid.uuid4()

    statement_md = p.get("statement_md") or p.get("description", "")
    constraints_md = p.get("constraints_md") or p.get("constraints", "")

    if existing:
        await session.execute(
            text("""
                UPDATE code_problems SET
                    title = :title,
                    description_markdown = :desc,
                    statement_md = :stmt,
                    constraints_md = :constr,
                    input_format = :in_fmt,
                    output_format = :out_fmt,
                    difficulty = :diff,
                    language = :lang,
                    supported_languages = :supp_langs,
                    languages_allowed = :supp_langs,
                    starter_code = :starter,
                    solution_code = :sol,
                    reference_solution = :sol,
                    solution_approach = :sol_appr,
                    editorial_md = :editorial,
                    hints = :hints,
                    tags = :tags,
                    topic_tags = :tags,
                    time_limit_ms = :t_limit,
                    memory_limit_mb = :m_limit,
                    module_code = :m_code,
                    week_number = :w_num,
                    status = :status,
                    updated_at = NOW()
                WHERE id = :id
            """),
            {
                "id": prob_id,
                "title": p["title"],
                "desc": statement_md,
                "stmt": statement_md,
                "constr": constraints_md,
                "in_fmt": p.get("input_format", ""),
                "out_fmt": p.get("output_format", ""),
                "diff": p.get("difficulty", "easy"),
                "lang": p.get("language", "python"),
                "supp_langs": json.dumps(p.get("languages_allowed", ["python", "c"])),
                "starter": json.dumps(p.get("starter_code", {})),
                "sol": p.get("reference_solution", ""),
                "sol_appr": p.get("solution_approach", ""),
                "editorial": p.get("editorial_md", ""),
                "hints": json.dumps(p.get("hints", [])),
                "tags": json.dumps(p.get("topic_tags", [])),
                "t_limit": p.get("time_limit_ms", 2000),
                "m_limit": p.get("memory_limit_mb", 256),
                "m_code": p.get("module_code"),
                "w_num": p.get("week_number"),
                "status": p.get("status", "draft"),
            },
        )
    else:
        await session.execute(
            text("""
                INSERT INTO code_problems (
                    id, slug, title, description_markdown, statement_md, constraints_md,
                    input_format, output_format, difficulty, language, supported_languages,
                    languages_allowed, starter_code, solution_code, reference_solution,
                    solution_approach, editorial_md, hints, tags, topic_tags,
                    time_limit_ms, memory_limit_mb, module_code, week_number, order_index, is_sample, status, created_at, updated_at
                ) VALUES (
                    :id, :slug, :title, :desc, :stmt, :constr,
                    :in_fmt, :out_fmt, :diff, :lang, :supp_langs,
                    :supp_langs, :starter, :sol, :sol,
                    :sol_appr, :editorial, :hints, :tags, :tags,
                    :t_limit, :m_limit, :m_code, :w_num, 0, FALSE, :status, NOW(), NOW()
                )
            """),
            {
                "id": prob_id,
                "slug": slug,
                "title": p["title"],
                "desc": statement_md,
                "stmt": statement_md,
                "constr": constraints_md,
                "in_fmt": p.get("input_format", ""),
                "out_fmt": p.get("output_format", ""),
                "diff": p.get("difficulty", "easy"),
                "lang": p.get("language", "python"),
                "supp_langs": json.dumps(p.get("languages_allowed", ["python", "c"])),
                "starter": json.dumps(p.get("starter_code", {})),
                "sol": p.get("reference_solution", ""),
                "sol_appr": p.get("solution_approach", ""),
                "editorial": p.get("editorial_md", ""),
                "hints": json.dumps(p.get("hints", [])),
                "tags": json.dumps(p.get("topic_tags", [])),
                "t_limit": p.get("time_limit_ms", 2000),
                "m_limit": p.get("memory_limit_mb", 256),
                "m_code": p.get("module_code"),
                "w_num": p.get("week_number"),
                "status": p.get("status", "draft"),
            },
        )

    # Recreate test cases if provided
    if test_cases:
        await session.execute(text("DELETE FROM code_test_cases WHERE problem_id = :pid"), {"pid": prob_id})
        for tc in test_cases:
            await session.execute(
                text("""
                    INSERT INTO code_test_cases (
                        id, problem_id, index, ord, input_data, expected_output,
                        is_hidden, is_sample, weight, explanation, explanation_md,
                        sql_setup, time_limit_ms, memory_limit_mb, ignore_order, created_at
                    ) VALUES (
                        :id, :pid, :ord, :ord, :in, :exp,
                        :hidden, :sample, :w, :expl, :expl,
                        :sql, :t_limit, :m_limit, :ign_ord, NOW()
                    )
                """),
                {
                    "id": uuid.uuid4(),
                    "pid": prob_id,
                    "ord": tc["ord"],
                    "in": tc["input"],
                    "exp": tc["expected"],
                    "hidden": tc["is_hidden"],
                    "sample": tc["is_sample"],
                    "w": tc.get("weight", 1.0),
                    "expl": tc.get("explanation", ""),
                    "sql": tc.get("sql_setup"),
                    "t_limit": p.get("time_limit_ms", 2000),
                    "m_limit": p.get("memory_limit_mb", 256),
                    "ign_ord": tc.get("ignore_order", False),
                },
            )


async def main():
    parser = argparse.ArgumentParser(description="Build and validate code problems from YAML definitions.")
    parser.add_argument("--file", type=str, help="Specific YAML file to process")
    parser.add_argument("--category", type=str, help="Specific category directory to process")
    parser.add_argument("--skip-db", action="store_true", help="Only evaluate without writing to database")
    args = parser.parse_args()

    seed_dir = Path(__file__).resolve().parents[1] / "seed_data" / "code_problems"
    if args.file:
        files = [Path(args.file)]
    elif args.category:
        cat_dir = seed_dir / args.category
        files = sorted(list(cat_dir.rglob("*.yaml")))
    else:
        files = sorted(list(seed_dir.rglob("*.yaml"))) if seed_dir.exists() else []

    print(f"=== [CUR-10 BUILD] Bắt đầu xây dựng & kiểm thử {len(files)} bài tập YAML ===")

    mismatch_log: list[str] = []
    published_count = 0
    draft_count = 0
    results: list[dict[str, Any]] = []

    engine = create_async_engine(DATABASE_URL) if not args.skip_db else None

    for yf in files:
        try:
            with yf.open("r", encoding="utf-8") as f:
                data = yaml.safe_load(f)
            if not isinstance(data, dict):
                continue
        except Exception as e:
            mismatch_log.append(f"[{yf.name}] Lỗi đọc YAML: {e}")
            continue

        slug = data.get("slug", yf.stem)
        data, verified_tests, is_valid, reason = await evaluate_problem(data, mismatch_log)

        if is_valid:
            published_count += 1
            print(f" [PUBLISHED] {slug}: {len(verified_tests)} tests (A & B 100% khớp)")
        else:
            draft_count += 1
            print(f" [DRAFT]     {slug}: {reason}")

        results.append({
            "slug": slug,
            "title": data.get("title"),
            "status": data.get("status"),
            "tests_count": len(verified_tests),
            "reason": reason,
        })

        if engine and not args.skip_db:
            async with AsyncSession(engine) as session:
                await save_problem_to_db(session, data, verified_tests)
                await session.commit()
        time.sleep(0.08)

    # Write evidence files
    if mismatch_log:
        MISMATCH_FILE.write_text("\n".join(mismatch_log), encoding="utf-8")
        print(f" -> Đã ghi {len(mismatch_log)} cảnh báo/lỗi vào {MISMATCH_FILE}")
    else:
        MISMATCH_FILE.write_text("Không có lỗi mismatch. 100% bài đạt chuẩn hai lời giải khớp nhau.\n", encoding="utf-8")

    summary_lines = [
        "=== BÁO CÁO XÂY DỰNG KHO BÀI TẬP CUR-10 ===",
        f"Tổng số tệp quét: {len(files)}",
        f"Số bài đạt published (2 lời giải khớp 100%): {published_count}",
        f"Số bài chuyển draft (chưa đạt/lệch đáp án): {draft_count}",
        "",
        "Chi tiết từng bài:",
    ]
    for r in results:
        summary_lines.append(f" - [{r['status'].upper()}] {r['slug']} ({r['title']}) - {r['tests_count']} tests - {r['reason'] or 'OK'}")

    BUILD_SUMMARY_FILE.write_text("\n".join(summary_lines), encoding="utf-8")
    print(f" -> Đã lưu báo cáo tổng hợp vào {BUILD_SUMMARY_FILE}")
    print(f"=== HOÀN TẤT: {published_count} published, {draft_count} draft ===")


if __name__ == "__main__":
    asyncio.run(main())
