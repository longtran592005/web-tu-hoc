"""Isolated microservice for sandboxed code execution in an unprivileged container.

Enforces:
- Clean minimal environment (no secrets, no host access).
- Ephemeral temporary directory per execution.
- Strict process group kill on timeout.
- Output character truncation.
- Language gating.
"""

from __future__ import annotations

import contextlib
import json
import os
import shutil
import signal
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any

MAX_OUTPUT_CHARS = 4000
MAX_CODE_SIZE = 65536  # 64 KB
MAX_CONCURRENT_RUNS = int(os.environ.get("MAX_CONCURRENT_RUNS", "8"))
CONCURRENCY_SEMAPHORE = threading.Semaphore(MAX_CONCURRENT_RUNS)
_COMPILE_LOCK = threading.Lock()
SANDBOX_SECRET_KEY = os.environ.get("SANDBOX_SECRET_KEY", "")


def _make_exec_limits(timeout_sec: float, mem_mb: int = 128):
    """Return a preexec_fn enforcing strict CPU/RAM/file-size limits on executed binaries."""
    def _apply() -> None:
        import resource
        cpu_lim = max(1, int(timeout_sec) + 1)
        mem_bytes = mem_mb * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_CPU, (cpu_lim, cpu_lim))
        resource.setrlimit(resource.RLIMIT_AS, (mem_bytes, mem_bytes))
        resource.setrlimit(resource.RLIMIT_FSIZE, (10 * 1024 * 1024, 10 * 1024 * 1024))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    return _apply


def _kill_proc_group(proc: subprocess.Popen[str], pgid: int) -> None:
    """Kill the entire process group and reap any orphaned/zombie children."""
    with contextlib.suppress(Exception):
        os.killpg(pgid, signal.SIGKILL)
    with contextlib.suppress(Exception):
        proc.kill()
    with contextlib.suppress(Exception):
        proc.wait(timeout=1)
    with contextlib.suppress(Exception):
        while True:
            pid, _ = os.waitpid(-1, os.WNOHANG)
            if pid <= 0:
                break

CLEAN_ENV = {
    "PATH": "/usr/local/bin:/usr/bin:/bin",
    "LANG": "C.UTF-8",
    "LC_ALL": "C.UTF-8",
    "HOME": "/tmp",
    "TMPDIR": "/tmp",
}


def normalize_output(text: str) -> str:
    if not text:
        return ""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in text.split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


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


def run_sandboxed(  # noqa: PLR0911
    language: str,
    code: str,
    input_data: str,
    sql_setup: str | None = None,
    ignore_order: bool = False,
    time_limit_ms: int = 2000,
) -> dict[str, Any]:
    if len(code) > MAX_CODE_SIZE:
        return {
            "status": "runtime_error",
            "compile_error": "Payload code vượt quá kích thước cho phép (tối đa 64 KB).",
            "stdout": "",
            "stderr": "Code payload too large",
            "time_ms": 0,
        }

    lang = language.lower()
    timeout = max(0.5, time_limit_ms / 1000.0)

    if lang in {"python", "py"}:
        with tempfile.TemporaryDirectory(dir="/tmp", prefix="run_py_") as tmpdir:
            script_path = Path(tmpdir) / "solution.py"
            script_path.write_text(wrap_python_code(code), encoding="utf-8")
            start = time.perf_counter()
            try:
                proc = subprocess.Popen(
                    [sys.executable, str(script_path)],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    cwd=tmpdir,
                    env=CLEAN_ENV,
                    start_new_session=True,
                    preexec_fn=_make_exec_limits(timeout, mem_mb=192),
                )
                pgid = proc.pid
                try:
                    stdout, stderr = proc.communicate(input=input_data, timeout=timeout)
                except subprocess.TimeoutExpired:
                    _kill_proc_group(proc, pgid)
                    return {
                        "status": "time_limit",
                        "compile_error": f"Quá thời gian thực thi cho phép ({timeout}s).",
                        "stdout": "",
                        "stderr": "Time limit exceeded",
                        "time_ms": int(timeout * 1000),
                    }
                finally:
                    _kill_proc_group(proc, pgid)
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
                return {
                    "status": "runtime_error",
                    "compile_error": str(e),
                    "stdout": "",
                    "stderr": str(e),
                    "time_ms": int((time.perf_counter() - start) * 1000),
                }

    elif lang in {"javascript", "js", "typescript", "ts"}:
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

// User code
{code}

if (typeof solve === 'function') {{
    const res = solve(input);
    if (res !== undefined) console.log(res);
}}
"""
        with tempfile.TemporaryDirectory(dir="/tmp", prefix="run_js_") as tmpdir:
            js_path = Path(tmpdir) / "solution.js"
            js_path.write_text(wrapper, encoding="utf-8")
            start = time.perf_counter()
            try:
                proc = subprocess.Popen(
                    ["node", str(js_path)],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    cwd=tmpdir,
                    env=CLEAN_ENV,
                    start_new_session=True,
                )
                try:
                    stdout, stderr = proc.communicate(input=input_data, timeout=timeout)
                except subprocess.TimeoutExpired:
                    try:
                        os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
                    except Exception:
                        proc.kill()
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
                return {
                    "status": "runtime_error",
                    "compile_error": str(e),
                    "stdout": "",
                    "stderr": str(e),
                    "time_ms": int((time.perf_counter() - start) * 1000),
                }

    elif lang == "sql":
        banned = ["ATTACH", "DETACH", "PRAGMA", "LOAD_EXTENSION", "WRITEFILE", "READFILE"]
        code_upper = code.upper()
        for b in banned:
            if b in code_upper:
                return {
                    "status": "runtime_error",
                    "compile_error": f"Lệnh SQL '{b}' bị cấm trong sandbox.",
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
            result_lines = []
            for s in statements:
                cursor.execute(s)
                if cursor.description:
                    rows = cursor.fetchall()
                    for r in rows:
                        cells = [str(col) if col is not None else "NULL" for col in r]
                        result_lines.append(" | ".join(cells))
            if ignore_order:
                result_lines.sort()
            return {
                "status": "passed",
                "stdout": "\n".join(result_lines)[:MAX_OUTPUT_CHARS],
                "stderr": "",
                "time_ms": int((time.perf_counter() - start) * 1000),
            }
        except sqlite3.Error as e:
            return {
                "status": "runtime_error",
                "compile_error": str(e),
                "stdout": "",
                "stderr": str(e),
                "time_ms": int((time.perf_counter() - start) * 1000),
            }
        finally:
            conn.close()

    elif lang in {"c", "cpp"}:
        if not shutil.which("gcc"):
            return {
                "status": "runtime_error",
                "compile_error": "language_not_supported: Chưa hỗ trợ chấm thật: trình biên dịch C (GCC) không có sẵn trên môi trường này.",
                "stdout": "",
                "stderr": "Chưa hỗ trợ chấm thật",
                "time_ms": 0,
            }
        with tempfile.TemporaryDirectory(dir="/tmp", prefix="run_c_") as tmpdir:
            src_file = Path(tmpdir) / "solution.c"
            bin_file = Path(tmpdir) / "solution"
            src_file.write_text(code, encoding="utf-8")
            start = time.perf_counter()
            with _COMPILE_LOCK:
                compile_proc = subprocess.run(
                    ["gcc", "-O2", "-Wall", str(src_file), "-o", str(bin_file)],
                    capture_output=True,
                    text=True,
                    timeout=max(5.0, timeout),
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
            try:
                proc = subprocess.Popen(
                    [str(bin_file)],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    cwd=tmpdir,
                    env=CLEAN_ENV,
                    start_new_session=True,
                    preexec_fn=_make_exec_limits(timeout, mem_mb=128),
                )
                pgid = proc.pid
                try:
                    stdout, stderr = proc.communicate(input=input_data, timeout=timeout)
                except subprocess.TimeoutExpired:
                    _kill_proc_group(proc, pgid)
                    return {
                        "status": "time_limit",
                        "compile_error": f"Quá thời gian thực thi cho phép ({timeout}s).",
                        "stdout": "",
                        "stderr": "Time limit exceeded",
                        "time_ms": int(timeout * 1000),
                    }
                finally:
                    _kill_proc_group(proc, pgid)
                elapsed_ms = int((time.perf_counter() - start) * 1000)
                return {
                    "status": "passed" if proc.returncode == 0 else "runtime_error",
                    "stdout": stdout[:MAX_OUTPUT_CHARS],
                    "stderr": stderr[:MAX_OUTPUT_CHARS],
                    "compile_error": stderr if proc.returncode != 0 else None,
                    "time_ms": elapsed_ms,
                }
            except Exception as e:
                return {
                    "status": "runtime_error",
                    "compile_error": str(e),
                    "stdout": "",
                    "stderr": str(e),
                    "time_ms": int((time.perf_counter() - start) * 1000),
                }

    else:
        return {
            "status": "runtime_error",
            "compile_error": f"language_not_supported: Ngôn ngữ '{language}' chưa được hỗ trợ trong sandbox. Chưa hỗ trợ chấm thật.",
            "stdout": "",
            "stderr": "Chưa hỗ trợ chấm thật",
            "time_ms": 0,
        }


class SandboxHTTPHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        pass  # Quiet logging

    def do_GET(self) -> None:
        if self.path in {"/health", "/ready", "/"}:
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"status":"ok","service":"alh_sandbox"}\n')
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self) -> None:
        if self.path == "/execute":
            # 1. Verify shared secret key if configured
            if SANDBOX_SECRET_KEY:
                provided_key = self.headers.get("X-Sandbox-Key") or self.headers.get("Authorization", "").replace("Bearer ", "")
                if provided_key != SANDBOX_SECRET_KEY:
                    self.send_response(401)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(b'{"error":"Unauthorized: Invalid or missing X-Sandbox-Key"}\n')
                    return

            # 2. Concurrency limiting semaphore
            acquired = CONCURRENCY_SEMAPHORE.acquire(blocking=True, timeout=2.0)
            if not acquired:
                self.send_response(429)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"status":"busy","error":"Sandbox concurrency limit reached. Please retry."}\n')
                return

            try:
                length = int(self.headers.get("Content-Length", 0))
                body = self.rfile.read(length).decode("utf-8")
                try:
                    data = json.loads(body)
                except Exception:
                    self.send_response(400)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(b'{"error":"Invalid JSON"}\n')
                    return

                res = run_sandboxed(
                    language=data.get("language", "python"),
                    code=data.get("code", ""),
                    input_data=data.get("input", ""),
                    sql_setup=data.get("sqlSetup"),
                    ignore_order=bool(data.get("ignoreOrder", False)),
                    time_limit_ms=int(data.get("timeLimitMs", 2000)),
                )

                # Compare actual vs expected if expected output was supplied
                expected = data.get("expectedOutput")
                if expected is not None and res.get("status") == "passed":
                    actual = normalize_output(res.get("stdout", ""))
                    exp_norm = normalize_output(expected)
                    res["status"] = "accepted" if actual == exp_norm else "wrong_answer"

                resp_bytes = json.dumps(res).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(resp_bytes)
            finally:
                CONCURRENCY_SEMAPHORE.release()
        else:
            self.send_response(404)
            self.end_headers()


def main() -> None:
    port = int(os.environ.get("SANDBOX_PORT", "8000"))
    server = HTTPServer(("0.0.0.0", port), SandboxHTTPHandler)
    print(f"Sandbox runner service running on port {port}")
    with contextlib.suppress(KeyboardInterrupt):
        server.serve_forever()


if __name__ == "__main__":
    main()
