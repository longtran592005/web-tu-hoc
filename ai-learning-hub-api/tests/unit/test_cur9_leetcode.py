"""Unit tests for CUR-9 LeetCode-style code practice engine."""

from app.services.judge.runner import compare_outputs, normalize_output, wrap_python_code


def test_normalize_output_whitespace_and_newlines():
    raw = "   hello world   \r\nline 2   \r\n\r\n"
    expected = "   hello world\nline 2"
    assert normalize_output(raw) == expected


def test_compare_outputs_exact_match():
    assert compare_outputs("0 1\n", "0 1")
    assert compare_outputs("true", "true\n\n")
    assert not compare_outputs("0 1", "0 2")


def test_compare_outputs_float_tolerance():
    # Within 1e-6 tolerance
    assert compare_outputs("3.1415926", "3.1415930")
    # Multiple float tokens
    assert compare_outputs("1.0000001 2.0000002", "1.0000000 2.0000000")
    # Outside tolerance
    assert not compare_outputs("3.14", "3.15")


def test_wrap_python_code_single_parameter():
    code = "def solve(s):\n    return s == s[::-1]"
    wrapped = wrap_python_code(code)
    assert "if __name__ == '__main__':" in wrapped
    assert "inspect.signature(solve)" in wrapped


def test_wrap_python_code_two_parameters():
    code = "def solve(nums, target):\n    return [0, 1]"
    wrapped = wrap_python_code(code)
    assert "if __name__ == '__main__':" in wrapped
    assert "solve(*_args)" in wrapped


def test_wrap_python_code_bypass_when_io_used():
    code = "import sys\nraw = sys.stdin.read()\nprint(raw)"
    wrapped = wrap_python_code(code)
    # Shouldn't wrap if sys.stdin or input() is already used
    assert wrapped == code
