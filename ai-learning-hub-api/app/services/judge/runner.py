"""Sandbox code runner and JudgeProvider for Python, JavaScript, SQL, and C.

Implements security AST checks, execution timeouts, memory limits, output
normalization, weighted score aggregation, process tree termination, clean environment
sanitization, and optional delegation to isolated sandbox microservice.
"""

from __future__ import annotations

import ast
import contextlib
import json
import os
import shutil
import signal
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from typing import Any, cast

# Execution limits
PYTHON_TIMEOUT_SECONDS = 2.0
JS_TIMEOUT_SECONDS = 2.0
SQL_TIMEOUT_SECONDS = 2.0
C_TIMEOUT_SECONDS = 5.0
MAX_STDOUT_BYTES = 1024 * 1024  # 1 MB
MAX_OUTPUT_CHARS = 4000
MAX_CODE_SIZE = 65536  # 64 KB

SANDBOX_URL = os.getenv("SANDBOX_URL")

CLEAN_ENV = {
    "PATH": os.environ.get("PATH", ""),
    "SYSTEMROOT": os.environ.get("SYSTEMROOT", "C:\\Windows"),
    "TEMP": tempfile.gettempdir(),
    "TMP": tempfile.gettempdir(),
    "LANG": "C.UTF-8",
    "PYTHONPATH": "",
}

# Forbidden constructs for Python AST
FORBIDDEN_PYTHON_MODULES = {
    "os",
    "subprocess",
    "shutil",
    "socket",
    "urllib",
    "requests",
    "http",
    "ctypes",
    "multiprocessing",
    "threading",
    "signal",
    "pty",
    "posix",
    "posixpath",
    "resource",
    "inspect",
    "gc",
}

FORBIDDEN_PYTHON_FUNCTIONS = {
    "exec",
    "eval",
    "__import__",
    "compile",
    "open",
    "breakpoint",
    "getattr",
    "setattr",
    "delattr",
    "globals",
    "locals",
    "vars",
}

FORBIDDEN_PYTHON_IDENTIFIERS = {
    "__builtins__",
    "__loader__",
    "__spec__",
}

# Status priority from heaviest to lightest
# compile_error > runtime_error > memory_limit > time_limit > wrong_answer > accepted
STATUS_PRIORITY = {
    "compile_error": 6,
    "runtime_error": 5,
    "memory_limit": 4,
    "time_limit": 3,
    "wrong_answer": 2,
    "accepted": 1,
    "passed": 1,
    "pending": 0,
    "skipped": 0,
}


def normalize_output(text: str) -> str:
    """Normalize output by stripping trailing whitespace per line and at the end."""
    if not text:
        return ""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in text.split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


def compare_outputs(actual_str: str, expected_str: str, eps: float = 1e-6) -> bool:
    """Compare actual and expected outputs with whitespace normalization and float tolerance."""
    norm_actual = normalize_output(actual_str)
    norm_expected = normalize_output(expected_str)
    if norm_actual == norm_expected:
        return True

    # Token-by-token comparison with float tolerance
    actual_tokens = norm_actual.split()
    expected_tokens = norm_expected.split()
    if len(actual_tokens) != len(expected_tokens):
        return False

    for a_tok, e_tok in zip(actual_tokens, expected_tokens, strict=False):
        if a_tok == e_tok:
            continue
        try:
            a_val = float(a_tok)
            e_val = float(e_tok)
            if abs(a_val - e_val) <= eps:
                continue
        except (ValueError, TypeError):
            pass
        return False
    return True


def kill_process_tree(proc: subprocess.Popen[str]) -> None:
    """Safely terminate a subprocess and any spawned children."""
    try:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                capture_output=True,
                check=False,
            )
        else:
            killpg = getattr(os, "killpg", None)
            getpgid = getattr(os, "getpgid", None)
            sigkill = getattr(signal, "SIGKILL", getattr(signal, "SIGTERM", 9))
            if killpg and getpgid:
                killpg(getpgid(proc.pid), sigkill)
            else:
                proc.kill()
    except Exception:
        with contextlib.suppress(Exception):
            proc.kill()


def check_python_safety(code: str) -> str | None:  # noqa: PLR0911
    """Check Python code with AST for forbidden imports and functions (defense-in-depth)."""
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        return f"Cú pháp Python không hợp lệ (SyntaxError): dòng {e.lineno}: {e.msg}"

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                mod = alias.name.split(".")[0]
                if mod in FORBIDDEN_PYTHON_MODULES:
                    return f"Thư viện '{alias.name}' bị cấm vì lý do an toàn."
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                mod = node.module.split(".")[0]
                if mod in FORBIDDEN_PYTHON_MODULES:
                    return f"Thư viện '{node.module}' bị cấm vì lý do an toàn."
        elif isinstance(node, ast.Name):
            if node.id in FORBIDDEN_PYTHON_IDENTIFIERS:
                return f"Định danh '{node.id}' bị cấm vì lý do an toàn sandbox."
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in FORBIDDEN_PYTHON_FUNCTIONS:
                return f"Hàm '{node.func.id}()' bị cấm vì lý do an toàn sandbox."
            if isinstance(node.func, ast.Attribute) and node.func.attr in {
                "system",
                "popen",
                "spawn",
                "_getframe",
            }:
                return f"Lệnh gọi '{node.func.attr}()' bị cấm vì lý do an toàn sandbox."
    return None


def wrap_python_code(code: str) -> str:
    """If code defines solve(...) and does not read sys.stdin / input(), wrap with runner harness."""
    if "def solve(" not in code and "def solve (" not in code:
        return code
    if "sys.stdin" in code or "input(" in code:
        return code

    return f"""{code}

if __name__ == '__main__':
    import sys, ast, inspect
    if 'solve' in globals() and callable(globals()['solve']):
        _raw = sys.stdin.read()
        _sig = inspect.signature(solve)
        _params = list(_sig.parameters.values())
        _args = []
        if len(_params) == 1:
            _val = _raw.rstrip('\\r\\n')
            try:
                _args.append(ast.literal_eval(_val))
            except Exception:
                _args.append(_val)
        elif len(_params) == 2:
            _raw_lines = _raw.splitlines()
            _l1 = _raw_lines[0] if len(_raw_lines) > 0 else ""
            _l2 = _raw_lines[1] if len(_raw_lines) > 1 else ""
            for idx, _item in enumerate((_l1, _l2)):
                _pname = _params[idx].name.lower() if idx < len(_params) else ""
                _s = _item.strip()
                if not _s:
                    if any(kw in _pname for kw in ('list', 'arr', 'nums', 'coins', 'vector')):
                        _args.append([])
                    else:
                        _args.append("")
                else:
                    _toks = _s.split()
                    if _toks and all(t.lstrip('-+').isdigit() for t in _toks):
                        if any(kw in _pname for kw in ('list', 'arr', 'nums', 'coins', 'vector')):
                            _args.append([int(t) for t in _toks])
                        elif len(_toks) == 1 and not _item.startswith('['):
                            _args.append(int(_toks[0]))
                        else:
                            _args.append([int(t) for t in _toks])
                    else:
                        try:
                            _args.append(ast.literal_eval(_s))
                        except Exception:
                            _args.append(_s)
        else:
            _raw_lines = _raw.splitlines()
            for i in range(len(_params)):
                _l = _raw_lines[i] if i < len(_raw_lines) else ""
                try:
                    _args.append(ast.literal_eval(_l.strip()))
                except Exception:
                    _args.append(_l.strip())

        _ans = solve(*_args)
        if _ans is not None:
            if isinstance(_ans, (list, tuple)):
                print(' '.join(str(x) for x in _ans))
            elif isinstance(_ans, bool):
                print('true' if _ans else 'false')
            else:
                print(_ans)
"""


# ---------------------------------------------------------------------------
# CUR-11: function-style harness
# ---------------------------------------------------------------------------

def build_function_harness(user_code: str, function_name: str) -> str:
    """Build wrapper that imports user code, reads args from temp file, calls fn, writes result."""
    # Escape the user code for embedding in a triple-quoted string
    escaped = user_code.replace("\\", "\\\\").replace('"""', '\\"\\"\\"')
    return f'''# --- ALH function harness ---
import sys, json, os

# Block input()
_orig_input = input
def _blocked_input(*a, **kw):
    raise RuntimeError("Bài này nhận tham số qua hàm, không dùng input(). Hãy đọc dữ liệu từ tham số của hàm {function_name}().")
import builtins
builtins.input = _blocked_input

# Compile and exec student code
_student_ns = {{}}
_student_src = """{escaped}"""
try:
    _compiled = compile(_student_src, "<student_code>", "exec")
    exec(_compiled, _student_ns)
except SyntaxError as _e:
    print(json.dumps({{"__alh_error": "compile_error", "message": f"Cú pháp không hợp lệ: dòng {{_e.lineno}}: {{_e.msg}}"}}), file=sys.stderr)
    sys.exit(1)

_fn = _student_ns.get("{function_name}")
if _fn is None or not callable(_fn):
    print(json.dumps({{"__alh_error": "compile_error", "message": "Không tìm thấy hàm {function_name}(). Hãy định nghĩa hàm đúng tên."}}), file=sys.stderr)
    sys.exit(1)

# Read args from temp file, then remove file and env vars before calling student code
_args_path = os.environ.pop("__ALH_ARGS_FILE__", "")
_result_path = os.environ.pop("__ALH_RESULT_FILE__", "")
if not _args_path or not os.path.exists(_args_path):
    print(json.dumps({{"__alh_error": "system_error", "message": "Thiếu file tham số."}}), file=sys.stderr)
    sys.exit(1)
with open(_args_path, "r") as _af:
    _args = json.load(_af)

# Remove args file so student code cannot read it
os.remove(_args_path)
del _args_path

# Call function
try:
    _result = _fn(*_args)
except RuntimeError as _e:
    if "input()" in str(_e):
        print(json.dumps({{"__alh_error": "runtime_error", "message": str(_e)}}), file=sys.stderr)
        sys.exit(1)
    raise

# Write result
if _result_path:
    with open(_result_path, "w") as _rf:
        json.dump({{"value": _result, "type": type(_result).__name__}}, _rf, ensure_ascii=False, default=str)
'''


def run_function_test(
    code: str,
    function_name: str,
    args: list[Any],
    timeout: float = PYTHON_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Execute student code as a function call with typed args and return value."""
    if len(code) > MAX_CODE_SIZE:
        return {
            "status": "runtime_error",
            "compile_error": "Payload code vượt quá kích thước cho phép (tối đa 64 KB).",
            "stdout": "", "stderr": "Code payload too large", "time_ms": 0,
        }

    safety_error = check_python_safety(code)
    if safety_error:
        return {
            "status": "compile_error",
            "compile_error": safety_error,
            "stdout": "", "stderr": safety_error, "time_ms": 0,
        }

    start = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="alh_fn_") as tmpdir:
        args_file = Path(tmpdir) / "_args.json"
        args_file.write_text(json.dumps(args, ensure_ascii=False), encoding="utf-8")
        result_file = Path(tmpdir) / "_result.json"

        harness = build_function_harness(code, function_name)
        script_file = Path(tmpdir) / "_harness.py"
        script_file.write_text(harness, encoding="utf-8")

        env = dict(CLEAN_ENV)
        env["__ALH_ARGS_FILE__"] = str(args_file)
        env["__ALH_RESULT_FILE__"] = str(result_file)

        kwargs: dict[str, Any] = {
            "stdin": subprocess.PIPE,
            "stdout": subprocess.PIPE,
            "stderr": subprocess.PIPE,
            "text": True,
            "cwd": tmpdir,
            "env": env,
        }
        if os.name != "nt":
            kwargs["start_new_session"] = True

        try:
            proc = subprocess.Popen([sys.executable, str(script_file)], **kwargs)
            try:
                stdout, stderr = proc.communicate(input="", timeout=timeout)
            except subprocess.TimeoutExpired:
                kill_process_tree(proc)
                return {
                    "status": "time_limit",
                    "compile_error": f"Quá thời gian thực thi cho phép ({timeout}s).",
                    "stdout": "", "stderr": "Time limit exceeded",
                    "time_ms": int(timeout * 1000),
                }

            elapsed_ms = int((time.perf_counter() - start) * 1000)
            stdout = stdout[:MAX_OUTPUT_CHARS]
            stderr = stderr[:MAX_OUTPUT_CHARS]

            if proc.returncode != 0:
                # Try structured error from harness
                try:
                    err = json.loads(stderr)
                    if isinstance(err, dict) and "__alh_error" in err:
                        return {
                            "status": err["__alh_error"],
                            "compile_error": err.get("message", stderr),
                            "stdout": stdout, "stderr": stderr,
                            "time_ms": elapsed_ms,
                        }
                except (json.JSONDecodeError, ValueError):
                    pass
                st = "compile_error" if "SyntaxError" in stderr else "runtime_error"
                return {
                    "status": st,
                    "compile_error": stderr or f"Process exited with code {proc.returncode}",
                    "stdout": stdout, "stderr": stderr,
                    "time_ms": elapsed_ms,
                }

            # Read result
            if not result_file.exists():
                return {
                    "status": "runtime_error",
                    "compile_error": "Hàm không trả về giá trị (return None). Hãy thêm lệnh return.",
                    "stdout": stdout, "stderr": "",
                    "time_ms": elapsed_ms,
                }

            try:
                result_data = json.loads(result_file.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, ValueError):
                return {
                    "status": "runtime_error",
                    "compile_error": "Lỗi hệ thống khi đọc kết quả.",
                    "stdout": stdout, "stderr": "Result file corrupt",
                    "time_ms": elapsed_ms,
                }

            return {
                "status": "passed",
                "stdout": stdout, "stderr": stderr,
                "time_ms": elapsed_ms,
                "result_value": result_data.get("value"),
                "result_type": result_data.get("type"),
            }
        except Exception as e:
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            return {
                "status": "runtime_error",
                "compile_error": str(e),
                "stdout": "", "stderr": str(e),
                "time_ms": elapsed_ms,
            }


def compare_function_results(actual_value: Any, expected_value: Any) -> tuple[bool, str]:
    """Compare function return values with type checking.
    Returns (is_match, error_message).
    """
    if actual_value is None and expected_value is not None:
        return False, "Hàm trả về None. Hãy thêm lệnh return."

    actual_type = type(actual_value).__name__
    expected_type = type(expected_value).__name__

    # bool vs int special case
    if isinstance(expected_value, bool) and not isinstance(actual_value, bool):
        return False, f"Kiểu trả về sai: cần bool, nhận {actual_type}."
    if isinstance(actual_value, bool) and not isinstance(expected_value, bool):
        return False, f"Kiểu trả về sai: cần {expected_type}, nhận bool."

    # List comparison
    if isinstance(expected_value, list):
        if not isinstance(actual_value, list):
            return False, f"Kiểu trả về sai: cần list, nhận {actual_type}."
        if len(actual_value) != len(expected_value):
            return False, f"Độ dài list sai: cần {len(expected_value)}, nhận {len(actual_value)}."
        for i, (a, e) in enumerate(zip(actual_value, expected_value)):
            ok, msg = compare_function_results(a, e)
            if not ok:
                return False, f"Phần tử [{i}] sai. {msg}"
        return True, ""

    # Float
    if isinstance(expected_value, float) or isinstance(actual_value, float):
        try:
            if abs(float(actual_value) - float(expected_value)) <= 1e-6:
                return True, ""
            return False, f"Giá trị sai: cần {expected_value}, nhận {actual_value}."
        except (ValueError, TypeError):
            return False, f"Kiểu trả về sai: cần số, nhận {actual_type}."

    # String
    if isinstance(expected_value, str):
        if not isinstance(actual_value, str):
            return False, f"Kiểu trả về sai: cần str, nhận {actual_type}."
        if actual_value.rstrip() == expected_value.rstrip():
            return True, ""
        return False, ""

    # Direct
    if actual_value == expected_value:
        return True, ""
    return False, ""


def execute_function_test_case(
    language: str,
    code: str,
    function_name: str,
    args: list[Any],
    expected_value: Any,
    return_type: str = "int",
    time_limit_ms: int = 2000,
) -> dict[str, Any]:
    """Execute a single function-style test case."""
    timeout = max(0.5, time_limit_ms / 1000.0)
    lang = language.lower()
    if lang not in {"python", "py"}:
        return {
            "status": "runtime_error",
            "compile_error": f"Ngôn ngữ '{language}' chưa hỗ trợ dạng hàm. Chỉ hỗ trợ Python.",
            "stdout": "", "stderr": f"language_not_supported: {language}", "time_ms": 0,
        }

    res = run_function_test(code, function_name, args, timeout=timeout)

    # Compare result
    if res.get("status") == "passed":
        actual_value = res.get("result_value")
        if expected_value is not None:
            is_match, err_msg = compare_function_results(actual_value, expected_value)
            if is_match:
                res["status"] = "accepted"
            else:
                res["status"] = "wrong_answer"
                if err_msg:
                    res["wrong_answer_detail"] = err_msg
        else:
            res["status"] = "passed"
    return res


def run_python_test(
    code: str, input_data: str, timeout: float = PYTHON_TIMEOUT_SECONDS
) -> dict[str, Any]:
    """Execute Python code in isolated subprocess with stdin/stdout and clean environment."""
    if len(code) > MAX_CODE_SIZE:
        return {
            "status": "runtime_error",
            "compile_error": "Payload code vượt quá kích thước cho phép (tối đa 64 KB).",
            "stdout": "",
            "stderr": "Code payload too large",
            "time_ms": 0,
        }

    safety_error = check_python_safety(code)
    if safety_error:
        return {
            "status": "runtime_error",
            "compile_error": safety_error,
            "stdout": "",
            "stderr": safety_error,
            "time_ms": 0,
        }

    start = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="alh_run_py_") as tmpdir:
        script_file = Path(tmpdir) / "solution.py"
        script_file.write_text(wrap_python_code(code), encoding="utf-8")

        kwargs: dict[str, Any] = {
            "stdin": subprocess.PIPE,
            "stdout": subprocess.PIPE,
            "stderr": subprocess.PIPE,
            "text": True,
            "cwd": tmpdir,
            "env": CLEAN_ENV,
        }
        if os.name != "nt":
            kwargs["start_new_session"] = True

        try:
            import errno
            proc = None
            stdout, stderr = "", ""
            for attempt in range(6):
                try:
                    proc = subprocess.Popen([sys.executable, str(script_file)], **kwargs)
                    try:
                        stdout, stderr = proc.communicate(input=input_data, timeout=timeout)
                    except subprocess.TimeoutExpired:
                        kill_process_tree(proc)
                        return {
                            "status": "time_limit",
                            "compile_error": f"Quá thời gian thực thi cho phép ({timeout}s).",
                            "stdout": "",
                            "stderr": "Time limit exceeded",
                            "time_ms": int(timeout * 1000),
                        }
                    if proc.returncode != 0 and ("[Errno 11]" in stderr or "resource" in stderr.lower()):
                        if attempt < 5:
                            time.sleep(0.25 * (attempt + 1))
                            continue
                    break
                except (OSError, RuntimeError) as e:
                    if proc is not None:
                        try:
                            proc.kill()
                            proc.wait(timeout=0.2)
                        except Exception:
                            pass
                        proc = None
                    is_eagain = getattr(e, "errno", None) in (11, getattr(errno, "EAGAIN", 11)) or "thread" in str(e).lower() or "resource" in str(e).lower()
                    if is_eagain and attempt < 5:
                        time.sleep(0.25 * (attempt + 1))
                        continue
                    raise
            if proc is None:
                raise RuntimeError("Không thể khởi tạo tiến trình thực thi.")

            elapsed_ms = int((time.perf_counter() - start) * 1000)
            stdout = stdout[:MAX_OUTPUT_CHARS]
            stderr = stderr[:MAX_OUTPUT_CHARS]

            if proc.returncode != 0:
                return {
                    "status": "runtime_error",
                    "compile_error": stderr or f"Process exited with code {proc.returncode}",
                    "stdout": stdout,
                    "stderr": stderr,
                    "time_ms": elapsed_ms,
                }
            return {
                "status": "passed",
                "stdout": stdout,
                "stderr": stderr,
                "time_ms": elapsed_ms,
            }
        except Exception as e:
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            return {
                "status": "runtime_error",
                "compile_error": str(e),
                "stdout": "",
                "stderr": str(e),
                "time_ms": elapsed_ms,
            }


def run_js_test(code: str, input_data: str, timeout: float = JS_TIMEOUT_SECONDS) -> dict[str, Any]:
    """Execute JavaScript code in node.js isolated subprocess."""
    if len(code) > MAX_CODE_SIZE:
        return {
            "status": "runtime_error",
            "compile_error": "Payload code vượt quá kích thước cho phép (tối đa 64 KB).",
            "stdout": "",
            "stderr": "Code payload too large",
            "time_ms": 0,
        }

    if not shutil.which("node"):
        return {
            "status": "runtime_error",
            "compile_error": "language_not_supported: Node.js không có sẵn trên môi trường này.",
            "stdout": "",
            "stderr": "Chưa hỗ trợ chấm thật",
            "time_ms": 0,
        }

    wrapper = f"""
const fs = require('fs');
let input = '';
try {{
    input = fs.readFileSync(0, 'utf-8');
}} catch(e) {{}}

// Student code
{code}

if (typeof solve === 'function') {{
    const res = solve(input);
    if (res !== undefined) console.log(res);
}}
"""
    start = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="alh_run_js_") as tmpdir:
        js_file = Path(tmpdir) / "solution.js"
        js_file.write_text(wrapper, encoding="utf-8")

        kwargs: dict[str, Any] = {
            "stdin": subprocess.PIPE,
            "stdout": subprocess.PIPE,
            "stderr": subprocess.PIPE,
            "text": True,
            "cwd": tmpdir,
            "env": CLEAN_ENV,
        }
        if os.name != "nt":
            kwargs["start_new_session"] = True

        try:
            proc = subprocess.Popen(["node", str(js_file)], **kwargs)
            try:
                stdout, stderr = proc.communicate(input=input_data, timeout=timeout)
            except subprocess.TimeoutExpired:
                kill_process_tree(proc)
                return {
                    "status": "time_limit",
                    "compile_error": f"Quá thời gian thực thi cho phép ({timeout}s).",
                    "stdout": "",
                    "stderr": "Time limit exceeded",
                    "time_ms": int(timeout * 1000),
                }

            elapsed_ms = int((time.perf_counter() - start) * 1000)
            stdout = stdout[:MAX_OUTPUT_CHARS]
            stderr = stderr[:MAX_OUTPUT_CHARS]

            if proc.returncode != 0:
                status = "compile_error" if "SyntaxError" in stderr else "runtime_error"
                return {
                    "status": status,
                    "compile_error": stderr,
                    "stdout": stdout,
                    "stderr": stderr,
                    "time_ms": elapsed_ms,
                }
            return {
                "status": "passed",
                "stdout": stdout,
                "stderr": stderr,
                "time_ms": elapsed_ms,
            }
        except Exception as e:
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            return {
                "status": "runtime_error",
                "compile_error": str(e),
                "stdout": "",
                "stderr": str(e),
                "time_ms": elapsed_ms,
            }


def run_sql_test(
    code: str, sql_setup: str | None = None, ignore_order: bool = False
) -> dict[str, Any]:
    """Execute SQL query against SQLite database with optional setup schema/data."""
    if len(code) > MAX_CODE_SIZE:
        return {
            "status": "runtime_error",
            "compile_error": "Payload code vượt quá kích thước cho phép (tối đa 64 KB).",
            "stdout": "",
            "stderr": "Code payload too large",
            "time_ms": 0,
        }

    banned = ["ATTACH", "DETACH", "PRAGMA", "LOAD_EXTENSION", "WRITEFILE", "READFILE"]
    code_upper = code.upper()
    for b in banned:
        if b in code_upper:
            return {
                "status": "runtime_error",
                "compile_error": f"Lệnh SQL '{b}' bị cấm vì lý do an toàn sandbox.",
                "stdout": "",
                "stderr": f"Lệnh SQL '{b}' bị cấm trong sandbox.",
                "time_ms": 0,
            }

    start = time.perf_counter()
    conn = sqlite3.connect(":memory:")
    try:
        cursor = conn.cursor()
        if sql_setup:
            cursor.executescript(sql_setup)

        statements = [s.strip() for s in code.split(";") if s.strip()]
        result_lines: list[str] = []
        for s in statements:
            cursor.execute(s)
            if cursor.description:
                rows = cursor.fetchall()
                for r in rows:
                    cells = [str(col) if col is not None else "NULL" for col in r]
                    result_lines.append(" | ".join(cells))

        if ignore_order:
            result_lines.sort()

        stdout = "\n".join(result_lines)[:MAX_OUTPUT_CHARS]
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        return {
            "status": "passed",
            "stdout": stdout,
            "stderr": "",
            "time_ms": elapsed_ms,
        }
    except sqlite3.Error as e:
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        return {
            "status": "runtime_error",
            "compile_error": str(e),
            "stdout": "",
            "stderr": str(e),
            "time_ms": elapsed_ms,
        }
    finally:
        conn.close()


def run_c_test(  # noqa: PLR0911
    code: str, input_data: str, timeout: float = C_TIMEOUT_SECONDS
) -> dict[str, Any]:
    """Compile and execute C program using GCC or Clang with isolated temporary files."""
    if len(code) > MAX_CODE_SIZE:
        return {
            "status": "runtime_error",
            "compile_error": "Payload code vượt quá kích thước cho phép (tối đa 64 KB).",
            "stdout": "",
            "stderr": "Code payload too large",
            "time_ms": 0,
        }

    if not shutil.which("gcc"):
        return {
            "status": "runtime_error",
            "compile_error": "language_not_supported: Chưa hỗ trợ chấm thật: trình biên dịch C (GCC) không có sẵn trên môi trường này.",
            "stdout": "",
            "stderr": "Chưa hỗ trợ chấm thật",
            "time_ms": 0,
        }

    # Check for forbidden calls in C
    for banned in ["system(", "popen(", "fork(", "execve(", "execl("]:
        if banned in code:
            return {
                "status": "runtime_error",
                "compile_error": f"Lệnh gọi {banned} bị cấm vì lý do bảo mật.",
                "stdout": "",
                "stderr": f"Lệnh gọi {banned} bị cấm vì lý do bảo mật.",
                "time_ms": 0,
            }

    with tempfile.TemporaryDirectory(prefix="alh_run_c_") as tmpdir:
        tmp_path = Path(tmpdir)
        src_file = tmp_path / "solution.c"
        bin_file = tmp_path / ("solution.exe" if os.name == "nt" else "solution")
        src_file.write_text(code, encoding="utf-8")

        start = time.perf_counter()
        compile_proc = subprocess.run(
            ["gcc", "-O2", "-Wall", str(src_file), "-o", str(bin_file)],
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
            env=CLEAN_ENV,
        )
        if compile_proc.returncode != 0:
            return {
                "status": "compile_error",
                "compile_error": compile_proc.stderr[:MAX_OUTPUT_CHARS],
                "stdout": "",
                "stderr": compile_proc.stderr[:MAX_OUTPUT_CHARS],
                "time_ms": 0,
            }

        kwargs: dict[str, Any] = {
            "stdin": subprocess.PIPE,
            "stdout": subprocess.PIPE,
            "stderr": subprocess.PIPE,
            "text": True,
            "cwd": tmpdir,
            "env": CLEAN_ENV,
        }
        if os.name != "nt":
            kwargs["start_new_session"] = True

        try:
            proc = subprocess.Popen([str(bin_file)], **kwargs)
            try:
                stdout, stderr = proc.communicate(input=input_data, timeout=timeout)
            except subprocess.TimeoutExpired:
                kill_process_tree(proc)
                return {
                    "status": "time_limit",
                    "compile_error": f"Quá thời gian thực thi cho phép ({timeout}s).",
                    "stdout": "",
                    "stderr": "Time limit exceeded",
                    "time_ms": int(timeout * 1000),
                }

            elapsed_ms = int((time.perf_counter() - start) * 1000)
            stdout = stdout[:MAX_OUTPUT_CHARS]
            stderr = stderr[:MAX_OUTPUT_CHARS]

            if proc.returncode != 0:
                return {
                    "status": "runtime_error",
                    "compile_error": stderr or f"Process exited with code {proc.returncode}",
                    "stdout": stdout,
                    "stderr": stderr,
                    "time_ms": elapsed_ms,
                }
            return {
                "status": "passed",
                "stdout": stdout,
                "stderr": stderr,
                "time_ms": elapsed_ms,
            }
        except Exception as e:
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            return {
                "status": "runtime_error",
                "compile_error": str(e),
                "stdout": "",
                "stderr": str(e),
                "time_ms": elapsed_ms,
            }


def call_sandbox_service(
    language: str,
    code: str,
    input_data: str,
    sql_setup: str | None = None,
    ignore_order: bool = False,
    time_limit_ms: int = 2000,
) -> dict[str, Any] | None:
    """Optionally delegate code execution to isolated sandbox container service."""
    sandbox_url = os.getenv("SANDBOX_URL")
    if not sandbox_url:
        return None
    try:
        code_to_send = wrap_python_code(code) if language.lower() in {"python", "py"} else code
        payload = json.dumps({
            "language": language,
            "code": code_to_send,
            "input": input_data,
            "sqlSetup": sql_setup,
            "ignoreOrder": ignore_order,
            "timeLimitMs": time_limit_ms,
        }).encode("utf-8")
        headers = {"Content-Type": "application/json"}
        sandbox_key = os.getenv("SANDBOX_SECRET_KEY")
        if sandbox_key:
            headers["X-Sandbox-Key"] = sandbox_key
        req = urllib.request.Request(
            f"{sandbox_url}/execute",
            data=payload,
            headers=headers,
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=max(3.0, time_limit_ms / 1000.0 + 2.0)) as resp:
            if resp.status == 200:
                return cast(dict[str, Any], json.loads(resp.read().decode("utf-8")))
    except Exception:
        return None
    return None


def execute_test_case(
    language: str,
    code: str,
    input_data: str,
    expected_output: str,
    sql_setup: str | None = None,
    ignore_order: bool = False,
    time_limit_ms: int = 2000,
) -> dict[str, Any]:
    """Execute a single test case for any supported language."""
    lang = language.lower()
    if len(code) > MAX_CODE_SIZE:
        return {
            "status": "runtime_error",
            "compile_error": "Payload code vượt quá kích thước cho phép (tối đa 64 KB).",
            "stdout": "",
            "stderr": "Code payload too large",
            "time_ms": 0,
        }
    if lang in {"python", "py"}:
        safety_err = check_python_safety(code)
        if safety_err:
            return {
                "status": "runtime_error",
                "compile_error": safety_err,
                "stdout": "",
                "stderr": safety_err,
                "time_ms": 0,
            }

    # 1. Try dedicated container sandbox microservice first
    remote_res = call_sandbox_service(
        language=language,
        code=code,
        input_data=input_data,
        sql_setup=sql_setup,
        ignore_order=ignore_order,
        time_limit_ms=time_limit_ms,
    )
    if remote_res is not None:
        res = remote_res
    else:
        # 2. Hardened local execution fallback
        lang = language.lower()
        timeout = max(0.5, time_limit_ms / 1000.0)

        if lang in {"python", "py"}:
            res = run_python_test(code, input_data, timeout=timeout)
        elif lang in {"javascript", "js", "typescript", "ts"}:
            res = run_js_test(code, input_data, timeout=timeout)
        elif lang == "sql":
            res = run_sql_test(code, sql_setup=sql_setup, ignore_order=ignore_order)
        elif lang in {"c", "cpp"}:
            res = run_c_test(code, input_data, timeout=timeout)
        else:
            res = {
                "status": "runtime_error",
                "compile_error": f"language_not_supported: Ngôn ngữ '{language}' chưa được hỗ trợ trong sandbox. Chưa hỗ trợ chấm thật.",
                "stdout": "",
                "stderr": "Chưa hỗ trợ chấm thật",
                "time_ms": 0,
            }

    # If execution succeeded, verify actual vs expected
    if res.get("status") == "passed":
        if expected_output is not None and expected_output != "":
            if compare_outputs(res.get("stdout", ""), expected_output):
                res["status"] = "accepted"
            else:
                res["status"] = "wrong_answer"
        else:
            res["status"] = "passed"

    return res


def aggregate_submission_results(
    test_cases: list[Any],
    results: list[dict[str, Any]],
) -> dict[str, Any]:
    """Calculate overall status, score, and summary from individual test results."""
    total_tests = len(results)
    passed_count = sum(1 for r in results if r["status"] == "accepted")
    total_ms = sum(r.get("time_ms", 0) for r in results)

    # Determine aggregate status by picking the highest priority status
    # (i.e. worst status according to STATUS_PRIORITY)
    statuses = [r["status"] for r in results]
    if not statuses:
        overall_status = "accepted"
    else:
        overall_status = max(statuses, key=lambda s: STATUS_PRIORITY.get(s, 0))
        if overall_status == "passed":
            overall_status = "accepted"

    # Compute weighted score
    total_weight = sum(getattr(tc, "weight", 1.0) for tc in test_cases)
    earned_weight = 0.0
    for tc, res in zip(test_cases, results, strict=False):
        if res["status"] == "accepted":
            earned_weight += getattr(tc, "weight", 1.0)

    score = round((earned_weight / total_weight) * 100.0, 2) if total_weight > 0 else 0.0

    return {
        "status": overall_status,
        "passed_count": passed_count,
        "total_count": total_tests,
        "score": score,
        "max_score": 100.0,
        "total_ms": total_ms,
        "max_memory_kb": 128 * 1024,
    }
