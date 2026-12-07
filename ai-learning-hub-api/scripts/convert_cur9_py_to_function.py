"""Convert the 6 CUR-9 py-* problems to proper function-style (params, return_type, args_json, expected_json)."""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.judge.runner import execute_function_test_case
from scripts.seed_cur9_problems import PROBLEMS_DATA

DB_URL = "postgresql+asyncpg://alh_user:hp7WkSruTYHqyzAPfZldFe8V@localhost:5433/alh"

PY_SPECS = {
    "py-two-sum": {
        "params": [{"name": "nums", "type": "list[int]"}, {"name": "target", "type": "int"}],
        "return_type": "list[int]",
        "starter": "def solve(nums: list[int], target: int) -> list[int]:\n    # Viết code của bạn ở đây\n    pass",
        "parse_args": lambda inp: [
            [int(x) for x in inp.splitlines()[0].split()] if inp.splitlines()[0].strip() else [],
            int(inp.splitlines()[1].strip()),
        ],
        "parse_exp": lambda exp: [int(x) for x in exp.split()] if exp.strip() else [],
    },
    "py-palindrome-str": {
        "params": [{"name": "s", "type": "str"}],
        "return_type": "bool",
        "starter": "def solve(s: str) -> bool:\n    # Viết code của bạn ở đây\n    pass",
        "parse_args": lambda inp: [inp.rstrip("\r\n")],
        "parse_exp": lambda exp: exp.strip().lower() == "true",
    },
    "py-valid-parentheses": {
        "params": [{"name": "s", "type": "str"}],
        "return_type": "bool",
        "starter": "def solve(s: str) -> bool:\n    # Viết code của bạn ở đây\n    pass",
        "parse_args": lambda inp: [inp.rstrip("\r\n")],
        "parse_exp": lambda exp: exp.strip().lower() == "true",
    },
    "py-merge-sorted-lists": {
        "params": [{"name": "list1", "type": "list[int]"}, {"name": "list2", "type": "list[int]"}],
        "return_type": "list[int]",
        "starter": "def solve(list1: list[int], list2: list[int]) -> list[int]:\n    # Viết code của bạn ở đây\n    pass",
        "parse_args": lambda inp: [
            [int(x) for x in (inp.splitlines()[0] if len(inp.splitlines()) > 0 else "").split()],
            [int(x) for x in (inp.splitlines()[1] if len(inp.splitlines()) > 1 else "").split()],
        ],
        "parse_exp": lambda exp: [int(x) for x in exp.split()] if exp.strip() else [],
    },
    "py-fibonacci-dp": {
        "params": [{"name": "n", "type": "int"}],
        "return_type": "int",
        "starter": "def solve(n: int) -> int:\n    # Viết code của bạn ở đây\n    pass",
        "parse_args": lambda inp: [int(inp.strip())],
        "parse_exp": lambda exp: int(exp.strip()),
    },
    "py-coin-change": {
        "params": [{"name": "coins", "type": "list[int]"}, {"name": "amount", "type": "int"}],
        "return_type": "int",
        "starter": "def solve(coins: list[int], amount: int) -> int:\n    # Viết code của bạn ở đây\n    pass",
        "parse_args": lambda inp: [
            [int(x) for x in inp.splitlines()[0].split()] if inp.splitlines()[0].strip() else [],
            int(inp.splitlines()[1].strip()),
        ],
        "parse_exp": lambda exp: int(exp.strip()),
    },
}


async def main() -> None:
    engine = create_async_engine(DB_URL)
    async with engine.begin() as conn:
        for p in PROBLEMS_DATA:
            slug = p["slug"]
            if slug not in PY_SPECS:
                continue
            spec = PY_SPECS[slug]
            ref_code = p["reference_solution"]
            starter_json = json.dumps({"python": spec["starter"]}, ensure_ascii=False)
            params_json = json.dumps(spec["params"], ensure_ascii=False)

            # Validate all test cases before DB update
            tcs = p["test_cases"]
            parsed_tcs = []
            for tc in tcs:
                args = spec["parse_args"](tc["input"])
                exp = spec["parse_exp"](tc["expected"])
                res = execute_function_test_case(
                    "python", ref_code, "solve", args, exp, return_type=spec["return_type"]
                )
                assert res["status"] == "accepted", f"{slug} ord={tc['ord']} failed: {res}"
                parsed_tcs.append((tc["ord"], args, exp))

            await conn.execute(
                text(
                    "UPDATE code_problems "
                    "SET style = 'function', function_name = 'solve', "
                    "params = CAST(:params AS jsonb), return_type = :ret, "
                    "starter_code = CAST(:sc AS jsonb), "
                    "supported_languages = CAST('[\"python\"]' AS jsonb) "
                    "WHERE slug = :slug"
                ),
                {
                    "params": params_json,
                    "ret": spec["return_type"],
                    "sc": starter_json,
                    "slug": slug,
                },
            )
            pid = await conn.scalar(text("SELECT id FROM code_problems WHERE slug = :s"), {"s": slug})
            for ord_idx, args, exp in parsed_tcs:
                await conn.execute(
                    text(
                        "UPDATE code_test_cases "
                        "SET args_json = CAST(:aj AS jsonb), expected_json = CAST(:ej AS jsonb) "
                        "WHERE problem_id = :pid AND index = :idx"
                    ),
                    {
                        "aj": json.dumps(args, ensure_ascii=False),
                        "ej": json.dumps(exp, ensure_ascii=False),
                        "pid": pid,
                        "idx": ord_idx,
                    },
                )
            print(f"  [OK] {slug}: converted to function style ({len(parsed_tcs)}/{len(parsed_tcs)} Accepted)")

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
