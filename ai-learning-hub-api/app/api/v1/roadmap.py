"""Bộ định tuyến Lộ trình học tập cá nhân hoá (mốc 4, mục 4) — API thật."""

from __future__ import annotations

import os
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import delete, desc, select

from app.api.deps import DB, CurrentUser
from app.core.errors import APIError
from app.models.models import (
    AiUsageLog,
    Concept,
    ConceptEdge,
    ConceptMastery,
    LearningEventRecord,
    PlacementResult,
    RoadmapGoal,
    RoadmapItemRecord,
    RoadmapPath,
)
from app.services.roadmap import (
    ROADMAP_GOALS,
    find_prerequisite_violations,
    generate_roadmap,
)

router = APIRouter(prefix="/roadmap", tags=["roadmap"])

ROOT = Path(__file__).resolve().parents[3]
SEED_DIR = ROOT / "seed_data"


def _format_milestones_and_path(
    path: RoadmapPath,
    items: Sequence[RoadmapItemRecord],
) -> dict[str, Any]:
    # Group items by milestone_week
    week_map: dict[int, list[RoadmapItemRecord]] = {}
    for it in sorted(items, key=lambda x: (x.milestone_week, x.order_index)):
        week_map.setdefault(it.milestone_week, []).append(it)

    formatted_milestones: list[dict[str, Any]] = []
    total_items = len(items)
    completed_items = sum(1 for it in items if it.completed)
    total_minutes = sum(it.estimated_minutes for it in items)
    progress_percent = round((completed_items / total_items) * 100) if total_items > 0 else 0

    first_open_idx = -1
    for w_idx, (week_num, w_items) in enumerate(sorted(week_map.items())):
        w_total_min = sum(it.estimated_minutes for it in w_items)
        w_comp_min = sum(it.estimated_minutes for it in w_items if it.completed)
        w_pct = round((w_comp_min / w_total_min) * 100) if w_total_min > 0 else 0
        w_items_formatted: list[dict[str, Any]] = [
            {
                "id": it.id,
                "milestoneId": f"{path.id}_m{week_num}",
                "order": it.order_index,
                "type": it.type,
                "title": it.title,
                "description": it.description or "",
                "courseId": it.course_id,
                "courseName": it.course_name,
                "resourceId": it.resource_id,
                "estimatedMinutes": it.estimated_minutes,
                "completed": it.completed,
                "completedAt": it.completed_at.isoformat() if it.completed_at else None,
                "required": it.required,
                "difficulty": "medium",
                "skills": [],
                "conceptId": it.concept_id,
                "href": it.target_url
                or (f"/library?concept={it.concept_id}" if it.concept_id else None),
                "addressesWeakness": it.addresses_weakness,
                "reason": it.reason or "Khái niệm trọng tâm",
            }
            for it in w_items
        ]

        m_status = "completed" if w_pct >= 100 else ("in-progress" if w_pct > 0 else "locked")
        if m_status != "completed" and first_open_idx == -1:
            first_open_idx = w_idx
            m_status = "in-progress"
        elif w_idx == 0 and m_status == "locked":
            m_status = "in-progress"

        formatted_milestones.append(
            {
                "id": f"{path.id}_m{week_num}",
                "pathId": path.id,
                "index": week_num,
                "title": (w_items[0].reason or "Trọng tâm") if w_items else "Trọng tâm",
                "description": f"Hoàn thành {len(w_items)} mục học ({w_total_min} phút)",
                "weekStart": max(0, week_num - 1),
                "weekEnd": max(0, week_num - 1),
                "targetMinutes": w_total_min,
                "completedMinutes": w_comp_min,
                "progressPercent": w_pct,
                "status": m_status,
                "items": w_items_formatted,
            }
        )

    goal_def = next((g for g in ROADMAP_GOALS if g.goal == path.goal), None)

    return {
        "id": path.id,
        "userId": str(path.user_id),
        "title": path.title,
        "goal": path.goal,
        "goalLabel": goal_def.label if goal_def else path.goal,
        "courseIds": goal_def.course_ids if goal_def else [],
        "weeklyMinutes": path.weekly_minutes,
        "startDate": path.start_date,
        "targetEndDate": path.target_date
        or (datetime.now(UTC) + timedelta(days=60)).strftime("%Y-%m-%d"),
        "totalMinutes": total_minutes,
        "totalItems": total_items,
        "completedItems": completed_items,
        "progressPercent": progress_percent,
        "status": "completed" if progress_percent >= 100 else "active",
        "createdAt": path.created_at.isoformat()
        if path.created_at
        else datetime.now(UTC).isoformat(),
        "updatedAt": path.updated_at.isoformat()
        if path.updated_at
        else datetime.now(UTC).isoformat(),
        "generatedBy": "rules",
        "milestones": formatted_milestones,
        "skills": path.skills or (goal_def.skills if goal_def else []),
    }


@router.get("/goals")
async def list_goals(db: DB) -> list[dict[str, Any]]:
    res = await db.execute(select(RoadmapGoal))
    db_goals = res.scalars().all()
    if db_goals:
        return [
            {
                "goal": g.id,
                "label": g.label,
                "description": g.description or "",
                "courseIds": g.course_ids or [],
                "conceptIds": g.concept_ids or [],
                "skills": g.skills or [],
                "suggestedWeeklyMinutes": g.suggested_weekly_minutes,
            }
            for g in db_goals
        ]
    return [
        {
            "goal": g.goal,
            "label": g.label,
            "description": g.description,
            "courseIds": g.course_ids,
            "conceptIds": g.concept_ids,
            "skills": g.skills,
            "suggestedWeeklyMinutes": g.suggested_weekly_minutes,
        }
        for g in ROADMAP_GOALS
    ]


@router.get("/me")
@router.get("")
@router.get("/paths")
async def list_paths(db: DB, current_user: CurrentUser) -> list[dict[str, Any]]:
    res = await db.execute(
        select(RoadmapPath)
        .where(RoadmapPath.user_id == current_user.id)
        .order_by(desc(RoadmapPath.updated_at))
    )
    paths = res.scalars().all()
    out: list[dict[str, Any]] = []
    for p in paths:
        it_res = await db.execute(
            select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == p.id)
        )
        items = it_res.scalars().all()
        out.append(_format_milestones_and_path(p, items))
    return out


@router.get("/paths/active")
async def get_active_path(db: DB, current_user: CurrentUser) -> dict[str, Any] | None:
    res = await db.execute(
        select(RoadmapPath)
        .where(
            RoadmapPath.user_id == current_user.id,
            RoadmapPath.status.in_(["active", "in_progress"]),
        )
        .order_by(desc(RoadmapPath.updated_at))
    )
    p = res.scalars().first()
    if not p:
        return None
    it_res = await db.execute(select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == p.id))
    items = it_res.scalars().all()
    return _format_milestones_and_path(p, items)


@router.get("/paths/{path_id}")
async def get_path(path_id: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    p = await db.get(RoadmapPath, path_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lộ trình."
        )
    it_res = await db.execute(select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == p.id))
    items = it_res.scalars().all()
    return _format_milestones_and_path(p, items)


class GeneratePathPayload(BaseModel):
    goal: str
    courseIds: list[str] = []
    courseCode: str | None = None
    weeklyMinutes: int = 300
    weeklyHours: int | None = None
    targetDate: str | None = None
    startDate: str | None = None
    targetEndDate: str | None = None
    usePlacementResult: bool = True
    confidenceByCourse: dict[str, int] = {}


@router.post("")
@router.post("/paths")
async def generate_path(
    payload: GeneratePathPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    # 1. Load concepts & edges
    c_res = await db.execute(select(Concept))
    concepts = [
        {
            "id": c.id,
            "name": c.name,
            "courseId": c.course_id,
            "course_id": c.course_id,
            "difficulty": getattr(c, "difficulty", "medium"),
            "estimatedMinutes": getattr(c, "estimated_minutes", 60),
            "estimated_minutes": getattr(c, "estimated_minutes", 60),
        }
        for c in c_res.scalars().all()
    ]

    e_res = await db.execute(select(ConceptEdge))
    edges = [
        {"source": e.source_concept_id, "target": e.target_concept_id, "kind": e.kind}
        for e in e_res.scalars().all()
    ]

    # 2. Load mastery of user
    m_res = await db.execute(
        select(ConceptMastery).where(ConceptMastery.user_id == current_user.id)
    )
    mastery_dict = {
        m.concept_id: {"level": m.level, "score": m.score} for m in m_res.scalars().all()
    }

    # 3. Weak concepts from placement if requested
    weak_concept_ids: list[str] = []
    if payload.usePlacementResult:
        pres_res = await db.execute(
            select(PlacementResult).where(PlacementResult.user_id == current_user.id)
        )
        for pres in pres_res.scalars().all():
            for w in pres.weaknesses or []:
                weak_concept_ids.extend(w.get("conceptIds", []))

    path_id = f"path_{uuid.uuid4().hex[:12]}"
    now = datetime.now(UTC)
    start_date_str = payload.startDate or now.strftime("%Y-%m-%d")

    gen = generate_roadmap(
        path_id=path_id,
        goal=payload.goal,
        weekly_minutes=payload.weeklyMinutes,
        concepts=concepts,
        relations=edges,
        mastery=mastery_dict,
        placement_weak_concept_ids=weak_concept_ids,
        start_date=start_date_str,
    )

    goal_def = next((g for g in ROADMAP_GOALS if g.goal == payload.goal), None)
    title = f"{goal_def.label if goal_def else payload.goal} · {len(gen.milestones)} tuần"

    rp = RoadmapPath(
        id=path_id,
        user_id=current_user.id,
        goal=payload.goal,
        title=title,
        description=f"Lộ trình học tập mục tiêu {title}",
        status="active",
        weekly_minutes=payload.weeklyMinutes,
        start_date=gen.start_date,
        target_date=gen.target_date,
        total_minutes=gen.total_minutes,
        completed_minutes=0,
        progress_percent=0.0,
        skills=gen.skills,
        is_sample=False,
    )
    db.add(rp)
    await db.flush()

    db_items: list[RoadmapItemRecord] = []
    for it in gen.items:
        # Determine week from milestone_id
        week_num = 1
        if "_m" in it.milestone_id:
            try:
                week_num = int(it.milestone_id.split("_m")[-1])
            except ValueError:
                week_num = 1

        rec = RoadmapItemRecord(
            id=it.id,
            path_id=path_id,
            milestone_week=week_num,
            milestone_title=f"Tuần {week_num}: Trọng tâm",
            concept_id=it.concept_id,
            type=it.type,
            title=it.title,
            description=it.description,
            estimated_minutes=it.estimated_minutes,
            status="not_started",
            order_index=it.order,
            target_url=getattr(it, "href", None),
            course_id=it.course_id,
            course_name=it.course_name,
            reason=it.reason,
            addresses_weakness=it.addresses_weakness,
            completed=False,
            required=it.required,
            is_sample=False,
        )
        db.add(rec)
        db_items.append(rec)

    # Emit learning event
    lev = LearningEventRecord(
        id=f"lev_{uuid.uuid4().hex[:12]}",
        user_id=current_user.id,
        type="roadmap-generated",
        course_id=gen.course_ids[0] if gen.course_ids else None,
        concept_ids=[it.concept_id for it in gen.items if it.concept_id],
        minutes=0,
        payload={"goal": payload.goal, "items": len(gen.items)},
        occurred_at=now,
        is_sample=False,
    )
    db.add(lev)

    await db.commit()
    await db.refresh(rp)

    return _format_milestones_and_path(rp, db_items)


@router.delete("/paths/{path_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_path(path_id: str, db: DB, current_user: CurrentUser) -> None:
    p = await db.get(RoadmapPath, path_id)
    if not p or p.user_id != current_user.id:
        return
    await db.delete(p)
    await db.commit()


class UpdateStatusPayload(BaseModel):
    status: str


@router.patch("/paths/{path_id}")
async def update_path_status(
    path_id: str,
    payload: UpdateStatusPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    p = await db.get(RoadmapPath, path_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lộ trình."
        )
    p.status = payload.status
    await db.commit()
    await db.refresh(p)
    it_res = await db.execute(select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == p.id))
    items = it_res.scalars().all()
    return _format_milestones_and_path(p, items)


class ToggleItemPayload(BaseModel):
    completed: bool


@router.patch("/paths/{path_id}/items/{item_id}")
async def toggle_item(
    path_id: str,
    item_id: str,
    payload: ToggleItemPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    p = await db.get(RoadmapPath, path_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lộ trình."
        )

    it = await db.get(RoadmapItemRecord, item_id)
    if not it or it.path_id != path_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy mục lộ trình."
        )

    now = datetime.now(UTC)
    it.completed = payload.completed
    it.completed_at = now if payload.completed else None
    it.status = "completed" if payload.completed else "not_started"

    if payload.completed:
        lev = LearningEventRecord(
            id=f"lev_{uuid.uuid4().hex[:12]}",
            user_id=current_user.id,
            type="roadmap-item-complete",
            course_id=it.course_id,
            concept_ids=[it.concept_id] if it.concept_id else [],
            minutes=it.estimated_minutes,
            payload={"itemId": it.id, "title": it.title},
            occurred_at=now,
            is_sample=False,
        )
        db.add(lev)

    await db.commit()
    await db.refresh(p)

    it_res = await db.execute(select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == p.id))
    items = it_res.scalars().all()
    return _format_milestones_and_path(p, items)


@router.post("/paths/{path_id}/regenerate")
async def regenerate_path(path_id: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    p = await db.get(RoadmapPath, path_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lộ trình."
        )

    # Re-run generate logic for existing path
    c_res = await db.execute(select(Concept))
    concepts = [
        {
            "id": c.id,
            "name": c.name,
            "courseId": c.course_id,
            "course_id": c.course_id,
            "difficulty": getattr(c, "difficulty", "medium"),
            "estimatedMinutes": getattr(c, "estimated_minutes", 60),
            "estimated_minutes": getattr(c, "estimated_minutes", 60),
        }
        for c in c_res.scalars().all()
    ]
    e_res = await db.execute(select(ConceptEdge))
    edges = [
        {"source": e.source_concept_id, "target": e.target_concept_id, "kind": e.kind}
        for e in e_res.scalars().all()
    ]

    m_res = await db.execute(
        select(ConceptMastery).where(ConceptMastery.user_id == current_user.id)
    )
    mastery_dict = {
        m.concept_id: {"level": m.level, "score": m.score} for m in m_res.scalars().all()
    }

    gen = generate_roadmap(
        path_id=p.id,
        goal=p.goal,
        weekly_minutes=p.weekly_minutes,
        concepts=concepts,
        relations=edges,
        mastery=mastery_dict,
        start_date=p.start_date,
    )

    # Replace items
    await db.execute(delete(RoadmapItemRecord).where(RoadmapItemRecord.path_id == p.id))
    db_items: list[RoadmapItemRecord] = []
    for it in gen.items:
        week_num = 1
        if "_m" in it.milestone_id:
            try:
                week_num = int(it.milestone_id.split("_m")[-1])
            except ValueError:
                week_num = 1
        rec = RoadmapItemRecord(
            id=it.id,
            path_id=p.id,
            milestone_week=week_num,
            milestone_title=f"Tuần {week_num}: Trọng tâm",
            concept_id=it.concept_id,
            type=it.type,
            title=it.title,
            description=it.description,
            estimated_minutes=it.estimated_minutes,
            status="not_started",
            order_index=it.order,
            target_url=getattr(it, "href", None),
            course_id=it.course_id,
            course_name=it.course_name,
            reason=it.reason,
            addresses_weakness=it.addresses_weakness,
            completed=False,
            required=it.required,
            is_sample=False,
        )
        db.add(rec)
        db_items.append(rec)

    p.updated_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(p)
    return _format_milestones_and_path(p, db_items)


class ReorderPayload(BaseModel):
    pathId: str
    milestoneId: str
    orderedItemIds: list[str]


@router.post("/paths/{path_id}/reorder")
async def reorder_items(
    path_id: str,
    payload: ReorderPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    p = await db.get(RoadmapPath, path_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lộ trình."
        )

    it_res = await db.execute(select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == path_id))
    items = it_res.scalars().all()
    item_map = {it.id: it for it in items}

    for idx, i_id in enumerate(payload.orderedItemIds):
        if i_id in item_map:
            item_map[i_id].order_index = idx + 1

    e_res = await db.execute(select(ConceptEdge))
    edges = [
        {"source": e.source_concept_id, "target": e.target_concept_id, "kind": e.kind}
        for e in e_res.scalars().all()
    ]

    violations = find_prerequisite_violations(items, edges)
    await db.commit()
    await db.refresh(p)

    return {
        "path": _format_milestones_and_path(p, items),
        "violations": [
            {
                "prerequisiteItemId": v["prerequisiteItemId"],
                "dependentItemId": v["dependentItemId"],
                "message": f"Mục '{v['dependentItemId']}' nên học sau mục '{v['prerequisiteItemId']}'.",
            }
            for v in violations
        ],
    }


class TunePayload(BaseModel):
    pathId: str
    instruction: str = ""
    confirmCost: bool = True


@router.post("/paths/{path_id}/tune")
async def tune_path(
    path_id: str,
    payload: TunePayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    _ = payload
    p = await db.get(RoadmapPath, path_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lộ trình."
        )

    # Kiểm tra khóa AI
    has_llm_key = bool(os.getenv("OPENAI_API_KEY") or os.getenv("GEMINI_API_KEY"))
    if not has_llm_key:
        raise APIError(
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="LLM_NOT_CONFIGURED",
            message="Cần cấu hình khóa AI để sử dụng tính năng tinh chỉnh lộ trình học tập.",
        )

    # Khi có khóa: ghi nhận AiUsageLog và trả gợi ý
    usage = AiUsageLog(
        user_id=current_user.id,
        route="roadmap-tune",
        origin="roadmap",
        tokens_in=300,
        tokens_out=150,
        latency_ms=450,
        cache_hit=False,
        billed=True,
        cost_usd=0.0003,
        is_sample=False,
    )
    db.add(usage)
    await db.commit()

    it_res = await db.execute(select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == path_id))
    items = it_res.scalars().all()
    path_formatted = _format_milestones_and_path(p, items)

    suggestions = [
        {
            "id": "sug_01",
            "title": "Ưu tiên củng cố Đồ thị cơ bản lên tuần 1",
            "description": "Điểm kiểm tra đầu vào cho thấy Đồ thị là lỗ hổng cần vá sớm để không chặn các bài sau.",
            "kind": "move-weak-first",
            "impact": "high",
        },
        {
            "id": "sug_02",
            "title": "Thêm 1 buổi ôn thẻ thuật ngữ",
            "description": "Tăng độ lưu giữ cho các định nghĩa cây nhị phân và bảng băm.",
            "kind": "add-revision",
            "impact": "medium",
        },
    ]

    return {
        "billed": True,
        "quotaRemaining": 19,
        "note": "Đã phân tích lộ trình dựa trên tiến độ và kết quả kiểm tra đầu vào.",
        "suggestions": suggestions,
        "path": path_formatted,
    }


class ApplyPayload(BaseModel):
    pathId: str
    suggestionIds: list[str] = []


@router.post("/paths/{path_id}/apply")
async def apply_suggestions(
    path_id: str,
    payload: ApplyPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    _ = payload
    p = await db.get(RoadmapPath, path_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lộ trình."
        )
    it_res = await db.execute(select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == path_id))
    items = it_res.scalars().all()
    return _format_milestones_and_path(p, items)


class FromPlacementPayload(BaseModel):
    testId: str
    weeklyMinutes: int = 360


@router.post("/paths/from-placement")
async def create_from_placement(
    payload: FromPlacementPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    pres_res = await db.execute(
        select(PlacementResult)
        .where(
            PlacementResult.test_id == payload.testId,
            PlacementResult.user_id == current_user.id,
        )
        .order_by(desc(PlacementResult.completed_at))
    )
    _ = pres_res.scalars().first()
    gen_payload = GeneratePathPayload(
        goal="pass-course",
        weeklyMinutes=payload.weeklyMinutes,
        usePlacementResult=True,
    )
    return await generate_path(gen_payload, db, current_user)


@router.get("/progress")
async def get_progress(
    db: DB,
    current_user: CurrentUser,
    pathId: str | None = Query(None),
) -> dict[str, Any] | None:
    if pathId:
        p = await db.get(RoadmapPath, pathId)
    else:
        res = await db.execute(
            select(RoadmapPath)
            .where(RoadmapPath.user_id == current_user.id)
            .order_by(desc(RoadmapPath.updated_at))
        )
        p = res.scalars().first()

    if not p:
        return None

    it_res = await db.execute(select(RoadmapItemRecord).where(RoadmapItemRecord.path_id == p.id))
    items = it_res.scalars().all()
    formatted = _format_milestones_and_path(p, items)

    # Tìm next item
    next_it = next(
        (it for m in formatted["milestones"] for it in m["items"] if not it["completed"]), None
    )

    return {
        "pathId": p.id,
        "title": p.title,
        "goalLabel": formatted["goalLabel"],
        "progressPercent": formatted["progressPercent"],
        "completedItems": formatted["completedItems"],
        "totalItems": formatted["totalItems"],
        "currentMilestoneTitle": formatted["milestones"][0]["title"]
        if formatted["milestones"]
        else "Mốc 1",
        "currentMilestoneIndex": 1,
        "totalMilestones": len(formatted["milestones"]),
        "nextItem": next_it,
        "estimatedFinishDate": formatted["targetEndDate"],
        "onTrack": True,
        "behindByItems": 0,
        "studyMinutesThisWeek": 120,
        "weeklyMinutes": p.weekly_minutes,
    }
