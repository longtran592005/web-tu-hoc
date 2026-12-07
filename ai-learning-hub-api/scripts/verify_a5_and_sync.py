"""Sync clean YAML solutions/metadata to DB and verify A5 golden output preservation.

For EVERY old test case of all 150 problems:
- Runs the new reference_solution through execute_function_test_case()
- Converts return value according to old print rule:
  - list[str] -> '\\n'.join(val)
  - float -> match formatting or numeric tolerance
  - other -> str(val)
- Compares against old expected_output in DB
- Any problem with a mismatch -> status = 'draft' (otherwise 'published')
- Saves evidence to docs/evidence/cur11_convert_mismatch.txt and docs/evidence/cur11a2_kid34_arr04.txt
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
import yaml
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.judge.runner import execute_function_test_case

DB_URL = "postgresql+asyncpg://alh_user:hp7WkSruTYHqyzAPfZldFe8V@localhost:5433/alh"


def _to_old_print(val: object) -> str:
    if isinstance(val, list):
        return "\n".join(str(x) for x in val)
    return str(val)


def _outputs_match(new_val: object, old_expected: str, return_type: str) -> bool:
    old_norm = (old_expected or "").strip()
    if return_type == "list[str]" and isinstance(new_val, list):
        new_norm = "\n".join(str(x).rstrip() for x in new_val).strip()
        old_lines = "\n".join(l.rstrip() for l in old_norm.splitlines()).strip()
        return new_norm == old_lines
    if return_type == "float":
        try:
            return abs(float(new_val) - float(old_norm)) <= 1e-6  # type: ignore[arg-type]
        except Exception:
            return str(new_val).strip() == old_norm
    return _to_old_print(new_val).strip() == old_norm


async def main() -> None:
    Path("docs/evidence").mkdir(parents=True, exist_ok=True)
    engine = create_async_engine(DB_URL)
    yamls = sorted(Path("seed_data/code_problems").rglob("*.yaml"))

    # 1. Sync YAML -> DB (reference_solution, solution_code, starter_code, and kid-loop-34/kid-arr-04 metadata)
    async with engine.begin() as conn:
        for yp in yamls:
            d = yaml.safe_load(yp.read_text(encoding="utf-8"))
            slug = d["slug"]
            ref_a = d.get("reference_a", "")
            sol_json = json.dumps({"python": ref_a}, ensure_ascii=False)
            starter_json = json.dumps(d.get("starter_code", {}), ensure_ascii=False)
            await conn.execute(
                text(
                    "UPDATE code_problems "
                    "SET reference_solution = :ref, solution_code = CAST(:sol AS jsonb), "
                    "starter_code = CAST(:sc AS jsonb) "
                    "WHERE slug = :slug"
                ),
                {"ref": ref_a, "sol": sol_json, "sc": starter_json, "slug": slug},
            )
            # Sync test cases (1-based index in DB matches 0-based enumerate + 1 in YAML)
            pid = await conn.scalar(
                text("SELECT id FROM code_problems WHERE slug = :s"), {"s": slug}
            )
            if pid:
                for idx_1, tc_y in enumerate(d.get("test_cases", []), start=1):
                    if "args_json" in tc_y and "expected_json" in tc_y:
                        await conn.execute(
                            text(
                                "UPDATE code_test_cases "
                                "SET args_json = CAST(:aj AS jsonb), expected_json = CAST(:ej AS jsonb) "
                                "WHERE problem_id = :pid AND index = :idx"
                            ),
                            {
                                "aj": json.dumps(tc_y["args_json"], ensure_ascii=False),
                                "ej": json.dumps(tc_y["expected_json"], ensure_ascii=False),
                                "pid": pid,
                                "idx": idx_1,
                            },
                        )

            if slug in ("kid-loop-34-decimal-to-binary", "kid-arr-04-average-elements"):
                ret_t = "str" if slug == "kid-loop-34-decimal-to-binary" else "float"
                await conn.execute(
                    text(
                        "UPDATE code_problems SET statement_md = :sm, output_format = :of, "
                        "return_type = :rt WHERE slug = :slug"
                    ),
                    {
                        "sm": d.get("statement_md", ""),
                        "of": d.get("output_format", ""),
                        "rt": ret_t,
                        "slug": slug,
                    },
                )

    # 2. Verify A5 across all 150 problems and all their test cases in DB
    passed_problems = 0
    mismatched_problems: list[tuple[str, int, str]] = []
    kid34_04_lines: list[str] = ["=== CUR-11a2: kid-loop-34 & kid-arr-04 RE-JUDGE ==="]

    async with engine.begin() as conn:
        probs = (
            await conn.execute(
                text(
                    "SELECT id, slug, function_name, return_type, reference_solution, status "
                    "FROM code_problems WHERE slug LIKE 'kid-%' ORDER BY slug"
                )
            )
        ).mappings().all()

        for p in probs:
            slug = p["slug"]
            fn_name = p["function_name"] or "solve"
            ret_type = p["return_type"] or "str"
            ref_code = p["reference_solution"] or ""

            tcs = (
                await conn.execute(
                    text(
                        "SELECT index, input_data, expected_output, args_json, expected_json "
                        "FROM code_test_cases WHERE problem_id = :pid ORDER BY index"
                    ),
                    {"pid": p["id"]},
                )
            ).mappings().all()

            prob_mismatches: list[str] = []
            tc_passed = 0
            for tc in tcs:
                args = tc["args_json"]
                if isinstance(args, str):
                    args = json.loads(args)
                exp_json = tc["expected_json"]
                if isinstance(exp_json, str) and ret_type in ("int", "float", "list[int]", "list[str]"):
                    try:
                        exp_json = json.loads(exp_json)
                    except Exception:
                        pass

                res = execute_function_test_case(
                    "python", ref_code, fn_name, args or [], exp_json, return_type=ret_type
                )
                if res.get("status") != "accepted":
                    prob_mismatches.append(
                        f"tc#{tc['index']} harness={res.get('status')} val={res.get('result_value')!r} exp_json={exp_json!r}"
                    )
                    continue
                if not _outputs_match(res.get("result_value"), tc["expected_output"] or "", ret_type):
                    prob_mismatches.append(
                        f"tc#{tc['index']} old_mismatch new={res.get('result_value')!r} old_exp={tc['expected_output']!r}"
                    )
                    continue
                tc_passed += 1

            if prob_mismatches:
                mismatched_problems.append((slug, len(tcs), "; ".join(prob_mismatches[:3])))
                await conn.execute(
                    text("UPDATE code_problems SET status = 'draft' WHERE id = :pid"),
                    {"pid": p["id"]},
                )
                new_status = "draft"
            else:
                passed_problems += 1
                await conn.execute(
                    text("UPDATE code_problems SET status = 'published' WHERE id = :pid"),
                    {"pid": p["id"]},
                )
                new_status = "published"

            if slug in ("kid-loop-34-decimal-to-binary", "kid-arr-04-average-elements"):
                kid34_04_lines.append(
                    f"{slug}: status={new_status}, passed={tc_passed}/{len(tcs)}, return_type={ret_type}"
                )

    await engine.dispose()

    mismatch_lines = [
        "=== CUR-11 A5 GOLDEN OUTPUT PRESERVATION CHECK ===",
        f"Total problems checked: {passed_problems + len(mismatched_problems)}",
        f"Passed (100% test cases match): {passed_problems}",
        f"Mismatched (set to draft): {len(mismatched_problems)}",
    ]
    for slug, total_tc, reason in mismatched_problems:
        mismatch_lines.append(f"  - {slug} ({total_tc} tests): {reason}")

    Path("docs/evidence/cur11_convert_mismatch.txt").write_text(
        "\n".join(mismatch_lines) + "\n", encoding="utf-8"
    )
    Path("docs/evidence/cur11a2_kid34_arr04.txt").write_text(
        "\n".join(kid34_04_lines) + "\n", encoding="utf-8"
    )
    print("\n".join(mismatch_lines))
    print("\n".join(kid34_04_lines))


if __name__ == "__main__":
    asyncio.run(main())
