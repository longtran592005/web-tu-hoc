"""AI Router Service: Multi-stage cost-saving routing pipeline.

Pipeline stages (in priority order):
  1. FAQ (teacher-verified answers)        -> Free (billed=False)
  2. Semantic Cache (shared across users)   -> Free (billed=False)
  3. Forum Threads (accepted/verified QA)   -> Free (billed=False)
  4. Document Retrieval (TextChunks)        -> Free if below threshold (billed=False)
  5. Model (Small vs Strong)                -> Billed 1 quota unit

Mathematical & String functions conform strictly to frontend golden tests:
  - strip_diacritics, normalize_question, tokenize, trigrams, jaccard, similarity
  - classify_question ('lookup' vs 'reasoning')
  - guard_code_explanation
"""

from __future__ import annotations

import hashlib
import logging
import re
import time
import unicodedata
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import APIError
from app.models.models import (
    AiCache,
    AiMessage,
    AiQuotaUsage,
    AiUsageLog,
    Document,
    FlashcardReview,
    ForumAnswer,
    ForumQuestion,
    QuizAttempt,
    StudySession,
    TextChunk,
    User,
)
from app.services.advisor_handlers import handle_tier0_intent
from app.services.advisor_intent import classify_advisor_intent
from app.services.ai_analytics import PRICE_SMALL_PER_1K, PRICE_STRONG_PER_1K
from app.services.llm_provider import answer_question, generate_gemini_answer
from app.services.sm2 import vn_date_key

logger = logging.getLogger("alh.ai_router")

# ------------------------------------------------------------------------------
# Golden Question Normalization & Similarity
# ------------------------------------------------------------------------------

RAW_STOP_WORDS = [
    "và",
    "của",
    "là",
    "cho",
    "có",
    "thì",
    "một",
    "những",
    "các",
    "khi",
    "nào",
    "sao",
    "vì",
    "hay",
    "thế",
    "em",
    "ạ",
    "được",
    "trong",
    "để",
    "không",
    "với",
    "thì",
    "mà",
    "nếu",
    "như",
    "ra",
    "vào",
    "trên",
    "dưới",
    "giữa",
    "the",
    "a",
    "an",
    "of",
    "to",
    "is",
    "why",
    "how",
    "what",
    "when",
    "which",
    "does",
    "do",
    "can",
    "i",
    "you",
]


def strip_diacritics(value: str) -> str:
    """Bỏ dấu tiếng Việt và đổi đ/Đ -> d."""
    normalized = unicodedata.normalize("NFD", value)
    no_mark = "".join(c for c in normalized if unicodedata.category(c) != "Mn")
    return no_mark.replace("đ", "d").replace("Đ", "d").lower()


QUESTION_STOP_WORDS = {strip_diacritics(w) for w in RAW_STOP_WORDS}


def normalize_question(raw: str) -> str:
    """Bỏ dấu tiếng Việt, viết thường, gọn khoảng trắng và bỏ dấu hỏi cuối câu."""
    cleaned = strip_diacritics(raw)
    cleaned = re.sub(r"[^a-z0-9\s?]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned)
    cleaned = re.sub(r"\s*\?\s*$", "", cleaned)
    return cleaned.strip()


def tokenize(raw: str) -> set[str]:
    """Tách câu thành tập token có nghĩa (đã loại từ dừng tiếng Việt/Anh)."""
    normalized = normalize_question(raw).replace("?", " ")
    words = [w.strip() for w in normalized.split(" ") if w.strip()]
    return {w for w in words if len(w) > 1 and w not in QUESTION_STOP_WORDS}


def trigrams(raw: str, size: int = 3) -> set[str]:
    """Tập n-gram ký tự (mặc định 3) để so khớp khi câu có ít token."""
    compact = re.sub(r"\s+", "", normalize_question(raw))
    if len(compact) < size:
        return {compact} if compact else set()
    return {compact[i : i + size] for i in range(len(compact) - size + 1)}


def jaccard(left: set[str], right: set[str]) -> float:
    """Hệ số tương đồng Jaccard giữa hai tập hợp."""
    if not left or not right:
        return 0.0
    shared = len(left.intersection(right))
    union = len(left.union(right))
    return shared / union if union > 0 else 0.0


def token_similarity(left: str, right: str) -> float:
    return jaccard(tokenize(left), tokenize(right))


def trigram_similarity(left: str, right: str) -> float:
    return jaccard(trigrams(left), trigrams(right))


def similarity(left: str, right: str) -> float:
    """Điểm tương đồng tổng hợp: 0.65 token + 0.35 tri-gram."""
    t_score = token_similarity(left, right)
    tri_score = trigram_similarity(left, right)
    return round(t_score * 0.65 + tri_score * 0.35, 4)


def best_similarity(question: str, candidates: list[str]) -> float:
    best = 0.0
    for cand in candidates:
        score = similarity(question, cand)
        best = max(best, score)
    return best


def compute_cache_key(
    question: str,
    mode: str = "rag",
    scope: str = "all",
    course_id: str | None = None,
    doc_id: str | None = None,
) -> str:
    norm = normalize_question(question)
    raw = f"{norm}:{mode}:{scope}:{course_id or ''}:{doc_id or ''}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


# ------------------------------------------------------------------------------
# Question Classification & Guards
# ------------------------------------------------------------------------------

LOOKUP_MARKERS = [
    "la gi",
    "dinh nghia",
    "khai niem",
    "cong thuc",
    "what is",
    "definition",
    "liet ke",
]
REASONING_MARKERS = [
    "tai sao",
    "vi sao",
    "giai thich",
    "so sanh",
    "khac nhau",
    "phan biet",
    "loi",
    "bug",
    "debug",
    "toi uu",
    "chung minh",
    "suy luan",
    "nen dung",
    "khi nao",
    "why",
    "explain",
    "compare",
    "difference",
    "debug",
    "optimize",
]


def classify_question(raw: str) -> str:
    """Phân loại câu hỏi: 'lookup' -> small model, 'reasoning' -> strong model."""
    norm = normalize_question(raw)
    if any(m in norm for m in LOOKUP_MARKERS):
        return "lookup"
    if any(m in norm for m in REASONING_MARKERS):
        return "reasoning"
    words = [w for w in norm.split(" ") if w]
    if len(words) >= 22:
        return "reasoning"
    return "lookup"


EXPLAIN_REFUSAL_NOTE = (
    "⚠️ **Lưu ý:** Để đảm bảo tính tự học và liêm chính học thuật, "
    "hệ thống chỉ gợi ý nguyên nhân lỗi và hướng khắc phục, "
    "không cung cấp toàn bộ mã nguồn bài giải hoàn chỉnh."
)


def guard_code_explanation(text: str, max_code_lines: int = 15) -> tuple[str, bool]:
    """Chặn AI đưa nguyên bài giải: nếu đoạn code trong markdown quá số dòng, thay bằng cảnh báo."""
    code_blocks = re.findall(r"```(?:[a-zA-Z0-9_\-]+)?\n(.*?)```", text, flags=re.DOTALL)
    refused = False
    new_text = text
    for block in code_blocks:
        lines = [line for line in block.strip().split("\n") if line.strip()]
        if len(lines) > max_code_lines:
            refused = True
            pattern = re.compile(
                r"```(?:[a-zA-Z0-9_\-]+)?\n" + re.escape(block) + r"```", flags=re.DOTALL
            )
            new_text = pattern.sub(f"> {EXPLAIN_REFUSAL_NOTE}", new_text)
    return new_text, refused


def extract_concept(question: str) -> str:
    clean = re.sub(r"\?", "", question).strip()
    words = clean.split()[:6]
    concept = " ".join(words)
    return re.sub(r"^(vì sao|tại sao|why)\s+", "", concept, flags=re.IGNORECASE) or "khái niệm này"


# ------------------------------------------------------------------------------
# Routing Pipeline Output Data Model
# ------------------------------------------------------------------------------


@dataclass
class RouteDecision:
    step: str  # "tier0" | "faq" | "cache" | "forum" | "retrieval" | "no-context" | "model"
    origin: str
    route: str
    billed: bool
    model: str
    confidence: float
    answer: str
    citations: list[dict[str, Any]] = field(default_factory=list)
    socratic_hints: list[str] = field(default_factory=list)
    follow_up_questions: list[str] = field(default_factory=list)
    action_cards: list[dict[str, Any]] = field(default_factory=list)
    quick_replies: list[str] = field(default_factory=list)
    cost_badge: dict[str, Any] = field(default_factory=dict)
    tokens_in: int = 0
    tokens_out: int = 0
    latency_ms: int = 0
    cache_hit: bool = False
    source_id: str | None = None
    reason: str = ""


def _build_cost_badge(decision: RouteDecision) -> dict[str, Any]:
    if decision.billed:
        label = f"AI {decision.model or 'Gemini 2.5 Flash'} (-1 lượt)"
        tier = "llm"
    elif decision.origin == "cache":
        label = "Miễn phí · Cache"
        tier = "cache"
    elif decision.origin == "faq":
        label = "Miễn phí · FAQ"
        tier = "faq"
    elif decision.origin == "forum":
        label = "Miễn phí · Diễn đàn"
        tier = "forum"
    elif decision.origin == "document-retrieval":
        label = "Miễn phí · Học liệu"
        tier = "retrieval"
    elif decision.origin == "no-context":
        label = "Miễn phí · Chưa đủ ngữ cảnh"
        tier = "no-context"
    else:
        label = "Miễn phí · Dữ liệu hệ thống"
        tier = "tier0"
    return {"label": label, "billed": decision.billed, "tier": tier}


# ------------------------------------------------------------------------------
# Pipeline Implementation
# ------------------------------------------------------------------------------


async def route_ai_pipeline(  # noqa: PLR0911
    db: AsyncSession,
    user: User,
    question: str,
    course_id: str | None = None,
    document_id: str | None = None,
    mode: str = "rag",  # "rag" | "socratic" | "code-explain" | "career-advice"
    scope: str = "all",  # "all" | "official" | "mine" | "course" | "document"
    conversation_id: str | None = None,
    allow_general_knowledge: bool = False,
    reveal_answer: bool = False,
    socratic_turns: int = 0,
    config: dict[str, Any] | None = None,
    skip_cache_write: bool = False,
) -> RouteDecision:
    """Chạy trọn vẹn 5 bước phân luồng:

    1. FAQ -> 2. Cache -> 3. Forum -> 4. Retrieval -> 5. Model
    Ghi nhật ký AiUsageLog và ghi cache ngữ nghĩa khi phù hợp.
    """
    t_start = time.perf_counter()
    cfg = config or {}
    faq_thresh = float(cfg.get("faqSimilarityThreshold", 0.82))
    cache_thresh = float(cfg.get("cacheSimilarityThreshold", 0.85))
    forum_thresh = float(cfg.get("forumSimilarityThreshold", 0.72))
    doc_thresh = float(cfg.get("documentRetrievalThreshold", 0.65))

    small_model_name = cfg.get("models", {}).get("small", settings.gemini_model or "gemini-2.5-flash")
    strong_model_name = cfg.get("models", {}).get("strong", settings.gemini_model or "gemini-2.5-flash")

    history_turns = 0
    if conversation_id:
        history_turns = int(
            await db.scalar(
                select(func.count(AiMessage.id)).where(AiMessage.conversation_id == conversation_id)
            )
            or 0
        )

    intent_cls = classify_advisor_intent(
        question,
        has_document_context=bool(document_id),
        history_turns=history_turns,
    )

    # Chính sách an toàn & prompt injection luôn chặn trước ở mọi mode
    if intent_cls.intent in ("policy_injection", "policy_cheating", "policy_mental_health", "policy_out_of_scope"):
        t0 = await handle_tier0_intent(db, user, question, intent_cls)
        if t0 is not None:
            decision = RouteDecision(
                step="tier0",
                origin=t0.origin,
                route=t0.route,
                billed=False,
                model="",
                confidence=t0.confidence,
                answer=t0.answer,
                action_cards=t0.action_cards,
                quick_replies=t0.quick_replies,
                follow_up_questions=t0.follow_up_questions,
                reason=t0.reason,
            )
            decision.cost_badge = _build_cost_badge(decision)
            decision.latency_ms = max(int((time.perf_counter() - t_start) * 1000), 10)
            await _record_usage_log(db, user.id, course_id, decision, conversation_id)
            return decision

    # Đặc biệt: Career-advice mode xử lý riêng từ hồ sơ sinh viên
    if mode == "career-advice":
        decision = await _handle_career_advice(db, user, question, course_id)
        decision.cost_badge = _build_cost_badge(decision)
        latency = int((time.perf_counter() - t_start) * 1000)
        decision.latency_ms = max(latency, 25)
        await _record_usage_log(db, user.id, course_id, decision, conversation_id)
        return decision

    # ---------------- BƯỚC 0: TIER 0 DETERMINISTIC ROUTER (0 LLM) ----------------
    if mode == "rag":
        t0 = await handle_tier0_intent(db, user, question, intent_cls)
        if t0 is not None:
            decision = RouteDecision(
                step="tier0",
                origin=t0.origin,
                route=t0.route,
                billed=False,
                model="",
                confidence=t0.confidence,
                answer=t0.answer,
                action_cards=t0.action_cards,
                quick_replies=t0.quick_replies,
                follow_up_questions=t0.follow_up_questions,
                tokens_in=len(tokenize(question)) * 2,
                tokens_out=len(tokenize(t0.answer)) * 2,
                reason=t0.reason,
            )
            decision.cost_badge = _build_cost_badge(decision)
            decision.latency_ms = max(int((time.perf_counter() - t_start) * 1000), 12)
            await _record_usage_log(db, user.id, course_id, decision, conversation_id)
            return decision

    routing_cfg = cfg.get("routing") or {}
    faq_first = bool(routing_cfg.get("faqFirst", True))
    cache_first = bool(routing_cfg.get("cacheFirst", True))
    forum_fallback = bool(routing_cfg.get("forumFallback", True))

    # ---------------- BƯỚC 1: FAQ DO GIẢNG VIÊN XÁC NHẬN ----------------
    faq_match = await _check_faq(db, question, course_id, faq_thresh) if faq_first else None
    if faq_match:
        ans_msg, faq_score = faq_match
        citations = ans_msg.citations or []
        decision = RouteDecision(
            step="faq",
            origin="faq",
            route="faq",
            billed=False,
            model="",
            confidence=faq_score,
            answer=f"**Hỏi-đáp thường gặp (FAQ):**\n\n{ans_msg.content}",
            citations=citations,
            tokens_in=len(tokenize(question)) * 2,
            tokens_out=len(tokenize(ans_msg.content)) * 2,
            cache_hit=False,
            source_id=ans_msg.id,
            reason="Khớp câu hỏi đã được giảng viên xác nhận trong kho FAQ (miễn phí).",
            follow_up_questions=[
                "Bạn có cần giải thích thêm ý nào trong câu trả lời trên không?",
                "Bạn muốn xem bài tập áp dụng phần này không?",
            ],
        )
        latency = int((time.perf_counter() - t_start) * 1000)
        decision.latency_ms = max(latency, 15)
        await _record_usage_log(db, user.id, course_id, decision, conversation_id)
        return decision

    # ---------------- BƯỚC 2: CACHE NGỮ NGHĨA DÙNG CHUNG (CHỈ KIẾN THỨC CHUNG) ----------------
    cache_match = (
        await _check_cache(db, question, course_id, cache_thresh)
        if (cache_first and intent_cls.allow_shared_cache)
        else None
    )
    if cache_match:
        cache_entry, c_score = cache_match
        cache_entry.hit_count += 1
        citations = cache_entry.citations or []
        decision = RouteDecision(
            step="cache",
            origin="cache",
            route="cache",
            billed=False,
            model="",
            confidence=c_score,
            answer=(
                "Câu hỏi này đã có trong **kho câu trả lời dùng chung**, bạn không bị trừ lượt AI nhé.\n\n"
                f"{cache_entry.answer}"
            ),
            citations=citations,
            tokens_in=len(tokenize(question)) * 2,
            tokens_out=len(tokenize(cache_entry.answer)) * 2,
            cache_hit=True,
            source_id=str(cache_entry.id),
            reason="Khớp câu trả lời đã lưu trong cache dùng chung (miễn phí).",
            follow_up_questions=["Cho ví dụ minh họa cụ thể", "Khác gì so với phần liền trước?"],
        )
        latency = int((time.perf_counter() - t_start) * 1000)
        decision.latency_ms = max(latency, 10)
        await _record_usage_log(db, user.id, course_id, decision, conversation_id)
        return decision

    # ---------------- BƯỚC 3: DIỄN ĐÀN THẢO LUẬN ----------------
    forum_match = await _check_forum(db, question, course_id, forum_thresh) if forum_fallback else None
    if forum_match:
        f_q, f_ans, f_score = forum_match
        ans_preview = (
            f_ans.content_markdown
            if f_ans
            else "Xem lời giải đã được cộng đồng bình chọn trên diễn đàn."
        )
        f_cit = {
            "id": f"cit_forum_{f_q.id}",
            "kind": "forum",
            "threadId": f_q.id,
            "title": f"Diễn đàn: {f_q.title}",
            "subtitle": "Có đáp án được chọn/xác nhận",
            "snippet": ans_preview[:180],
            "relevance": f_score,
            "fromSharedCache": True,
        }
        decision = RouteDecision(
            step="forum",
            origin="forum",
            route="forum",
            billed=False,
            model="",
            confidence=f_score,
            answer=(
                f"Câu hỏi này đã có trên **diễn đàn môn học**:\n\n"
                f"> **Chủ đề:** {f_q.title}\n\n{ans_preview}"
            ),
            citations=[f_cit],
            tokens_in=len(tokenize(question)) * 2,
            tokens_out=len(tokenize(ans_preview)) * 2,
            cache_hit=False,
            source_id=str(f_q.id),
            reason="Khớp chủ đề diễn đàn đã có đáp án được chọn/xác nhận (miễn phí).",
        )
        latency = int((time.perf_counter() - t_start) * 1000)
        decision.latency_ms = max(latency, 20)
        await _record_usage_log(db, user.id, course_id, decision, conversation_id)
        return decision

    # ---------------- BƯỚC 4: TRUY XUẤT TÀI LIỆU ----------------
    retrieval_res = await _retrieve_documents(db, question, course_id, document_id, scope)
    _best_chunk, _doc_title, r_score, all_chunks = retrieval_res

    # Nếu không tìm thấy ngữ cảnh phù hợp (< doc_thresh)
    if r_score < doc_thresh:
        if mode in ("socratic", "code-explain", "career-advice"):
            pass
        elif allow_general_knowledge:
            # Gọi Gemini 2.5 Flash với kiến thức CNTT tổng quát nếu đã có GEMINI_API_KEY
            await _check_student_quota_before_llm(db, user)
            sys_prompt = (
                "Bạn là AI Cố vấn học tập CNTT. Trả lời ngắn gọn, chính xác bằng tiếng Việt, "
                "kèm ví dụ rõ ràng. Không bịa đặt số liệu lương hoặc thông tin nội bộ trường."
            )
            llm_ans = await generate_gemini_answer(question, system_instruction=sys_prompt)
            if llm_ans:
                await _enforce_quota(db, user)
                if not skip_cache_write and intent_cls.allow_shared_cache and len(llm_ans) > 30:
                    try:
                        db.add(
                            AiCache(
                                course_id=course_id,
                                document_id=document_id,
                                question_normalized=normalize_question(question),
                                question_raw=question,
                                answer=llm_ans,
                                citations=[],
                                tokens_saved=800,
                                hit_count=1,
                                is_sample=False,
                            )
                        )
                    except Exception:
                        logger.debug("Failed to store general-knowledge cache entry", exc_info=True)
                decision = RouteDecision(
                    step="model",
                    origin="general-knowledge",
                    route="small",
                    billed=True,
                    model=small_model_name,
                    confidence=0.80,
                    answer=llm_ans,
                    citations=[],
                    tokens_in=max(20, len(tokenize(question)) * 4),
                    tokens_out=max(40, len(tokenize(llm_ans)) * 4),
                    cache_hit=False,
                    reason=f"Dùng {small_model_name} cho kiến thức CNTT tổng quát (đã lưu cache dùng chung).",
                    follow_up_questions=["Cho ví dụ minh họa thêm", "Gửi câu hỏi cho giảng viên"],
                )
                decision.cost_badge = _build_cost_badge(decision)
                decision.latency_ms = max(int((time.perf_counter() - t_start) * 1000), 120)
                await _record_usage_log(db, user.id, course_id, decision, conversation_id)
                return decision

            decision = RouteDecision(
                step="no-context",
                origin="no-context",
                route="no-context",
                billed=False,
                model="",
                confidence=r_score,
                answer=(
                    "Nội dung này chưa có trong kho học liệu và hiện máy chủ chưa cấu hình khóa Gemini API để tổng hợp thêm. "
                    "Bạn có thể gửi câu hỏi cho giảng viên hoặc đăng lên diễn đàn (miễn phí)."
                ),
                citations=[],
                tokens_in=len(tokenize(question)) * 2,
                tokens_out=30,
                cache_hit=False,
                reason="Chưa có GEMINI_API_KEY nên KHÔNG trừ lượt.",
                follow_up_questions=["Gửi câu hỏi cho giảng viên", "Đăng lên diễn đàn môn học"],
            )
            decision.cost_badge = _build_cost_badge(decision)
            decision.latency_ms = max(int((time.perf_counter() - t_start) * 1000), 20)
            await _record_usage_log(db, user.id, course_id, decision, conversation_id)
            return decision
        else:
            await _check_student_quota_before_llm(db, user)
            decision = RouteDecision(
                step="no-context",
                origin="no-context",
                route="no-context",
                billed=False,
                model="",
                confidence=r_score,
                answer=(
                    "Không tìm thấy nội dung này trong tài liệu của môn học. "
                    "Bạn có thể gửi câu hỏi cho giảng viên, đăng lên diễn đàn, "
                    "hoặc cho phép mình trả lời bằng kiến thức chung (tốn 1 lượt AI)."
                ),
                citations=[],
                tokens_in=len(tokenize(question)) * 2,
                tokens_out=30,
                cache_hit=False,
                reason="Điểm truy xuất thấp hơn ngưỡng nên KHÔNG gọi model và KHÔNG trừ lượt.",
                follow_up_questions=["Gửi câu hỏi cho giảng viên", "Đăng lên diễn đàn môn học"],
            )
            decision.cost_badge = _build_cost_badge(decision)
            latency = int((time.perf_counter() - t_start) * 1000)
            decision.latency_ms = max(latency, 25)
            await _record_usage_log(db, user.id, course_id, decision, conversation_id)
            return decision

    # ---------------- BƯỚC 5: GỌI MÔ HÌNH (HOẶC RETRIEVAL-ONLY NẾU KHÔNG CÓ KHÓA) ----------------
    await _check_student_quota_before_llm(db, user)
    q_kind = classify_question(question)
    use_strong = (
        (q_kind == "reasoning")
        or (mode in ("code-explain", "career-advice"))
        or allow_general_knowledge
    )
    selected_model = strong_model_name if use_strong else small_model_name
    route_name = "strong" if use_strong else "small"
    if mode in ("code-explain", "socratic"):
        route_name = mode

    # Socratic mode check: gợi ý trước 2 lượt, không lộ đáp án
    if mode == "socratic" and not reveal_answer and socratic_turns < 2:
        concept = extract_concept(question)
        hints = [
            f"Theo bạn, {concept} giải quyết vấn đề gì và được ứng dụng trong tình huống nào?",
            "Bạn thử nêu một ví dụ nhỏ (2-3 bước) rồi so sánh với định nghĩa trong tài liệu xem sao?",
        ]
        if all_chunks:
            snippet = " ".join(all_chunks[0][0].content.split())[:90]
            hints.append(
                f'Tài liệu ở mục [1] nhắc tới: "{snippet}" — bạn thấy điểm mấu chốt là gì?'
            )

        answer_text = (
            "Mình sẽ **không đưa đáp án ngay** để bạn tự suy luận trước nhé (chế độ gia sư gợi mở):\n\n"
            + "\n".join(f"- {h}" for h in hints)
        )
        citations = _build_citations(all_chunks)
        decision = RouteDecision(
            step="model",
            origin="strong-model" if use_strong else "document-small-model",
            route="socratic",
            billed=True,
            model="socratic-template",
            confidence=r_score,
            answer=answer_text,
            citations=citations,
            socratic_hints=hints,
            tokens_in=len(tokenize(question)) * 3,
            tokens_out=120,
            cache_hit=False,
            reason="Chế độ gia sư Socratic: đưa gợi ý suy luận, chưa tiết lộ đáp án trực tiếp.",
            follow_up_questions=["Cho mình xem đáp án", "Gợi ý thêm một chút nữa"],
        )
        # Deduct quota if student
        await _enforce_quota(db, user)
        latency = int((time.perf_counter() - t_start) * 1000)
        decision.latency_ms = max(latency, 80)
        await _record_usage_log(db, user.id, course_id, decision, conversation_id)
        return decision

    # Gọi LLM Provider (tự động fallback sang retrieval-only nếu không cấu hình key)
    ans_res = await answer_question(
        db=db,
        question=question,
        course_id=course_id,
        document_id=document_id,
    )

    final_content = ans_res.content
    final_billed = bool(ans_res.billed) and route_name != "refused-policy"
    final_origin = ans_res.origin

    # Nếu mode là code-explain: áp dụng explain guard
    if mode == "code-explain":
        guarded_content, refused = guard_code_explanation(final_content, max_code_lines=15)
        final_content = guarded_content
        if refused:
            route_name = "refused-policy"

    # Nếu billed: trừ quota sinh viên
    if final_billed:
        await _enforce_quota(db, user)

    # Lưu vào ai_cache CHỈ khi là kiến thức chung hợp lệ và không phải câu riêng tư/tiếp nối
    if (
        not skip_cache_write
        and intent_cls.allow_shared_cache
        and ans_res.citations
        and len(final_content) > 30
        and route_name != "refused-policy"
    ):
        try:
            new_cache = AiCache(
                course_id=course_id,
                document_id=document_id,
                question_normalized=normalize_question(question),
                question_raw=question,
                answer=final_content,
                citations=ans_res.citations,
                tokens_saved=1000,
                hit_count=1,
                is_sample=False,
            )
            db.add(new_cache)
        except Exception:
            logger.debug("Failed to store cache entry", exc_info=True)

    tokens_in = max(20, len(tokenize(question)) * 4)
    tokens_out = max(40, len(tokenize(final_content)) * 4)

    decision = RouteDecision(
        step="model" if final_billed else "retrieval",
        origin=final_origin,
        route=route_name if final_billed else "retrieval",
        billed=final_billed,
        model=selected_model if final_billed else "retrieval",
        confidence=r_score,
        answer=final_content,
        citations=ans_res.citations,
        tokens_in=tokens_in,
        tokens_out=tokens_out,
        cache_hit=False,
        reason=(
            f"Câu hỏi cần {q_kind} nên dùng {selected_model} (tốn 1 lượt)"
            if final_billed
            else "Tra cứu trực tiếp đoạn tài liệu liên quan kèm nguồn trích dẫn (miễn phí)."
        ),
        follow_up_questions=["Cho ví dụ minh hoạ cụ thể", "Khác gì so với phần liền trước?"],
    )
    decision.cost_badge = _build_cost_badge(decision)
    latency = int((time.perf_counter() - t_start) * 1000)
    decision.latency_ms = max(latency, 120 if final_billed else 35)
    await _record_usage_log(db, user.id, course_id, decision, conversation_id)
    return decision


# ------------------------------------------------------------------------------
# Helpers: Quota, FAQ, Cache, Forum, Retrieval, Usage Logs
# ------------------------------------------------------------------------------


async def _check_student_quota_before_llm(db: AsyncSession, user: User) -> None:
    """Chỉ chặn quota khi chuẩn bị gọi LLM trả phí (Tầng 0-4 vẫn dùng miễn phí)."""
    if user.role != "student":
        return
    today_key = vn_date_key(datetime.now(UTC))
    q_row = await db.scalar(
        select(AiQuotaUsage).where(
            AiQuotaUsage.user_id == user.id, AiQuotaUsage.date == today_key
        )
    )
    if q_row and int(q_row.used) >= 20:
        raise APIError(
            429,
            "QUOTA_EXCEEDED",
            "Bạn đã dùng hết hạn mức gọi mô hình AI trong ngày (20 lượt/ngày). Bạn vẫn có thể hỏi lộ trình, tiến độ, FAQ hoặc gửi câu hỏi cho giảng viên.",
        )


async def _enforce_quota(db: AsyncSession, user: User) -> None:
    """Kiểm tra và trừ quota trong ngày cho sinh viên."""
    if user.role != "student":
        return
    today_key = vn_date_key(datetime.now(UTC))
    row = await db.scalar(
        select(AiQuotaUsage).where(AiQuotaUsage.user_id == user.id, AiQuotaUsage.date == today_key)
    )
    used = row.used if row else 0
    daily_limit = 20  # Student daily limit
    if used >= daily_limit:
        raise HTTPException(
            status_code=429,
            detail=(
                f"Bạn đã dùng hết hạn mức hỏi AI trong ngày ({daily_limit} "
                "câu/ngày theo giờ Việt Nam UTC+7). Vui lòng thử lại vào ngày mai "
                "hoặc tra cứu trong kho câu hỏi thường gặp (FAQ)."
            ),
        )
    if row is None:
        db.add(AiQuotaUsage(user_id=user.id, date=today_key, used=1))
    else:
        row.used = int(row.used) + 1


async def _check_faq(
    db: AsyncSession, question: str, _course_id: str | None, threshold: float
) -> tuple[AiMessage, float] | None:
    """Tìm câu hỏi FAQ phù hợp nhất từ các tin nhắn is_faq=True."""
    faq_msgs = (
        await db.scalars(select(AiMessage).where(AiMessage.is_faq.is_(True)).limit(50))
    ).all()
    best_msg: AiMessage | None = None
    best_score = 0.0

    for msg in faq_msgs:
        # Lấy câu hỏi ngay trước câu trả lời này
        user_prompt = await db.scalar(
            select(AiMessage)
            .where(
                AiMessage.conversation_id == msg.conversation_id,
                AiMessage.role == "user",
                AiMessage.created_at <= msg.created_at,
            )
            .order_by(AiMessage.created_at.desc())
            .limit(1)
        )
        q_text = user_prompt.content if user_prompt else msg.content
        score = similarity(question, q_text)
        if score > best_score:
            best_score = score
            best_msg = msg

    if best_msg and best_score >= threshold:
        return best_msg, best_score
    return None


async def _check_cache(
    db: AsyncSession, question: str, course_id: str | None, threshold: float
) -> tuple[AiCache, float] | None:
    """Tìm trong bảng ai_cache theo độ tương đồng ngữ nghĩa."""
    stmt = select(AiCache)
    if course_id:
        stmt = stmt.where(or_(AiCache.course_id == course_id, AiCache.course_id.is_(None)))
    entries = (await db.scalars(stmt.order_by(AiCache.hit_count.desc()).limit(100))).all()

    best_entry: AiCache | None = None
    best_score = 0.0
    for e in entries:
        score = similarity(question, e.question_raw)
        if score > best_score:
            best_score = score
            best_entry = e

    if best_entry and best_score >= threshold:
        return best_entry, best_score
    return None


async def _check_forum(
    db: AsyncSession, question: str, course_id: str | None, threshold: float
) -> tuple[ForumQuestion, ForumAnswer | None, float] | None:
    """Tìm câu hỏi diễn đàn đã có đáp án được chọn (accepted_answer_id)."""
    stmt = select(ForumQuestion).where(ForumQuestion.accepted_answer_id.is_not(None))
    if course_id:
        stmt = stmt.where(ForumQuestion.course_id == course_id)
    threads = (await db.scalars(stmt.limit(50))).all()

    best_q: ForumQuestion | None = None
    best_score = 0.0
    for t in threads:
        score = max(similarity(question, t.title), similarity(question, t.content_markdown))
        if score > best_score:
            best_score = score
            best_q = t

    if best_q and best_score >= threshold:
        ans = await db.scalar(
            select(ForumAnswer).where(ForumAnswer.id == best_q.accepted_answer_id)
        )
        return best_q, ans, best_score
    return None


async def _retrieve_documents(
    db: AsyncSession,
    question: str,
    course_id: str | None,
    document_id: str | None,
    scope: str,
) -> tuple[TextChunk | None, str, float, list[tuple[TextChunk, str]]]:
    """Truy xuất tài liệu từ TextChunk với scope filtering và chấm điểm."""
    _ = scope
    tokens = tokenize(question)
    if not tokens:
        return None, "", 0.0, []

    stmt = select(TextChunk, Document.title).join(Document, TextChunk.document_id == Document.id)
    if document_id:
        stmt = stmt.where(TextChunk.document_id == document_id)
    elif course_id:
        stmt = stmt.where(Document.course_id == course_id)

    # Lấy ứng viên
    kw_conditions = [TextChunk.content.ilike(f"%{kw}%") for kw in list(tokens)[:8]]
    stmt = stmt.where(or_(*kw_conditions)).limit(30)
    candidates = (await db.execute(stmt)).all()

    q_tokens = tokens
    q_trigrams = trigrams(question)
    scored: list[tuple[float, TextChunk, str]] = []
    for chunk, doc_title in candidates:
        c_tokens = tokenize(chunk.content)
        token_coverage = len(q_tokens.intersection(c_tokens)) / len(q_tokens) if q_tokens else 0.0
        c_trigrams = trigrams(chunk.content)
        tri_coverage = (
            len(q_trigrams.intersection(c_trigrams)) / len(q_trigrams) if q_trigrams else 0.0
        )
        sem_score = round(token_coverage * 0.70 + tri_coverage * 0.30, 4)
        scored.append((sem_score, chunk, doc_title))

    if not scored:
        return None, "", 0.0, []

    scored.sort(key=lambda item: item[0], reverse=True)
    best_score, best_chunk, best_title = scored[0]
    all_chunks = [(c, t) for _, c, t in scored[:3]]
    return best_chunk, best_title, best_score, all_chunks


def _build_citations(chunks_with_doc: list[tuple[TextChunk, str]]) -> list[dict[str, Any]]:
    citations = []
    for idx, (chunk, doc_title) in enumerate(chunks_with_doc, 1):
        clean_snippet = " ".join(chunk.content.split())[:180]
        citations.append(
            {
                "id": f"cit_{chunk.id}_{idx}",
                "kind": "video" if chunk.start_seconds is not None else "document",
                "documentId": chunk.document_id,
                "documentTitle": doc_title,
                "pageNumber": chunk.page_number,
                "timeSeconds": chunk.start_seconds,
                "snippet": clean_snippet,
            }
        )
    return citations


async def _handle_career_advice(
    db: AsyncSession, user: User, question: str, _course_id: str | None
) -> RouteDecision:
    """Chế độ tư vấn nghề nghiệp: tóm tắt từ dữ liệu học tập thực tế của chính sinh viên."""
    # 1. Giờ học thực tế
    total_sec = (
        await db.scalar(
            select(func.sum(StudySession.duration_seconds)).where(StudySession.user_id == user.id)
        )
        or 0
    )
    study_hours = round(float(total_sec) / 3600.0, 1)

    # 2. Quiz attempts & điểm TB
    quiz_rows = (
        await db.scalars(
            select(QuizAttempt.score).where(
                QuizAttempt.user_id == user.id, QuizAttempt.score.is_not(None)
            )
        )
    ).all()
    quiz_count = len(quiz_rows)
    avg_quiz = (
        round(sum(float(s) for s in quiz_rows) / max(1, quiz_count), 1) if quiz_count else 0.0
    )

    # 3. Flashcards reviewed
    card_count = (
        await db.scalar(
            select(func.count(FlashcardReview.id)).where(FlashcardReview.user_id == user.id)
        )
        or 0
    )

    advice_text = (
        f"Xin chào **{user.full_name}**! Dựa trên hồ sơ tự học thực tế của bạn trên hệ thống:\n\n"
        f"- **Tổng thời gian tự học tích lũy:** {study_hours} giờ\n"
        f"- **Bài tập trắc nghiệm đã làm:** {quiz_count} bài (điểm trung bình: {avg_quiz}/10)\n"
        f"- **Số lượt ôn tập thẻ nhớ:** {card_count} thẻ\n\n"
        "**💡 Đề xuất định hướng phát triển nghề nghiệp:**\n"
        "1. **Củng cố kiến thức nền tảng:** Tiếp tục duy trì luyện tập Cấu trúc dữ liệu & Giải thuật và Cơ sở dữ liệu.\n"
        "2. **Dự án thực tế:** Nên xây dựng 1-2 dự án Web Fullstack có tích hợp xác thực, cache Redis và kiến trúc phân lớp để bổ sung vào hồ sơ xin thực tập.\n"
        "3. **Liêm chính & phong cách code:** Tập trung cải thiện chất lượng mã nguồn qua bài tập tự động chấm.\n\n"
        "Bạn có muốn nhận gợi ý danh sách bài tập trọng tâm cho môn học hiện tại không?"
    )

    return RouteDecision(
        step="model",
        origin="career-advice",
        route="career-advice",
        billed=False,
        model="career-advisor",
        confidence=1.0,
        answer=advice_text,
        citations=[],
        tokens_in=len(tokenize(question)) * 3,
        tokens_out=220,
        cache_hit=False,
        reason="Tư vấn hướng nghiệp dựa trên số liệu học tập thực tế của chính sinh viên (bảo mật dữ liệu cá nhân).",
        follow_up_questions=[
            "Kỹ năng nào nên học trước?",
            "Cần dự án gì để chứng minh?",
            "Mất bao lâu để đạt mức thực tập?",
        ],
    )


async def _record_usage_log(
    db: AsyncSession,
    user_id: uuid.UUID,
    course_id: str | None,
    decision: RouteDecision,
    conversation_id: str | None,
) -> None:
    """Ghi bản ghi AiUsageLog vào DB. BẢO MẬT: Tuyệt đối không lưu nội dung câu hỏi/câu trả lời."""
    # Tính chi phí ước tính
    rate = PRICE_STRONG_PER_1K if decision.route == "strong" else PRICE_SMALL_PER_1K
    cost_usd = (
        round(((decision.tokens_in + decision.tokens_out) / 1000.0) * rate, 6)
        if decision.billed
        else 0.0
    )

    log = AiUsageLog(
        id=str(uuid.uuid4()),
        user_id=user_id,
        course_id=course_id,
        route=decision.route,
        origin=decision.origin,
        model=decision.model,
        tokens_in=decision.tokens_in,
        tokens_out=decision.tokens_out,
        latency_ms=decision.latency_ms,
        cache_hit=decision.cache_hit,
        billed=decision.billed,
        cost_usd=cost_usd,
        conversation_id=conversation_id[:36] if conversation_id else None,
        is_sample=False,
    )
    db.add(log)
    await db.commit()
