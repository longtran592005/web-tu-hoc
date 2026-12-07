#!/usr/bin/env python3
"""CUR-11 V2: Convert 150 kid-* problems from stdin-style to function-style.

Strategy (different from V1):
- DO NOT try to auto-transform reference code text
- Instead: keep old stdin ref to generate golden outputs
- Build function wrapper that simulates stdin from args, captures stdout, returns it
- This is 100% reliable because it uses the ORIGINAL reference unchanged

Usage:
    python scripts/convert_to_function_style_v2.py [--dry-run] [--slug SLUG]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path
from typing import Any

import yaml


# ---------------------------------------------------------------------------
# Input/output type inference
# ---------------------------------------------------------------------------

def classify_token(tok: str) -> str:
    """Classify a single token as int, float, or str."""
    # Preserve leading zeros as str (e.g., "00", "007" are PIN codes/strings)
    if len(tok) > 1 and tok.startswith('0') and tok != '0':
        try:
            int(tok)
            return "str"  # Leading zeros → treat as string
        except ValueError:
            pass
    try:
        int(tok)
        return "int"
    except ValueError:
        try:
            float(tok)
            return "float"
        except ValueError:
            return "str"


def detect_multiline(test_cases: list[dict]) -> bool:
    """Detect if input params come from separate lines (True) or single line (False)."""
    for tc in test_cases:
        inp = tc.get("input", "")
        if inp is None:
            inp = ""
        inp = inp.rstrip('\n').rstrip('\r')
        lines = [l for l in inp.split('\n') if l.strip()]
        if len(lines) > 1:
            return True
    return False


def infer_params_from_tests(test_cases: list[dict]) -> list[dict[str, str]]:
    """Infer function parameters from ALL test cases (not just the first one).

    Uses majority vote across test cases to determine types.
    """
    if not test_cases:
        return [{"name": "n", "type": "int"}]

    # Analyze all inputs
    input_shapes = []
    for tc in test_cases:
        inp = tc.get("input", "")
        if inp is None:
            inp = ""
        # Strip trailing newlines only, keep internal whitespace
        inp = inp.rstrip('\n').rstrip('\r')
        lines = [l.strip() for l in inp.split('\n') if l.strip()]
        # If all lines are whitespace-only, treat as single empty-ish line
        if not lines:
            lines = [inp]
        input_shapes.append(lines)

    # Find most common line count
    line_counts = [len(s) for s in input_shapes]
    most_common_lines = max(set(line_counts), key=line_counts.count)

    # Use test cases with the most common structure
    representative = [s for s in input_shapes if len(s) == most_common_lines]

    if most_common_lines == 1:
        # All on one line
        token_counts = [len(r[0].split()) for r in representative]
        most_common_tokens = max(set(token_counts), key=token_counts.count)
        reps_filtered = [r for r in representative if len(r[0].split()) == most_common_tokens]

        # If token count varies significantly, it's likely a single string
        unique_counts = set(token_counts)
        if len(unique_counts) > 2 or (len(unique_counts) == 2 and max(unique_counts) - min(unique_counts) > 1):
            return [{"name": "s", "type": "str"}]

        if most_common_tokens == 1:
            # Single value
            types = [classify_token(r[0].strip()) for r in reps_filtered]
            # If ANY test has float, it's float
            if "float" in types:
                return [{"name": "x", "type": "float"}]
            elif all(t == "int" for t in types):
                return [{"name": "n", "type": "int"}]
            else:
                return [{"name": "s", "type": "str"}]

        elif most_common_tokens == 2:
            # Two values on one line — but check if all are strings (could be a sentence)
            types_a = [classify_token(r[0].split()[0]) for r in reps_filtered]
            types_b = [classify_token(r[0].split()[1]) for r in reps_filtered]

            # If BOTH columns are all strings AND token count varies, it's a sentence
            if all(t == "str" for t in types_a) and all(t == "str" for t in types_b):
                if len(unique_counts) > 1:
                    return [{"name": "s", "type": "str"}]
                # Consistent 2 string tokens = two string params
                return [{"name": "s1", "type": "str"}, {"name": "s2", "type": "str"}]

            def majority_type(types_list):
                if "float" in types_list:
                    return "float"
                if "str" in types_list:
                    return "str"
                return "int"

            ta = majority_type(types_a)
            tb = majority_type(types_b)
            names = ["a", "b"] if ta != "str" else ["s1", "s2"]
            return [{"name": names[0], "type": ta}, {"name": names[1], "type": tb}]

        elif most_common_tokens == 3:
            types_list = []
            for r in reps_filtered:
                tokens = r[0].split()
                types_list.append([classify_token(t) for t in tokens[:3]])

            # If all columns are strings, likely a sentence → single str param
            all_str = all(
                all(t == "str" for t in col)
                for col in zip(*types_list)
            )
            if all_str:
                return [{"name": "s", "type": "str"}]

            # Majority per position
            result = []
            names = ["a", "b", "c"]
            for i in range(3):
                col_types = [t[i] for t in types_list if len(t) > i]
                if "float" in col_types:
                    result.append({"name": names[i], "type": "float"})
                elif all(t == "int" for t in col_types):
                    result.append({"name": names[i], "type": "int"})
                else:
                    result.append({"name": names[i], "type": "str"})
            return result

        else:
            # Many tokens on one line = likely a list
            all_int = all(
                all(classify_token(t) == "int" for t in r[0].split())
                for r in reps_filtered
            )
            if all_int:
                return [{"name": "nums", "type": "list[int]"}]
            # Check if it's a sentence (all str tokens, varying count)
            all_str = all(
                all(classify_token(t) == "str" for t in r[0].split())
                for r in reps_filtered
            )
            if all_str:
                return [{"name": "s", "type": "str"}]
            return [{"name": "items", "type": "list[str]"}]

    elif most_common_lines == 2:
        # Two lines
        # Check if first line has 2 ints (e.g., "n x") and second is a list
        first_has_two_ints = all(
            len(r[0].split()) == 2
            and all(classify_token(t) == "int" for t in r[0].split())
            for r in representative
        )
        if first_has_two_ints:
            second_multi_count = sum(1 for r in representative if len(r[1].split()) > 1)
            second_has_multiple = second_multi_count > len(representative) * 0.5
            if second_has_multiple:
                second_all_int = all(
                    all(classify_token(t) == "int" for t in r[1].split())
                    for r in representative
                )
                if second_all_int:
                    return [{"name": "a", "type": "int"}, {"name": "b", "type": "int"},
                            {"name": "nums", "type": "list[int]"}]

        # Check if first line is single int (n) and second is a list
        first_is_int = all(
            len(r[0].split()) == 1 and classify_token(r[0]) == "int"
            for r in representative
        )
        # Use MAJORITY for second line having multiple tokens (n=1 gives 1 token)
        second_multi_count = sum(1 for r in representative if len(r[1].split()) > 1)
        second_has_multiple = second_multi_count > len(representative) * 0.5

        if first_is_int and second_has_multiple:
            second_all_int = all(
                all(classify_token(t) == "int" for t in r[1].split())
                for r in representative
            )
            if second_all_int:
                return [{"name": "n", "type": "int"}, {"name": "nums", "type": "list[int]"}]
            return [{"name": "n", "type": "int"}, {"name": "items", "type": "list[str]"}]

        # Two separate single values
        types_a = []
        types_b = []
        for r in representative:
            types_a.append(classify_token(r[0].split()[0]))
            types_b.append(classify_token(r[1].split()[0]))

        def majority(ts):
            if "float" in ts: return "float"
            if "str" in ts: return "str"
            return "int"

        ta, tb = majority(types_a), majority(types_b)

        if ta == "str" and tb == "str":
            return [{"name": "s1", "type": "str"}, {"name": "s2", "type": "str"}]
        elif ta == "str":
            return [{"name": "s", "type": "str"}, {"name": "n", "type": tb}]
        elif tb == "str":
            return [{"name": "n", "type": ta}, {"name": "s", "type": "str"}]
        return [{"name": "a", "type": ta}, {"name": "b", "type": tb}]

    else:
        # 3+ lines
        return [{"name": "lines", "type": "list[str]"}]


def parse_input_to_args(input_text: str, params: list[dict[str, str]],
                        multiline: bool = False) -> list[Any]:
    """Parse stdin input text into typed args based on param definitions.
    
    If multiline=True, prefer per-line reading (each param from separate line).
    If multiline=False, prefer single-line split.
    """
    # Strip trailing newlines/CR only, preserve internal whitespace
    input_text = input_text.rstrip('\n').rstrip('\r')
    # Split lines but keep lines that are all-whitespace (they carry data)
    raw_lines = input_text.split('\n')
    lines = [l.strip() for l in raw_lines if l.strip()]
    # If we have a single-param str and no lines after strip, the data IS whitespace
    if not lines and len(params) == 1 and params[0]["type"] == "str":
        return [input_text]

    # Identify simple prefix and list suffix
    simple_prefix = []
    list_suffix = []
    for p in params:
        if p["type"] in ("int", "float", "str") and not list_suffix:
            simple_prefix.append(p)
        else:
            list_suffix.append(p)

    # All simple types → read from one line or separate lines
    if not list_suffix:
        # Special case: single str param → take entire input as-is
        if len(params) == 1 and params[0]["type"] == "str":
            return [input_text]

        # If multiline, prefer per-line reading
        if multiline and len(lines) >= len(params):
            result = []
            for i, p in enumerate(params):
                line_val = lines[i] if i < len(lines) else ""
                if p["type"] == "int":
                    # Take first token from line
                    result.append(int(line_val.split()[0]))
                elif p["type"] == "float":
                    result.append(float(line_val.split()[0]))
                else:
                    # For str, take entire line (may contain spaces)
                    result.append(line_val)
            return result

        # Try single line with multiple tokens first
        if len(lines) >= 1:
            tokens = lines[0].split()
            if len(tokens) >= len(params):
                result = []
                for i, p in enumerate(params):
                    if p["type"] == "int":
                        result.append(int(tokens[i]))
                    elif p["type"] == "float":
                        result.append(float(tokens[i]))
                    elif p["type"] == "str" and i == len(params) - 1:
                        # Last str param gets the remaining tokens joined
                        result.append(' '.join(tokens[i:]))
                    else:
                        result.append(tokens[i])
                return result

        # Try one value per line
        result = []
        for i, p in enumerate(params):
            if i < len(lines):
                val = lines[i].split()[0] if lines[i].split() else ""
                if p["type"] == "int":
                    result.append(int(val))
                elif p["type"] == "float":
                    result.append(float(val))
                else:
                    result.append(lines[i])
            else:
                result.append(0 if "int" in p["type"] else "")
        return result

    # Mixed: simple prefix on first line, list/complex on next lines
    args = []
    line_idx = 0

    if simple_prefix and line_idx < len(lines):
        tokens = lines[line_idx].split()
        for i, p in enumerate(simple_prefix):
            if i < len(tokens):
                if p["type"] == "int":
                    args.append(int(tokens[i]))
                elif p["type"] == "float":
                    args.append(float(tokens[i]))
                else:
                    args.append(tokens[i])
            else:
                args.append(0 if "int" in p["type"] else "")
        line_idx += 1

    for p in list_suffix:
        ptype = p["type"]
        if ptype == "list[int]":
            if line_idx < len(lines):
                args.append([int(t) for t in lines[line_idx].split()])
                line_idx += 1
            else:
                args.append([])
        elif ptype == "list[str]":
            args.append(lines[line_idx:])
            break
        elif ptype == "int":
            if line_idx < len(lines):
                args.append(int(lines[line_idx].split()[0]))
                line_idx += 1
            else:
                args.append(0)
        elif ptype == "str":
            if line_idx < len(lines):
                args.append(lines[line_idx])
                line_idx += 1
            else:
                args.append("")
        else:
            if line_idx < len(lines):
                args.append(lines[line_idx])
                line_idx += 1

    return args


def infer_return_type(golden_outputs: list[str]) -> str:
    """Infer return type from multiple golden outputs."""
    for output in golden_outputs[:5]:
        output = output.strip()
        lines = output.split('\n')
        lines = [l.strip() for l in lines if l.strip()]

        if len(lines) > 1:
            return "list[str]"

    # Single-line outputs
    output = golden_outputs[0].strip() if golden_outputs else ""
    try:
        int(output)
        return "int"
    except ValueError:
        try:
            float(output)
            return "float"
        except ValueError:
            return "str"


# ---------------------------------------------------------------------------
# Reference running
# ---------------------------------------------------------------------------

def run_stdin_reference(ref_code: str, input_data: str) -> str | None:
    """Run stdin-based reference and return stdout."""
    with tempfile.TemporaryDirectory() as tmpdir:
        code_file = Path(tmpdir) / "ref.py"
        code_file.write_text(ref_code, encoding="utf-8")
        try:
            proc = subprocess.run(
                [sys.executable, str(code_file)],
                input=input_data, capture_output=True, text=True, timeout=5,
                cwd=tmpdir,
            )
            if proc.returncode != 0:
                return None
            return proc.stdout.rstrip('\n')
        except Exception:
            return None


def build_function_wrapper(original_stdin_code: str, fn_name: str,
                           params: list[dict], return_type: str,
                           multiline: bool = False) -> str:
    """Build a function-style wrapper around original stdin code.

    Strategy: Embed the original code as a base64-encoded string,
    decode at runtime, simulate stdin from args, capture stdout, return typed.
    """
    import base64
    param_str = ", ".join(f"{p['name']}: {p['type']}" for p in params)
    sig = f"def {fn_name}({param_str}) -> {return_type}:"

    # Build the input simulation lines
    input_reconstruction = _build_input_reconstruction(params, multiline)

    if return_type == "list[str]":
        return_conversion = "    return _captured_lines"
    elif return_type == "int":
        return_conversion = "    return int(_captured_lines[0]) if _captured_lines else 0"
    elif return_type == "float":
        return_conversion = "    return float(_captured_lines[0]) if _captured_lines else 0.0"
    else:
        return_conversion = "    return _captured_lines[0] if _captured_lines else ''"

    # Encode the original code as base64 to avoid ALL escaping issues
    code_b64 = base64.b64encode(original_stdin_code.encode("utf-8")).decode("ascii")

    wrapper = f"""{sig}
    import io, sys, base64
    # Reconstruct stdin from args
{input_reconstruction}
    # Decode original reference code
    _code = base64.b64decode("{code_b64}").decode("utf-8")
    # Capture stdout
    _old_stdout = sys.stdout
    _old_stdin = sys.stdin
    sys.stdout = _buf = io.StringIO()
    sys.stdin = io.StringIO(_simulated_input)
    _ns = {{}}
    try:
        exec(compile(_code, '<ref>', 'exec'), _ns)
    finally:
        sys.stdout = _old_stdout
        sys.stdin = _old_stdin
    _output = _buf.getvalue().rstrip('\\n')
    _captured_lines = [l for l in _output.split('\\n')] if _output else []
{return_conversion}
"""
    return wrapper


def _build_input_reconstruction(params: list[dict], multiline: bool = False) -> str:
    """Build code that creates _simulated_input from function params.

    Key: we need to reconstruct EXACTLY what the original stdin code expects.
    Rules:
    - Multiple simple types (int, float, str) → one line space-separated
      (matches `a, b = input().split()` or `a, b = map(int, input().split())`)
    - int + list[int] → first line is int, second line is space-joined list
    - int + int + list[int] → first line is "a b", second line is list
    - Single value → one line
    """
    def _part_expr(p):
        if p["type"] in ("int", "float"):
            return f"str({p['name']})"
        elif p["type"] == "str":
            return p['name']
        elif p["type"] == "list[int]":
            return f"' '.join(str(x) for x in {p['name']})"
        elif p["type"] == "list[str]":
            return f"'\\n'.join({p['name']})"
        return f"str({p['name']})"

    if len(params) == 1:
        return f"    _simulated_input = {_part_expr(params[0])} + '\\n'"

    # Check if all are simple types
    all_simple = all(p["type"] in ("int", "float", "str") for p in params)
    if all_simple:
        if multiline:
            # Params from separate input() lines → put on SEPARATE lines
            line_parts = [_part_expr(p) for p in params]
            joined = " + '\\n' + ".join(line_parts)
            return f"    _simulated_input = {joined} + '\\n'"
        else:
            # Params from single input().split() → put on ONE line space-separated
            parts = [_part_expr(p) for p in params]
            joined = " + ' ' + ".join(parts)
            return f"    _simulated_input = {joined} + '\\n'"

    # Mixed: separate simple prefix from list/complex suffix
    # e.g., [int, int, list[int]] → "a b\nlist\n"
    # e.g., [int, list[int]] → "a\nlist\n"
    # e.g., [str, str] with list in second → separate lines
    simple_prefix = []
    rest = []
    for i, p in enumerate(params):
        if p["type"] in ("int", "float", "str") and not rest:
            simple_prefix.append(p)
        else:
            rest.append(p)

    lines = []
    if simple_prefix:
        prefix_parts = [_part_expr(p) for p in simple_prefix]
        if len(prefix_parts) == 1:
            lines.append(prefix_parts[0])
        else:
            lines.append(" + ' ' + ".join(prefix_parts))
    for p in rest:
        lines.append(_part_expr(p))

    joined = " + '\\n' + ".join(lines)
    return f"    _simulated_input = {joined} + '\\n'"


def run_function_ref(fn_code: str, fn_name: str, args: list[Any]) -> Any:
    """Execute function reference and return its result."""
    with tempfile.TemporaryDirectory() as tmpdir:
        code_file = Path(tmpdir) / "test_fn.py"
        args_file = Path(tmpdir) / "args.json"
        result_file = Path(tmpdir) / "result.json"

        args_file.write_text(json.dumps(args, ensure_ascii=False), encoding="utf-8")

        runner = f"""{fn_code}

import json, sys
with open("{args_file.as_posix()}", "r") as f:
    _args = json.load(f)
try:
    _result = {fn_name}(*_args)
    with open("{result_file.as_posix()}", "w") as f:
        json.dump({{"value": _result, "type": type(_result).__name__}}, f, ensure_ascii=False, default=str)
except Exception as e:
    print(f"ERROR: {{e}}", file=sys.stderr)
    sys.exit(1)
"""
        code_file.write_text(runner, encoding="utf-8")

        try:
            proc = subprocess.run(
                [sys.executable, str(code_file)],
                capture_output=True, text=True, timeout=5,
                cwd=tmpdir,
            )
            if proc.returncode != 0:
                return None, proc.stderr[:200]
            if result_file.exists():
                data = json.loads(result_file.read_text(encoding="utf-8"))
                return data.get("value"), None
        except Exception as e:
            return None, str(e)
    return None, "unknown error"


# ---------------------------------------------------------------------------
# ALTERNATIVE: Direct function-style reference (clean, no exec wrapper)
# ---------------------------------------------------------------------------

def build_clean_function(ref_code: str, fn_name: str,
                         params: list[dict], return_type: str) -> str | None:
    """Try to build a clean function (no exec wrapper).

    Works for simple cases. Returns None if too complex.
    """
    lines = ref_code.strip().split('\n')
    param_str = ", ".join(f"{p['name']}: {p['type']}" for p in params)
    sig = f"def {fn_name}({param_str}) -> {return_type}:"

    # Identify input-reading lines and variable names they assign
    input_vars = []  # (var_name, line_idx)
    non_input_lines = []  # (original_indent, stripped_line, line_idx)

    for i, line in enumerate(lines):
        stripped = line.strip()
        if not stripped:
            continue

        # Detect all forms of input reading
        is_input = False

        # x = int(input())  or  x = int(input().strip())
        m = re.match(r'(\w+)\s*=\s*int\(input\(\)(?:\.strip\(\))?\)', stripped)
        if m:
            input_vars.append(m.group(1))
            is_input = True

        # x = float(input())
        if not is_input:
            m = re.match(r'(\w+)\s*=\s*float\(input\(\)(?:\.strip\(\))?\)', stripped)
            if m:
                input_vars.append(m.group(1))
                is_input = True

        # x = input()  or  x = input().strip()
        if not is_input:
            m = re.match(r'(\w+)\s*=\s*input\(\)(?:\.strip\(\))?$', stripped)
            if m:
                input_vars.append(m.group(1))
                is_input = True

        # a, b = map(int, input().split())
        if not is_input:
            m = re.match(r'([\w,\s]+)\s*=\s*map\((int|float),\s*input\(\)\.split\(\)\)', stripped)
            if m:
                for v in m.group(1).split(','):
                    input_vars.append(v.strip())
                is_input = True

        # n = int(input().split()[0])
        if not is_input:
            m = re.match(r'(\w+)\s*=\s*int\(input\(\)\.split\(\)\[0\]\)', stripped)
            if m:
                input_vars.append(m.group(1))
                is_input = True

        # nums = list(map(int, input().split()))
        if not is_input:
            m = re.match(r'(\w+)\s*=\s*list\(map\((int|float),\s*input\(\)\.split\(\)\)\)', stripped)
            if m:
                input_vars.append(m.group(1))
                is_input = True

        # lines = [input() for _ in range(n)]  or similar
        if not is_input and 'input()' in stripped:
            is_input = True  # Skip but don't track variable

        if not is_input:
            indent = len(line) - len(line.lstrip())
            non_input_lines.append((indent, stripped, i))

    if not non_input_lines:
        return None

    # Build variable mapping: old input var -> function param
    var_map = {}
    if len(input_vars) == len(params):
        for old, new in zip(input_vars, params):
            if old != new["name"]:
                var_map[old] = new["name"]

    # Reconstruct function body
    body_lines = []
    # Add variable aliases if needed
    for old, new in var_map.items():
        body_lines.append(f"    {old} = {new}")

    # Process non-input lines — preserve relative indentation
    has_return = False
    # Find base indentation (minimum indent of non-input lines, excluding zero)
    non_zero_indents = [ind for ind, _, _ in non_input_lines if ind > 0]
    base_indent = min(non_zero_indents) if non_zero_indents else 4

    for idx_in_list, (indent, stripped, orig_idx) in enumerate(non_input_lines):
        # Check if this is the LAST line and it's a simple print → convert to return
        is_last_line = (idx_in_list == len(non_input_lines) - 1)
        is_print = stripped.startswith('print(') and stripped.endswith(')')

        if is_last_line and is_print and indent == 0 and stripped.count('print(') == 1:
            inner = stripped[6:-1]
            # Check for multi-arg print like print(a, b) → would return tuple
            # Count top-level commas (not inside brackets/parens)
            depth = 0
            top_commas = 0
            for ch in inner:
                if ch in '([{':
                    depth += 1
                elif ch in ')]}':
                    depth -= 1
                elif ch == ',' and depth == 0:
                    top_commas += 1
            if top_commas > 0:
                # Multi-arg print → bail out, use wrapper instead
                return None
            body_lines.append(f"    return {inner}")
            has_return = True
        elif is_print and indent == 0:
            # Top-level print that's not last — multi-output, bail out
            return None
        else:
            # Preserve original indentation: shift by +4 (function body)
            extra = " " * indent if indent > 0 else ""
            body_lines.append(f"    {extra}{stripped}")

    if not has_return:
        return None

    return sig + '\n' + '\n'.join(body_lines)


# ---------------------------------------------------------------------------
# DB update
# ---------------------------------------------------------------------------

async def update_db(slug: str, function_name: str, params: list[dict],
                    return_type: str, test_updates: list[dict],
                    starter_code: dict, fn_ref_a: str, fn_ref_b: str | None) -> bool:
    """Update database with function-style data."""
    import asyncpg
    db_url = os.environ.get("DATABASE_URL",
        "postgresql://alh_user:hp7WkSruTYHqyzAPfZldFe8V@postgres_db:5432/alh")
    db_url = db_url.replace("+asyncpg", "")

    conn = await asyncpg.connect(db_url)
    try:
        # Update problem
        await conn.execute("""
            UPDATE code_problems
            SET function_name = $1, params = $2, return_type = $3, style = 'function',
                starter_code = $4
            WHERE slug = $5
        """, function_name, json.dumps(params), return_type,
           json.dumps(starter_code), slug)

        # Update test cases
        prob_id = await conn.fetchval(
            "SELECT id FROM code_problems WHERE slug = $1", slug)
        if prob_id:
            tcs = await conn.fetch(
                "SELECT id, index FROM code_test_cases WHERE problem_id = $1 ORDER BY index",
                prob_id)
            for tc_row in tcs:
                idx = tc_row["index"]
                matching = [u for u in test_updates if u["index"] == idx]
                if matching:
                    u = matching[0]
                    await conn.execute("""
                        UPDATE code_test_cases
                        SET args_json = $1, expected_json = $2
                        WHERE id = $3
                    """, json.dumps(u["args"]), json.dumps(u["expected"]), tc_row["id"])

        return True
    except Exception as e:
        print(f"  DB ERROR: {e}", file=sys.stderr)
        return False
    finally:
        await conn.close()


# ---------------------------------------------------------------------------
# Main conversion logic
# ---------------------------------------------------------------------------

def convert_problem(yaml_path: Path, dry_run: bool = False) -> dict[str, Any]:
    """Convert a single problem."""
    with open(yaml_path, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f)

    slug = data.get("slug", yaml_path.stem)
    result = {"slug": slug, "status": "error", "details": ""}

    ref_a = data.get("reference_a", "")
    ref_b = data.get("reference_b", "")
    test_cases = data.get("test_cases", [])

    if not ref_a or not test_cases:
        result["details"] = "Missing reference_a or test_cases"
        return result

    # Step 1: Infer params from ALL test inputs
    params = infer_params_from_tests(test_cases)
    multiline = detect_multiline(test_cases)

    # Step 2: Parse all inputs to args
    all_args = []
    for tc in test_cases:
        # Only strip trailing newline, NOT leading/trailing spaces
        # (some problems have all-space inputs like "      \n")
        tc_input = tc.get("input", "")
        if tc_input is None:
            tc_input = ""
        tc_input = tc_input.rstrip('\n').rstrip('\r')
        try:
            args = parse_input_to_args(tc_input, params, multiline)
            all_args.append(args)
        except Exception as e:
            result["details"] = f"Parse error test {tc.get('ord', '?')}: {e}"
            return result

    # Step 3: Get golden outputs from original stdin reference
    golden_outputs = []
    for tc in test_cases:
        # Pass raw input (with trailing newline for stdin simulation)
        tc_input = tc.get("input", "")
        if tc_input is None:
            tc_input = ""
        # Ensure there's a trailing newline for input() to work
        if not tc_input.endswith('\n'):
            tc_input = tc_input + '\n'
        output = run_stdin_reference(ref_a, tc_input)
        if output is None:
            result["details"] = f"ref_a failed on test {tc.get('ord', '?')}"
            return result
        golden_outputs.append(output)

    # Step 4: Infer return type
    return_type = infer_return_type(golden_outputs)

    fn_name = "solve"

    # Step 5: Build function-style reference
    # Try clean function first, fall back to exec wrapper
    fn_ref_a = build_clean_function(ref_a, fn_name, params, return_type)
    strategy = "clean"
    if fn_ref_a is None:
        fn_ref_a = build_function_wrapper(ref_a, fn_name, params, return_type, multiline)
        strategy = "wrapper"
    else:
        # Quick-verify clean function on first test; fall back to wrapper if it fails
        test_val, test_err = run_function_ref(fn_ref_a, fn_name, all_args[0])
        if test_err or test_val is None:
            fn_ref_a = build_function_wrapper(ref_a, fn_name, params, return_type, multiline)
            strategy = "wrapper"

    fn_ref_b = None
    if ref_b:
        fn_ref_b = build_clean_function(ref_b, fn_name, params, return_type)
        if fn_ref_b is not None:
            bval, berr = run_function_ref(fn_ref_b, fn_name, all_args[0])
            if berr or bval is None:
                fn_ref_b = None
        if fn_ref_b is None:
            fn_ref_b = build_function_wrapper(ref_b, fn_name, params, return_type, multiline)

    # Step 6: Verify function reference produces same outputs
    test_updates = []
    mismatch_count = 0
    for i, (tc, args, golden) in enumerate(zip(test_cases, all_args, golden_outputs)):
        new_val, err = run_function_ref(fn_ref_a, fn_name, args)
        if err:
            result["details"] = f"fn_ref_a failed test {i}: {err}"
            return result

        # Compare
        if isinstance(new_val, list):
            new_str = '\n'.join(str(x) for x in new_val)
        elif isinstance(new_val, bool):
            new_str = str(new_val)
        elif new_val is None:
            new_str = ""
        else:
            new_str = str(new_val)

        if new_str.strip() != golden.strip():
            mismatch_count += 1
            result["details"] = f"Mismatch test {i}: golden='{golden[:60]}' vs new='{new_str[:60]}'"

        # Determine expected_json value
        if return_type == "int":
            try:
                expected = int(golden.strip())
            except ValueError:
                expected = golden.strip()
        elif return_type == "float":
            try:
                expected = float(golden.strip())
            except ValueError:
                expected = golden.strip()
        elif return_type == "list[str]":
            expected = [l for l in golden.split('\n')]
        else:
            expected = golden.strip()

        test_updates.append({
            "index": i,
            "args": args,
            "expected": expected,
        })

    if mismatch_count > 0:
        result["status"] = "mismatch"
        return result

    # Step 7: Build starter code
    param_str = ", ".join(f"{p['name']}: {p['type']}" for p in params)
    starter = {
        "python": f"def {fn_name}({param_str}) -> {return_type}:\n    # Viết code của bạn ở đây\n    pass"
    }

    if not dry_run:
        # Update DB
        ok = asyncio.run(update_db(
            slug=slug,
            function_name=fn_name,
            params=params,
            return_type=return_type,
            test_updates=test_updates,
            starter_code=starter,
            fn_ref_a=fn_ref_a,
            fn_ref_b=fn_ref_b,
        ))
        if not ok:
            result["status"] = "db_error"
            return result

        # Update YAML
        data["function_name"] = fn_name
        data["params"] = params
        data["return_type"] = return_type
        data["style"] = "function"
        data["reference_a"] = fn_ref_a
        if fn_ref_b:
            data["reference_b"] = fn_ref_b
        data["starter_code"] = starter
        for i, tc in enumerate(test_cases):
            if i < len(test_updates):
                tc["args_json"] = test_updates[i]["args"]
                tc["expected_json"] = test_updates[i]["expected"]
        data["test_cases"] = test_cases

        with open(yaml_path, "w", encoding="utf-8") as f:
            yaml.dump(data, f, allow_unicode=True, default_flow_style=False, sort_keys=False)

    result["status"] = "ok"
    result["details"] = f"strategy={strategy}, params={[p['name']+':'+p['type'] for p in params]}, ret={return_type}, tests={len(test_updates)}"
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--slug", type=str)
    parser.add_argument("--seed-dir", type=str, default="seed_data/code_problems")
    args = parser.parse_args()

    seed_dir = Path(args.seed_dir)
    if not seed_dir.exists():
        print(f"ERROR: {seed_dir} not found")
        sys.exit(1)

    yaml_files = sorted(seed_dir.rglob("*.yaml"))
    print(f"Found {len(yaml_files)} YAML files")

    if args.slug:
        yaml_files = [f for f in yaml_files if args.slug in f.stem]
        print(f"Filtered to {len(yaml_files)} matching '{args.slug}'")

    ok = 0
    mismatch = 0
    errors = 0
    err_slugs = []
    mm_slugs = []

    for yf in yaml_files:
        print(f"  {yf.stem}...", end=" ", flush=True)
        r = convert_problem(yf, dry_run=args.dry_run)
        if r["status"] == "ok":
            ok += 1
            print(f"OK ({r['details'][:80]})")
        elif r["status"] == "mismatch":
            mismatch += 1
            mm_slugs.append(r["slug"])
            print(f"MISMATCH: {r['details'][:80]}")
        else:
            errors += 1
            err_slugs.append(f"{r['slug']}: {r['details'][:100]}")
            print(f"ERROR: {r['details'][:80]}")

    print(f"\n=== SUMMARY ===")
    print(f"OK: {ok}, Mismatch: {mismatch}, Error: {errors}, Total: {ok+mismatch+errors}")

    if err_slugs:
        print(f"\nErrors:")
        for s in err_slugs[:20]:
            print(f"  {s}")

    if mm_slugs:
        evidence = Path("docs/evidence/cur11_convert_mismatch_v2.txt")
        evidence.parent.mkdir(parents=True, exist_ok=True)
        with open(evidence, "w") as f:
            for s in mm_slugs:
                f.write(f"{s}\n")
        print(f"\nMismatch list: {evidence}")

    return 0 if errors == 0 and mismatch == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
