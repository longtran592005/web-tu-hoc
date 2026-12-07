"""Kiểm thử tính toàn vẹn và chuẩn mực của Giáo trình hệ thống (system_textbook) Tier A (CUR-6D)."""

import json
from pathlib import Path
import pytest
from scripts.verify_lecture_code import extract_code_blocks, verify_snippet

ROOT = Path(__file__).resolve().parents[2]
TEXTBOOKS_DIR = ROOT / "seed_data" / "curriculum" / "system_textbooks"
ALL_MODULES_FILE = ROOT / "seed_data" / "curriculum" / "all_modules_weeks.json"

TIER_A_MODULES = [
    "FND-01", "FND-02", "FND-03", "FND-04", "FND-05",
    "FND-06", "FND-07", "FND-08", "FND-09", "FND-10",
    "WEB-01", "WEB-02", "WEB-03", "WEB-04", "WEB-05",
    "AIML-01", "AIML-02", "AIML-03", "AIML-04", "AIML-05", "AIML-06", "AIML-07",
    "DATA-01", "DATA-02", "DATA-03", "DATA-04", "DATA-05", "DATA-06",
]


def test_tier_a_system_textbooks_completeness():
    """Mọi học phần Tier A đều phải có giáo trình hệ thống đủ số chương tương ứng số tuần."""
    assert TEXTBOOKS_DIR.exists(), f"Thư mục {TEXTBOOKS_DIR} không tồn tại"
    assert ALL_MODULES_FILE.exists(), f"Tệp {ALL_MODULES_FILE} không tồn tại"

    with open(ALL_MODULES_FILE, "r", encoding="utf-8") as f:
        modules_data = json.load(f)

    for mod_code in TIER_A_MODULES:
        assert mod_code in modules_data, f"Học phần {mod_code} thiếu trong all_modules_weeks.json"
        expected_weeks = len(modules_data[mod_code]["weeks"])
        mod_dir = TEXTBOOKS_DIR / mod_code
        assert mod_dir.exists(), f"Thiếu thư mục giáo trình cho học phần {mod_code}"

        for w_no in range(1, expected_weeks + 1):
            ch_file = mod_dir / f"chuong-{w_no}.md"
            assert ch_file.exists(), f"Học phần {mod_code} thiếu tệp {ch_file.name}"


def test_system_textbook_pedagogical_structure():
    """Mỗi chương giáo trình phải có cấu trúc sư phạm chuẩn và độ dài yêu cầu."""
    sample_files = [
        TEXTBOOKS_DIR / "FND-01" / "chuong-1.md",
        TEXTBOOKS_DIR / "FND-05" / "chuong-1.md",
        TEXTBOOKS_DIR / "WEB-01" / "chuong-1.md",
        TEXTBOOKS_DIR / "AIML-04" / "chuong-1.md",
        TEXTBOOKS_DIR / "DATA-05" / "chuong-1.md",
    ]

    required_sections = [
        "MỤC TIÊU",
        "KHÁI NIỆM",
        "SƠ ĐỒ",
        "BẢNG SO SÁNH",
        "MÃ NGUỒN",
        "CÁC BẪY THƯỜNG GẶP",
        "BÀI TẬP TỰ KIỂM TRA",
    ]

    for file_path in sample_files:
        assert file_path.exists(), f"Thiếu tệp mẫu {file_path}"
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()

        # Kiểm tra độ dài văn bản (chứa nội dung giải thích phong phú)
        word_count = len(content.split())
        assert word_count >= 300, f"{file_path.name} quá ngắn: {word_count} từ"

        # Kiểm tra sự hiện diện của các đề mục sư phạm
        for sec in required_sections:
            assert sec in content, f"{file_path.name} thiếu phần: {sec}"


def test_system_textbook_code_blocks_syntax_validity():
    """100% các đoạn mã nguồn trong giáo trình hệ thống phải chuẩn cú pháp."""
    md_files = list(TEXTBOOKS_DIR.glob("**/*.md"))
    assert len(md_files) >= 127, f"Kỳ vọng ít nhất 127 chương, thực tế {len(md_files)}"

    total_blocks = 0
    for md_path in md_files:
        with open(md_path, "r", encoding="utf-8") as f:
            content = f.read()
        blocks = extract_code_blocks(content)
        for lang, code in blocks:
            total_blocks += 1
            is_ok, msg = verify_snippet(lang, code)
            assert is_ok, f"Lỗi cú pháp tại {md_path.parent.name}/{md_path.name} [{lang}]: {msg}"

    assert total_blocks >= 127, f"Kỳ vọng ít nhất 127 đoạn mã, thực tế {total_blocks}"
