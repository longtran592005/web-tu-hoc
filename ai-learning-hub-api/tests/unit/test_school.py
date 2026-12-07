"""Unit test cho quy tắc mã sinh viên/lớp/khóa (khớp src/lib/school.ts bên frontend)."""

from app.api.deps import (
    class_from_code,
    cohort_from_code,
    is_valid_student_code,
    normalize_email_default,
)


def test_class_from_code_mapping() -> None:
    """23→DH12-CNTT, 24→DH13-CNTT, 25→DH14-CNTT, 26→DH15-CNTT."""
    assert class_from_code("2300273") == "DH12-CNTT"
    assert class_from_code("2400158") == "DH13-CNTT"
    assert class_from_code("2500342") == "DH14-CNTT"
    assert class_from_code("2600310") == "DH15-CNTT"
    assert class_from_code("2200273") is None
    assert class_from_code("GV0219") is None


def test_cohort_from_code() -> None:
    """Cohort = 2 chữ số đầu → DH12..DH15."""
    assert cohort_from_code("2300273") == "DH12"
    assert cohort_from_code("2600310") == "DH15"
    assert cohort_from_code("9900999") is None


def test_is_valid_student_code() -> None:
    """Chỉnh 7 chữ số, khối 23-26."""
    assert is_valid_student_code("2300273")
    assert is_valid_student_code("2600310")
    assert not is_valid_student_code("2200273")  # khối cũ
    assert not is_valid_student_code("2700310")  # khối tương lai
    assert not is_valid_student_code("9900999")  # mã thi + chỉ 7 số
    assert not is_valid_student_code("230027")  # 6 chữ số
    assert not is_valid_student_code("2300273x")  # không phải số


def test_normalize_email_default() -> None:
    """Email mặc định khớp frontend: {code}@student.alh.edu.vn."""
    assert normalize_email_default("2600888") == "2600888@student.alh.edu.vn"
