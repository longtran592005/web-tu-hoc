"""Unified multi-entity search and search history router."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.models.models import SearchHistoryRecord
from app.services.search import execute_global_search

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def search(
    current_user: CurrentUser,
    db: DB,
    q: str = Query("", max_length=255),
    mode: str | None = Query(None),
) -> dict[str, Any]:
    trimmed_q = q.strip()
    if not trimmed_q:
        return {"query": "", "results": [], "total": 0}

    results = await execute_global_search(db, trimmed_q, current_user, mode=mode)

    # Save to search history (keep it idempotent/lightweight)
    history_entry = SearchHistoryRecord(
        user_id=current_user.id,
        query=trimmed_q,
        result_count=len(results),
    )
    db.add(history_entry)
    await db.flush()

    return {
        "query": trimmed_q,
        "results": results,
        "total": len(results),
    }


@router.get("/history")
async def get_search_history(
    current_user: CurrentUser,
    db: DB,
    limit: int = Query(10, ge=1, le=50),
) -> list[dict[str, Any]]:
    stmt = (
        select(SearchHistoryRecord)
        .where(SearchHistoryRecord.user_id == current_user.id)
        .order_by(SearchHistoryRecord.created_at.desc())
        .limit(limit)
    )
    rows = (await db.scalars(stmt)).all()
    return [
        {
            "id": str(r.id),
            "query": r.query,
            "resultCount": r.result_count,
            "createdAt": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.delete("/history", status_code=204)
async def clear_search_history(
    current_user: CurrentUser,
    db: DB,
) -> None:
    stmt = select(SearchHistoryRecord).where(SearchHistoryRecord.user_id == current_user.id)
    records = (await db.scalars(stmt)).all()
    for r in records:
        await db.delete(r)
    await db.flush()
