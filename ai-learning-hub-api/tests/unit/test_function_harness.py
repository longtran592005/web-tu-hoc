"""Unit tests for CUR-11 function-style execution harness and result comparison."""

from __future__ import annotations

import pytest

from app.services.judge.runner import (
    compare_function_results,
    execute_function_test_case,
    run_function_test,
)


class TestCompareFunctionResults:
    def test_exact_int_match(self) -> None:
        ok, msg = compare_function_results(42, 42)
        assert ok is True
        assert msg == ""

    def test_int_mismatch(self) -> None:
        ok, _ = compare_function_results(41, 42)
        assert ok is False

    def test_none_return_when_expected_not_none(self) -> None:
        ok, msg = compare_function_results(None, 5)
        assert ok is False
        assert "None" in msg

    def test_bool_vs_int_strict(self) -> None:
        ok, msg = compare_function_results(1, True)
        assert ok is False
        assert "bool" in msg

        ok2, msg2 = compare_function_results(True, 1)
        assert ok2 is False
        assert "int" in msg2

    def test_float_tolerance(self) -> None:
        ok, _ = compare_function_results(3.1415926, 3.1415927)
        assert ok is True

        ok2, _ = compare_function_results(3.14, 3.15)
        assert ok2 is False

    def test_string_rstrip(self) -> None:
        ok, _ = compare_function_results("hello  ", "hello")
        assert ok is True

        ok2, _ = compare_function_results("world", "hello")
        assert ok2 is False

    def test_string_vs_int_type_error(self) -> None:
        ok, msg = compare_function_results(123, "123")
        assert ok is False
        assert "str" in msg

    def test_list_match_and_mismatch(self) -> None:
        ok, _ = compare_function_results([1, 2, 3], [1, 2, 3])
        assert ok is True

        ok_len, msg_len = compare_function_results([1, 2], [1, 2, 3])
        assert ok_len is False
        assert "Độ dài list" in msg_len

        ok_elem, msg_elem = compare_function_results([1, 9, 3], [1, 2, 3])
        assert ok_elem is False
        assert "[1]" in msg_elem

        ok_type, msg_type = compare_function_results("123", [1, 2, 3])
        assert ok_type is False
        assert "list" in msg_type


class TestExecuteFunctionTestCase:
    def test_accepted_int(self) -> None:
        code = "def solve(a: int, b: int) -> int:\n    return a + b\n"
        res = execute_function_test_case("python", code, "solve", [5, 3], 8)
        assert res["status"] == "accepted"
        assert res["result_value"] == 8

    def test_accepted_list(self) -> None:
        code = "def solve(nums: list[int]) -> list[int]:\n    return [x * 2 for x in nums]\n"
        res = execute_function_test_case("python", code, "solve", [[1, 2, 3]], [2, 4, 6])
        assert res["status"] == "accepted"
        assert res["result_value"] == [2, 4, 6]

    def test_wrong_answer(self) -> None:
        code = "def solve(a: int, b: int) -> int:\n    return a - b\n"
        res = execute_function_test_case("python", code, "solve", [5, 3], 8)
        assert res["status"] == "wrong_answer"
        assert res["result_value"] == 2

    def test_wrong_type_none(self) -> None:
        code = "def solve(a: int, b: int) -> int:\n    x = a + b\n"
        res = execute_function_test_case("python", code, "solve", [5, 3], 8)
        assert res["status"] == "wrong_answer"
        assert "None" in res.get("wrong_answer_detail", "")

    def test_missing_function_compile_error(self) -> None:
        code = "def other(a: int) -> int:\n    return a\n"
        res = execute_function_test_case("python", code, "solve", [5], 5)
        assert res["status"] == "compile_error"
        assert "solve" in res.get("compile_error", "")

    def test_syntax_error_compile_error(self) -> None:
        code = "def solve(a: int) -> int\n    return a\n"
        res = execute_function_test_case("python", code, "solve", [5], 5)
        assert res["status"] == "compile_error"

    def test_input_call_blocked(self) -> None:
        code = "def solve(a: int) -> int:\n    x = input()\n    return int(x)\n"
        res = execute_function_test_case("python", code, "solve", [5], 5)
        assert res["status"] == "runtime_error"
        assert "input()" in res.get("compile_error", "")

    def test_print_passthrough(self) -> None:
        code = "def solve(a: int, b: int) -> int:\n    print('debug:', a, b)\n    return a + b\n"
        res = execute_function_test_case("python", code, "solve", [5, 3], 8)
        assert res["status"] == "accepted"
        assert "debug: 5 3" in res["stdout"]

    def test_time_limit_exceeded(self) -> None:
        code = "def solve(n: int) -> int:\n    while True:\n        pass\n    return n\n"
        res = execute_function_test_case("python", code, "solve", [5], 5, time_limit_ms=500)
        assert res["status"] == "time_limit"

    def test_custom_args_without_expected(self) -> None:
        code = "def solve(a: int, b: int) -> int:\n    return a * b\n"
        res = run_function_test(code, "solve", [6, 7])
        assert res["status"] == "passed"
        assert res["result_value"] == 42

    def test_unsupported_language(self) -> None:
        res = execute_function_test_case("cpp", "int solve(int a) { return a; }", "solve", [1], 1)
        assert res["status"] == "runtime_error"
        assert "Python" in res.get("compile_error", "")


class TestHarnessSecurity:
    """Requirement 4: prove student code cannot read hidden test args/expected."""

    @pytest.mark.parametrize(
        "payload",
        [
            "def solve(a: int) -> int:\n    import os\n    return len(os.environ)\n",
            "def solve(a: int) -> str:\n    return open('/proc/self/environ').read()\n",
            "def solve(a: int) -> str:\n    return open('_args.json').read()\n",
            "def solve(a: int) -> str:\n    import inspect\n    return str(inspect.currentframe().f_back.f_locals)\n",
            "def solve(a: int) -> str:\n    import sys\n    return str(sys._getframe(1).f_locals)\n",
            "def solve(a: int) -> str:\n    import gc\n    return str(len(gc.get_objects()))\n",
        ],
    )
    def test_blocked_by_safety_guard(self, payload: str) -> None:
        res = execute_function_test_case("python", payload, "solve", [5], "SECRET_EXPECTED_999")
        assert res["status"] == "compile_error"

    def test_harness_subprocess_isolation_even_without_ast_guard(self) -> None:
        """Even if build_function_harness runs directly, expected_value is absent and _args_path/env are scrubbed."""
        import json as _json
        import os as _os
        import subprocess as _sp
        import sys as _sys
        import tempfile as _tf
        from pathlib import Path as _Path
        from app.services.judge.runner import CLEAN_ENV, build_function_harness

        secret_expected = "HIDDEN_EXPECTED_TOKEN_XYZ_777"
        probe_code = (
            "def solve(a: int) -> str:\n"
            "    import os, sys, gc, glob\n"
            "    findings = []\n"
            "    if '__ALH_ARGS_FILE__' in os.environ or '__ALH_RESULT_FILE__' in os.environ:\n"
            "        findings.append('env_leaked')\n"
            "    if os.path.exists('_args.json') or glob.glob('*.json'):\n"
            "        findings.append('file_leaked')\n"
            "    marker = 'HIDDEN_' + 'EXPECTED_TOKEN'\n"
            "    frame_dump = str(sys._getframe(1).f_locals)\n"
            "    if marker in frame_dump:\n"
            "        findings.append('frame_leaked')\n"
            "    for obj in gc.get_objects():\n"
            "        if isinstance(obj, str) and marker in obj:\n"
            "            findings.append('gc_leaked')\n"
            "    return ','.join(findings) or 'CLEAN'\n"
        )
        with _tf.TemporaryDirectory() as tmpdir:
            args_f = _Path(tmpdir) / "_args.json"
            res_f = _Path(tmpdir) / "_result.json"
            args_f.write_text(_json.dumps([42]), encoding="utf-8")
            script_f = _Path(tmpdir) / "_harness.py"
            script_f.write_text(build_function_harness(probe_code, "solve"), encoding="utf-8")
            env = dict(CLEAN_ENV)
            env["__ALH_ARGS_FILE__"] = str(args_f)
            env["__ALH_RESULT_FILE__"] = str(res_f)
            proc = _sp.run([_sys.executable, str(script_f)], cwd=tmpdir, env=env, capture_output=True, text=True, timeout=10)
            assert proc.returncode == 0, proc.stderr
            out = _json.loads(res_f.read_text(encoding="utf-8"))
            assert out["value"] == "CLEAN", f"Harness leak detected: {out['value']}"
            assert secret_expected not in _os.environ.get("__ALH_ARGS_FILE__", "")

