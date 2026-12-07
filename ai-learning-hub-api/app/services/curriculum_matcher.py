"""Bộ máy so khớp tài liệu học tập theo chủ đề (Curriculum Resource Matcher).

Tuân thủ quy chuẩn CUR-5:
- Chuẩn hóa tiếng Việt (bỏ dấu, chuyển chữ thường).
- Từ điển đồng nghĩa Việt-Anh theo lĩnh vực CNTT.
- BM25 / token overlap giữa tuần học và tài liệu.
- Blacklist theo lĩnh vực (ngăn tuyệt đối gán CSS/JS vào C/C++ hoặc ngược lại).
"""

from __future__ import annotations

import re
import unicodedata
from typing import Any

# Từ điển đồng nghĩa 2 chiều Việt - Anh theo chuyên ngành CNTT
SYNONYMS_DICT: dict[str, list[str]] = {
    "bien": ["variable", "variables", "khai bao bien"],
    "kieu du lieu": ["data type", "datatype", "datatypes", "primitive types", "int", "float", "char", "bool"],
    "toan tu": ["operator", "operators", "arithmetic", "logic", "boolean"],
    "nhap xuat": ["input", "output", "io", "cin", "cout", "scanf", "printf"],
    "re nhanh": ["branching", "if else", "switch case", "dieu kien", "conditional"],
    "vong lap": ["loop", "loops", "for", "while", "do while", "iteration"],
    "ham": ["function", "functions", "method", "methods", "procedure", "call stack"],
    "tham so": ["parameter", "parameters", "argument", "tham tri", "tham chieu", "pass by value", "pass by reference"],
    "de quy": ["recursion", "recursive", "base case"],
    "mang": ["array", "arrays", "vector", "danh sach"],
    "chuoi": ["string", "strings", "c-string", "std::string", "text"],
    "con tro": ["pointer", "pointers", "address", "dia chi o nho", "dereference"],
    "cap phat dong": ["dynamic memory", "malloc", "free", "new", "delete", "heap"],
    "huong doi tuong": ["oop", "object oriented", "lop", "class", "doi tuong", "object"],
    "ke thua": ["inheritance", "inherit", "subclass", "derived class"],
    "da hinh": ["polymorphism", "virtual function", "override"],
    "dong goi": ["encapsulation", "private", "public", "protected"],
    "danh sach lien ket": ["linked list", "singly linked list", "doubly linked list"],
    "ngan xep": ["stack", "lifo", "push", "pop"],
    "hang doi": ["queue", "fifo", "enqueue", "dequeue"],
    "cay": ["tree", "binary tree", "bst", "cay nhi phan"],
    "do thi": ["graph", "bfs", "dfs", "dijkstra", "dinh", "canh"],
    "sap xep": ["sort", "sorting", "bubble sort", "quick sort", "merge sort"],
    "tim kiem": ["search", "searching", "binary search", "tim kiem nhi phan"],
    "bang bam": ["hash table", "hash map", "hashmap", "bambam"],
    "co so du lieu": ["database", "sql", "rdbms", "relational database"],
    "truy van": ["query", "select", "insert", "update", "delete"],
    "khoa chinh": ["primary key"],
    "khoa ngoai": ["foreign key"],
    "chuan hoa": ["normalization", "1nf", "2nf", "3nf"],
    "he dieu hanh": ["operating system", "os", "process", "thread", "tien trinh", "luong"],
    "mang may tinh": ["computer network", "networking", "tcp", "udp", "ip", "osi", "http"],
    "html": ["html5", "semantic tag", "the ngu nghia", "dom"],
    "css": ["stylesheet", "styling", "flexbox", "grid", "responsive", "box model"],
    "javascript": ["js", "es6", "dom manipulation", "async", "await", "promise", "event loop"],
    "react": ["reactjs", "react.js", "hooks", "useState", "useEffect", "component", "jsx"],
    "nodejs": ["node.js", "node", "express", "backend", "api", "rest api"],
    "machine learning": ["ml", "hoc may", "regression", "classification", "hoi quy", "phan loai"],
    "deep learning": ["hoc sau", "neural network", "mang no-ron", "cnn", "rnn", "transformer"],
    "kiem thu": ["testing", "unit test", "integration test", "qa"],
    "devops": ["ci cd", "docker", "container", "kubernetes", "linux"],
    "an toan thong tin": ["security", "cybersecurity", "vulnerability", "ma hoa", "encryption"],
}

# Blacklist từ khóa theo mã học phần (ngăn tuyệt đối gán chéo công nghệ)
MODULE_BLACKLIST: dict[str, set[str]] = {
    # C/C++ tuyệt đối không chứa web, js, python, css
    "FND-01": {"css", "html", "javascript", "js", "python", "django", "react", "vue", "node", "php", "sql"},
    "FND-02": {"css", "html", "javascript", "js", "python", "django", "react", "vue", "node", "php", "sql"},
    "FND-03": {"css", "html", "javascript", "js", "django", "react", "vue", "node", "php"},
    # HTML/CSS không chứa C++, Python, DSA con trỏ
    "WEB-01": {"c++", "cpp", "pointer", "con tro", "python", "django", "machine learning", "dsa", "giai thuat"},
    # JavaScript không chứa C++, Python, CSS layout
    "WEB-02": {"c++", "cpp", "pointer", "con tro", "python", "django", "machine learning"},
    # React không chứa C++, Python backend
    "WEB-03": {"c++", "cpp", "pointer", "python", "angular", "vue"},
    # Databases không chứa CSS, HTML, pointer
    "FND-05": {"css", "html", "react", "c++", "pointer", "con tro"},
    # Linux/Git không chứa React, CSS
    "FND-06": {"css", "html", "react", "pointer", "con tro"},
    # OS không chứa CSS, HTML, React
    "FND-07": {"css", "html", "react", "javascript"},
    # Networks không chứa CSS, pointer
    "FND-08": {"css", "html", "react", "pointer", "con tro"},
    # Python không chứa C++, pointer, CSS
    "FND-09": {"c++", "cpp", "pointer", "con tro", "css", "html"},
}


def remove_vietnamese_diacritics(text: str) -> str:
    """Loại bỏ dấu tiếng Việt để chuẩn hóa chuỗi phục vụ tìm kiếm."""
    if not text:
        return ""
    # Thay thế d/D gạch ngang đặc thù
    text = re.sub(r"[đĐ]", "d", text)
    # NFD phân rã ký tự và dấu
    norm = unicodedata.normalize("NFD", text)
    # Lọc bỏ các dấu kết hợp (combining marks)
    without_marks = "".join(ch for ch in norm if unicodedata.category(ch) != "Mn")
    return without_marks.lower()


def tokenize(text: str) -> list[str]:
    """Tách từ, chuẩn hóa và loại bỏ ký tự đặc biệt."""
    norm = remove_vietnamese_diacritics(text)
    # Tách theo chữ cái, số, ký tự đặc biệt công nghệ như c++
    tokens = re.findall(r"[a-z0-9+#]+", norm)
    # Lọc bỏ từ quá ngắn (trừ c, js, r)
    valid_tokens = [t for t in tokens if len(t) >= 2 or t in ("c", "r")]
    return valid_tokens


def get_expanded_keywords(tokens: list[str]) -> set[str]:
    """Mở rộng tập từ khóa với các từ đồng nghĩa Việt - Anh."""
    expanded = set(tokens)
    text_joined = " ".join(tokens)
    for vi_phrase, en_list in SYNONYMS_DICT.items():
        if vi_phrase in text_joined or any(t in vi_phrase for t in tokens):
            for en_term in en_list:
                for sub in tokenize(en_term):
                    expanded.add(sub)
        for en_term in en_list:
            if en_term in text_joined or any(t in en_term for t in tokens):
                for sub in tokenize(vi_phrase):
                    expanded.add(sub)
    return expanded


def check_blacklist(text: str, module_code: str) -> tuple[bool, str]:
    """Kiểm tra xem văn bản có vi phạm blacklist của học phần không."""
    prefix = module_code.split("-")[0] if "-" in module_code else module_code
    blacklist = MODULE_BLACKLIST.get(module_code) or MODULE_BLACKLIST.get(prefix, set())
    if not blacklist:
        return False, ""

    tokens = set(tokenize(text))
    for bad in blacklist:
        bad_norm = remove_vietnamese_diacritics(bad)
        if " " in bad_norm:
            if bad_norm in remove_vietnamese_diacritics(text):
                return True, bad
        else:
            if bad_norm in tokens:
                return True, bad
    return False, ""


def score_resource_match(
    week_title: str,
    week_concepts: list[str] | None,
    week_objectives: list[str] | None,
    resource_title: str,
    resource_desc: str = "",
    module_code: str = "FND-01",
) -> tuple[float, list[str], bool]:
    """Tính toán điểm khớp (0.0 .. 1.0) giữa tuần học và tài liệu nguồn.

    Trả về:
    - match_score: float từ 0.0 đến 1.0
    - matched_keywords: danh sách từ khóa trùng khớp làm bằng chứng
    - is_blacklisted: True nếu vi phạm blacklist công nghệ
    """
    # 1. Kiểm tra blacklist
    full_resource_text = f"{resource_title} {resource_desc}"
    is_bad, bad_word = check_blacklist(full_resource_text, module_code)
    if is_bad:
        return 0.0, [f"BLACKLISTED: {bad_word}"], True

    # 2. Xây dựng tập từ khóa tuần học (tiêu đề + khái niệm + mục tiêu)
    week_parts = [week_title]
    if week_concepts:
        week_parts.extend(week_concepts)
    if week_objectives:
        week_parts.extend(week_objectives)
    week_full_text = " ".join(week_parts)

    week_tokens = tokenize(week_full_text)
    expanded_week_kw = get_expanded_keywords(week_tokens)

    # 3. Tập từ khóa của tài liệu
    res_tokens = set(tokenize(full_resource_text))

    # 4. Tìm giao điểm từ khóa
    matched = expanded_week_kw.intersection(res_tokens)
    # Bỏ các từ vô nghĩa quá phổ biến
    stop_words = {"hoc", "bai", "khoa", "trong", "cho", "tap", "tong", "quan", "cac", "nhung", "co", "ban", "nang", "cao", "intro", "introduction", "tutorial", "guide", "learn"}
    meaningful_matched = [w for w in matched if w not in stop_words and len(w) >= 2]

    if not meaningful_matched:
        return 0.0, [], False

    # Điểm số: tỉ lệ từ khóa cốt lõi trùng khớp + trọng số theo số lượng
    score = min(1.0, 0.4 + (len(meaningful_matched) * 0.15))

    return round(score, 2), meaningful_matched, False
