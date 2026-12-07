"""Unit tests cho bộ máy so khớp tài liệu học tập theo chủ đề (Curriculum Resource Matcher)."""

from app.services.curriculum_matcher import (
    check_blacklist,
    get_expanded_keywords,
    remove_vietnamese_diacritics,
    score_resource_match,
    tokenize,
)


def test_remove_vietnamese_diacritics() -> None:
    assert remove_vietnamese_diacritics("Lập trình C++ cơ bản") == "lap trinh c++ co ban"
    assert remove_vietnamese_diacritics("Đệ quy & Con trỏ") == "de quy & con tro"
    assert remove_vietnamese_diacritics("Cấu trúc dữ liệu và Giải thuật") == "cau truc du lieu va giai thuat"
    assert remove_vietnamese_diacritics("") == ""


def test_tokenize() -> None:
    tokens = tokenize("Lập trình C++: Biến, Kiểu dữ liệu (int, float) & cin/cout")
    assert "c++" in tokens
    assert "bien" in tokens
    assert "kieu" in tokens
    assert "int" in tokens
    assert "float" in tokens
    assert "cin" in tokens
    assert "cout" in tokens


def test_synonym_expansion() -> None:
    tokens = ["bien", "con", "tro"]
    expanded = get_expanded_keywords(tokens)
    assert "variable" in expanded or "variables" in expanded
    assert "pointer" in expanded or "pointers" in expanded

    en_tokens = ["pointer", "recursion"]
    en_expanded = get_expanded_keywords(en_tokens)
    assert "con" in en_expanded or "tro" in en_expanded
    assert "de" in en_expanded or "quy" in en_expanded


def test_blacklist_enforcement() -> None:
    # FND-01 (C/C++) tuyệt đối cấm CSS, JavaScript, React, Python, HTML
    is_bad, bad_word = check_blacklist("13. Hoàn thiện phần bán vé | Tour places CSS (F8 Official)", "FND-01")
    assert is_bad is True
    assert bad_word == "css"

    is_bad, bad_word = check_blacklist("javascript.info: Promises, Async and Await", "FND-01")
    assert is_bad is True
    assert bad_word in ("javascript", "js")

    # FND-01 chấp nhận video C++
    is_bad, _ = check_blacklist("Khái niệm biến? | Nhập xuất dữ liệu trong C++", "FND-01")
    assert is_bad is False

    # WEB-01 (HTML/CSS) cấm C++, Pointer, Python
    is_bad, bad_word = check_blacklist("Con trỏ trong C++ và quản lý bộ nhớ", "WEB-01")
    assert is_bad is True
    assert bad_word in ("c++", "cpp", "pointer", "con tro")


def test_score_resource_match_positive() -> None:
    score, matched_kw, is_blacklisted = score_resource_match(
        week_title="Giới thiệu lập trình, Biến & Kiểu dữ liệu cơ bản",
        week_concepts=["Biến và hằng", "Kiểu dữ liệu nguyên thuỷ (int, float, double, char, bool)", "Nhập xuất cơ bản (cin, cout)"],
        week_objectives=["Nắm vững khai báo biến", "Sử dụng cin/cout thành thạo"],
        resource_title="Khái niệm biến? | Nhập xuất dữ liệu trong C++",
        resource_desc="Hướng dẫn khai báo biến, kiểu dữ liệu int, float và nhập xuất cin cout trong C++",
        module_code="FND-01",
    )
    assert is_blacklisted is False
    assert score >= 0.7
    assert "bien" in matched_kw
    assert any(k in matched_kw for k in ("nhap", "xuat", "cin", "cout", "du", "lieu"))


def test_score_resource_match_negative_and_blacklist() -> None:
    # Trường hợp tuần 1 FND-01 bị gán nhầm video CSS
    score, matched_kw, is_blacklisted = score_resource_match(
        week_title="Giới thiệu lập trình, Biến & Kiểu dữ liệu cơ bản",
        week_concepts=["Biến và hằng", "Kiểu dữ liệu nguyên thuỷ"],
        week_objectives=["Nắm vững cú pháp cơ bản C++"],
        resource_title="13. Hoàn thiện phần bán vé | Tour places CSS (F8 Official)",
        resource_desc="Xây dựng giao diện web bán vé máy bay với CSS Flexbox",
        module_code="FND-01",
    )
    assert is_blacklisted is True
    assert score == 0.0
    assert "BLACKLISTED: css" in matched_kw[0]
