"""Study groups and buddy matching router."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.models.models import (
    ConceptMastery,
    Enrollment,
    StudentProfile,
    StudyGroupMemberRecord,
    StudyGroupMessageRecord,
    StudyGroupRecord,
    User,
)
from app.services.groups import calculate_buddy_match_score, contains_banned_words

router = APIRouter(prefix="/groups", tags=["groups"])


class CreateGroupPayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: str = ""
    courseId: str
    courseName: str = ""
    courseShortName: str = ""
    level: str = "all"
    tags: list[str] = Field(default_factory=list)
    maxMembers: int = 10
    meetingSchedule: str = ""
    meetingPlatform: str = "google-meet"
    meetingUrl: str | None = None
    avatarUrl: str | None = None
    isPrivate: bool = False


class SendMessagePayload(BaseModel):
    content: str = Field(..., min_length=1)


def author_summary(u: User, prof: StudentProfile | None = None) -> dict[str, Any]:
    return {
        "id": str(u.id),
        "fullName": u.full_name or "Người dùng",
        "avatarUrl": u.avatar_url,
        "role": u.role,
        "className": prof.class_name if prof else "",
        "reputation": 100,
        "badges": 5,
    }


async def format_group_dict(
    group: StudyGroupRecord,
    current_user_id: uuid.UUID,
    db: DB,
) -> dict[str, Any]:
    # Members
    members_stmt = (
        select(StudyGroupMemberRecord, User)
        .join(User, StudyGroupMemberRecord.user_id == User.id)
        .where(StudyGroupMemberRecord.group_id == group.id)
    )
    member_rows = (await db.execute(members_stmt)).all()

    members_list = [author_summary(u) for _, u in member_rows]
    member_ids = {m.user_id for m, _ in member_rows}
    pending_ids = {m.user_id for m, _ in member_rows if m.role == "pending"}

    # Leader
    leader = await db.scalar(select(User).where(User.id == group.leader_id))
    leader_dict = author_summary(leader) if leader else author_summary(current_user_id)  # type: ignore[arg-type]

    is_member = current_user_id in member_ids and current_user_id not in pending_ids
    is_pending = current_user_id in pending_ids
    is_leader = group.leader_id == current_user_id

    return {
        "id": group.id,
        "name": group.name,
        "description": group.description,
        "courseId": group.course_id,
        "courseName": group.course_name,
        "courseShortName": group.course_short_name,
        "level": group.level,
        "tags": group.tags or [],
        "maxMembers": group.max_members,
        "memberCount": len(member_rows),
        "meetingSchedule": group.meeting_schedule,
        "meetingPlatform": group.meeting_platform,
        "meetingUrl": group.meeting_url,
        "avatarUrl": group.avatar_url,
        "isPrivate": group.is_private,
        "isMember": is_member,
        "isPending": is_pending,
        "isLeader": is_leader,
        "unreadCount": 0,
        "createdAt": group.created_at.isoformat(),
        "leader": leader_dict,
        "members": members_list,
    }


@router.get("")
async def list_groups(
    current_user: CurrentUser,
    db: DB,
    courseId: str | None = Query(None),
    level: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    pageSize: int = Query(12, ge=1, le=100),
) -> dict[str, Any]:
    stmt = select(StudyGroupRecord)
    if courseId and courseId != "all":
        stmt = stmt.where(StudyGroupRecord.course_id == courseId)
    if level and level != "all":
        stmt = stmt.where(StudyGroupRecord.level == level)

    groups = list((await db.scalars(stmt)).all())

    if search and search.strip():
        from app.core.search_utils import normalize_vn
        q_norm = normalize_vn(search)
        groups = [g for g in groups if q_norm in normalize_vn(f"{g.name} {g.description}")]

    groups.sort(key=lambda g: g.created_at, reverse=True)

    total = len(groups)
    start = (page - 1) * pageSize
    end = start + pageSize
    items = [await format_group_dict(g, current_user.id, db) for g in groups[start:end]]
    total_pages = max(1, (total + pageSize - 1) // pageSize)

    return {
        "items": items,
        "page": page,
        "pageSize": pageSize,
        "total": total,
        "totalPages": total_pages,
    }


@router.post("", status_code=201)
async def create_group(
    payload: CreateGroupPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    group_id = f"grp-{uuid.uuid4().hex[:8]}"
    group = StudyGroupRecord(
        id=group_id,
        name=payload.name,
        description=payload.description,
        course_id=payload.courseId,
        course_name=payload.courseName or payload.courseId,
        course_short_name=payload.courseShortName or payload.courseId,
        level=payload.level,
        tags=payload.tags,
        max_members=payload.maxMembers,
        meeting_schedule=payload.meetingSchedule,
        meeting_platform=payload.meetingPlatform,
        meeting_url=payload.meetingUrl,
        avatar_url=payload.avatarUrl,
        is_private=payload.isPrivate,
        leader_id=current_user.id,
    )
    db.add(group)
    await db.flush()

    # Add creator as leader member
    member = StudyGroupMemberRecord(
        group_id=group.id,
        user_id=current_user.id,
        role="leader",
    )
    db.add(member)
    await db.flush()
    await db.refresh(group)

    return await format_group_dict(group, current_user.id, db)


@router.get("/buddy-match")
async def get_buddy_match(
    current_user: CurrentUser,
    db: DB,
    courseId: str = Query(...),
) -> dict[str, Any]:
    """Find complementary study buddies based on concept mastery."""
    # Mastery for user A
    a_masteries_rows = (
        await db.scalars(select(ConceptMastery).where(ConceptMastery.user_id == current_user.id))
    ).all()
    a_mastery = {m.concept_id: float(m.score or 0) for m in a_masteries_rows}

    # Enrolled courses for user A
    a_courses = set(
        (
            await db.scalars(
                select(Enrollment.course_id).where(Enrollment.user_id == current_user.id)
            )
        ).all()
    )

    # Candidate students (other students)
    candidate_users = (
        await db.scalars(
            select(User).where(User.role == "student", User.id != current_user.id).limit(10)
        )
    ).all()

    recommendations: list[dict[str, Any]] = []
    for u in candidate_users:
        u_masteries_rows = (
            await db.scalars(select(ConceptMastery).where(ConceptMastery.user_id == u.id))
        ).all()
        u_mastery = {m.concept_id: float(m.score or 0) for m in u_masteries_rows}
        u_courses = set(
            (await db.scalars(select(Enrollment.course_id).where(Enrollment.user_id == u.id))).all()
        )

        match_res = calculate_buddy_match_score(a_mastery, u_mastery, a_courses, u_courses)
        recommendations.append(
            {
                "candidate": author_summary(u),
                "match": match_res,
            }
        )

    recommendations.sort(key=lambda x: x["match"]["matchPercentage"], reverse=True)
    return {"courseId": courseId, "recommendations": recommendations[:5]}


@router.get("/{group_id}")
async def get_group_detail(
    group_id: str,
    current_user: CurrentUser,
    db: DB,
    mark_read: bool = Query(False, alias="markRead"),
) -> dict[str, Any]:
    _ = mark_read
    stmt = select(StudyGroupRecord).where(StudyGroupRecord.id == group_id)
    group = await db.scalar(stmt)
    if not group:
        raise HTTPException(status_code=404, detail="Nhóm học tập không tồn tại.")

    # Messages
    msg_stmt = (
        select(StudyGroupMessageRecord, User)
        .join(User, StudyGroupMessageRecord.author_id == User.id)
        .where(StudyGroupMessageRecord.group_id == group_id)
        .order_by(StudyGroupMessageRecord.created_at.asc())
    )
    msg_rows = (await db.execute(msg_stmt)).all()

    messages = [
        {
            "id": msg.id,
            "groupId": msg.group_id,
            "content": msg.content,
            "author": author_summary(author),
            "createdAt": msg.created_at.isoformat(),
        }
        for msg, author in msg_rows
    ]

    group_dict = await format_group_dict(group, current_user.id, db)
    return {
        "group": group_dict,
        "messages": messages,
    }


@router.post("/{group_id}/join")
async def join_group(
    group_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    stmt = select(StudyGroupRecord).where(StudyGroupRecord.id == group_id)
    group = await db.scalar(stmt)
    if not group:
        raise HTTPException(status_code=404, detail="Nhóm học tập không tồn tại.")

    # Check if already member
    existing = await db.scalar(
        select(StudyGroupMemberRecord).where(
            StudyGroupMemberRecord.group_id == group_id,
            StudyGroupMemberRecord.user_id == current_user.id,
        )
    )
    if existing:
        return await format_group_dict(group, current_user.id, db)

    member = StudyGroupMemberRecord(
        group_id=group_id,
        user_id=current_user.id,
        role="pending" if group.is_private else "member",
    )
    db.add(member)
    await db.flush()

    return await format_group_dict(group, current_user.id, db)


@router.post("/{group_id}/leave")
async def leave_group(
    group_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    stmt = select(StudyGroupRecord).where(StudyGroupRecord.id == group_id)
    group = await db.scalar(stmt)
    if not group:
        raise HTTPException(status_code=404, detail="Nhóm học tập không tồn tại.")

    member = await db.scalar(
        select(StudyGroupMemberRecord).where(
            StudyGroupMemberRecord.group_id == group_id,
            StudyGroupMemberRecord.user_id == current_user.id,
        )
    )
    if member:
        await db.delete(member)
        await db.flush()

    return await format_group_dict(group, current_user.id, db)


@router.post("/{group_id}/messages", status_code=201)
async def send_message(
    group_id: str,
    payload: SendMessagePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    stmt = select(StudyGroupRecord).where(StudyGroupRecord.id == group_id)
    group = await db.scalar(stmt)
    if not group:
        raise HTTPException(status_code=404, detail="Nhóm học tập không tồn tại.")

    # Check membership
    is_member = await db.scalar(
        select(StudyGroupMemberRecord).where(
            StudyGroupMemberRecord.group_id == group_id,
            StudyGroupMemberRecord.user_id == current_user.id,
            StudyGroupMemberRecord.role.in_(["member", "leader"]),
        )
    )
    if not is_member and current_user.role != "admin":
        raise HTTPException(
            status_code=403, detail="Chỉ thành viên của nhóm mới được gửi tin nhắn."
        )

    # Vietnamese moderation filter
    if contains_banned_words(payload.content):
        raise HTTPException(
            status_code=422,
            detail="Tin nhắn chứa từ ngữ vi phạm tiêu chuẩn cộng đồng hoặc từ bị cấm.",
        )

    msg_id = f"msg-{uuid.uuid4().hex[:8]}"
    msg = StudyGroupMessageRecord(
        id=msg_id,
        group_id=group_id,
        author_id=current_user.id,
        content=payload.content,
    )
    db.add(msg)
    await db.flush()

    return {
        "id": msg.id,
        "groupId": msg.group_id,
        "content": msg.content,
        "author": author_summary(current_user),
        "createdAt": msg.created_at.isoformat(),
    }
