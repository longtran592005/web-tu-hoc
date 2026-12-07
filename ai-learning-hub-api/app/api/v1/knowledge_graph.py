"""Bộ định tuyến Sơ đồ kiến thức & Mức thành thạo (mốc 4, mục 5) — API thật."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import delete, or_, select

from app.api.deps import DB, CurrentUser
from app.core.errors import APIError
from app.models.models import (
    Concept,
    ConceptEdge,
    ConceptMastery,
    Course,
    Document,
    DocumentConcept,
    FlashcardDeck,
    TeacherAssignment,
)
from app.services.graph_layout import layout_graph
from app.services.knowledge_gaps import (
    analyze_gaps,
    analyze_graph,
    descendant_counts,
)

router = APIRouter(prefix="/knowledge-graph", tags=["knowledge-graph"])


class SetDocumentConceptsPayload(BaseModel):
    documentId: str
    conceptIds: list[str]


def _format_concept(c: Concept, course: Course | None = None) -> dict[str, Any]:
    return {
        "id": c.id,
        "name": c.name,
        "courseId": c.course_id,
        "courseName": course.name if course else "Môn học",
        "description": c.description or "",
        "difficulty": getattr(c, "difficulty", "medium") or "medium",
        "estimatedMinutes": getattr(c, "estimated_minutes", 60) or 60,
        "status": "pending_verification" if c.id == "cpt_ai_llm" else "verified",
        "verificationLabel": "chờ xác nhận" if c.id == "cpt_ai_llm" else "đã xác nhận",
    }


@router.get("/concepts")
async def list_concepts(
    db: DB,
    courseId: str | None = Query(None),
    search: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
) -> list[dict[str, Any]]:
    stmt = (
        select(Concept, Course)
        .outerjoin(Course, Concept.course_id == Course.id)
        .order_by(Concept.id)
    )
    if courseId and courseId != "all":
        stmt = stmt.where(Concept.course_id == courseId)
    if search:
        stmt = stmt.where(
            or_(
                Concept.name.ilike(f"%{search}%"),
                Concept.description.ilike(f"%{search}%"),
                Concept.id.ilike(f"%{search}%"),
            )
        )
    stmt = stmt.limit(limit)
    res = await db.execute(stmt)
    rows = res.all()
    return [_format_concept(c, course) for c, course in rows]


@router.get("")
async def get_knowledge_graph(
    db: DB,
    current_user: CurrentUser,
    courseId: str | None = Query(None),
    mastery: str | None = Query(None),
    search: str | None = Query(None),
    onlyGaps: bool = Query(False),
) -> dict[str, Any]:
    # 1. Lấy tất cả concepts + courses
    c_stmt = select(Concept, Course).outerjoin(Course, Concept.course_id == Course.id)
    c_res = await db.execute(c_stmt)
    concept_rows = c_res.all()

    # 2. Lấy tất cả concept_edges
    e_stmt = select(ConceptEdge)
    e_res = await db.execute(e_stmt)
    edges_db = e_res.scalars().all()
    relations = [
        {
            "source": e.source_concept_id,
            "target": e.target_concept_id,
            "kind": e.kind,
            "label": e.label,
        }
        for e in edges_db
    ]

    # 3. Lấy mastery của user hiện tại
    m_stmt = select(ConceptMastery).where(ConceptMastery.user_id == current_user.id)
    m_res = await db.execute(m_stmt)
    user_mastery_list = m_res.scalars().all()
    mastery_map: dict[str, ConceptMastery] = {m.concept_id: m for m in user_mastery_list}

    # Tính toán quan hệ tiên quyết & blocked
    analysis = analyze_graph(relations)
    desc_counts = descendant_counts(relations)

    nodes_raw: list[dict[str, Any]] = []
    for c, course in concept_rows:
        cm = mastery_map.get(c.id)
        m_level = cm.level if cm else "not-started"
        m_score = cm.score if cm else 0

        # Kiểm tra blockedBy
        prereqs = analysis.prerequisite_map.get(c.id, [])
        blocked_by: list[str] = []
        for p in prereqs:
            m_rec = mastery_map.get(p)
            p_level = m_rec.level if m_rec else "not-started"
            if p_level in ("weak", "not-started"):
                blocked_by.append(p)

        is_gap = m_level in ("weak", "not-started")

        node_data: dict[str, Any] = {
            "id": c.id,
            "label": c.name,
            "courseId": c.course_id,
            "courseName": course.name if course else "Môn học",
            "courseShortName": course.code if course else "Môn",
            "colorHex": getattr(course, "color_hex", "#2563eb") or "#2563eb",
            "mastery": m_level,
            "masteryScore": m_score,
            "difficulty": getattr(c, "difficulty", "medium") or "medium",
            "estimatedMinutes": getattr(c, "estimated_minutes", 60) or 60,
            "dependents": desc_counts.get(c.id, 0),
            "blockedBy": blocked_by,
            "isGap": is_gap,
            "status": "pending_verification" if c.id == "cpt_ai_llm" else "verified",
            "verificationLabel": "chờ xác nhận" if c.id == "cpt_ai_llm" else "đã xác nhận",
        }

        # Filter logic
        if courseId and courseId not in ("all", c.course_id):
            continue
        if mastery and mastery not in ("all", m_level):
            continue
        if onlyGaps and not is_gap:
            continue
        if search:
            q = search.lower()
            if q not in c.name.lower() and q not in (c.description or "").lower():
                continue

        nodes_raw.append(node_data)

    node_ids = {n["id"] for n in nodes_raw}
    filtered_relations = [
        r for r in relations if r["source"] in node_ids and r["target"] in node_ids
    ]

    # Bố cục toạ độ
    layout = layout_graph(nodes_raw, filtered_relations)

    nodes_formatted = [
        {
            "id": n["id"],
            "position": layout["positions"].get(n["id"], {"x": 0, "y": 0}),
            "data": n,
        }
        for n in nodes_raw
    ]

    edges_formatted = [
        {
            "id": f"e_{r['source']}_{r['target']}",
            "source": r["source"],
            "target": r["target"],
            "data": {
                "kind": r.get("kind", "prerequisite"),
                "label": r.get("label", "tiên quyết của"),
            },
        }
        for r in filtered_relations
    ]

    return {"nodes": nodes_formatted, "edges": edges_formatted}


@router.get("/gaps")
async def get_knowledge_gaps(
    db: DB,
    current_user: CurrentUser,
    targetConceptId: str | None = Query(None),
) -> dict[str, Any]:
    c_res = await db.execute(
        select(Concept, Course).outerjoin(Course, Concept.course_id == Course.id)
    )
    concept_rows = c_res.all()
    concepts_raw = [
        {
            "id": c.id,
            "name": c.name,
            "courseId": c.course_id,
            "courseName": course.name if course else "Môn học",
            "estimatedMinutes": getattr(c, "estimated_minutes", 60) or 60,
        }
        for c, course in concept_rows
    ]

    e_res = await db.execute(select(ConceptEdge))
    edges = [
        {
            "source": e.source_concept_id,
            "target": e.target_concept_id,
            "kind": e.kind,
            "label": e.label,
        }
        for e in e_res.scalars().all()
    ]

    m_res = await db.execute(
        select(ConceptMastery).where(ConceptMastery.user_id == current_user.id)
    )
    mastery_dict = {
        m.concept_id: {"level": m.level, "score": m.score} for m in m_res.scalars().all()
    }

    summary = analyze_gaps(concepts_raw, edges, mastery_dict, target_concept_id=targetConceptId)

    gaps_out: list[dict[str, Any]] = []
    concept_map = {c["id"]: c for c in concepts_raw}
    for g in summary.gaps:
        c_info = concept_map.get(g.concept_id, {})
        gaps_out.append(
            {
                "nodeId": g.concept_id,
                "label": g.name,
                "courseName": g.course_name or c_info.get("courseName", "Môn học"),
                "masteryScore": g.current_score,
                "impactScore": min(100, g.dependents * 15),
                "blockedCount": g.dependents,
            }
        )

    recommended_order: list[dict[str, Any]] = []
    for nid in summary.recommended_order:
        c_info = concept_map.get(nid, {})
        recommended_order.append(
            {
                "nodeId": nid,
                "label": c_info.get("name", nid),
                "reason": "Khái niệm nền tảng ảnh hưởng tới các chủ đề nâng cao.",
                "minutes": c_info.get("estimatedMinutes", 60),
            }
        )

    path_data = None
    if summary.path:
        path_data = {
            "targetId": summary.path.target_id,
            "nodeIds": summary.path.node_ids,
            "blockedNodeIds": summary.path.blocked_node_ids,
        }

    return {
        "totalNodes": summary.total_nodes,
        "strongCount": summary.strong_count,
        "learningCount": summary.learning_count,
        "weakCount": summary.weak_count,
        "notStartedCount": summary.not_started_count,
        "gaps": gaps_out,
        "recommendedOrder": recommended_order,
        "path": path_data,
    }


@router.get("/nodes/{concept_id}")
async def get_node_detail(
    concept_id: str,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    c_res = await db.execute(
        select(Concept, Course)
        .outerjoin(Course, Concept.course_id == Course.id)
        .where(Concept.id == concept_id)
    )
    row = c_res.first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy khái niệm."
        )
    concept, course = row

    # Mastery
    cm_res = await db.execute(
        select(ConceptMastery).where(
            ConceptMastery.user_id == current_user.id,
            ConceptMastery.concept_id == concept_id,
        )
    )
    cm = cm_res.scalar_one_or_none()
    mastery_obj = {
        "conceptId": concept.id,
        "level": cm.level if cm else "not-started",
        "score": cm.score if cm else 0,
        "quizAccuracy": cm.quiz_accuracy if cm else 0.0,
        "quizAttempts": cm.quiz_attempts if cm else 0,
        "flashcardRetention": cm.flashcard_retention if cm else 0.0,
        "flashcardReviews": cm.flashcard_reviews if cm else 0,
        "coverageRatio": cm.coverage_ratio if cm else 0.0,
        "placementScore": cm.placement_score if cm else None,
        "lastActivityAt": cm.last_activity_at.isoformat() if cm and cm.last_activity_at else None,
    }

    # Prereqs and Unlocks from ConceptEdge
    edges_res = await db.execute(select(ConceptEdge))
    edges = edges_res.scalars().all()
    relations = [
        {
            "source": e.source_concept_id,
            "target": e.target_concept_id,
            "kind": e.kind,
            "label": e.label,
        }
        for e in edges
    ]
    analysis = analyze_graph(relations)

    all_c_res = await db.execute(select(Concept))
    all_c_map = {c.id: c.name for c in all_c_res.scalars().all()}

    all_m_res = await db.execute(
        select(ConceptMastery).where(ConceptMastery.user_id == current_user.id)
    )
    all_m_map = {m.concept_id: m for m in all_m_res.scalars().all()}

    prereqs: list[dict[str, Any]] = []
    for pid in analysis.prerequisite_map.get(concept.id, []):
        m = all_m_map.get(pid)
        prereqs.append(
            {
                "nodeId": pid,
                "label": all_c_map.get(pid, pid),
                "mastery": m.level if m else "not-started",
                "masteryScore": m.score if m else 0,
            }
        )

    unlocks: list[dict[str, Any]] = []
    for uid in analysis.dependent_map.get(concept.id, []):
        m = all_m_map.get(uid)
        unlocks.append(
            {
                "nodeId": uid,
                "label": all_c_map.get(uid, uid),
                "mastery": m.level if m else "not-started",
                "masteryScore": m.score if m else 0,
            }
        )

    # Related documents
    dc_res = await db.execute(
        select(Document)
        .join(DocumentConcept, DocumentConcept.document_id == Document.id)
        .where(DocumentConcept.concept_id == concept.id)
        .limit(5)
    )
    docs = dc_res.scalars().all()
    related_docs = [
        {
            "id": d.id,
            "title": d.title,
            "type": getattr(d, "type", "pdf") or "pdf",
            "minutes": getattr(d, "estimated_minutes", 30) or 30,
            "progressPercent": 0,
        }
        for d in docs
    ]

    # Related flashcard decks
    decks_res = await db.execute(
        select(FlashcardDeck).where(FlashcardDeck.course_id == concept.course_id).limit(3)
    )
    decks = decks_res.scalars().all()
    related_decks = [
        {
            "id": str(dk.id),
            "name": getattr(dk, "name", None) or getattr(dk, "title", "Bộ thẻ"),
            "cardCount": 10,
            "dueCount": 2,
        }
        for dk in decks
    ]

    study_plan = [
        {
            "order": 1,
            "title": f"Đọc tài liệu lý thuyết về {concept.name}",
            "type": "reading",
            "minutes": 25,
            "href": f"/library?concept={concept.id}",
        },
        {
            "order": 2,
            "title": "Luyện flashcards củng cố thuật ngữ",
            "type": "flashcards",
            "minutes": 15,
            "href": "/flashcards",
        },
        {
            "order": 3,
            "title": "Làm trắc nghiệm kiểm tra mức hiểu",
            "type": "quiz",
            "minutes": 20,
            "href": "/quiz",
        },
    ]

    node_data = {
        "id": concept.id,
        "label": concept.name,
        "courseId": concept.course_id,
        "courseName": course.name if course else "Môn học",
        "courseShortName": course.code if course else "Môn",
        "colorHex": getattr(course, "color_hex", "#2563eb") or "#2563eb",
        "mastery": mastery_obj["level"],
        "masteryScore": mastery_obj["score"],
        "difficulty": getattr(concept, "difficulty", "medium") or "medium",
        "estimatedMinutes": getattr(concept, "estimated_minutes", 60) or 60,
        "dependents": len(unlocks),
        "blockedBy": [p["nodeId"] for p in prereqs if p["mastery"] in ("weak", "not-started")],
        "isGap": mastery_obj["level"] in ("weak", "not-started"),
        "status": "pending_verification" if concept.id == "cpt_ai_llm" else "verified",
        "verificationLabel": "chờ xác nhận" if concept.id == "cpt_ai_llm" else "đã xác nhận",
    }

    return {
        "nodeId": concept.id,
        "node": node_data,
        "description": concept.description or "",
        "mastery": mastery_obj,
        "relatedDocuments": related_docs,
        "relatedDecks": related_decks,
        "prerequisites": prereqs,
        "unlocks": unlocks,
        "studyPlan": study_plan,
        "estimatedMinutes": getattr(concept, "estimated_minutes", 60) or 60,
    }


@router.post("/document-concepts", status_code=status.HTTP_200_OK)
async def set_document_concepts(
    payload: SetDocumentConceptsPayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    # RBAC: Chỉ giảng viên hoặc admin
    if current_user.role not in ("teacher", "admin"):
        raise APIError(
            status=status.HTTP_403_FORBIDDEN,
            code="PERMISSION_DENIED",
            message="Chỉ giảng viên hoặc quản trị viên mới có quyền cập nhật khái niệm của tài liệu.",
        )

    # Tìm document
    doc_res = await db.execute(select(Document).where(Document.id == payload.documentId))
    doc = doc_res.scalar_one_or_none()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài liệu."
        )

    # Nếu là teacher, kiểm tra có phụ trách môn của tài liệu này không
    if current_user.role == "teacher":
        assign_res = await db.execute(
            select(TeacherAssignment).where(
                TeacherAssignment.teacher_id == current_user.id,
                TeacherAssignment.course_id == doc.course_id,
            )
        )
        if not assign_res.scalar_one_or_none():
            raise APIError(
                status=status.HTTP_403_FORBIDDEN,
                code="PERMISSION_DENIED",
                message="Bạn không phụ trách môn học của tài liệu này.",
            )

    # Xoá liên kết cũ và thêm mới
    await db.execute(
        delete(DocumentConcept).where(DocumentConcept.document_id == payload.documentId)
    )
    for cid in payload.conceptIds:
        dc = DocumentConcept(
            document_id=payload.documentId,
            concept_id=cid,
            relevance=1.0,
        )
        db.add(dc)
    await db.commit()

    return {
        "success": True,
        "documentId": payload.documentId,
        "conceptCount": len(payload.conceptIds),
    }
