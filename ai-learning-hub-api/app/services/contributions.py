"""Contributions service: moderation, peer review and XP rewards."""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import ContributionRatingRecord, ContributionRecord, User
from app.services.xp import award_xp


async def review_contribution(
    db: AsyncSession,
    contribution_id: str,
    reviewer: User,
    action: str,  # 'approve', 'reject', 'revision'
    note: str | None = None,
) -> ContributionRecord:
    """Review a contribution with invariant enforcement:

    1. Reviewer must be teacher or admin.
    2. Reviewer cannot be the contributor (anti-self-review).
    3. On approve, contributor receives 40 XP.
    """
    if reviewer.role not in ("teacher", "admin"):
        raise HTTPException(
            status_code=403, detail="Chỉ giảng viên hoặc quản trị viên mới được duyệt đóng góp."
        )

    stmt = select(ContributionRecord).where(ContributionRecord.id == contribution_id)
    contribution = await db.scalar(stmt)
    if not contribution:
        raise HTTPException(status_code=404, detail="Không tìm thấy đóng góp.")

    if contribution.contributor_id == reviewer.id:
        raise HTTPException(
            status_code=403, detail="Người duyệt không được tự duyệt bài đóng góp của chính mình."
        )

    now = datetime.now(UTC)
    contribution.reviewer_id = reviewer.id
    contribution.review_note = note
    contribution.reviewed_at = now

    if action == "approve":
        contribution.status = "approved"
        # Find contributor to award XP
        contributor = await db.scalar(select(User).where(User.id == contribution.contributor_id))
        if contributor:
            await award_xp(
                db, contributor, "complete_document", event_id=f"contrib_approved_{contribution.id}"
            )
    elif action == "reject":
        contribution.status = "rejected"
    elif action == "revision":
        contribution.status = "revision"
    else:
        raise HTTPException(status_code=422, detail=f"Hành động không hợp lệ: {action}")

    await db.flush()
    await db.refresh(contribution)
    return contribution


async def rate_contribution(
    db: AsyncSession,
    contribution_id: str,
    user: User,
    stars: int,
) -> ContributionRecord:
    """Submit a rating for a contribution (1 to 5 stars) and update average."""
    if stars < 1 or stars > 5:
        raise HTTPException(status_code=422, detail="Số sao đánh giá phải từ 1 đến 5.")

    contrib = await db.scalar(
        select(ContributionRecord).where(ContributionRecord.id == contribution_id)
    )
    if not contrib:
        raise HTTPException(status_code=404, detail="Không tìm thấy đóng góp.")

    # Check existing rating
    existing = await db.scalar(
        select(ContributionRatingRecord).where(
            ContributionRatingRecord.contribution_id == contribution_id,
            ContributionRatingRecord.user_id == user.id,
        )
    )
    if existing:
        existing.stars = stars
    else:
        new_rating = ContributionRatingRecord(
            contribution_id=contribution_id,
            user_id=user.id,
            stars=stars,
        )
        db.add(new_rating)
    await db.flush()

    # Recompute average
    ratings = (
        await db.scalars(
            select(ContributionRatingRecord.stars).where(
                ContributionRatingRecord.contribution_id == contribution_id
            )
        )
    ).all()

    contrib.rating_count = len(ratings)
    contrib.rating_average = round(sum(ratings) / len(ratings), 1) if ratings else 0.0
    await db.flush()
    await db.refresh(contrib)
    return contrib
