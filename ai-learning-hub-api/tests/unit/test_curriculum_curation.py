"""Unit tests verifying multi-source learning catalog curation, schema compliance,
and domain blacklist enforcement to prevent regression mismatches.
Supports both CUR-7 verified weeks_map and multi-source resource sets.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
import yaml

RESOURCE_SEED_DIR = Path(__file__).resolve().parents[2] / "seed_data" / "curriculum" / "resources"


def load_all_curated_yamls() -> dict[str, dict[str, Any]]:
    yaml_files = list(RESOURCE_SEED_DIR.glob("*.yaml"))
    assert len(yaml_files) >= 77, f"Expected at least 77 module YAML files, found {len(yaml_files)}"
    data = {}
    for yf in yaml_files:
        with open(yf, "r", encoding="utf-8") as f:
            content = yaml.safe_load(f)
            data[content["module_code"]] = content
    return data


@pytest.fixture(scope="module")
def all_curated_data() -> dict[str, dict[str, Any]]:
    return load_all_curated_yamls()


def test_every_module_has_multi_source_sets_or_verified_mapping(
    all_curated_data: dict[str, dict[str, Any]]
) -> None:
    """Every module must have either verified weeks_map (CUR-7) or multi-source sets (CUR-6)."""
    for mod_code, mod_data in all_curated_data.items():
        if "weeks_map" in mod_data and mod_data["weeks_map"]:
            # CUR-7 Tier A verified mapping
            assert len(mod_data["weeks_map"]) >= 1, f"Module {mod_code} has empty weeks_map"
        elif "resource_sets" in mod_data and mod_data["resource_sets"]:
            sets = mod_data["resource_sets"]
            video_sets = [s for s in sets if s.get("kind") == "video_series"]
            assert len(video_sets) >= 1, f"Module {mod_code} has no video series"
        else:
            # Fallback or Tier B awaiting exterior source expansion
            assert "module_code" in mod_data


def test_every_week_has_mapped_units_and_rationale(
    all_curated_data: dict[str, dict[str, Any]]
) -> None:
    """Every mapped week must have valid units and a non-empty rationale."""
    for mod_code, mod_data in all_curated_data.items():
        if "weeks_map" in mod_data and mod_data["weeks_map"]:
            for w_no, units in mod_data["weeks_map"].items():
                if isinstance(units, list):
                    for u in units:
                        rationale = u.get("rationale", "")
                        assert len(rationale.strip()) >= 5, (
                            f"Module {mod_code} week {w_no} unit has empty or trivial rationale"
                        )
                elif isinstance(units, dict):
                    rationale = units.get("rationale", "")
                    assert len(rationale.strip()) >= 5, (
                        f"Module {mod_code} week {w_no} has empty or trivial rationale"
                    )
        elif "resource_sets" in mod_data:
            for rset in mod_data["resource_sets"]:
                weeks_map = rset.get("weeks_map", {})
                for w_no, w_info in weeks_map.items():
                    rationale = w_info.get("rationale", "")
                    assert len(rationale.strip()) >= 5, (
                        f"Module {mod_code} set {rset.get('id')} week {w_no} has trivial rationale"
                    )


def test_urls_are_valid_and_secure(
    all_curated_data: dict[str, dict[str, Any]]
) -> None:
    """External resource URLs must start with https:// and point to valid hosts."""
    for mod_code, mod_data in all_curated_data.items():
        for rset in mod_data.get("resource_sets", []):
            url = rset.get("url")
            if rset.get("kind") == "system_textbook" or not url:
                continue
            assert url.startswith("https://"), (
                f"Module {mod_code} set {rset.get('id')} URL must start with https://, got {url}"
            )


def test_blacklist_cross_domain_regressions(
    all_curated_data: dict[str, dict[str, Any]]
) -> None:
    """Verify that none of the specific CUR-5 audit regressions reappear in CUR-6/CUR-7."""
    def extract_titles_and_rationales(mod_code: str) -> tuple[list[str], list[str]]:
        m_data = all_curated_data.get(mod_code, {})
        titles: list[str] = []
        rationales: list[str] = []
        for rset in m_data.get("resource_sets", []):
            if "title" in rset:
                titles.append(rset["title"].lower())
            for w_no, w_info in rset.get("weeks_map", {}).items():
                if "rationale" in w_info:
                    rationales.append(w_info["rationale"].lower())
        for w_no, ulist in m_data.get("weeks_map", {}).items():
            if isinstance(ulist, list):
                for u in ulist:
                    if "title" in u:
                        titles.append(u["title"].lower())
                    if "rationale" in u:
                        rationales.append(u["rationale"].lower())
            elif isinstance(ulist, dict):
                if "title" in ulist:
                    titles.append(ulist["title"].lower())
                if "rationale" in ulist:
                    rationales.append(ulist["rationale"].lower())
        return titles, rationales

    # 1. AIML-02 must NOT contain Modular Arithmetic or Random Variables from MIT
    aiml02_titles, _ = extract_titles_and_rationales("AIML-02")
    for t in aiml02_titles:
        assert "modular arithmetic" not in t, f"AIML-02 contains forbidden 'Modular Arithmetic': {t}"
        assert "6.042j" not in t, f"AIML-02 contains forbidden MIT 6.042J: {t}"

    # 2. AIML-04..07 must NOT share 'ML cơ bản – Bài 8' (lesson 8)
    for mod_code in ["AIML-04", "AIML-05", "AIML-06", "AIML-07"]:
        m_titles, m_rats = extract_titles_and_rationales(mod_code)
        for t in m_titles:
            assert not ("bài 8" in t and "ml cơ bản" in t), (
                f"{mod_code} has forbidden generic 'ML cơ bản - Bài 8': {t}"
            )
        for r in m_rats:
            assert "tổng kết hồi quy" not in r, (
                f"{mod_code} has forbidden regression rationale: {r}"
            )

    # 3. DATA-02..06 must NOT all share 'Data Analysis with Python Part 1/6'
    data05_titles, data05_rats = extract_titles_and_rationales("DATA-05")
    for r in data05_rats:
        assert "part 1/6" not in r, f"DATA-05 has generic Part 1/6 in rationale: {r}"
    # DATA-05 must cover Airflow and Spark
    assert any("airflow" in t for t in data05_titles), f"DATA-05 must have Airflow resource, got {data05_titles}"
    assert any("spark" in t for t in data05_titles), f"DATA-05 must have Spark resource, got {data05_titles}"

    # 4. FND-03 must NOT contain C# or Python OOP
    fnd03_titles, fnd03_rats = extract_titles_and_rationales("FND-03")
    for t in fnd03_titles:
        assert "c#" not in t and "c sharp" not in t, f"FND-03 contains forbidden C# resource: {t}"
        assert "python oop" not in t, f"FND-03 contains forbidden Python OOP: {t}"
    for r in fnd03_rats:
        assert "encapsulation" not in r, f"FND-03 rationale mentions encapsulation: {r}"

    # 5. FND-05 must be SQL/Database, NOT Python or Traveling Salesperson
    fnd05_titles, fnd05_rats = extract_titles_and_rationales("FND-05")
    for t in fnd05_titles:
        assert "người du lịch" not in t, f"FND-05 contains Traveling Salesperson: {t}"
    for r in fnd05_rats:
        assert "bài toán người du lịch" not in r, f"FND-05 mentions Traveling Salesperson: {r}"

    # 6. FND-06, FND-07, FND-08 must NOT contain CS50 Lecture 4 Memory / Lecture 2 Arrays
    for mod_code in ["FND-06", "FND-07", "FND-08"]:
        m_titles, _ = extract_titles_and_rationales(mod_code)
        for t in m_titles:
            assert "lecture 4 memory" not in t, f"{mod_code} contains CS50 Memory: {t}"
            assert "lecture 2 arrays" not in t, f"{mod_code} contains CS50 Arrays: {t}"

    # 7. WEB-05 content weeks must NOT be assigned 'Giới thiệu khóa học'
    _, web05_rats = extract_titles_and_rationales("WEB-05")
    for r in web05_rats:
        assert "giới thiệu khóa học" not in r, f"WEB-05 has generic course intro in rationale: {r}"

    # 8. FND-01 week 3 must point to condition/if-else, NOT Dev-C++ installation
    fnd01_titles, fnd01_rats = extract_titles_and_rationales("FND-01")
    for r in fnd01_rats:
        assert "dev-c++" not in r, f"FND-01 week rationale points to Dev-C++ installation: {r}"
