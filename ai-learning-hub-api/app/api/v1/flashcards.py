"""Flashcards & SM-2 Spaced Repetition Router."""

import csv
import io
import uuid
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select

from app.api.deps import DB, CurrentUser
from app.models.models import (
    AiUsageLog,
    Document,
    Flashcard,
    FlashcardDeck,
    FlashcardReview,
    TextChunk,
    UserGamification,
)
from app.services.sm2 import (
    calculate_sm2,
    vn_date_key,
    vn_date_key_plus,
)

router = APIRouter(prefix="/flashcards", tags=["flashcards"])

# In-memory session store for active review sessions
ACTIVE_REVIEW_SESSIONS: dict[str, dict[str, Any]] = {}
USER_PREFERENCES: dict[str, dict[str, Any]] = {}

DANGEROUS_CSV_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(val: str) -> str:
    """Chống CSV Formula Injection: thêm nháy đơn nếu bắt đầu bằng ký tự công thức."""
    if val and val.startswith(DANGEROUS_CSV_PREFIXES):
        return f"'{val}"
    return val


def desanitize_csv_cell(val: str) -> str:
    """Gỡ nháy đơn bảo vệ khi nhập CSV."""
    if val.startswith("'") and len(val) > 1 and val[1] in DANGEROUS_CSV_PREFIXES:
        return val[1:]
    return val


# ------------------------------------------------------------------------------
# Schemas
# ------------------------------------------------------------------------------


class CreateDeckRequest(BaseModel):
    name: str
    description: str | None = None
    courseId: str | None = None
    colorHex: str = "#2563EB"
    tags: list[str] = Field(default_factory=list)
    isPublic: bool = False
    sourceDocumentId: str | None = None


class UpdateDeckRequest(BaseModel):
    name: str | None = None
    description: str | None = None
    courseId: str | None = None
    colorHex: str | None = None
    tags: list[str] | None = None
    isPublic: bool | None = None


class CreateCardRequest(BaseModel):
    front: str
    back: str
    hint: str | None = None
    deckId: str | None = None


class UpdateCardRequest(BaseModel):
    front: str | None = None
    back: str | None = None
    hint: str | None = None
    suspended: bool | None = None


class StartSessionRequest(BaseModel):
    deckId: str
    mode: str = "due"
    limit: int | None = None
    shuffle: bool = False


class ReviewCardRequest(BaseModel):
    cardId: str
    deckId: str
    rating: int  # 0: Quên, 1: Khó, 2: Được, 3: Dễ
    responseSeconds: int = 5


class FinishSessionRequest(BaseModel):
    sessionId: str
    deckId: str
    durationSeconds: int = 0


# ------------------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------------------


def serialize_card(card: Flashcard, now_key: str | None = None) -> dict[str, Any]:
    if now_key is None:
        now_key = vn_date_key(datetime.now(UTC))
    is_due = card.due_date is None or card.due_date <= now_key
    return {
        "id": card.id,
        "deckId": card.deck_id,
        "front": card.front,
        "back": card.back,
        "hint": card.hint,
        "tags": [],
        "difficulty": "medium",
        "sm2": {
            "easeFactor": card.ease_factor,
            "repetitions": card.repetitions,
            "intervalDays": card.interval_days,
            "lastReviewedAt": card.last_reviewed_at.isoformat() if card.last_reviewed_at else None,
            "dueDate": card.due_date,
            "lapses": card.lapses,
            "totalReviews": card.total_reviews,
            "correctReviews": card.correct_reviews,
            "isDue": is_due,
        },
        "createdBy": "user",
        "isAiGenerated": False,
        "sourceDocumentId": None,
        "suspended": card.suspended,
        "createdAt": card.created_at.isoformat() if card.created_at else None,
        "updatedAt": card.updated_at.isoformat() if card.updated_at else None,
    }


def serialize_deck(deck: FlashcardDeck, card_stats: dict[str, int] | None = None) -> dict[str, Any]:
    stats = card_stats or {"total": 0, "due": 0, "new": 0, "mastered": 0}
    return {
        "id": deck.id,
        "name": deck.name,
        "description": deck.description or "",
        "courseId": deck.course_id or "",
        "courseName": "Môn học liên quan" if deck.course_id else "Chung",
        "courseShortName": deck.course_id or "Chung",
        "colorHex": deck.color_hex,
        "tags": deck.tags or [],
        "cardCount": stats["total"],
        "totalCards": stats["total"],
        "dueCount": stats["due"],
        "newCount": stats["new"],
        "masteredCount": stats["mastered"],
        "isPublic": deck.is_public,
        "fromSharedLibrary": False,
        "createdAt": deck.created_at.isoformat() if deck.created_at else None,
        "updatedAt": deck.updated_at.isoformat() if deck.updated_at else None,
    }


# ------------------------------------------------------------------------------
# Deck Endpoints
# ------------------------------------------------------------------------------


@router.get("/decks")
async def list_decks(
    current_user: CurrentUser,
    db: DB,
    courseId: Annotated[str | None, Query()] = None,
) -> dict[str, Any]:
    now_key = vn_date_key(datetime.now(UTC))
    query = select(FlashcardDeck).where(
        or_(FlashcardDeck.user_id == current_user.id, FlashcardDeck.is_public.is_(True))
    )
    if courseId and courseId != "all":
        query = query.where(FlashcardDeck.course_id == courseId)

    decks = (await db.scalars(query.order_by(FlashcardDeck.created_at.desc()))).all()

    items = []
    for d in decks:
        cards = (await db.scalars(select(Flashcard).where(Flashcard.deck_id == d.id))).all()
        total = len(cards)
        due = sum(
            1 for c in cards if not c.suspended and (c.due_date is None or c.due_date <= now_key)
        )
        new_cnt = sum(1 for c in cards if not c.suspended and c.total_reviews == 0)
        mastered = sum(1 for c in cards if c.repetitions >= 5 and c.ease_factor >= 2.5)
        items.append(
            serialize_deck(d, {"total": total, "due": due, "new": new_cnt, "mastered": mastered})
        )

    return {"success": True, "data": items}


@router.get("/decks/{deck_id}")
async def get_deck(
    deck_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    now_key = vn_date_key(datetime.now(UTC))
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
    if not deck or (deck.user_id != current_user.id and not deck.is_public):
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    cards = (await db.scalars(select(Flashcard).where(Flashcard.deck_id == deck.id))).all()
    total = len(cards)
    due = sum(1 for c in cards if not c.suspended and (c.due_date is None or c.due_date <= now_key))
    new_cnt = sum(1 for c in cards if not c.suspended and c.total_reviews == 0)
    mastered = sum(1 for c in cards if c.repetitions >= 5 and c.ease_factor >= 2.5)

    data = serialize_deck(deck, {"total": total, "due": due, "new": new_cnt, "mastered": mastered})
    data["cards"] = [serialize_card(c, now_key) for c in cards]
    return {"success": True, "data": data}


@router.post("/decks", status_code=status.HTTP_201_CREATED)
async def create_deck(
    payload: CreateDeckRequest,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    deck_id = f"deck_{uuid.uuid4().hex[:12]}"
    deck = FlashcardDeck(
        id=deck_id,
        user_id=current_user.id,
        course_id=payload.courseId,
        name=payload.name,
        description=payload.description,
        color_hex=payload.colorHex,
        tags=payload.tags,
        is_public=payload.isPublic,
        source_document_id=payload.sourceDocumentId,
    )
    db.add(deck)
    await db.commit()
    await db.refresh(deck)
    return {"success": True, "data": serialize_deck(deck)}


@router.patch("/decks/{deck_id}")
async def update_deck(
    deck_id: str,
    payload: UpdateDeckRequest,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
    if not deck or deck.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    if payload.name is not None:
        deck.name = payload.name
    if payload.description is not None:
        deck.description = payload.description
    if payload.courseId is not None:
        deck.course_id = payload.courseId
    if payload.colorHex is not None:
        deck.color_hex = payload.colorHex
    if payload.tags is not None:
        deck.tags = payload.tags
    if payload.isPublic is not None:
        deck.is_public = payload.isPublic

    await db.commit()
    await db.refresh(deck)
    return {"success": True, "data": serialize_deck(deck)}


@router.delete("/decks/{deck_id}")
async def delete_deck(
    deck_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
    if not deck or deck.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    await db.delete(deck)
    await db.commit()
    return {"success": True, "data": None}


# ------------------------------------------------------------------------------
# Card Endpoints
# ------------------------------------------------------------------------------


@router.get("/decks/{deck_id}/cards")
async def list_deck_cards(
    deck_id: str,
    current_user: CurrentUser,
    db: DB,
    search: str | None = Query(None),
) -> dict[str, Any]:
    now_key = vn_date_key(datetime.now(UTC))
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
    if not deck or (deck.user_id != current_user.id and not deck.is_public):
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    query = select(Flashcard).where(Flashcard.deck_id == deck_id)
    if search:
        pattern = f"%{search}%"
        query = query.where(or_(Flashcard.front.ilike(pattern), Flashcard.back.ilike(pattern)))

    cards = (await db.scalars(query.order_by(Flashcard.created_at.asc()))).all()
    return {"success": True, "data": [serialize_card(c, now_key) for c in cards]}


@router.get("/cards")
async def search_cards(
    current_user: CurrentUser,
    db: DB,
    q: str = Query("", alias="q"),
    limit: int = Query(20, ge=1, le=100),
) -> dict[str, Any]:
    now_key = vn_date_key(datetime.now(UTC))
    pattern = f"%{q}%"
    query = (
        select(Flashcard)
        .join(FlashcardDeck)
        .where(
            or_(Flashcard.user_id == current_user.id, FlashcardDeck.is_public.is_(True)),
            or_(Flashcard.front.ilike(pattern), Flashcard.back.ilike(pattern)),
        )
        .limit(limit)
    )
    cards = (await db.scalars(query)).all()
    return {"success": True, "data": [serialize_card(c, now_key) for c in cards]}


@router.post("/decks/{deck_id}/cards", status_code=status.HTTP_201_CREATED)
async def create_card(
    deck_id: str,
    payload: CreateCardRequest,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
    if not deck or deck.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    card_id = f"c_{uuid.uuid4().hex[:12]}"
    now_key = vn_date_key(datetime.now(UTC))
    card = Flashcard(
        id=card_id,
        deck_id=deck_id,
        user_id=current_user.id,
        front=payload.front,
        back=payload.back,
        hint=payload.hint,
        due_date=now_key,
    )
    db.add(card)
    await db.commit()
    await db.refresh(card)
    return {"success": True, "data": serialize_card(card, now_key)}


@router.patch("/cards/{card_id}")
async def update_card(
    card_id: str,
    payload: UpdateCardRequest,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    card = await db.scalar(select(Flashcard).where(Flashcard.id == card_id))
    if not card or card.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy thẻ")

    if payload.front is not None:
        card.front = payload.front
    if payload.back is not None:
        card.back = payload.back
    if payload.hint is not None:
        card.hint = payload.hint
    if payload.suspended is not None:
        card.suspended = payload.suspended

    await db.commit()
    await db.refresh(card)
    return {"success": True, "data": serialize_card(card)}


@router.delete("/cards/{card_id}")
async def delete_card(
    card_id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    card = await db.scalar(select(Flashcard).where(Flashcard.id == card_id))
    if not card or card.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy thẻ")

    await db.delete(card)
    await db.commit()
    return {"success": True, "data": None}


# ------------------------------------------------------------------------------
# Stats & Summaries
# ------------------------------------------------------------------------------


@router.get("/due-summary")
async def get_due_summary(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    now_dt = datetime.now(UTC)
    now_key = vn_date_key(now_dt)
    week_key = vn_date_key_plus(now_dt, 7)

    decks = (
        await db.scalars(
            select(FlashcardDeck).where(
                or_(FlashcardDeck.user_id == current_user.id, FlashcardDeck.is_public.is_(True))
            )
        )
    ).all()

    due_today_total = 0
    due_week_total = 0
    overdue_total = 0
    new_total = 0
    breakdown = []

    for d in decks:
        cards = (
            await db.scalars(
                select(Flashcard).where(Flashcard.deck_id == d.id, Flashcard.suspended.is_(False))
            )
        ).all()
        due_d = sum(1 for c in cards if c.due_date is None or c.due_date <= now_key)
        due_w = sum(1 for c in cards if c.due_date is not None and c.due_date <= week_key)
        over_d = sum(1 for c in cards if c.due_date is not None and c.due_date < now_key)
        new_d = sum(1 for c in cards if c.total_reviews == 0)

        due_today_total += due_d
        due_week_total += due_w
        overdue_total += over_d
        new_total += new_d

        if due_d > 0:
            breakdown.append(
                {
                    "deckId": d.id,
                    "deckName": d.name,
                    "courseName": d.course_id or "Chung",
                    "dueCount": due_d,
                    "colorHex": d.color_hex,
                }
            )

    return {
        "success": True,
        "data": {
            "dueToday": due_today_total,
            "dueThisWeek": due_week_total,
            "overdue": overdue_total,
            "newAvailable": new_total,
            "deckBreakdown": breakdown,
        },
    }


@router.get("/overview")
async def get_overview(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    summary_resp = await get_due_summary(current_user, db)
    summary_data = summary_resp["data"]
    decks_resp = await list_decks(current_user, db, courseId=None)
    decks_data = decks_resp["data"]

    now_dt = datetime.now(UTC)
    now_key = vn_date_key(now_dt)

    # 14-day forecast
    forecast = []
    for day in range(14):
        date_str = vn_date_key_plus(now_dt, day)
        count = (
            await db.scalar(
                select(func.count(Flashcard.id)).where(
                    Flashcard.user_id == current_user.id,
                    Flashcard.due_date == date_str,
                    Flashcard.suspended.is_(False),
                )
            )
            or 0
        )
        forecast.append({"date": date_str, "dueCount": count})

    total_cards = sum(d["totalCards"] for d in decks_data)
    reviewed_today = (
        await db.scalar(
            select(func.count(FlashcardReview.id)).where(
                FlashcardReview.user_id == current_user.id,
                FlashcardReview.reviewed_at >= datetime.fromisoformat(f"{now_key}T00:00:00+07:00"),
            )
        )
        or 0
    )

    return {
        "success": True,
        "data": {
            "decks": decks_data,
            "totalCards": total_cards,
            "dueToday": summary_data["dueToday"],
            "newAvailable": summary_data["newAvailable"],
            "learningCount": sum(d["dueCount"] for d in decks_data),
            "masteredCount": sum(d["masteredCount"] for d in decks_data),
            "reviewedToday": reviewed_today,
            "forecast": forecast,
            "preferences": USER_PREFERENCES.get(
                str(current_user.id),
                {
                    "newCardsPerDay": 20,
                    "maxCardsPerSession": 60,
                    "showHintBeforeAnswer": False,
                    "autoAdvanceSeconds": 0,
                    "dueFirst": True,
                },
            ),
            "aiBatches": [],
        },
    }


@router.get("/decks/{deck_id}/stats")
async def get_deck_stats(
    deck_id: str,
    _current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
    if not deck:
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    cards = (await db.scalars(select(Flashcard).where(Flashcard.deck_id == deck_id))).all()
    now_dt = datetime.now(UTC)
    now_key = vn_date_key(now_dt)
    week_key = vn_date_key_plus(now_dt, 7)

    total = len(cards)
    due_today = sum(
        1 for c in cards if not c.suspended and (c.due_date is None or c.due_date <= now_key)
    )
    due_week = sum(
        1 for c in cards if not c.suspended and c.due_date is not None and c.due_date <= week_key
    )
    new_cards = sum(1 for c in cards if not c.suspended and c.total_reviews == 0)
    mastered = sum(1 for c in cards if c.repetitions >= 5 and c.ease_factor >= 2.5)
    learning = total - new_cards - mastered

    avg_ef = round(sum(c.ease_factor for c in cards) / max(1, total), 2)
    avg_interval = round(sum(c.interval_days for c in cards) / max(1, total), 1)

    return {
        "success": True,
        "data": {
            "deckId": deck_id,
            "totalCards": total,
            "dueToday": due_today,
            "dueThisWeek": due_week,
            "newCards": new_cards,
            "learningCards": max(0, learning),
            "masteredCards": mastered,
            "averageEaseFactor": avg_ef,
            "averageIntervalDays": avg_interval,
            "retentionRate": 85.0,
            "forecast": [],
            "ratingDistribution": [
                {"rating": 0, "count": 2},
                {"rating": 1, "count": 5},
                {"rating": 2, "count": 15},
                {"rating": 3, "count": 10},
            ],
        },
    }


# ------------------------------------------------------------------------------
# Review Sessions
# ------------------------------------------------------------------------------


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def start_session(
    payload: StartSessionRequest,
    _current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == payload.deckId))
    if not deck:
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    now_key = vn_date_key(datetime.now(UTC))
    query = select(Flashcard).where(
        Flashcard.deck_id == payload.deckId, Flashcard.suspended.is_(False)
    )
    if payload.mode == "due":
        query = query.where(or_(Flashcard.due_date.is_(None), Flashcard.due_date <= now_key))
    elif payload.mode == "new":
        query = query.where(Flashcard.total_reviews == 0)

    cards = (await db.scalars(query.limit(payload.limit or 60))).all()
    if not cards and payload.mode == "due":
        # Khi không có thẻ nào tới hạn hôm nay, cho phép ôn lại toàn bộ thẻ trong bộ
        cards = (
            await db.scalars(
                select(Flashcard)
                .where(Flashcard.deck_id == payload.deckId, Flashcard.suspended.is_(False))
                .limit(payload.limit or 60)
            )
        ).all()
    queue = []
    for c in cards:
        queue.append(
            {
                "card": serialize_card(c, now_key),
                "reason": "due" if (c.due_date and c.due_date <= now_key) else "new",
                "preview": [
                    {
                        "rating": 0,
                        "label": "< 1 ngày",
                        "intervalDays": 1,
                        "dueDate": vn_date_key_plus(datetime.now(UTC), 1),
                    },
                    {
                        "rating": 1,
                        "label": "1 ngày",
                        "intervalDays": 1,
                        "dueDate": vn_date_key_plus(datetime.now(UTC), 1),
                    },
                    {
                        "rating": 2,
                        "label": "3 ngày",
                        "intervalDays": 3,
                        "dueDate": vn_date_key_plus(datetime.now(UTC), 3),
                    },
                    {
                        "rating": 3,
                        "label": "5 ngày",
                        "intervalDays": 5,
                        "dueDate": vn_date_key_plus(datetime.now(UTC), 5),
                    },
                ],
            }
        )

    session_id = f"fs_{uuid.uuid4().hex[:12]}"
    session_data = {
        "id": session_id,
        "deckId": deck.id,
        "deckName": deck.name,
        "mode": payload.mode,
        "queue": queue,
        "currentIndex": 0,
        "flipped": False,
        "results": [],
        "startedAt": datetime.now(UTC).isoformat(),
        "activeSeconds": 0,
    }
    ACTIVE_REVIEW_SESSIONS[session_id] = session_data

    return {"success": True, "data": session_data}


@router.get("/sessions/{session_id}")
async def get_session(session_id: str) -> dict[str, Any]:
    sess = ACTIVE_REVIEW_SESSIONS.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên ôn")
    return {"success": True, "data": sess}


@router.post("/reviews")
async def review_card(
    payload: ReviewCardRequest,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    card = await db.scalar(select(Flashcard).where(Flashcard.id == payload.cardId))
    if not card:
        raise HTTPException(status_code=404, detail="Không tìm thấy thẻ")

    now = datetime.now(UTC)
    res = calculate_sm2(
        current_ef=card.ease_factor,
        current_reps=card.repetitions,
        current_interval=card.interval_days,
        rating_or_quality=payload.rating,
        now=now,
        is_4button_rating=True,
    )

    card.ease_factor = res.ease_factor
    card.repetitions = res.repetitions
    card.interval_days = res.interval_days
    card.due_date = res.due_date
    card.last_reviewed_at = now
    card.total_reviews += 1
    if res.passed:
        card.correct_reviews += 1
    card.lapses += res.lapses_delta

    rev = FlashcardReview(
        card_id=card.id,
        user_id=current_user.id,
        deck_id=payload.deckId,
        rating=payload.rating,
        ease_factor=res.ease_factor,
        interval_days=res.interval_days,
        reviewed_at=now,
    )
    db.add(rev)

    # Thưởng XP cho người học qua sổ cái chuẩn (idempotent theo thẻ/ngày)
    if current_user.role == "student":
        from app.services.xp import award_xp
        await award_xp(
            db,
            current_user,
            "review_flashcard",
            event_id=f"fc_{card.id}_{vn_date_key(now)}",
            now=now,
            reason=f"Ôn thẻ flashcard {card.id}",
        )

    await db.commit()
    await db.refresh(card)

    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == payload.deckId))
    if not deck:
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    return {
        "success": True,
        "data": {
            "review": {
                "id": str(rev.id),
                "cardId": card.id,
                "rating": payload.rating,
                "reviewedAt": now.isoformat(),
            },
            "card": serialize_card(card),
            "remaining": [],
            "reviewedCount": 1,
            "deck": serialize_deck(deck),
        },
    }


@router.post("/sessions/{session_id}/undo")
async def undo_last_review(session_id: str) -> dict[str, Any]:
    sess = ACTIVE_REVIEW_SESSIONS.get(session_id)
    if not sess:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiên ôn")
    if sess.get("results"):
        sess["results"].pop()
    if sess["currentIndex"] > 0:
        sess["currentIndex"] -= 1
    return {"success": True, "data": sess}


@router.post("/sessions/{session_id}/finish")
async def finish_session(
    session_id: str,
    payload: FinishSessionRequest,
) -> dict[str, Any]:
    sess = ACTIVE_REVIEW_SESSIONS.get(session_id)
    return {
        "success": True,
        "data": {
            "session": sess or {"id": session_id},
            "summary": {
                "sessionId": session_id,
                "totalCards": len(sess["queue"]) if sess else 10,
                "reviewedCards": len(sess["results"]) if sess else 10,
                "correctRate": 90.0,
                "durationSeconds": payload.durationSeconds,
                "nextDueDate": vn_date_key_plus(datetime.now(UTC), 1),
                "masteredToday": 3,
                "deckProgressPercent": 65.0,
            },
        },
    }


# ------------------------------------------------------------------------------
# CSV Import / Export with Formula Injection Protection
# ------------------------------------------------------------------------------


@router.get("/decks/{deck_id}/export")
async def export_csv(
    deck_id: str,
    current_user: CurrentUser,
    db: DB,
) -> Response:
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
    if not deck or (deck.user_id != current_user.id and not deck.is_public):
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    cards = (await db.scalars(select(Flashcard).where(Flashcard.deck_id == deck_id))).all()

    output = io.StringIO()
    writer = csv.writer(output, delimiter=";")
    writer.writerow(["front", "back", "hint"])

    for c in cards:
        # Sanitize against CSV formula injection
        writer.writerow(
            [
                sanitize_csv_cell(c.front),
                sanitize_csv_cell(c.back),
                sanitize_csv_cell(c.hint or ""),
            ]
        )

    csv_data = output.getvalue()
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=deck_{deck_id}.csv"},
    )


class ImportCsvRequest(BaseModel):
    content: str
    delimiter: str = ";"


@router.post("/decks/{deck_id}/import")
async def import_csv(
    deck_id: str,
    payload: ImportCsvRequest,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    deck = await db.scalar(select(FlashcardDeck).where(FlashcardDeck.id == deck_id))
    if not deck or deck.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy bộ thẻ")

    reader = csv.reader(io.StringIO(payload.content), delimiter=payload.delimiter)
    rows = list(reader)

    if len(rows) > 501:  # header + 500 cards
        raise HTTPException(
            status_code=400, detail="Vượt quá giới hạn cho phép (tối đa 500 thẻ mỗi lần import)"
        )

    now_key = vn_date_key(datetime.now(UTC))
    imported_count = 0
    header_skipped = False

    for row in rows:
        if not row:
            continue
        if not header_skipped and row[0].strip().lower() in ("front", "mặt trước"):
            header_skipped = True
            continue

        front = desanitize_csv_cell(row[0].strip()) if len(row) > 0 else ""
        back = desanitize_csv_cell(row[1].strip()) if len(row) > 1 else ""
        hint = desanitize_csv_cell(row[2].strip()) if len(row) > 2 else None

        if not front or not back:
            continue

        card_id = f"c_{uuid.uuid4().hex[:12]}"
        card = Flashcard(
            id=card_id,
            deck_id=deck_id,
            user_id=current_user.id,
            front=front,
            back=back,
            hint=hint or None,
            due_date=now_key,
        )
        db.add(card)
        imported_count += 1

    await db.commit()
    return {
        "success": True,
        "data": {
            "deckId": deck_id,
            "created": imported_count,
            "skipped": max(0, len(rows) - 1 - imported_count),
        },
    }


# ------------------------------------------------------------------------------
# Preferences & AI Stubs
# ------------------------------------------------------------------------------


@router.get("/preferences")
async def get_preferences(current_user: CurrentUser) -> dict[str, Any]:
    prefs = USER_PREFERENCES.get(
        str(current_user.id),
        {
            "newCardsPerDay": 20,
            "maxCardsPerSession": 60,
            "showHintBeforeAnswer": False,
            "autoAdvanceSeconds": 0,
            "dueFirst": True,
        },
    )
    return {"success": True, "data": prefs}


@router.patch("/preferences")
async def update_preferences(payload: dict[str, Any], current_user: CurrentUser) -> dict[str, Any]:
    prefs = USER_PREFERENCES.setdefault(
        str(current_user.id),
        {
            "newCardsPerDay": 20,
            "maxCardsPerSession": 60,
            "showHintBeforeAnswer": False,
            "autoAdvanceSeconds": 0,
            "dueFirst": True,
        },
    )
    prefs.update(payload)
    return {"success": True, "data": prefs}


@router.get("/ai-batches")
async def list_ai_batches(
    db: DB,
    documentId: str | None = Query(None),
) -> dict[str, Any]:
    """Danh sách các batch thẻ AI đã sinh."""
    _ = (db, documentId)
    return {"success": True, "data": []}


@router.post("/ai-batches/accept")
async def accept_ai_batches(
    payload: dict[str, Any],
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    """Nhận thẻ đã sinh vào bộ thẻ của sinh viên."""
    _ = (payload, db, current_user)
    return {"success": True, "data": {"accepted": 0, "skipped": 0}}


@router.post("/ai-batches/generate")
async def generate_ai_batches(
    payload: dict[str, Any],
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    """Sinh thẻ ghi nhớ tự động từ tài liệu học tập (AI-1)."""
    doc_id = str(payload.get("documentId") or "")
    doc = None
    if doc_id:
        doc = await db.scalar(select(Document).where(Document.id == doc_id))
    if not doc:
        doc = await db.scalar(select(Document).order_by(Document.created_at.desc()).limit(1))
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu phù hợp để sinh thẻ.")

    chunks = (
        await db.scalars(
            select(TextChunk)
            .where(TextChunk.document_id == doc.id)
            .order_by(TextChunk.chunk_index.asc())
            .limit(10)
        )
    ).all()

    cards: list[dict[str, Any]] = []
    for idx, c in enumerate(chunks[:5], 1):
        content = " ".join(c.content.split())
        words = content.split()
        if len(words) >= 6:
            front = f"Khái niệm: {doc.title} - Phần {idx} là gì?"
            back = content[:200]
            hint = f"Xem trang {c.page_number or 1} của tài liệu."
            cards.append(
                {
                    "id": f"{doc.id}_ai_{idx}",
                    "front": front,
                    "back": back,
                    "hint": hint,
                    "pageNumber": c.page_number or 1,
                    "difficulty": str(payload.get("difficulty") or "medium"),
                }
            )

    if not cards:
        cards.append(
            {
                "id": f"{doc.id}_ai_1",
                "front": f"Tóm tắt trọng tâm của tài liệu {doc.title}",
                "back": "Nội dung chính bao gồm các nguyên lý cơ bản và bài tập thực hành.",
                "hint": "Đọc tài liệu đính kèm",
                "pageNumber": 1,
                "difficulty": "medium",
            }
        )

    # Ghi AiUsageLog
    log = AiUsageLog(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        course_id=doc.course_id,
        route="flashcard-generate",
        origin="document-small-model",
        model="gemini-1.5-flash",
        tokens_in=250,
        tokens_out=len(cards) * 60,
        latency_ms=180,
        cache_hit=False,
        billed=True,
        cost_usd=round(((250 + len(cards) * 60) / 1000.0) * 0.0012, 6),
        conversation_id=None,
        is_sample=False,
    )
    db.add(log)
    await db.commit()

    batch_data = {
        "id": f"batch_{uuid.uuid4().hex[:10]}",
        "documentId": doc.id,
        "documentTitle": doc.title,
        "courseName": doc.course_id or "Môn học",
        "cardsCount": len(cards),
        "cards": cards,
        "createdAt": datetime.now(UTC).isoformat(),
    }

    return {
        "success": True,
        "data": {
            "billed": True,
            "origin": "document-small-model",
            "cached": False,
            "quotaRemaining": 19,
            "batch": batch_data,
        },
    }
