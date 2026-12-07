"""Kiểm tra tính toàn vẹn của dữ liệu trường Đại học Thái Bình trong seed_data."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
SEED_DIR = ROOT / "seed_data"

# Danh sách cán bộ lãnh đạo và Ban Giám hiệu trường Đại học Thái Bình (nguồn chuẩn)
REAL_LEADERSHIP_NAMES: set[str] = {
    "Phạm Quốc Thành",
    "Hà Văn Đổng",
    "Trần Thị Hòa",
    "Trần Công Thức",
    "Trần Hữu Anh",
    "Trần Thế Quang",
    "Trần Bách Hiếu",
    "Nguyễn Văn Hiến",
    "Đinh Ngọc Chính",
}

EXPECTED_10_MAJOR_CODES = {
    "QLKT",
    "QTKD",
    "TCNH",
    "KT",
    "CNTT",
    "CK",
    "DDT",
    "LUAT",
    "CCT",
    "QHQT",
}


def test_seed_accounts_do_not_contain_real_leadership_names() -> None:
    """Yêu cầu 3: Tài khoản mẫu GIỮ TÊN GIẢ; KHÔNG tạo tài khoản mẫu mang tên cán bộ thật."""
    seed_files = ["students.json", "teachers.json", "admin.json"]
    for file_name in seed_files:
        path = SEED_DIR / file_name
        assert path.exists(), f"Không tìm thấy file {file_name}"
        accounts = json.loads(path.read_text(encoding="utf-8"))
        for acc in accounts:
            full_name = acc.get("fullName", "")
            # Chuẩn hóa bỏ tiền tố học vị để so khớp
            clean_name = (
                full_name.replace("TS. ", "")
                .replace("ThS. ", "")
                .replace("PGS. ", "")
                .replace("GS. ", "")
                .strip()
            )
            assert clean_name not in REAL_LEADERSHIP_NAMES, (
                f"Tài khoản {acc.get('code')} có tên '{full_name}' trùng cán bộ trường!"
            )


def test_seed_courses_contains_all_10_official_majors() -> None:
    """courses.json phải có đủ đúng 10 ngành thật của trường và không còn chuyên ngành tự đặt."""
    path = SEED_DIR / "courses.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    majors = [row for row in data if str(row.get("id", "")).startswith("maj_")]

    assert len(majors) == 10, f"Mong đợi 10 ngành, nhưng có {len(majors)}"
    major_codes = {m["code"] for m in majors}
    assert major_codes == EXPECTED_10_MAJOR_CODES

    # Không còn SE, CS, DS, CE làm ngành
    deprecated_codes = {"SE", "CS", "DS", "CE"}
    assert not major_codes.intersection(deprecated_codes), (
        f"Vẫn còn mã chuyên ngành cũ trong bảng ngành: {major_codes.intersection(deprecated_codes)}"
    )


def test_majors_belong_to_correct_faculties() -> None:
    """Các ngành phải gán đúng khoa chủ quản."""
    path = SEED_DIR / "courses.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    majors = [row for row in data if str(row.get("id", "")).startswith("maj_")]

    tech_codes = {"CNTT", "CK", "DDT"}
    econ_codes = {"QLKT", "KT", "QTKD", "TCNH", "LUAT", "QHQT", "CCT"}

    for m in majors:
        code = m["code"]
        fac_id = m.get("faculty_id")
        if code in tech_codes:
            assert fac_id == "fac_tech", f"Ngành {code} phải thuộc fac_tech nhưng có {fac_id}"
        elif code in econ_codes:
            assert fac_id == "fac_econ_law", (
                f"Ngành {code} phải thuộc fac_econ_law nhưng có {fac_id}"
            )


def test_students_seed_all_belong_to_cntt() -> None:
    """Tất cả sinh viên CNTT lớp DH12-DH15 phải trỏ ngành Công nghệ thông tin."""
    path = SEED_DIR / "students.json"
    students = json.loads(path.read_text(encoding="utf-8"))
    for s in students:
        code = s.get("code")
        major = s.get("majorName")
        assert major == "Công nghệ thông tin", (
            f"Sinh viên {code} có majorName={major} thay vì Công nghệ thông tin"
        )
