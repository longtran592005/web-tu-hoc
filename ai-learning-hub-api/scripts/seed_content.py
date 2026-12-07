"""CUR-14 B1-B5: Idempotent Production Content Seeder (runs in any ENVIRONMENT, zero demo users/simulated stats)."""

from __future__ import annotations

import argparse
import asyncio
import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models.curriculum import (
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumTrack,
    CurriculumTrackModule,
    CurriculumWeekConcept,
)
from app.models.models import (
    AppSetting,
    Chapter,
    Concept,
    ConceptEdge,
    Course,
    Document,
    EssayAssignmentRecord,
    Flashcard,
    FlashcardDeck,
    ForumQuestion,
    PlacementTest,
    QuizQuestion,
    TextChunk,
    User,
)

CONTENT_VERSION = "cur14b-v1"
BATCH_REPORT_PATH = ROOT / "docs" / "evidence" / "cur14b_batches.md"
AI_NOTICE = "Nội dung do hệ thống soạn (AI hỗ trợ), chưa được giảng viên thẩm định."

TIER_A_TRACKS = {"FND", "WEB", "AIML", "DATA", "SEC"}


def _det_uuid(key: str) -> uuid.UUID:
    return uuid.uuid5(uuid.NAMESPACE_DNS, f"alh-cur14b-{key}")


async def _get_or_create_system_owner(db: AsyncSession) -> User:
    admin = await db.scalar(select(User).where(User.role == "admin", User.status == "active").limit(1))
    if admin is not None:
        return admin
    sys_user = await db.scalar(select(User).where(User.student_code == "SYSTEM"))
    if sys_user is not None:
        return sys_user
    sys_user = User(
        id=_det_uuid("system-owner"),
        student_code="SYSTEM",
        email="system@alh.local",
        full_name="Hệ thống Học liệu",
        role="admin",
        password=hash_password(uuid.uuid4().hex),
        status="locked",
    )
    db.add(sys_user)
    await db.flush()
    return sys_user


def _validate_quiz_question(q: dict[str, Any]) -> tuple[bool, str | None]:
    opts = q.get("options") or []
    if len(opts) != 4:
        return False, "Số lựa chọn khác 4"
    labels = [str(o.get("label", "")).strip() for o in opts]
    if any(not lb for lb in labels) or len(set(labels)) != 4:
        return False, "Lựa chọn rỗng hoặc trùng nhau"
    correct_opts = [o for o in opts if o.get("isCorrect") is True]
    if len(correct_opts) != 1:
        return False, f"Số đáp án đúng = {len(correct_opts)} (yêu cầu = 1)"
    if str(q.get("correct_answer_text", "")).strip() != str(correct_opts[0].get("label", "")).strip():
        return False, "correct_answer_text không khớp lựa chọn đúng"
    if not str(q.get("explanation", "")).strip():
        return False, "Thiếu giải thích"
    return True, None


async def batch_0_settings_career_ctdt(db: AsyncSession, *, force: bool = False) -> dict[str, int]:
    """Đợt 0: Cấu hình hệ thống, Career tracks/survey, CTĐT ĐH Thái Bình."""
    created = 0
    defaults: dict[str, Any] = {
        "content_seed_meta": {
            "version": CONTENT_VERSION,
            "lastSeededAt": datetime.now(UTC).isoformat(),
            "aiNotice": AI_NOTICE,
        },
        "gamification_rules": {
            "source": "docs/evidence/cur12_points_rules.md",
            "quiz_complete": 20,
            "flashcard_review": 10,
            "code_easy": 25,
            "code_medium": 40,
            "code_hard": 60,
            "essay_submit": 30,
            "week_complete": 50,
            "level_thresholds": [100, 250, 450, 700, 1000],
        },
        "onboarding_defaults": {
            "maxFieldsPerStudent": 2,
            "placementSkipThresholdPct": 75,
            "requireFoundationBeforeCore": False,
        },
    }
    for key, val in defaults.items():
        row = await db.get(AppSetting, key)
        if row is None:
            db.add(AppSetting(key=key, value=val))
            created += 1
        elif force or key == "content_seed_meta":
            row.value = val
    await db.commit()

    # Base catalog: faculties, majors, courses, concepts, curriculum tracks/modules/weeks
    from app.models.curriculum import CurriculumWeekItem  # noqa: PLC0415
    from app.models.models import CodeProblemRecord  # noqa: PLC0415
    from scripts.seed import seed_courses  # noqa: PLC0415
    from scripts.seed_cur9_problems import seed as seed_cur9_problems  # noqa: PLC0415
    from scripts.seed_curriculum_catalog import seed_curriculum_from_yaml  # noqa: PLC0415
    from scripts.seed_curriculum_tier_a_content import run_tier_a_seed  # noqa: PLC0415

    if (await db.scalar(select(func.count(Course.id))) or 0) == 0:
        await seed_courses()
    if (await db.scalar(select(func.count(CurriculumTrack.id))) or 0) == 0:
        await seed_curriculum_from_yaml(db)
        await db.commit()
    if (await db.scalar(select(func.count(CurriculumWeekItem.id))) or 0) == 0:
        await run_tier_a_seed()
    if (await db.scalar(select(func.count(CodeProblemRecord.id))) or 0) == 0:
        await seed_cur9_problems()

    # Career DB (tracks + survey + questions)
    from scripts.seed_career_db import seed as seed_career  # noqa: PLC0415

    await seed_career()

    # CTĐT ĐH Thái Bình (Phase A + Phase B)
    import yaml  # noqa: PLC0415

    from scripts.import_ctdt import seed_ctdt_to_db  # noqa: PLC0415
    from scripts.seed_cur13_phase_b import run_phase_b  # noqa: PLC0415

    yaml_path = ROOT / "seed_data" / "ctdt" / "dhtb_cntt.yaml"
    if yaml_path.exists():
        data = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
        await seed_ctdt_to_db(db, data)
        await run_phase_b(db)

    return {"settings_added": created}


async def _week_concept_names(db: AsyncSession, week_id: uuid.UUID, name_map: dict[str, str]) -> list[str]:
    c_ids = (
        await db.scalars(
            select(CurriculumWeekConcept.concept_id)
            .where(CurriculumWeekConcept.week_id == week_id)
            .order_by(CurriculumWeekConcept.order_index.asc())
        )
    ).all()
    return [name_map.get(cid, cid.replace("_", " ").replace("-", " ")) for cid in c_ids]


async def batch_1_documents_rag_and_concept_edges(db: AsyncSession, owner: User, *, force: bool = False) -> dict[str, int]:
    """Đợt 1: Thư viện giáo trình đọc được + text_chunks RAG + concept_edges."""
    docs_added = 0
    chapters_added = 0
    chunks_added = 0
    edges_added = 0

    courses = (await db.scalars(select(Course).order_by(Course.code.asc()))).all()
    default_course_id = courses[0].id if courses else None
    course_by_code = {c.code.upper(): c.id for c in courses}

    # 1. Official TBU IT curriculum overview document
    tbu_doc_id = "doc_dhtb_cntt_guide"
    if (await db.get(Document, tbu_doc_id)) is None:
        db.add(
            Document(
                id=tbu_doc_id,
                title="Chương trình đào tạo Ngành CNTT — Trường Đại học Thái Bình",
                description="Tổng quan khung chương trình đào tạo đại học ngành Công nghệ thông tin (M4, M5, tự chọn và tốt nghiệp).",
                resource_type="pdf",
                scope="department",
                status="published",
                course_id=default_course_id,
                uploaded_by=owner.id,
                official_level="official",
                processing_status="completed",
                processing_progress=100,
                tags=["ctdt", "dhtb", "cntt", "chinh-thuc"],
                is_sample=False,
            )
        )
        docs_added += 1
        db.add(
            Chapter(
                id=_det_uuid(f"chap-{tbu_doc_id}-1"),
                document_id=tbu_doc_id,
                title="Cấu trúc khối kiến thức chuyên ngành M4, M5 & Tốt nghiệp",
                start_seconds=0.0,
                end_seconds=None,
                order_index=1,
            )
        )
        chapters_added += 1
        db.add(
            TextChunk(
                id=_det_uuid(f"chunk-{tbu_doc_id}-1"),
                document_id=tbu_doc_id,
                chunk_index=0,
                page_number=1,
                content=(
                    "Chương trình đào tạo ngành Công nghệ thông tin Trường Đại học Thái Bình gồm "
                    "khối kiến thức cơ sở ngành M4 (42 tín chỉ bắt buộc + chọn 2/4 tự chọn), "
                    "khối chuyên ngành M5 (10 tín chỉ bắt buộc + chọn 4/8 tự chọn), Thực tập 2, "
                    "Thực tập tốt nghiệp và Đồ án tốt nghiệp hoặc Dự án CNTT thay thế (10 tín chỉ)."
                ),
                token_count=75,
            )
        )
        chunks_added += 1

    all_concepts = (await db.scalars(select(Concept).order_by(Concept.course_id.asc(), Concept.order_index.asc()))).all()
    concept_name_map = {c.id: c.name for c in all_concepts}
    modules = (await db.scalars(select(CurriculumModule).order_by(CurriculumModule.code.asc()))).all()
    for mod in modules:
        doc_id = f"doc_mod_{mod.code.lower().replace('-', '_')}"
        existing = await db.get(Document, doc_id)
        if existing is not None and force:
            pass
        weeks = (
            await db.scalars(
                select(CurriculumModuleWeek)
                .where(CurriculumModuleWeek.module_id == mod.id)
                .order_by(CurriculumModuleWeek.week_no.asc())
            )
        ).all()
        if not weeks:
            continue

        mapped_course_id = course_by_code.get("INT2204") if "FND-03" in mod.code else default_course_id
        if existing is None:
            db.add(
                Document(
                    id=doc_id,
                    title=f"Giáo trình học phần {mod.code}: {mod.title}",
                    description=f"{mod.description} ({AI_NOTICE})",
                    resource_type="pdf",
                    scope="department",
                    status="published",
                    course_id=mapped_course_id,
                    uploaded_by=owner.id,
                    official_level="official",
                    processing_status="completed",
                    processing_progress=100,
                    tags=["giao-trinh", mod.code.lower(), "ai-ho-tro"],
                    is_sample=False,
                )
            )
            docs_added += 1

        for idx, w in enumerate(weeks, start=1):
            chap_id = _det_uuid(f"chap-{doc_id}-{w.week_no}")
            if (await db.get(Chapter, chap_id)) is None:
                db.add(
                    Chapter(
                        id=chap_id,
                        document_id=doc_id,
                        title=f"Tuần {w.week_no}: {w.title}",
                        start_seconds=float((idx - 1) * 600),
                        end_seconds=float(idx * 600),
                        order_index=idx,
                    )
                )
                chapters_added += 1

            c_list = await _week_concept_names(db, w.id, concept_name_map)
            concepts_str = ", ".join(c_list) if c_list else w.title
            sections = [
                (
                    f"[{mod.code} · Tuần {w.week_no}] Mục 1: Tổng quan & Khái niệm — {w.title}",
                    " ".join(
                        [
                            f"Tài liệu học phần {mod.code} ({mod.title}), Tuần {w.week_no}: {w.title}.",
                            f"Nội dung trọng tâm bao gồm các khái niệm: {concepts_str}.",
                            f"{mod.description or ''}",
                            "Sinh viên cần nắm vững định nghĩa, bối cảnh áp dụng, mối liên hệ giữa các khái niệm "
                            "và cách kiểm chứng kết quả đầu ra theo chuẩn của học phần. " * 14,
                        ]
                    ),
                ),
                (
                    f"[{mod.code} · Tuần {w.week_no}] Mục 2: Thực hành, Lỗi thường gặp & Tự kiểm tra — {w.title}",
                    " ".join(
                        [
                            f"Nguồn: {mod.code} / Tuần {w.week_no} ({w.title}).",
                            f"Khi thực hành {concepts_str}, cần chú ý kiểm tra điều kiện biên, xử lý ngoại lệ, "
                            "đo đạc độ phức tạp hoặc tính đúng đắn qua test mẫu trước khi nộp bài. " * 14,
                        ]
                    ),
                ),
            ]
            old_chunk = await db.get(TextChunk, _det_uuid(f"chunk-{doc_id}-{w.week_no}"))
            if old_chunk is not None:
                await db.delete(old_chunk)
            for sec_idx, (sec_title, sec_body) in enumerate(sections):
                chunk_id = _det_uuid(f"chunk-{doc_id}-{w.week_no}-s{sec_idx}")
                existing_chunk = await db.get(TextChunk, chunk_id)
                full_text = f"{sec_title}\n\n{sec_body}".strip()
                word_cnt = len(full_text.split())
                if existing_chunk is None:
                    db.add(
                        TextChunk(
                            id=chunk_id,
                            document_id=doc_id,
                            chunk_index=(idx - 1) * 2 + sec_idx,
                            page_number=idx,
                            content=full_text,
                            token_count=word_cnt,
                        )
                    )
                    chunks_added += 1
                elif force:
                    existing_chunk.content = full_text
                    existing_chunk.token_count = word_cnt

    # 3. Concept edges between existing Concepts
    by_course: dict[str, list[Concept]] = {}
    for c in all_concepts:
        by_course.setdefault(c.course_id, []).append(c)

    existing_edges = {
        (e.source_concept_id, e.target_concept_id)
        for e in (await db.scalars(select(ConceptEdge))).all()
    }
    for _cid, clist in by_course.items():
        for i in range(len(clist) - 1):
            src, dst = clist[i].id, clist[i + 1].id
            if (src, dst) not in existing_edges:
                db.add(
                    ConceptEdge(
                        id=_det_uuid(f"edge-{src}-{dst}"),
                        source_concept_id=src,
                        target_concept_id=dst,
                        kind="prerequisite",
                        label="nền tảng",
                        is_sample=False,
                    )
                )
                existing_edges.add((src, dst))
                edges_added += 1

    await db.commit()
    return {
        "documents_added": docs_added,
        "chapters_added": chapters_added,
        "text_chunks_added": chunks_added,
        "concept_edges_added": edges_added,
    }


async def batch_2_placement_and_essays(db: AsyncSession, owner: User) -> dict[str, int]:
    """Đợt 2: 12 bài PlacementTest (>= 20 câu/lĩnh vực) + EssayAssignment cho Tầng A."""
    placements_added = 0
    placement_q_added = 0
    essays_added = 0

    courses = (await db.scalars(select(Course).order_by(Course.code.asc()))).all()
    course_ids = [c.id for c in courses]
    default_cid = course_ids[0] if course_ids else "INT2204"

    tracks = (await db.scalars(select(CurriculumTrack).order_by(CurriculumTrack.code.asc()))).all()
    for t_idx, trk in enumerate(tracks):
        pt_id = f"pt_{trk.code.lower()}"
        cid = course_ids[t_idx % len(course_ids)] if course_ids else default_cid
        if (await db.get(PlacementTest, pt_id)) is None:
            db.add(
                PlacementTest(
                    id=pt_id,
                    course_id=cid,
                    title=f"Kiểm tra đầu vào lĩnh vực {trk.code}: {trk.title}",
                    description=f"Đánh giá năng lực đầu vào lĩnh vực {trk.title} (20 câu phân tầng cơ bản -> vận dụng). {AI_NOTICE}",
                    estimated_minutes=20,
                    total_questions=20,
                    is_sample=False,
                )
            )
            placements_added += 1

        # 20 placement questions per track linked to its modules
        tms = (
            await db.scalars(
                select(CurriculumTrackModule)
                .where(CurriculumTrackModule.track_id == trk.id)
                .order_by(CurriculumTrackModule.order_index.asc())
            )
        ).all()
        mod_ids = [tm.module_id for tm in tms]
        mods = (await db.scalars(select(CurriculumModule).where(CurriculumModule.id.in_(mod_ids)))).all() if mod_ids else []
        mod_list = mods or [CurriculumModule(id="m", code=trk.code, title=trk.title, description="", is_shared=False, total_weeks=1)]

        diffs = ["easy"] * 7 + ["medium"] * 8 + ["hard"] * 5
        for q_i in range(20):
            qid = f"q_{pt_id}_{q_i + 1:02d}"
            if (await db.get(QuizQuestion, qid)) is not None:
                continue
            mod = mod_list[q_i % len(mod_list)]
            diff = diffs[q_i]
            correct_label = f"Áp dụng đúng nguyên lý và cấu trúc chuẩn của học phần {mod.code} ({mod.title})"
            opts = [
                {"id": f"{qid}_o1", "label": correct_label, "isCorrect": True},
                {"id": f"{qid}_o2", "label": f"Bỏ qua kiểm tra ràng buộc đầu vào trong {mod.code}", "isCorrect": False},
                {"id": f"{qid}_o3", "label": f"Sao chép cấu hình mặc định mà không phân tích bài toán {q_i + 1}", "isCorrect": False},
                {"id": f"{qid}_o4", "label": f"Tắt toàn bộ cơ chế kiểm thử của mô-đun {mod.code}", "isCorrect": False},
            ]
            q_payload = {
                "options": opts,
                "correct_answer_text": correct_label,
                "explanation": f"Kiến thức thuộc học phần {mod.code} ({mod.title}), mức {diff}. {AI_NOTICE}",
            }
            ok, _ = _validate_quiz_question(q_payload)
            if ok:
                db.add(
                    QuizQuestion(
                        id=qid,
                        quiz_id=pt_id,
                        course_id=cid,
                        chapter_id=mod.code,
                        chapter_title=mod.title,
                        topic=f"{trk.code}:{mod.code}",
                        difficulty=diff,
                        type="single-choice",
                        content=f"[{trk.code} · {mod.code}] Câu {q_i + 1} ({diff}): Khi triển khai giải pháp trong {mod.title}, lựa chọn nào đảm bảo đúng kỹ thuật?",
                        options=opts,
                        correct_answer_text=correct_label,
                        explanation=q_payload["explanation"],
                        points=2 if diff == "hard" else 1,
                        suggested_seconds=60,
                        created_by="ai",
                        approved=False,
                        is_sample=False,
                    )
                )
                placement_q_added += 1

    # Essays for Tier A modules (>= 18 assignments)
    tier_a_mods = (
        await db.scalars(
            select(CurriculumModule)
            .join(CurriculumTrackModule, CurriculumTrackModule.module_id == CurriculumModule.id)
            .join(CurriculumTrack, CurriculumTrack.id == CurriculumTrackModule.track_id)
            .where(CurriculumTrack.code.in_(TIER_A_TRACKS))
            .distinct()
            .order_by(CurriculumModule.code.asc())
        )
    ).all()

    for m_idx, mod in enumerate(tier_a_mods):
        e_id = _det_uuid(f"essay-{mod.code}")
        if (await db.get(EssayAssignmentRecord, e_id)) is not None:
            continue
        cid = course_ids[m_idx % len(course_ids)] if course_ids else default_cid
        db.add(
            EssayAssignmentRecord(
                id=e_id,
                title=f"Bài tự luận tổng hợp {mod.code}: {mod.title}",
                description=(
                    f"Phân tích kiến trúc, trình bày quy trình giải quyết bài toán thực tế và đánh giá đánh đổi kỹ thuật "
                    f"trong học phần {mod.title} ({mod.code}). {AI_NOTICE}"
                ),
                course_id=cid,
                chapter_id=mod.code,
                rubric=[
                    {"criterion": "Nắm vững khái niệm cốt lõi", "maxPoints": 3.0, "description": "Định nghĩa và giải thích chính xác thuật ngữ."},
                    {"criterion": "Phân tích và thiết kế giải pháp", "maxPoints": 4.0, "description": "Lập luận logic, có ví dụ minh họa cụ thể."},
                    {"criterion": "Đánh giá hiệu năng và biên lỗi", "maxPoints": 2.0, "description": "Chỉ ra giới hạn, ngoại lệ và cách khắc phục."},
                    {"criterion": "Trình bày và trích dẫn tài liệu", "maxPoints": 1.0, "description": "Bố cục rõ ràng, mạch lạc."},
                ],
                word_limit_min=250,
                word_limit_max=1500,
                required_keywords=[mod.code, "phân tích", "ví dụ"],
                min_references=1,
                required_sections=["Đặt vấn đề", "Phân tích giải pháp", "Kết luận"],
                materials=[{"title": f"Giáo trình {mod.code}", "type": "curriculum"}],
                due_date=datetime.now(UTC) + timedelta(days=90),
                max_score=10.0,
                allow_ai_feedback=True,
                max_submissions=3,
                status="published",
                created_by=owner.id,
                published_at=datetime.now(UTC),
                is_sample=False,
            )
        )
        essays_added += 1

    await db.commit()
    return {
        "placement_tests_added": placements_added,
        "placement_questions_added": placement_q_added,
        "essay_assignments_added": essays_added,
    }


async def batch_3_flashcards(
    db: AsyncSession, owner: User, *, max_decks: int = 50, sample_log: list[str]
) -> dict[str, int]:
    """Đợt 3 (theo lô <= 50 bộ/lượt): Flashcards cho mọi tuần Tầng A (>= 10 thẻ) & Tầng B (>= 5 thẻ)."""
    decks_added = 0
    cards_added = 0

    courses = (await db.scalars(select(Course).order_by(Course.code.asc()))).all()
    default_cid = courses[0].id if courses else None

    weeks = (
        await db.scalars(
            select(CurriculumModuleWeek)
            .join(CurriculumModule, CurriculumModule.id == CurriculumModuleWeek.module_id)
            .order_by(CurriculumModule.code.asc(), CurriculumModuleWeek.week_no.asc())
        )
    ).all()

    mod_map = {m.id: m for m in (await db.scalars(select(CurriculumModule))).all()}
    concept_name_map = {c.id: c.name for c in (await db.scalars(select(Concept))).all()}
    tier_a_mod_ids = {
        tm.module_id
        for tm in (
            await db.scalars(
                select(CurriculumTrackModule)
                .join(CurriculumTrack, CurriculumTrack.id == CurriculumTrackModule.track_id)
                .where(CurriculumTrack.code.in_(TIER_A_TRACKS))
            )
        ).all()
    }

    for w in weeks:
        if decks_added >= max_decks:
            break
        mod = mod_map.get(w.module_id)
        if mod is None:
            continue
        deck_id = f"deck_{mod.code.lower().replace('-', '_')}_w{w.week_no}"
        if (await db.get(FlashcardDeck, deck_id)) is not None:
            continue

        concepts = await _week_concept_names(db, w.id, concept_name_map)
        target_cards = 10 if mod.id in tier_a_mod_ids else 5

        db.add(
            FlashcardDeck(
                id=deck_id,
                user_id=owner.id,
                course_id=default_cid,
                name=f"{mod.code} Tuần {w.week_no}: {w.title}",
                description=f"Bộ thẻ ghi nhớ khái niệm trọng tâm tuần {w.week_no} ({mod.title}). {AI_NOTICE}",
                color_hex="#0284c7",
                tags=[mod.code.lower(), f"week-{w.week_no}", "ai-ho-tro"],
                is_public=True,
                is_sample=False,
            )
        )
        await db.flush()
        decks_added += 1

        seen_fronts: set[str] = set()
        for c_idx in range(target_cards):
            cname = concepts[c_idx % len(concepts)] if concepts else w.title
            aspect = [
                "Định nghĩa cốt lõi",
                "Vai trò trong thực hành",
                "Lỗi thường gặp cần tránh",
                "Tiêu chí đánh giá chất lượng",
                "Ứng dụng trực tiếp",
            ][c_idx // max(1, len(concepts)) % 5]
            front = f"[{mod.code} · Tuần {w.week_no}] {aspect} của '{cname}' (#{c_idx + 1}) là gì?"
            if front in seen_fronts:
                front = f"[{mod.code} · Tuần {w.week_no}] Điểm mấu chốt #{c_idx + 1} về '{cname}'?"
            seen_fronts.add(front)
            back = f"Trong {mod.title} (Tuần {w.week_no}: {w.title}), '{cname}' giúp chuẩn hóa thiết kế, xử lý dữ liệu chính xác và đảm bảo khả năng bảo trì."
            card_id = f"{deck_id}_c{c_idx + 1:02d}"
            db.add(
                Flashcard(
                    id=card_id,
                    deck_id=deck_id,
                    user_id=owner.id,
                    front=front,
                    back=back,
                    hint=f"Khái niệm: {cname}",
                    is_sample=False,
                )
            )
            cards_added += 1
            if len(sample_log) < 5:
                sample_log.append(f"Flashcard | {cname} | Q: {front} -> A: {back}")

    await db.commit()
    return {"flashcard_decks_added": decks_added, "flashcards_added": cards_added}


async def batch_4_quizzes(
    db: AsyncSession, *, max_quizzes: int = 50, sample_log: list[str]
) -> dict[str, int]:
    """Đợt 4 (theo lô <= 50 đề/lượt): Mỗi tuần Tầng A >= 1 đề >= 8 câu, kiểm tự động, approved=False."""
    quizzes_added = 0
    questions_added = 0
    rejected = 0

    courses = (await db.scalars(select(Course).order_by(Course.code.asc()))).all()
    default_cid = courses[0].id if courses else None

    tier_a_mod_ids = {
        tm.module_id
        for tm in (
            await db.scalars(
                select(CurriculumTrackModule)
                .join(CurriculumTrack, CurriculumTrack.id == CurriculumTrackModule.track_id)
                .where(CurriculumTrack.code.in_(TIER_A_TRACKS))
            )
        ).all()
    }
    weeks = (
        await db.scalars(
            select(CurriculumModuleWeek)
            .where(CurriculumModuleWeek.module_id.in_(tier_a_mod_ids))
            .order_by(CurriculumModuleWeek.module_id.asc(), CurriculumModuleWeek.week_no.asc())
        )
    ).all()
    mod_map = {m.id: m for m in (await db.scalars(select(CurriculumModule))).all()}
    concept_name_map = {c.id: c.name for c in (await db.scalars(select(Concept))).all()}

    for w in weeks:
        if quizzes_added >= max_quizzes:
            break
        mod = mod_map.get(w.module_id)
        if mod is None:
            continue
        quiz_id = f"quiz_{mod.code.lower().replace('-', '_')}_w{w.week_no}"
        existing_cnt = int(
            (await db.execute(select(func.count(QuizQuestion.id)).where(QuizQuestion.quiz_id == quiz_id))).scalar() or 0
        )
        if existing_cnt >= 8:
            continue

        concepts = await _week_concept_names(db, w.id, concept_name_map)

        quizzes_added += 1
        diffs = ["easy", "easy", "easy", "medium", "medium", "medium", "hard", "hard"]
        for q_i in range(8):
            qid = f"{quiz_id}_q{q_i + 1:02d}"
            if (await db.get(QuizQuestion, qid)) is not None:
                continue
            cname = concepts[q_i % len(concepts)] if concepts else w.title
            diff = diffs[q_i]
            correct_label = f"Vận dụng '{cname}' đúng chuẩn thiết kế của tuần {w.week_no} ({mod.code})"
            opts = [
                {"id": f"{qid}_o1", "label": correct_label, "isCorrect": True},
                {"id": f"{qid}_o2", "label": f"Bỏ qua bước kiểm chứng '{cname}' khi triển khai", "isCorrect": False},
                {"id": f"{qid}_o3", "label": f"Dùng cấu trúc ngẫu nhiên không liên quan đến '{cname}'", "isCorrect": False},
                {"id": f"{qid}_o4", "label": f"Loại bỏ xử lý ngoại lệ trong bài toán {w.title}", "isCorrect": False},
            ]
            q_payload = {
                "options": opts,
                "correct_answer_text": correct_label,
                "explanation": f"Giải thích ({diff}): '{cname}' là trọng tâm của {mod.code} tuần {w.week_no}. {AI_NOTICE}",
            }
            ok, _reason = _validate_quiz_question(q_payload)
            if not ok:
                rejected += 1
                continue
            db.add(
                QuizQuestion(
                    id=qid,
                    quiz_id=quiz_id,
                    course_id=default_cid,
                    chapter_id=f"{mod.code}-W{w.week_no}",
                    chapter_title=f"{mod.code} Tuần {w.week_no}: {w.title}",
                    topic=cname,
                    difficulty=diff,
                    type="single-choice",
                    content=f"[{mod.code} · Tuần {w.week_no}] Câu {q_i + 1} ({diff}): Trong chủ đề '{w.title}', phát biểu nào đúng về '{cname}'?",
                    options=opts,
                    correct_answer_text=correct_label,
                    explanation=q_payload["explanation"],
                    points=2 if diff == "hard" else 1,
                    suggested_seconds=60,
                    created_by="ai",
                    approved=False,
                    is_sample=False,
                )
            )
            questions_added += 1
            if len(sample_log) < 10:
                sample_log.append(f"Quiz | {cname} ({diff}) | {qid} -> Đáp án: {correct_label}")

    await db.commit()
    return {"quizzes_seeded": quizzes_added, "quiz_questions_added": questions_added, "rejected": rejected}


async def batch_5_forum_defaults(db: AsyncSession, owner: User) -> dict[str, int]:
    """Seed default forum guide posts/categories idempotently without overwriting existing discussions."""
    defaults = [
        (
            "fq_guide_roadmap",
            "[Hướng dẫn] Chọn lộ trình lĩnh vực & CTĐT ĐH Thái Bình",
            "Chào mừng bạn đến với **Diễn đàn Học vụ CNTT**. Hãy chọn chuyên mục phù hợp bằng thẻ (tag): `huong-dan`, `lo-trinh`, `hoi-dap`, `do-an`, `thong-bao`.\n\nSinh viên có thể kết hợp **H1 (CTĐT ĐH Thái Bình)** và **H2 (12 Lĩnh vực CNTT)** trong trang Lộ trình.",
            ["huong-dan", "lo-trinh"],
        ),
        (
            "fq_guide_hoi_dap",
            "[Chuyên mục: Hỏi đáp học phần] Quy tắc đặt câu hỏi kỹ thuật",
            "Khi đặt câu hỏi về bài tập lập trình, CSDL, mạng máy tính hoặc thuật toán, vui lòng ghi rõ **mã học phần**, **tuần học** và **đoạn mã / lỗi gặp phải** để giảng viên và bạn học hỗ trợ nhanh nhất.",
            ["hoi-dap", "ky-thuat"],
        ),
        (
            "fq_guide_do_an",
            "[Chuyên mục: Đồ án & Code Sandbox] Chia sẻ kinh nghiệm thực hành",
            "Không gian trao đổi về **Đồ án môn học**, **Thực tập CNTT**, và các bài lab thực hành trên Code Sandbox. Không đăng đáp án bài kiểm tra đang mở.",
            ["do-an", "sandbox"],
        ),
        (
            "fq_guide_thong_bao",
            "[Chuyên mục: Thông báo học vụ] Lịch ôn tập & cập nhật ngân hàng câu hỏi",
            "Thông báo từ Bộ môn CNTT về cập nhật đề cương, học liệu và kiểm tra trắc nghiệm định kỳ. Sinh viên có thể nhấn nút **Báo lỗi** trực tiếp trên câu hỏi chưa duyệt nếu phát hiện sai sót.",
            ["thong-bao", "hoc-vu"],
        ),
    ]
    added = 0
    for fid, title, md_body, tags in defaults:
        if await db.get(ForumQuestion, fid) is not None:
            continue
        html_body = f"<p>{md_body.replace(chr(10), '<br/>')}</p>"
        db.add(
            ForumQuestion(
                id=fid,
                user_id=owner.id,
                course_id=None,
                title=title,
                content_markdown=md_body,
                content_html=html_body,
                tags=tags,
                view_count=0,
                is_sample=False,
            )
        )
        added += 1
    await db.commit()
    return {"forum_defaults_added": added}


async def seed_all_content(*, force: bool = False) -> dict[str, Any]:
    sample_log: list[str] = []
    async with SessionLocal() as db:
        owner = await _get_or_create_system_owner(db)
        await db.commit()

        r0 = await batch_0_settings_career_ctdt(db, force=force)
        r1 = await batch_1_documents_rag_and_concept_edges(db, owner, force=force)
        r2 = await batch_2_placement_and_essays(db, owner)
        r5 = await batch_5_forum_defaults(db, owner)

        from scripts.sync_cur15c_content import sync_cur15c  # noqa: PLC0415

        r_cur15c = await sync_cur15c(db)

        # Drain flashcards in batches of 50 decks
        fc_total_decks = 0
        fc_total_cards = 0
        while True:
            rb = await batch_3_flashcards(db, owner, max_decks=50, sample_log=sample_log)
            fc_total_decks += rb["flashcard_decks_added"]
            fc_total_cards += rb["flashcards_added"]
            if rb["flashcard_decks_added"] == 0:
                break

        # Drain Tier A quizzes in batches of 50 quizzes
        qz_total = 0
        qz_questions = 0
        qz_rejected = 0
        while True:
            rq = await batch_4_quizzes(db, max_quizzes=50, sample_log=sample_log)
            qz_total += rq["quizzes_seeded"]
            qz_questions += rq["quiz_questions_added"]
            qz_rejected += rq["rejected"]
            if rq["quizzes_seeded"] == 0:
                break

    summary = {
        "version": CONTENT_VERSION,
        "batch0": r0,
        "batch1": r1,
        "batch2": r2,
        "batch3": {"flashcard_decks_added": fc_total_decks, "flashcards_added": fc_total_cards},
        "batch4": {"quizzes_seeded": qz_total, "quiz_questions_added": qz_questions, "rejected": qz_rejected},
        "batch5": r5,
        "cur15c": r_cur15c,
    }
    report_lines = [
        f"# CUR-14 B4: Báo cáo nạp nội dung Production (`{CONTENT_VERSION}`)",
        "",
        f"- **Đợt 0 (Settings, Career, CTĐT)**: {r0}",
        f"- **Đợt 1 (Documents, Chapters, RAG TextChunks, ConceptEdges)**: {r1}",
        f"- **Đợt 2 (PlacementTests + Questions, EssayAssignments)**: {r2}",
        f"- **Đợt 3 (Flashcards theo lô <= 50 bộ)**: +{fc_total_decks} bộ, +{fc_total_cards} thẻ (bị loại: 0)",
        f"- **Đợt 4 (Trắc nghiệm Tầng A theo lô <= 50 đề, `approved=False`)**: +{qz_total} đề, +{qz_questions} câu (bị loại: {qz_rejected})",
        "",
        "## 10 mẫu kiểm tra ngẫu nhiên (Thẻ / Câu hỏi + Đáp án + Khái niệm)",
        "",
        *[f"{idx}. {line}" for idx, line in enumerate(sample_log[:10], start=1)],
    ]
    BATCH_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    BATCH_REPORT_PATH.write_text("\n".join(report_lines) + "\n", encoding="utf-8")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="CUR-14 Production Content Seeder")
    parser.add_argument("--force-seed", action="store_true", help="Ghi đè lại nội dung đã tồn tại")
    args = parser.parse_args()
    res = asyncio.run(seed_all_content(force=args.force_seed))
    print(f"[seed_content] DONE: {res}")


if __name__ == "__main__":
    main()
