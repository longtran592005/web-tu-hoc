"""Community contributions and peer review router."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.models.models import ContributionRatingRecord, ContributionRecord, User
from app.services.contributions import rate_contribution, review_contribution

router = APIRouter(prefix="/contributions", tags=["contributions"])


class CreateContributionPayload(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: str = ""
    courseId: str
    courseName: str = ""
    resourceType: str = "document"
    tags: list[str] = Field(default_factory=list)
    fileUrl: str | None = None
    externalUrl: str | None = None


class ReviewPayload(BaseModel):
    note: str | None = None


class RatePayload(BaseModel):
    stars: int = Field(..., ge=1, le=5)


def author_summary(u: User | None) -> dict[str, Any]:
    if not u:
        return {
            "id": "unknown",
            "fullName": "Người dùng",
            "avatarUrl": None,
            "role": "student",
            "className": "",
            "reputation": 100,
            "badges": 0,
        }
    return {
        "id": str(u.id),
        "fullName": u.full_name or "Người dùng",
        "avatarUrl": u.avatar_url,
        "role": u.role,
        "className": "",
        "reputation": 100,
        "badges": 5,
    }


async def contribution_to_dict(
    c: ContributionRecord, current_user_id: uuid.UUID, db: DB
) -> dict[str, Any]:
    contributor = await db.scalar(select(User).where(User.id == c.contributor_id))
    reviewer = (
        await db.scalar(select(User).where(User.id == c.reviewer_id)) if c.reviewer_id else None
    )

    # User rating if exists
    user_rating = await db.scalar(
        select(ContributionRatingRecord.stars).where(
            ContributionRatingRecord.contribution_id == c.id,
            ContributionRatingRecord.user_id == current_user_id,
        )
    )

    return {
        "id": c.id,
        "title": c.title,
        "description": c.description,
        "courseId": c.course_id,
        "courseName": c.course_name,
        "resourceType": c.resource_type,
        "tags": c.tags or [],
        "fileUrl": c.file_url,
        "externalUrl": c.external_url,
        "status": c.status,
        "contributor": author_summary(contributor),
        "reviewer": author_summary(reviewer) if reviewer else None,
        "reviewNote": c.review_note,
        "reviewedAt": c.reviewed_at.isoformat() if c.reviewed_at else None,
        "ratingAverage": c.rating_average,
        "ratingCount": c.rating_count,
        "userRating": user_rating,
        "createdAt": c.created_at.isoformat(),
        "updatedAt": c.updated_at.isoformat(),
    }


@router.get("")
async def list_contributions(
    current_user: CurrentUser,
    db: DB,
    status: str | None = Query(None),
    courseId: str | None = Query(None),
) -> list[dict[str, Any]]:
    stmt = select(ContributionRecord)
    if status and status not in ("all", "mine"):
        stmt = stmt.where(ContributionRecord.status == status)
    elif status == "mine":
        stmt = stmt.where(ContributionRecord.contributor_id == current_user.id)

    if courseId and courseId != "all":
        stmt = stmt.where(ContributionRecord.course_id == courseId)

    stmt = stmt.order_by(ContributionRecord.created_at.desc())
    rows = (await db.scalars(stmt)).all()
    return [await contribution_to_dict(c, current_user.id, db) for c in rows]


@router.post("", status_code=201)
async def create_contribution(
    payload: CreateContributionPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    contrib_id = f"contrib-{uuid.uuid4().hex[:8]}"
    contrib = ContributionRecord(
        id=contrib_id,
        title=payload.title,
        description=payload.description,
        course_id=payload.courseId,
        course_name=payload.courseName or payload.courseId,
        resource_type=payload.resourceType,
        tags=payload.tags,
        file_url=payload.fileUrl,
        external_url=payload.externalUrl,
        status="pending",
        contributor_id=current_user.id,
    )
    db.add(contrib)
    await db.flush()
    await db.refresh(contrib)
    return await contribution_to_dict(contrib, current_user.id, db)


@router.post("/{contribution_id}/approve")
async def approve_contribution(
    contribution_id: str,
    current_user: CurrentUser,
    db: DB,
    payload: ReviewPayload | None = None,
) -> dict[str, Any]:
    note = payload.note if payload else None
    contrib = await review_contribution(db, contribution_id, current_user, "approve", note)
    return await contribution_to_dict(contrib, current_user.id, db)


@router.post("/{contribution_id}/reject")
async def reject_contribution(
    contribution_id: str,
    payload: ReviewPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    contrib = await review_contribution(db, contribution_id, current_user, "reject", payload.note)
    return await contribution_to_dict(contrib, current_user.id, db)


@router.post("/{contribution_id}/revision")
async def request_revision(
    contribution_id: str,
    payload: ReviewPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    contrib = await review_contribution(db, contribution_id, current_user, "revision", payload.note)
    return await contribution_to_dict(contrib, current_user.id, db)


@router.post("/{contribution_id}/rate")
async def rate(
    contribution_id: str,
    payload: RatePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    contrib = await rate_contribution(db, contribution_id, current_user, payload.stars)
    return await contribution_to_dict(contrib, current_user.id, db)
