"""CUR-15C C5: CI guard preventing broken roadmap links, mismatched video titles, or missing lecture docs."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.curriculum import (
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumResourceSet,
    CurriculumResourceUnit,
    CurriculumWeekItem,
    VerifiedYouTubeVideo,
)
from app.models.models import Document, FlashcardDeck, QuizQuestion
from scripts.sync_cur15c_content import sync_cur15c
from tests.integration.helpers import create_user, login


@pytest.mark.asyncio
async def test_sync_cur15c_fixes_titles_links_and_serves_lecture_markdown(client: AsyncClient) -> None:
    await create_user("AD00951", "admin", full_name="AD C5", password="Password123!")
    await create_user("2500951", "student", full_name="SV C5", password="Password123!")

    from app.models.models import User  # noqa: PLC0415

    async with SessionLocal() as db:
        from sqlalchemy import delete  # noqa: PLC0415

        await db.execute(delete(CurriculumModule).where(CurriculumModule.id == "mod_c5_test"))
        await db.execute(delete(VerifiedYouTubeVideo).where(VerifiedYouTubeVideo.id == "yt_c5_js01"))
        await db.execute(delete(FlashcardDeck).where(FlashcardDeck.id == "deck_c5_01_w1"))
        await db.flush()
        admin_u = await db.scalar(select(User).where(User.student_code == "AD00951"))
        assert admin_u is not None
        mod = CurriculumModule(
            id="mod_c5_test",
            code="C5-01",
            title="Lập trình Web JS",
            description="JS",
            is_shared=False,
            total_weeks=1,
            is_sample=False,
        )
        db.add(mod)
        await db.flush()

        wk = CurriculumModuleWeek(
            id=uuid.uuid4(),
            module_id=mod.id,
            week_no=1,
            title="Tuần 1 JS",
            objectives=["Hiểu JS"],
            estimated_hours=4,
            is_sample=False,
        )
        db.add(wk)
        await db.flush()

        yt = VerifiedYouTubeVideo(
            id="yt_c5_js01",
            title="JavaScript là gì? Giới thiệu JS cơ bản",
            channel_title="F8 Official",
            duration_seconds=600,
            embeddable=True,
            privacy_status="public",
            status="ok",
        )
        db.add(yt)

        rset = CurriculumResourceSet(
            id=uuid.uuid4(),
            module_id=mod.id,
            kind="video_series",
            title="F8 JS",
            creator="F8 Official",
            is_default=True,
        )
        db.add(rset)
        await db.flush()

        ru = CurriculumResourceUnit(
            id=uuid.uuid4(),
            set_id=rset.id,
            ord=1,
            kind="video",
            title="Giới thiệu ngôn ngữ C++",  # intentionally wrong
            locator="yt_c5_js01",
            duration_seconds=600,
            verified=True,
            embeddable=True,
        )
        db.add(ru)

        deck = FlashcardDeck(
            id="deck_c5_01_w1",
            user_id=admin_u.id,
            name="C5-01 Tuần 1",
            description="Test",
            is_sample=False,
        )
        db.add(deck)

        qz = QuizQuestion(
            id="qq_c5_01",
            quiz_id="qz_c5_01_w1",
            content="JS là gì?",
            options=[
                {"id": "a", "text": "Ngôn ngữ lập trình web", "isCorrect": True},
                {"id": "b", "text": "Hệ điều hành", "isCorrect": False},
            ],
            explanation="JS chạy trên trình duyệt.",
            difficulty="easy",
            approved=True,
            is_sample=False,
        )
        db.add(qz)

        lec_item = CurriculumWeekItem(
            id=uuid.uuid4(),
            week_id=wk.id,
            order_index=1,
            item_type="lecture",
            title="Bài giảng: JavaScript cơ bản",
            description="JS",
            ref_type="document",
            ref_id="ref_c5-01_w1_lecture",
            is_sample=False,
        )
        fc_item = CurriculumWeekItem(
            id=uuid.uuid4(),
            week_id=wk.id,
            order_index=2,
            item_type="flashcard_deck",
            title="Flashcard JS",
            description="FC",
            ref_type="flashcard_deck",
            ref_id="ref_c5-01_w1_flashcard_deck",
            is_sample=False,
        )
        db.add_all([lec_item, fc_item])
        await db.commit()

        res = await sync_cur15c(db)
        assert res["yt_titles_synced"] >= 1
        assert res["docs_authored"] >= 1
        assert res["refs_fixed"] >= 1

        ru_after = await db.scalar(select(CurriculumResourceUnit).where(CurriculumResourceUnit.id == ru.id))
        assert ru_after is not None and ru_after.title == "JavaScript là gì? Giới thiệu JS cơ bản"

        fc_after = await db.scalar(select(CurriculumWeekItem).where(CurriculumWeekItem.id == fc_item.id))
        assert fc_after is not None and fc_after.ref_id == "deck_c5_01_w1"

        doc_after = await db.scalar(select(Document).where(Document.id == "ref_c5-01_w1_lecture"))
        assert doc_after is not None and doc_after.title == "Bài giảng: JavaScript cơ bản"

    await login(client, "2500951", "Password123!")
    r_doc = await client.get("/api/v1/documents/ref_c5-01_w1_lecture")
    assert r_doc.status_code == 200
    body = r_doc.json()["data"]
    assert body["isAiGenerated"] is True
    assert len((body["contentMarkdown"] or "").split()) >= 400
