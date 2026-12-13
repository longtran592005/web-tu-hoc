"""C4: Chẩn đoán mẫu lỗi lập trình lặp lại từ mã nguồn & verdict (không cần LLM)."""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class DetectedErrorPattern:
    error_code: str
    label: str
    remediation_tip: str


def analyze_code_errors(code: str, verdict: str = "") -> list[DetectedErrorPattern]:
    """Phát hiện mẫu lỗi phổ biến từ code & verdict (WA/TLE/RE/CE)."""
    src = code or ""
    v = (verdict or "").upper()
    found: list[DetectedErrorPattern] = []

    # 1. Nhầm phép gán = với so sánh == trong if/while (C/JS)
    if re.search(r"\b(if|while)\s*\([^=<>!]*[^=!<>]=[^=][^)]*\)", src):
        found.append(
            DetectedErrorPattern(
                error_code="assign_vs_eq",
                label="Có thể nhầm phép gán (=) với so sánh (==)",
                remediation_tip="Kiểm tra lại điều kiện trong if/while: dùng == để so sánh bằng.",
            )
        )

    # 2. Nguy cơ lỗi off-by-one (<= len(...) hoặc <= arr.length hoặc <= vec.size())
    if re.search(r"<=\s*(\w+\.length\b|\w+\.size\s*\(|len\s*\()", src):
        found.append(
            DetectedErrorPattern(
                error_code="off_by_one",
                label="Nguy cơ lỗi off-by-one ở biên vòng lặp",
                remediation_tip="Chỉ số mảng bắt đầu từ 0 đến n-1; thử dùng < len(...) thay vì <=.",
            )
        )

    # 3. Chia cho 0 / không kiểm tra mẫu số
    if ("RE" in v or "ZERO" in v or "RUNTIME" in v) or (
        re.search(r"/\s*[a-zA-Z_]\w*", src) and not re.search(r"if\s+[^:\n]*!=\s*0", src)
    ):
        if "RE" in v or "ZERO" in v:
            found.append(
                DetectedErrorPattern(
                    error_code="division_or_bounds_runtime",
                    label="Lỗi thực thi (chia cho 0 hoặc vượt biên)",
                    remediation_tip="Kiểm tra điều kiện biên (n == 0, mẫu != 0, chỉ số hợp lệ) trước khi truy cập/chia.",
                )
            )

    # 4. Nguy cơ vòng lặp vô hạn / TLE
    if "TLE" in v or "TIME_LIMIT" in v:
        found.append(
            DetectedErrorPattern(
                error_code="wrong_complexity_tle",
                label="Quá thời gian (TLE) — cần tối ưu độ phức tạp",
                remediation_tip="Kiểm tra vòng lặp lồng nhau O(n²) hoặc điều kiện thoát while; thử dùng HashMap/con trỏ kép.",
            )
        )

    # 5. Thiếu xử lý trường hợp biên khi WA
    if "WA" in v or "WRONG_ANSWER" in v:
        if not found:
            found.append(
                DetectedErrorPattern(
                    error_code="missing_edge_case",
                    label="Sai kết quả (WA) — có thể thiếu trường hợp biên",
                    remediation_tip="Tự kiểm tra với đầu vào rỗng, n=1, số âm hoặc phần tử trùng lặp.",
                )
            )

    return found
