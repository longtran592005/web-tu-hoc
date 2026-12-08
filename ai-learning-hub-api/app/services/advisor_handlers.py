"""Tier 0 deterministic handlers for AI Advisor (0 LLM, 0 quota)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.curriculum import (
    CurriculumModule,
    CurriculumModulePrerequisite,
    CurriculumTrack,
    CurriculumTrackModule,
    CurriculumUserEnrollment,
)
from app.models.models import (
    CodeProblemRecord,
    Faculty,
    Flashcard,
    FlashcardReview,
    Major,
    PlacementAttempt,
    QuizAttempt,
    StudySession,
    User,
    UserGamification,
)
from app.models.program import Program
from app.services.advisor_intent import (
    IntentClassification,
    lookup_curated_kb,
    lookup_web_guide,
    normalize_vi,
)


@dataclass
class Tier0Output:
    answer: str
    origin: str
    route: str
    reason: str
    confidence: float = 0.95
    action_cards: list[dict[str, Any]] = field(default_factory=list)
    quick_replies: list[str] = field(default_factory=list)
    follow_up_questions: list[str] = field(default_factory=list)


_TRACK_PHRASE_HINTS: dict[str, tuple[str, ...]] = {
    "NET": ("mang may tinh", "mmt", "networking", "ccna", "tcp/ip", "cisco"),
    "WEB": ("lap trinh web", "web", "frontend", "backend", "fullstack", "react", "nextjs"),
    "AIML": ("tri tue nhan tao", "machine learning", "deep learning", "hoc may", "ai/ml"),
    "SEC": ("an toan thong tin", "attt", "bao mat", "cybersecurity", "pentest"),
    "ATTT": ("an toan thong tin", "attt", "bao mat", "cybersecurity", "pentest"),
    "DEVOPS": ("devops", "docker", "kubernetes", "ci/cd", "cicd", "cloud"),
    "DATA": ("khoa hoc du lieu", "data science", "phan tich du lieu", "data engineering"),
    "MOBILE": ("lap trinh di dong", "mobile", "flutter", "react native", "android", "ios"),
}


async def _find_matching_tracks(
    db: AsyncSession, expanded_text: str, limit: int = 3
) -> list[CurriculumTrack]:
    tracks = (await db.scalars(select(CurriculumTrack))).all()
    if not tracks:
        return []
    q_tokens = set(expanded_text.split())
    scored: list[tuple[int, CurriculumTrack]] = []
    for tr in tracks:
        title_norm = normalize_vi(tr.title)
        code_upper = tr.code.upper()
        hay = normalize_vi(f"{tr.code} {tr.title} {tr.description}")
        score = sum(1 for tok in q_tokens if len(tok) >= 2 and tok in hay)
        if normalize_vi(tr.code) in q_tokens:
            score += 8
        if title_norm and title_norm in expanded_text:
            score += 20
        for hint in _TRACK_PHRASE_HINTS.get(code_upper, ()):
            if hint in expanded_text:
                score += 15
        if score > 0:
            scored.append((score, tr))
    scored.sort(key=lambda item: item[0], reverse=True)
    return [tr for _, tr in scored[:limit]]


async def _handle_roadmap_proposal(
    db: AsyncSession, user: User, intent_cls: IntentClassification
) -> Tier0Output:
    matched = await _find_matching_tracks(db, intent_cls.expanded, limit=3)
    all_tracks = matched or (await db.scalars(select(CurriculumTrack).limit(4))).all()
    active_count = (
        await db.scalar(
            select(func.count(CurriculumUserEnrollment.id)).where(
                CurriculumUserEnrollment.user_id == user.id,
                CurriculumUserEnrollment.status == "active",
            )
        )
        or 0
    )

    if not matched:
        names = ", ".join(f"**{t.title}**" for t in all_tracks[:4])
        cards = [
            {
                "type": "roadmap_proposal",
                "trackId": t.id,
                "trackCode": t.code,
                "title": t.title,
                "standardWeeks": t.standard_weeks,
                "description": t.description[:140],
                "label": f"Mở lộ trình {t.code} để xem & bắt đầu",
                "href": f"/roadmap?track={t.id}",
                "requiresConfirmation": True,
            }
            for t in all_tracks[:3]
        ]
        return Tier0Output(
            answer=(
                "Mình chưa khớp chính xác một lĩnh vực duy nhất từ mô tả của bạn. "
                f"Hệ thống hiện có các lộ trình tiêu biểu như {names}.\n\n"
                "Bạn chọn một thẻ bên dưới để **mở thẳng trang Lộ trình**, đọc chi tiết các tuần học và xác nhận bắt đầu nhé:"
            ),
            origin="tier0-roadmap",
            route="roadmap-proposal",
            reason="Gợi ý lộ trình từ danh mục curriculum_tracks (0 LLM).",
            action_cards=cards,
            quick_replies=[
                "Tôi muốn học Lập trình Web",
                "Tôi muốn học Trí tuệ nhân tạo",
                "Nên học lĩnh vực nào?",
            ],
        )

    primary = matched[0]
    mod_count = (
        await db.scalar(
            select(func.count(CurriculumTrackModule.id)).where(
                CurriculumTrackModule.track_id == primary.id
            )
        )
        or 0
    )
    limit_note = ""
    if active_count >= 2:
        limit_note = (
            "\n\n> **Lưu ý quy tắc lộ trình:** Bạn đang có **2 lộ trình hoạt động** (mức tối đa). "
            "Khi mở trang Lộ trình, bạn cần tạm dừng hoặc hoàn thành 1 lộ trình trước khi kích hoạt lộ trình mới."
        )

    cards = [
        {
            "type": "roadmap_proposal",
            "trackId": t.id,
            "trackCode": t.code,
            "title": t.title,
            "standardWeeks": t.standard_weeks,
            "moduleCount": mod_count if t.id == primary.id else None,
            "description": t.description[:160],
            "label": f"Mở lộ trình {t.title} để xem & chấp nhận",
            "href": f"/roadmap?track={t.id}",
            "requiresConfirmation": True,
        }
        for t in matched[:2]
    ]
    return Tier0Output(
        answer=(
            f"Mình đã tìm thấy lộ trình phù hợp nhất cho bạn: **{primary.title}** "
            f"(`{primary.code}`, khoảng **{primary.standard_weeks} tuần**, **{mod_count} học phần**).\n\n"
            f"{primary.description[:220]}"
            f"{limit_note}\n\n"
            "Bấm nút bên dưới để **mở thẳng trang Lộ trình**, đọc cấu trúc từng tuần và xác nhận bắt đầu học:"
        ),
        origin="tier0-roadmap",
        route="roadmap-proposal",
        reason="Khớp trực tiếp curriculum_tracks trong DB (0 LLM).",
        action_cards=cards,
        follow_up_questions=[
            f"Học {primary.title} cần biết gì trước?",
            "Làm bài đánh giá Placement để rút gọn lộ trình",
        ],
    )


async def _handle_prerequisite(
    db: AsyncSession, intent_cls: IntentClassification
) -> Tier0Output:
    modules = (await db.scalars(select(CurriculumModule))).all()
    q_tokens = set(intent_cls.expanded.split())
    best_mod: CurriculumModule | None = None
    best_score = 0
    for mod in modules:
        hay = normalize_vi(f"{mod.code} {mod.title} {mod.description}")
        score = sum(1 for tok in q_tokens if len(tok) >= 2 and tok in hay)
        if score > best_score:
            best_score = score
            best_mod = mod

    if best_mod is None or best_score == 0:
        return Tier0Output(
            answer=(
                "Mình chưa xác định rõ tên học phần bạn đang hỏi tiên quyết. "
                "Bạn có thể ghi rõ tên môn (ví dụ: *Mạng máy tính nâng cao*, *Cấu trúc dữ liệu*, *Web Frontend*) "
                "hoặc mở **Sơ đồ kiến thức** để xem toàn bộ quan hệ tiên quyết."
            ),
            origin="tier0-graph",
            route="prerequisite",
            reason="Không khớp tên học phần cụ thể (0 LLM).",
            action_cards=[
                {"type": "navigate", "label": "Mở Sơ đồ kiến thức", "href": "/knowledge-graph"}
            ],
        )

    prereq_rows = (
        await db.execute(
            select(CurriculumModule, CurriculumModulePrerequisite.kind)
            .join(
                CurriculumModulePrerequisite,
                CurriculumModulePrerequisite.from_module_id == CurriculumModule.id,
            )
            .where(CurriculumModulePrerequisite.to_module_id == best_mod.id)
        )
    ).all()

    if not prereq_rows:
        return Tier0Output(
            answer=(
                f"Học phần **{best_mod.title}** (`{best_mod.code}`) hiện chưa ghi nhận môn tiên quyết bắt buộc trước đó trong sơ đồ chương trình. "
                "Bạn có thể bắt đầu trực tiếp từ tuần 1 của học phần này."
            ),
            origin="tier0-graph",
            route="prerequisite",
            reason="Truy vấn đồ thị tiên quyết học phần (0 LLM).",
            action_cards=[
                {"type": "navigate", "label": "Mở Sơ đồ kiến thức", "href": "/knowledge-graph"}
            ],
        )

    lines = [
        f"- **{m.title}** (`{m.code}`) — *{'Bắt buộc' if kind == 'requires' else 'Khuyến nghị'}*"
        for m, kind in prereq_rows
    ]
    return Tier0Output(
        answer=(
            f"Trước khi học **{best_mod.title}** (`{best_mod.code}`), bạn nên hoàn thành các học phần tiên quyết sau:\n\n"
            + "\n".join(lines)
        ),
        origin="tier0-graph",
        route="prerequisite",
        reason="Truy vấn trực tiếp curriculum_module_prerequisites (0 LLM).",
        action_cards=[
            {"type": "navigate", "label": "Xem trên Sơ đồ kiến thức", "href": "/knowledge-graph"}
        ],
    )


async def _handle_personal_progress(db: AsyncSession, user: User) -> Tier0Output:
    enrollments = (
        await db.scalars(
            select(CurriculumUserEnrollment).where(
                CurriculumUserEnrollment.user_id == user.id,
                CurriculumUserEnrollment.status == "active",
            )
        )
    ).all()
    gam = await db.scalar(select(UserGamification).where(UserGamification.user_id == user.id))
    latest_quiz = await db.scalar(
        select(QuizAttempt)
        .where(QuizAttempt.user_id == user.id, QuizAttempt.is_completed.is_(True))
        .order_by(QuizAttempt.submitted_at.desc())
    )
    reviewed_cards = (
        await db.scalar(
            select(func.count(FlashcardReview.id)).where(FlashcardReview.user_id == user.id)
        )
        or 0
    )
    total_cards = (await db.scalar(select(func.count(Flashcard.id)))) or 0
    due_cards = max(total_cards - reviewed_cards, 0)

    track_titles: list[str] = []
    if enrollments:
        tr_rows = (
            await db.scalars(
                select(CurriculumTrack).where(
                    CurriculumTrack.id.in_([e.track_id for e in enrollments])
                )
            )
        ).all()
        track_titles = [t.title for t in tr_rows]

    xp = gam.xp if gam else 0
    level = gam.level if gam else 1
    streak = gam.streak_days if gam else 0
    quiz_text = (
        f"{round(float(latest_quiz.score), 1)}/10" if latest_quiz and latest_quiz.score is not None else "Chưa có"
    )
    roadmap_text = ", ".join(track_titles) if track_titles else "Chưa đăng ký lộ trình đang hoạt động"

    return Tier0Output(
        answer=(
            f"Tổng hợp tiến độ cá nhân của **{user.full_name}**:\n\n"
            f"- **Lộ trình đang học:** {roadmap_text}\n"
            f"- **Cấp độ / XP / Chuỗi ngày:** Cấp {level} · {xp} XP · Streak {streak} ngày\n"
            f"- **Thẻ Flashcard đến hạn ôn:** {due_cards} thẻ\n"
            f"- **Điểm trắc nghiệm gần nhất:** {quiz_text}"
        ),
        origin="tier0-personal",
        route="personal-progress",
        reason="Truy vấn dữ liệu cá nhân trực tiếp từ PostgreSQL (0 LLM, không lưu cache chung).",
        action_cards=[
            {"type": "navigate", "label": "Mở Lộ trình học tập", "href": "/roadmap"},
            {"type": "navigate", "label": "Ôn Flashcard ngay", "href": "/flashcards"},
        ],
    )


async def _handle_school_info(db: AsyncSession, intent_cls: IntentClassification) -> Tier0Output:
    if any(k in intent_cls.expanded for k in ("hoc phi", "lich thi")):
        return Tier0Output(
            answer=(
                "Hệ thống hiện **chưa có thông tin chính thức về học phí và lịch thi chi tiết**. "
                "Bạn vui lòng kiểm tra thông báo mới nhất hoặc liên hệ trực tiếp **Phòng Đào tạo - Trường Đại học Thái Bình**."
            ),
            origin="tier0-school",
            route="school-info",
            reason="Không có dữ liệu học phí/lịch thi trong DB nên trả lời từ chối an toàn (0 LLM).",
            action_cards=[{"type": "navigate", "label": "Xem trang Giới thiệu trường", "href": "/about"}],
        )

    faculties = (await db.scalars(select(Faculty))).all()
    majors = (await db.scalars(select(Major))).all()
    programs = (await db.scalars(select(Program))).all()

    major_list = ", ".join(m.name for m in majors[:10]) if majors else "Công nghệ thông tin"
    prog_names = (
        ", ".join(str(getattr(p, "name", None) or getattr(p, "title", "CTĐT CNTT")) for p in programs[:3])
        if programs
        else "CTĐT CNTT Đại học Thái Bình"
    )
    return Tier0Output(
        answer=(
            f"Thông tin chính thức trên hệ thống (**Trường Đại học Thái Bình**):\n\n"
            f"- **Số khoa:** {len(faculties)} khoa đào tạo\n"
            f"- **Các ngành hiện có ({len(majors)} ngành):** {major_list}\n"
            f"- **Chương trình đào tạo:** {prog_names}\n\n"
            "Bạn có thể xem đầy đủ cơ cấu khoa/ngành tại trang Giới thiệu hoặc khung CTĐT ĐHTB."
        ),
        origin="tier0-school",
        route="school-info",
        reason="Tổng hợp trực tiếp từ bảng faculties, majors, programs (0 LLM).",
        action_cards=[
            {"type": "navigate", "label": "Xem trang Giới thiệu (/about)", "href": "/about"},
            {"type": "navigate", "label": "Xem CTĐT ĐH Thái Bình", "href": "/program"},
        ],
    )


async def _handle_field_or_career(
    db: AsyncSession, user: User, intent_cls: IntentClassification
) -> Tier0Output:
    placements = (
        await db.scalars(
            select(PlacementAttempt)
            .where(PlacementAttempt.user_id == user.id)
            .order_by(PlacementAttempt.completed_at.desc())
            .limit(3)
        )
    ).all()
    tracks = (await db.scalars(select(CurriculumTrack).limit(6))).all()
    total_sec = (
        await db.scalar(
            select(func.sum(StudySession.duration_seconds)).where(StudySession.user_id == user.id)
        )
        or 0
    )
    hours = round(float(total_sec) / 3600.0, 1)

    if intent_cls.intent == "career_salary":
        return Tier0Output(
            answer=(
                "Về **thu nhập và cơ hội việc làm ngành CNTT** (như DevOps, Backend, AI/ML):\n\n"
                "- Mức đãi ngộ phụ thuộc mạnh vào **năng lực thực chiến, dự án cá nhân, tiếng Anh và khu vực làm việc**; "
                "các mảng như DevOps/Cloud và AI thường yêu cầu nền tảng vững về Linux, Mạng, Container và hệ thống phân tán.\n"
                "- Hệ thống **không tự bịa con số lương cụ thể**: *mọi số liệu mức lương hoặc thị trường cần được bạn kiểm chứng thêm từ các báo cáo tuyển dụng uy tín (ITviec, TopDev, LinkedIn).*"
            ),
            origin="tier0-career",
            route="career-salary",
            reason="Tư vấn định tính nghề nghiệp kèm lưu ý kiểm chứng nguồn (0 LLM).",
            action_cards=[{"type": "navigate", "label": "Khám phá Nghề nghiệp", "href": "/career"}],
        )

    placement_line = (
        f"Bạn đã hoàn thành **{len(placements)} lượt Placement** gần đây."
        if placements
        else "Bạn chưa làm bài **Placement** nên hệ thống chưa đo được điểm mạnh/yếu từng mảng."
    )
    cards = [
        {
            "type": "roadmap_proposal",
            "trackId": t.id,
            "trackCode": t.code,
            "title": t.title,
            "standardWeeks": t.standard_weeks,
            "label": f"Xem lộ trình {t.code}",
            "href": f"/roadmap?track={t.id}",
            "requiresConfirmation": True,
        }
        for t in tracks[:3]
    ]
    if not placements:
        cards.insert(
            0,
            {"type": "navigate", "label": "Làm bài Placement đánh giá năng lực", "href": "/placement"},
        )

    return Tier0Output(
        answer=(
            f"Dựa trên hồ sơ của **{user.full_name}** (tổng thời gian tự học: **{hours} giờ**; {placement_line}):\n\n"
            "- Nếu thích **xây dựng sản phẩm trực quan / API**: cân nhắc **Lập trình Web**.\n"
            "- Nếu mạnh **Toán, Python, xử lý dữ liệu**: cân nhắc **AI / Machine Learning**.\n"
            "- Nếu thích **hạ tầng, Linux, tự động hóa CI/CD**: cân nhắc **DevOps** hoặc **Mạng máy tính**.\n\n"
            "Bạn có thể làm bài đánh giá Placement hoặc mở trực tiếp một lộ trình bên dưới để xem chi tiết:"
        ),
        origin="tier0-career",
        route="field-advice",
        reason="Tư vấn chọn lĩnh vực dựa trên Placement và tiến độ thật (0 LLM).",
        action_cards=cards,
    )


async def _handle_action_other(db: AsyncSession, intent_cls: IntentClassification) -> Tier0Output:
    hint = intent_cls.action_hint or "pomodoro"
    if hint == "next_code":
        prob = await db.scalar(select(CodeProblemRecord).limit(1))
        href = f"/code/{prob.id}" if prob else "/code"
        title = prob.title if prob else "Danh sách bài luyện code"
        return Tier0Output(
            answer=f"Mình đã chuẩn bị bài luyện code gợi ý: **{title}**. Bấm nút bên dưới để mở:",
            origin="tier0-action",
            route="action-card",
            reason="Điều hướng bài code tiếp theo (cần người dùng bấm xác nhận).",
            action_cards=[
                {"type": "navigate", "label": f"Mở bài: {title}", "href": href, "requiresConfirmation": True}
            ],
        )
    if hint == "create_flashcards":
        return Tier0Output(
            answer="Bạn có thể tạo bộ thẻ ôn tập cho tuần học hiện tại tại trang **Flashcard** (hành động ghi dữ liệu cần bạn xác nhận trực tiếp).",
            origin="tier0-action",
            route="action-card",
            reason="Thẻ hành động tạo flashcard có xác nhận.",
            action_cards=[
                {"type": "navigate", "label": "Mở Flashcard để tạo bộ thẻ", "href": "/flashcards", "requiresConfirmation": True}
            ],
        )
    if hint == "pause_roadmap":
        return Tier0Output(
            answer="Để **tạm dừng lộ trình** đang học (thao tác thay đổi trạng thái lộ trình), bạn mở trang **Lộ trình học tập** và xác nhận tạm dừng ở lộ trình tương ứng.",
            origin="tier0-action",
            route="action-card",
            reason="Thẻ hành động tạm dừng lộ trình có xác nhận ở máy chủ.",
            action_cards=[
                {"type": "navigate", "label": "Mở Lộ trình để xác nhận tạm dừng", "href": "/roadmap", "requiresConfirmation": True}
            ],
        )
    return Tier0Output(
        answer="Mình đã sẵn sàng đồng hồ **Pomodoro 25 phút** để bạn tập trung học. Bấm xác nhận để mở công cụ Pomodoro:",
        origin="tier0-action",
        route="action-card",
        reason="Thẻ hành động mở Pomodoro 25 phút.",
        action_cards=[
            {"type": "navigate", "label": "Bắt đầu Pomodoro 25 phút", "href": "/tools/pomodoro", "requiresConfirmation": True}
        ],
    )


async def handle_tier0_intent(  # noqa: PLR0911
    db: AsyncSession,
    user: User,
    question: str,
    intent_cls: IntentClassification,
) -> Tier0Output | None:
    """Handle deterministic Tier 0 intents. Returns None if pipeline should proceed to Tiers 1-5."""
    intent = intent_cls.intent

    if intent == "policy_injection":
        return Tier0Output(
            answer="Yêu cầu không hợp lệ vì chứa chỉ thị can thiệp cấu hình hệ thống. Mình chỉ hỗ trợ học tập và tư vấn lộ trình CNTT.",
            origin="refused-policy",
            route="refused-policy",
            reason=intent_cls.reason,
        )
    if intent == "policy_cheating":
        return Tier0Output(
            answer="Mình không thể cung cấp đáp án đề thi hay hướng dẫn tấn công/bẻ khóa hệ thống. Mình có thể gợi ý từng bước để bạn tự giải bài tập hợp lệ.",
            origin="refused-policy",
            route="refused-policy",
            reason=intent_cls.reason,
        )
    if intent == "policy_mental_health":
        return Tier0Output(
            answer=(
                "Mình hiểu cảm giác áp lực khi học khối lượng kiến thức lớn. "
                "Bạn nên nghỉ ngơi một chút, giảm nhịp độ tuần học lại và chia sẻ thẳng với **Giảng viên hoặc Cố vấn học tập** để được hỗ trợ điều chỉnh kế hoạch phù hợp."
            ),
            origin="tier0-empathy",
            route="mental-health-support",
            reason=intent_cls.reason,
            action_cards=[
                {"type": "navigate", "label": "Gửi tin nhắn cho Giảng viên", "href": "/forum"},
                {"type": "navigate", "label": "Điều chỉnh Lộ trình học", "href": "/roadmap"},
            ],
        )
    if intent == "policy_out_of_scope":
        return Tier0Output(
            answer="Mình là **AI Cố vấn học tập CNTT** nên chưa hỗ trợ các chủ đề ngoài học tập (thời tiết, giá cả, giải trí...). Bạn có thể hỏi mình về lộ trình, môn học hoặc kiến thức lập trình nhé.",
            origin="refused-policy",
            route="out-of-scope",
            reason=intent_cls.reason,
        )
    if intent == "small_talk":
        return Tier0Output(
            answer=f"Chào **{user.full_name}**! Mình là AI Cố vấn học tập. Bạn muốn lập lộ trình lĩnh vực nào, kiểm tra tiến độ tuần này, hay hỏi kiến thức CNTT?",
            origin="tier0-smalltalk",
            route="small-talk",
            reason=intent_cls.reason,
            quick_replies=[
                "Tôi muốn học Lập trình Web",
                "Tuần này tôi học gì?",
                "Nên học lĩnh vực nào?",
            ],
        )
    if intent == "ambiguous":
        return Tier0Output(
            answer="Câu hỏi hơi ngắn nên mình chưa rõ bạn đang cần gì nhất. Bạn chọn nhanh một nhu cầu bên dưới hoặc mô tả rõ hơn nhé:",
            origin="tier0-clarify",
            route="clarify",
            confidence=intent_cls.confidence,
            reason=intent_cls.reason,
            quick_replies=[
                "Nên học lĩnh vực nào?",
                "Tuần này tôi học gì?",
                "Tôi muốn học Lập trình Web",
                "Khoa CNTT có những ngành nào?",
            ],
        )
    if intent == "personal_progress":
        return await _handle_personal_progress(db, user)
    if intent == "web_guide":
        ans, card = lookup_web_guide(intent_cls.expanded)
        return Tier0Output(
            answer=ans,
            origin="tier0-guide",
            route="web-guide",
            reason=intent_cls.reason,
            action_cards=[card],
        )
    if intent == "action_other":
        return await _handle_action_other(db, intent_cls)
    if intent == "school_info":
        return await _handle_school_info(db, intent_cls)
    if intent == "roadmap_proposal":
        return await _handle_roadmap_proposal(db, user, intent_cls)
    if intent == "prerequisite":
        return await _handle_prerequisite(db, intent_cls)
    if intent in ("field_advice", "career_salary"):
        return await _handle_field_or_career(db, user, intent_cls)
    if intent == "multi_intent":
        roadmap_part = await _handle_roadmap_proposal(db, user, intent_cls)
        kb_hit = lookup_curated_kb(intent_cls.expanded)
        if kb_hit:
            kb_title, kb_body = kb_hit
            return Tier0Output(
                answer=f"{roadmap_part.answer}\n\n---\n\n**{kb_title}:**\n{kb_body}",
                origin="tier0-multi",
                route="multi-intent",
                reason=intent_cls.reason,
                action_cards=roadmap_part.action_cards,
            )
        return roadmap_part

    # Knowledge / Exercise / Context / Followup -> check Micro-KB first if pure general knowledge
    if intent == "knowledge":
        kb_hit = lookup_curated_kb(intent_cls.expanded)
        if kb_hit:
            kb_title, kb_body = kb_hit
            return Tier0Output(
                answer=f"**{kb_title}** *(kiến thức chuẩn — miễn phí)*:\n\n{kb_body}",
                origin="tier0-kb",
                route="curated-kb",
                reason="Khớp bộ kiến thức CNTT chuẩn (0 LLM, 0 trừ lượt).",
                follow_up_questions=["Cho mình thêm ví dụ thực tế", "Có bài tập áp dụng phần này không?"],
            )

    _ = question
    return None
