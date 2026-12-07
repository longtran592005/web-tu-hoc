"""CUR-13 Phase B integrity tests (B1 mappings, B2 skeletons, B3 Python video sets, B4 report)."""

from __future__ import annotations

from pathlib import Path

import yaml

from scripts.seed_cur13_phase_b import B1_MAPPINGS, B2_SKELETONS, B3_VIDEO_SETS, REPORT_PATH

ROOT = Path(__file__).resolve().parents[2]
YAML_PATH = ROOT / "seed_data" / "ctdt" / "dhtb_cntt.yaml"


def _in_scope_codes() -> set[str]:
    data = yaml.safe_load(YAML_PATH.read_text(encoding="utf-8"))
    return {str(c["course_code"]) for c in data["courses"] if c.get("is_in_scope")}


def test_b1_b2_cover_all_in_scope_courses_without_overlap() -> None:
    in_scope_codes = _in_scope_codes()
    b1_codes = set(B1_MAPPINGS.keys())
    b2_codes = {code for code, _, _, _ in B2_SKELETONS}

    assert b1_codes.isdisjoint(b2_codes), f"Overlap between B1 and B2: {b1_codes & b2_codes}"
    assert b1_codes | b2_codes == in_scope_codes, (
        f"Missing={in_scope_codes - (b1_codes | b2_codes)}, Extra={(b1_codes | b2_codes) - in_scope_codes}"
    )
    assert len(b2_codes) == 11


def test_b3_video_sets_have_valid_ids_and_vietnamese_rationale() -> None:
    assert {s["module_code"] for s in B3_VIDEO_SETS} == {"FND-03", "FND-09"}
    for rset in B3_VIDEO_SETS:
        units = rset["units"]
        assert len(units) >= 3
        for vid, title, duration, rationale_vi, weeks in units:
            assert len(vid) == 11
            assert title.strip() and "placeholder" not in title.lower()
            assert duration > 0
            assert len(rationale_vi.split()) >= 12, f"Rationale too short for {vid}: {rationale_vi}"
            assert len(weeks) >= 1


def test_b4_coverage_report_exists_and_lists_all_in_scope_courses() -> None:
    assert REPORT_PATH.exists(), f"Missing coverage report: {REPORT_PATH}"
    text = REPORT_PATH.read_text(encoding="utf-8")
    for code in _in_scope_codes():
        assert code in text, f"Course {code} missing from {REPORT_PATH}"
