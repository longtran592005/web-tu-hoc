"""Verify supported and unsupported programming languages for CUR-10.

Outputs a markdown table of language x status with real execution verification.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services.judge.runner import execute_test_case

LANGUAGES_TO_TEST = [
    {
        "name": "Python 3",
        "lang_id": "python",
        "code": "a, b = map(int, input().split())\nprint(a + b)",
        "input": "15 25\n",
        "expected": "40",
    },
    {
        "name": "C (GCC)",
        "lang_id": "c",
        "code": "#include <stdio.h>\nint main() {\n    int a, b;\n    if (scanf(\"%d %d\", &a, &b) == 2) printf(\"%d\\n\", a + b);\n    return 0;\n}",
        "input": "15 25\n",
        "expected": "40",
    },
    {
        "name": "JavaScript (Node)",
        "lang_id": "javascript",
        "code": "const fs = require('fs');\nconst [a, b] = fs.readFileSync('/dev/stdin', 'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(a + b);",
        "input": "15 25\n",
        "expected": "40",
    },
    {
        "name": "C++ (G++)",
        "lang_id": "cpp",
        "code": "#include <iostream>\nint main() { int a, b; if (std::cin >> a >> b) std::cout << (a + b) << std::endl; return 0; }",
        "input": "15 25\n",
        "expected": "40",
    },
    {
        "name": "Java (OpenJDK)",
        "lang_id": "java",
        "code": "import java.util.Scanner;\npublic class Solution { public static void main(String[] args) { Scanner sc = new Scanner(System.in); if (sc.hasNextInt()) { int a = sc.nextInt(); int b = sc.nextInt(); System.out.println(a + b); } } }",
        "input": "15 25\n",
        "expected": "40",
    },
]

def main():
    print("=== [CUR-10 A4] KIỂM TRA TRẠNG THÁI HỖ TRỢ CÁC NGÔN NGỮ LẬP TRÌNH ===")
    table_rows = []
    
    for item in LANGUAGES_TO_TEST:
        lang = item["lang_id"]
        res = execute_test_case(
            language=lang,
            code=item["code"],
            input_data=item["input"],
            expected_output=item["expected"],
            time_limit_ms=3000,
        )
        status = res.get("status")
        stdout = res.get("stdout", "").strip()
        stderr = res.get("stderr") or res.get("compile_error") or ""
        
        is_supported = status in {"accepted", "passed"}
        status_text = "Hỗ trợ chấm thật (Production)" if is_supported else "Chưa hỗ trợ (Khóa chọn trên UI)"
        sample_verdict = f"Status: {status} | Output: {repr(stdout)}" if is_supported else f"Rejected: {stderr[:60]}"
        
        table_rows.append({
            "name": item["name"],
            "lang_id": lang,
            "supported": is_supported,
            "status_text": status_text,
            "verdict": sample_verdict,
        })
        print(f" - {item['name']} ({lang}): {status_text} -> {sample_verdict}")

    candidate_dirs = [
        Path(__file__).resolve().parents[2] / "docs" / "evidence",
        Path(__file__).resolve().parents[1] / "docs" / "evidence",
        Path("/app/docs/evidence"),
        Path("./docs/evidence"),
    ]
    evidence_dir = Path("/tmp")
    for d in candidate_dirs:
        try:
            d.mkdir(parents=True, exist_ok=True)
            evidence_dir = d
            break
        except Exception:
            continue
    evidence_path = evidence_dir / "cur10_languages_matrix.txt"
    with evidence_path.open("w", encoding="utf-8") as f:
        f.write("# BẢNG TỔNG HỢP NGÔN NGỮ LẬP TRÌNH & TRẠNG THÁI HỖ TRỢ (CUR-10 A4)\n\n")
        f.write("| Ngôn ngữ | Mã định danh | Trạng thái hỗ trợ | Kết quả chạy bài mẫu |\n")
        f.write("|----------|-------------|-------------------|----------------------|\n")
        for r in table_rows:
            f.write(f"| {r['name']} | `{r['lang_id']}` | {r['status_text']} | {r['verdict']} |\n")

    print(f"\n[DONE] Đã lưu bảng ma trận ngôn ngữ vào: {evidence_path}")

if __name__ == "__main__":
    main()
