"""Unwrap base64+exec wrapper solutions in YAML files into pure def solve(...) functions.

Validates every rewritten reference_a and reference_b against all test cases in the YAML
using the real function-style harness (execute_function_test_case).
"""

from __future__ import annotations

import ast
import base64
import re
import sys
from pathlib import Path
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.judge.runner import execute_function_test_case


def _extract_b64_code(src: str) -> str | None:
    m = re.search(r'base64\.b64decode\("([^"]+)"\)', src)
    if not m:
        return None
    return base64.b64decode(m.group(1)).decode("utf-8")


def _extract_sig(src: str) -> tuple[str, list[tuple[str, str]], str]:
    m = re.search(r"def (\w+)\(([^)]*)\)\s*->\s*([^\s:]+):", src)
    if not m:
        return "solve", [], "str"
    fn_name = m.group(1)
    params_raw = m.group(2).strip()
    ret_type = m.group(3).strip()
    params: list[tuple[str, str]] = []
    if params_raw:
        for part in params_raw.split(","):
            part = part.strip()
            if ":" in part:
                n, t = part.split(":", 1)
                params.append((n.strip(), t.strip()))
            else:
                params.append((part, "str"))
    return fn_name, params, ret_type


def _has_input_call(code: str) -> bool:
    return "input(" in code or "sys.stdin" in code


def _replace_input_lines(orig: str, params: list[tuple[str, str]], sim_expr: str) -> str:
    """Replace input() / sys.stdin reading at top of orig using param names."""
    lines = orig.splitlines()
    param_names = [p[0] for p in params]
    param_types = [p[1] for p in params]

    # Count how many lines at top read input() or sys.stdin
    new_lines: list[str] = []
    param_idx = 0

    # Special case: sys.stdin.read().splitlines() or sys.stdin.read().split()
    joined = "\n".join(lines)
    if "sys.stdin.read" in joined:
        # e.g., lines = sys.stdin.read().splitlines()
        out = []
        for ln in lines:
            if "import sys" in ln:
                continue
            m_read = re.match(r"^(\w+)\s*=\s*sys\.stdin\.read\(\)\.splitlines\(\)", ln.strip())
            if m_read and len(params) == 1 and param_types[0] == "list[str]":
                out.append(f"{m_read.group(1)} = {param_names[0]}")
                continue
            out.append(ln)
        return "\n".join(out)

    i = 0
    while i < len(lines):
        ln = lines[i]
        stripped = ln.strip()
        if not stripped or stripped.startswith("#"):
            new_lines.append(ln)
            i += 1
            continue

        if "input(" not in stripped:
            new_lines.append(ln)
            i += 1
            continue

        # Pattern 1: a, b = map(int, input().split()) or x, y, z = ...
        m_unpack = re.match(r"^([a-zA-Z_]\w*(?:\s*,\s*[a-zA-Z_]\w*)+)\s*=\s*.*input\(\)", stripped)
        if m_unpack:
            vars_lhs = [v.strip() for v in m_unpack.group(1).split(",")]
            if param_idx + len(vars_lhs) <= len(param_names):
                rhs = ", ".join(param_names[param_idx : param_idx + len(vars_lhs)])
                new_lines.append(f"{', '.join(vars_lhs)} = {rhs}")
                param_idx += len(vars_lhs)
                i += 1
                continue

        # Pattern 2: a = list(map(int, input().split())) or a = [int(x) for x in input().split()]
        m_list = re.match(
            r"^([a-zA-Z_]\w*)\s*=\s*(?:list\(map\([^)]+,\s*input\(\)\.split\(\)\)\)|\[.*input\(\)\.split\(\).*\]|input\(\)\.split\(\))",
            stripped,
        )
        if m_list:
            var_lhs = m_list.group(1)
            # Find next list param
            while param_idx < len(param_types) and not param_types[param_idx].startswith("list["):
                param_idx += 1
            if param_idx < len(param_names):
                new_lines.append(f"{var_lhs} = {param_names[param_idx]}")
                param_idx += 1
                i += 1
                continue

        # Pattern 3: single var = int(input()...) or float(input()...) or input().strip() or input()
        m_single = re.match(r"^([a-zA-Z_]\w*)\s*=\s*(.+input\(\).*)$", stripped)
        if m_single and param_idx < len(param_names):
            var_lhs = m_single.group(1)
            rhs_expr = m_single.group(2).strip()
            p_name, p_type = params[param_idx]
            # If original read string (not wrapped in int()/float()) but param is int, convert via str()
            if p_type == "int" and not re.match(r"^(?:int|float)\s*\(", rhs_expr):
                new_lines.append(f"{var_lhs} = str({p_name})")
            elif var_lhs != p_name:
                new_lines.append(f"{var_lhs} = {p_name}")
            param_idx += 1
            i += 1
            continue

        # Fallback: couldn't cleanly replace this input() line
        return orig

    return "\n".join(new_lines)


def _convert_prints_to_return(code_body: str, ret_type: str) -> str:
    """Transform print(...) calls into _out collection + return."""
    tree = ast.parse(code_body)

    # Check if there is any print() inside a loop or multiple sequential prints
    # We'll use a clean universal AST approach that collects printed lines into _out:
    # For each print(a, b, ..., sep=..., end=...):
    #   build string expression and append/write to _out
    # Wait: for clean single-return functions (no loops, print only at end or in if/else),
    # let's check if we can directly replace `print(expr)` with `return <cast>(expr)`!
    has_loop = any(isinstance(n, (ast.For, ast.While)) for n in ast.walk(tree))
    has_exit = any(
        isinstance(n, ast.Call)
        and (
            (isinstance(n.func, ast.Name) and n.func.id == "exit")
            or (isinstance(n.func, ast.Attribute) and n.func.attr == "exit")
        )
        for n in ast.walk(tree)
    )

    lines = code_body.splitlines()

    if not has_loop and not has_exit and ret_type in ("int", "float", "str", "bool"):
        # Check if every print() is a simple single-line statement with 1 arg and no end=/sep=
        print_count = sum(
            1
            for n in ast.walk(tree)
            if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "print"
        )
        if print_count >= 1:
            # Replace simple `print(X)` statements cleanly
            new_lines = []
            ok = True
            for ln in lines:
                s = ln.strip()
                indent = ln[: len(ln) - len(ln.lstrip())]
                if s.startswith("print(") and s.endswith(")"):
                    inner = s[6:-1].strip()
                    try:
                        call_node = ast.parse(s).body[0].value  # type: ignore[attr-defined]
                        if isinstance(call_node, ast.Call) and not call_node.keywords:
                            if len(call_node.args) == 1 and isinstance(call_node.args[0], ast.Starred):
                                star_src = ast.get_source_segment(s, call_node.args[0].value) or ""
                                new_lines.append(f"{indent}return ' '.join(map(str, {star_src}))")
                                continue
                            if len(call_node.args) == 1:
                                arg_src = ast.get_source_segment(s, call_node.args[0]) or inner
                                if ret_type == "int":
                                    new_lines.append(f"{indent}return int({arg_src})")
                                elif ret_type == "float":
                                    new_lines.append(f"{indent}return float({arg_src})")
                                else:
                                    new_lines.append(f"{indent}return str({arg_src})")
                                continue
                            elif len(call_node.args) > 1 and ret_type == "str":
                                parts = [ast.get_source_segment(s, a) for a in call_node.args]
                                new_lines.append(
                                    f"{indent}return ' '.join(str(_x) for _x in ({', '.join(parts)}))"  # type: ignore[arg-type]
                                )
                                continue
                    except Exception:
                        ok = False
                new_lines.append(ln)
            if ok:
                res_code = "\n".join(new_lines)
                if "print(" not in res_code:
                    return res_code

    # General pure-Python print collector (no io/exec/base64/input!)
    # Replace `print(...)` with `_alh_print(...)` helper defined locally, and `sys.exit()`/`exit()` with `return ...`
    helper = (
        "_out_buf = []\n"
        "def _alh_print(*args, sep=' ', end='\\n'):\n"
        "    _out_buf.append(sep.join(str(a) for a in args) + end)\n"
    )
    # Replace print( -> _alh_print( safely via regex on word boundary, and exit()/sys.exit() -> raise _AlhDone()
    body = re.sub(r"\bprint\s*\(", "_alh_print(", code_body)
    body = re.sub(r"\b(?:sys\.)?exit\s*\([^)]*\)", "raise StopIteration()", body)
    body = re.sub(r"^\s*import\s+sys\s*$", "", body, flags=re.MULTILINE)

    if "StopIteration" in body:
        indented = "\n".join("    " + ln for ln in body.splitlines())
        body = f"try:\n{indented}\nexcept StopIteration:\n    pass"

    if ret_type == "list[str]":
        tail = "_res = ''.join(_out_buf).rstrip('\\n')\nreturn _res.split('\\n') if _res else []"
    elif ret_type == "int":
        tail = "_res = ''.join(_out_buf).strip()\nreturn int(_res.splitlines()[0]) if _res else 0"
    elif ret_type == "float":
        tail = "_res = ''.join(_out_buf).strip()\nreturn float(_res.splitlines()[0]) if _res else 0.0"
    else:
        tail = "_res = ''.join(_out_buf).rstrip('\\n')\nreturn _res.splitlines()[0] if _res else ''"

    return helper + body + "\n" + tail


def unwrap_one(wrapper_src: str) -> str | None:
    fn_name, params, ret_type = _extract_sig(wrapper_src)
    orig = _extract_b64_code(wrapper_src)
    if orig is None:
        return None
    sim_m = re.search(r"_simulated_input\s*=\s*(.+)", wrapper_src)
    sim_expr = sim_m.group(1) if sim_m else ""

    replaced = _replace_input_lines(orig, params, sim_expr)
    if _has_input_call(replaced):
        return None

    body = _convert_prints_to_return(replaced, ret_type)
    sig_params = ", ".join(f"{n}: {t}" for n, t in params)
    indented_body = "\n".join("    " + ln if ln.strip() else "" for ln in body.splitlines())
    return f"def {fn_name}({sig_params}) -> {ret_type}:\n{indented_body}\n"


def main() -> None:
    yamls = sorted(Path("seed_data/code_problems").rglob("*.yaml"))
    rewritten_files = 0
    failed: list[tuple[str, str, str]] = []

    for yp in yamls:
        data = yaml.safe_load(yp.read_text(encoding="utf-8"))
        slug = data["slug"]
        changed = False
        tcs = data.get("test_cases", [])

        for key in ("reference_a", "reference_b"):
            src = data.get(key, "") or ""
            if not any(k in src for k in ("base64", "exec(", "eval(")):
                continue
            new_fn = unwrap_one(src)
            if not new_fn:
                failed.append((slug, key, "could_not_unwrap"))
                continue
            # Validate against ALL test cases in YAML
            all_ok = True
            for tc in tcs:
                if "args_json" not in tc or "expected_json" not in tc:
                    continue
                res = execute_function_test_case(
                    "python", new_fn, "solve", tc["args_json"], tc["expected_json"]
                )
                if res.get("status") != "accepted":
                    all_ok = False
                    failed.append((slug, key, f"test_fail:{res.get('status')}:{res.get('compile_error') or res.get('wrong_answer_detail')}"))
                    break
            if all_ok:
                data[key] = new_fn
                changed = True

        if changed:
            yp.write_text(
                yaml.safe_dump(data, allow_unicode=True, sort_keys=False),
                encoding="utf-8",
            )
            rewritten_files += 1

    print(f"Rewritten files: {rewritten_files}, Failed conversions: {len(failed)}")
    for item in failed:
        print(" ", item)


if __name__ == "__main__":
    main()
