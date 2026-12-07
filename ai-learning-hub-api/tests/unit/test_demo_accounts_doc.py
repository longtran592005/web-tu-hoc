"""Kiểm tra tính nhất quán của bảng tài khoản demo trong README với dữ liệu seed thật."""

import json
from pathlib import Path


def test_readme_demo_accounts_match_seed() -> None:
    api_root = Path(__file__).resolve().parents[2]
    fe_root = api_root.parent / "tuhoc-opencode"
    seed_dir = api_root / "seed_data"

    with (seed_dir / "students.json").open(encoding="utf-8") as f:
        students = json.load(f)
    with (seed_dir / "teachers.json").open(encoding="utf-8") as f:
        teachers = json.load(f)
    with (seed_dir / "admin.json").open(encoding="utf-8") as f:
        admins = json.load(f)

    st_2300273 = next(s for s in students if s["code"] == "2300273")
    tc_gv0219 = next(t for t in teachers if t["code"] == "GV0219")
    tc_gv0345 = next(t for t in teachers if t["code"] == "GV0345")
    ad_0001 = next(a for a in admins if a["code"] == "AD0001")

    assert st_2300273["fullName"] == "Trần Văn Long"
    assert st_2300273["className"] == "DH12-CNTT"
    assert tc_gv0219["fullName"] == "TS. Nguyễn Thị Hồng Nhung"
    assert tc_gv0345["fullName"] == "ThS. Đặng Văn Kiên"
    assert ad_0001["fullName"] == "Lê Quốc Bảo"

    # Đọc README backend
    api_readme = (api_root / "README.md").read_text(encoding="utf-8")
    assert "2300273" in api_readme
    assert "Trần Văn Long" in api_readme
    assert "DH12-CNTT" in api_readme
    assert "GV0219" in api_readme
    assert "TS. Nguyễn Thị Hồng Nhung" in api_readme
    assert "AD0001" in api_readme
    assert "Lê Quốc Bảo" in api_readme
    assert "GV. Nguyễn Văn B" not in api_readme
    assert "ThS. Nguyễn Văn A" not in api_readme

    # Đọc README frontend nếu tồn tại
    if (fe_root / "README.md").exists():
        fe_readme = (fe_root / "README.md").read_text(encoding="utf-8")
        assert "2300273" in fe_readme
        assert "Trần Văn Long" in fe_readme
        assert "DH12-CNTT" in fe_readme
        assert "GV0219" in fe_readme
        assert "TS. Nguyễn Thị Hồng Nhung" in fe_readme
        assert "AD0001" in fe_readme
