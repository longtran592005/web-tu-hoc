"""CUR-15D D1/D3/D4: Placement code_snippet serialization, no-hang pool, and 4-profile track decision tests."""

from __future__ import annotations

import re
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumModule,
    CurriculumTrack,
    CurriculumTrackModule,
    CurriculumUserEnrollment,
)
from app.models.field import StudentPathOverride
from app.models.models import Course, PlacementTest, QuizQuestion, User
from app.services.placement import decide_track_placement
from tests.integration.helpers import CSRF_HEADERS, create_user, login


def test_decide_track_placement_four_profiles_and_missing_questions() -> None:
    mods = [
        {"code": "FND-01", "title": "Nhập môn"},
        {"code": "FND-03", "title": "CTDL"},
        {"code": "WEB-01", "title": "HTML/CSS"},
        {"code": "WEB-02", "title": "JS"},
    ]
    edges = [("FND-01", "FND-03"), ("FND-03", "WEB-02")]

    # 1. All-correct
    d_all = decide_track_placement(
        mods,
        edges,
        {m["code"]: {"correct": 4, "total": 4, "percentage": 100.0} for m in mods},
    )
    assert d_all["skipModules"] == ["FND-01", "FND-03", "WEB-01", "WEB-02"]

    # 2. All-wrong
    d_none = decide_track_placement(
        mods,
        edges,
        {m["code"]: {"correct": 0, "total": 4, "percentage": 0.0} for m in mods},
    )
    assert d_none["skipModules"] == []
    assert d_none["firstModuleCode"] == "FND-01"

    # 3. Strong foundation, weak core
    d_sf = decide_track_placement(
        mods,
        edges,
        {
            "FND-01": {"correct": 4, "total": 4, "percentage": 100.0},
            "FND-03": {"correct": 4, "total": 4, "percentage": 100.0},
            "WEB-01": {"correct": 1, "total": 4, "percentage": 25.0},
            "WEB-02": {"correct": 0, "total": 4, "percentage": 0.0},
        },
    )
    assert d_sf["skipModules"] == ["FND-01", "FND-03"]
    assert d_sf["firstModuleCode"] == "WEB-01"

    # 4. Strong core, weak foundation -> WEB-02 cannot skip FND-03 prereq!
    d_sc = decide_track_placement(
        mods,
        edges,
        {
            "FND-01": {"correct": 0, "total": 4, "percentage": 0.0},
            "FND-03": {"correct": 0, "total": 4, "percentage": 0.0},
            "WEB-01": {"correct": 4, "total": 4, "percentage": 100.0},
            "WEB-02": {"correct": 4, "total": 4, "percentage": 100.0},
        },
    )
    assert "WEB-02" not in d_sc["skipModules"]
    assert "WEB-02" in d_sc["shortenModules"]
    assert d_sc["firstModuleCode"] == "FND-01"

    # 5. Missing questions (total == 0) NEVER skipped
    d_miss = decide_track_placement(
        mods,
        edges,
        {"FND-01": {"correct": 4, "total": 4, "percentage": 100.0}},
    )
    assert d_miss["skipModules"] == ["FND-01"]
    assert d_miss["firstModuleCode"] == "FND-03"


@pytest.mark.asyncio
async def test_placement_returns_code_snippet_and_accept_records_overrides(client: AsyncClient) -> None:
    await create_user("2500961", "student", full_name="SV D4", password="Password123!")

    async with SessionLocal() as db:
        crs = await db.get(Course, "crs_c")
        if crs is None:
            db.add(Course(id="crs_c", code="INT1008", name="Nhập môn LT", credits=3, is_sample=False))
            await db.flush()
        pt = await db.get(PlacementTest, "pt_web")
        if pt is None:
            db.add(
                PlacementTest(
                    id="pt_web",
                    course_id="crs_c",
                    title="Kiểm tra đầu vào WEB",
                    description="WEB",
                    is_sample=False,
                )
            )
        trk = await db.scalar(select(CurriculumTrack).where(CurriculumTrack.code == "WEB"))
        if trk is None:
            trk = CurriculumTrack(id="trk_web", code="WEB", title="Web", description="Web", standard_weeks=30, is_sample=False)
            db.add(trk)
            await db.flush()
        for idx, mcode in enumerate(["FND-01", "WEB-01"], start=1):
            mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == mcode))
            if mod is None:
                mod = CurriculumModule(id=f"mod_{mcode.lower().replace('-', '_')}", code=mcode, title=mcode, description=mcode, is_shared=True, total_weeks=4, is_sample=False)
                db.add(mod)
                await db.flush()
            tm = await db.scalar(select(CurriculumTrackModule).where(CurriculumTrackModule.track_id == trk.id, CurriculumTrackModule.module_id == mod.id))
            if tm is None:
                db.add(CurriculumTrackModule(id=uuid.uuid4(), track_id=trk.id, module_id=mod.id, order_index=idx, is_required=True, is_sample=False))

        for i in range(6):
            qid = f"q_pt_web_d4_{i}"
            if await db.get(QuizQuestion, qid) is None:
                db.add(
                    QuizQuestion(
                        id=qid,
                        quiz_id="pt_web",
                        course_id="crs_c",
                        topic="WEB:FND-01" if i < 3 else "WEB:WEB-01",
                        difficulty="medium",
                        content="Kết quả của đoạn code dưới đây là gì?",
                        code_snippet="x = 2 + 3\nprint(x)",
                        code_language="python",
                        options=[
                            {"id": "a", "text": "5", "isCorrect": True},
                            {"id": "b", "text": "23", "isCorrect": False},
                        ],
                        explanation="2 + 3 = 5",
                        approved=True,
                        is_sample=False,
                    )
                )
        await db.commit()

    await login(client, "2500961", "Password123!")
    r_start = await client.post("/api/v1/placement/tests/pt_web/start", headers=CSRF_HEADERS)
    assert r_start.status_code in (200, 201)
    att_id = (r_start.json().get("data") or r_start.json())["attemptId"]

    r_next = await client.post(
        f"/api/v1/placement/attempts/{att_id}/next",
        json={"answers": []},
        headers=CSRF_HEADERS,
    )
    assert r_next.status_code == 200
    q_data = r_next.json().get("data") or r_next.json()
    assert q_data["codeSnippet"] == "x = 2 + 3\nprint(x)"
    assert q_data["codeLanguage"] == "python"

    # Submit all-correct answers and verify trackDecision
    ans_list = [{"questionId": f"q_pt_web_d4_{i}", "selectedOptionIds": ["a"], "timeSpentSeconds": 5} for i in range(6)]
    r_sub = await client.post(
        f"/api/v1/placement/attempts/{att_id}/submit",
        json={"answers": ans_list, "durationSeconds": 60},
        headers=CSRF_HEADERS,
    )
    assert r_sub.status_code == 200
    res_body = (r_sub.json().get("data") or r_sub.json())["result"]
    assert "FND-01" in res_body["trackDecision"]["skipModules"]

    # Accept placement decision -> persists StudentPathOverride
    r_acc = await client.post(
        "/api/v1/curriculum/placement/accept",
        json={"trackCode": "WEB", "skipModules": ["FND-01"], "shortenModules": ["WEB-01"]},
        headers=CSRF_HEADERS,
    )
    assert r_acc.status_code == 200
    async with SessionLocal() as db:
        stu = await db.scalar(select(User).where(User.student_code == "2500961"))
        assert stu is not None
        ovs = (await db.scalars(select(StudentPathOverride).where(StudentPathOverride.user_id == stu.id))).all()
        assert {o.action for o in ovs} == {"skip", "shorten"}


@pytest.mark.asyncio
async def test_no_code_reference_without_snippet_ci_guard() -> None:
    pat = re.compile(r"đoạn code|đoạn mã|chương trình (sau|dưới đây)", re.I)
    fence = chr(96) * 3
    async with SessionLocal() as db:
        qs = (await db.scalars(select(QuizQuestion).where(QuizQuestion.is_sample.is_(False)))).all()
        for q in qs:
            if pat.search(q.content or "") and not (q.code_snippet and q.code_snippet.strip()):
                assert fence in (q.content or ""), f"Question {q.id} references code without code_snippet"
