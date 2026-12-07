"""CUR-13 A4: Tests for CTĐT validation, idempotent import, scope filtering, DAG acyclicity, electives, and progress."""

from __future__ import annotations

from pathlib import Path

import pytest
import yaml
from httpx import AsyncClient

from app.core.db import SessionLocal
from scripts.import_ctdt import seed_ctdt_to_db
from scripts.validate_ctdt import validate_ctdt_data
from tests.integration.helpers import CSRF_HEADERS, create_user, login

YAML_PATH = Path(__file__).resolve().parents[2] / "seed_data" / "ctdt" / "dhtb_cntt.yaml"


def test_validate_ctdt_yaml_rules() -> None:
    """Validate M4=42, M5=10, graduation=10, acyclic DAG, elective bounds [6,10] & [12,18]."""
    data = yaml.safe_load(YAML_PATH.read_text(encoding="utf-8"))
    errors, summary = validate_ctdt_data(data)
    assert errors == [], f"validate_ctdt errors: {errors}"
    assert summary["m4_required_credits"] == 42
    assert summary["m5_required_credits"] == 10
    assert summary["graduation_credits"] == 10
    assert summary["acyclic"] is True
    assert summary["in_scope"] == 31
    assert summary["out_of_scope"] == 17


@pytest.mark.asyncio
async def test_ctdt_import_idempotent_scope_electives_and_progress(client: AsyncClient) -> None:
    """Seed CTĐT twice (idempotent), verify out-of-scope hidden, electives validated, 404/422, and progress."""
    data = yaml.safe_load(YAML_PATH.read_text(encoding="utf-8"))
    async with SessionLocal() as db:
        s1 = await seed_ctdt_to_db(db, data)
        s2 = await seed_ctdt_to_db(db, data)
        assert s1 == s2
        assert s1["courses"] == 48
        assert s1["in_scope"] == 31

    await create_user("2500901", "student", full_name="SV CTĐT Test", password="Password123!")
    await login(client, "2500901", "Password123!")

    # 1. GET /programs & /programs/dhtb-cntt: NEVER expose out-of-scope courses
    r_list = await client.get("/api/v1/programs")
    assert r_list.status_code == 200
    assert any(p["code"] == "dhtb-cntt" for p in r_list.json()["data"])

    r_det = await client.get("/api/v1/programs/dhtb-cntt")
    assert r_det.status_code == 200
    courses = r_det.json()["data"]["courses"]
    assert len(courses) == 31
    codes = {c["courseCode"] for c in courses}
    for excluded in ("002321", "000994", "003192", "000436", "000388", "003630", "000640"):
        assert excluded not in codes, f"Out-of-scope course {excluded} leaked!"

    # Unaccented search
    r_search = await client.get("/api/v1/programs/dhtb-cntt?q=co so du lieu")
    assert r_search.status_code == 200
    assert any(c["courseCode"] == "001905" for c in r_search.json()["data"]["courses"])

    # Fake code -> 404
    r_404 = await client.get("/api/v1/programs/khong-ton-tai")
    assert r_404.status_code == 404

    # Graph endpoint
    r_graph = await client.get("/api/v1/programs/dhtb-cntt/graph")
    assert r_graph.status_code == 200
    assert len(r_graph.json()["data"]["nodes"]) == 31
    assert len(r_graph.json()["data"]["edges"]) >= 20

    # 2. Enroll in program
    r_enr = await client.post(
        "/api/v1/me/program",
        json={"programCode": "dhtb-cntt", "learningMode": "both", "cohort": "DH14"},
        headers=CSRF_HEADERS,
    )
    assert r_enr.status_code == 200
    assert r_enr.json()["data"]["learningMode"] == "both"

    r_bad_enr = await client.post(
        "/api/v1/me/program",
        json={"programCode": "fake-program", "learningMode": "ctdt"},
        headers=CSRF_HEADERS,
    )
    assert r_bad_enr.status_code == 404

    # 3. Electives: missing 1 -> 422; valid 2/4 -> 200
    groups = r_det.json()["data"]["electiveGroups"]
    m4_grp = next(g for g in groups if g["code"] == "M4_ELECTIVE")
    m4_courses = [c for c in courses if c["electiveGroupId"] == m4_grp["id"]]
    assert len(m4_courses) == 4

    r_elec_bad = await client.put(
        "/api/v1/me/program/electives",
        json={"programCode": "dhtb-cntt", "groupId": m4_grp["id"], "courseIds": [m4_courses[0]["id"]]},
        headers=CSRF_HEADERS,
    )
    assert r_elec_bad.status_code == 422

    r_elec_ok = await client.put(
        "/api/v1/me/program/electives",
        json={
            "programCode": "dhtb-cntt",
            "groupId": m4_grp["id"],
            "courseIds": [m4_courses[0]["id"], m4_courses[1]["id"]],
        },
        headers=CSRF_HEADERS,
    )
    assert r_elec_ok.status_code == 200

    # 4. Progress
    r_prog = await client.get("/api/v1/me/program/progress?programCode=dhtb-cntt")
    assert r_prog.status_code == 200
    p_data = r_prog.json()["data"]
    assert p_data["totalCredits"] > 0
    assert len(p_data["bySemester"]) >= 6
