"""LLM Provider with Retrieval-Only Default & Optional LLM Adapter."""

import logging
import os
import re
from dataclasses import dataclass, field
from typing import Any

import httpx
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.models import Document, TextChunk

logger = logging.getLogger("alh.llm_provider")


async def generate_gemini_answer(
    prompt: str,
    *,
    system_instruction: str | None = None,
    model: str | None = None,
    timeout_seconds: float = 12.0,
) -> str | None:
    """Gọi Google Gemini API (mặc định gemini-2.5-flash); trả None nếu chưa có key hoặc lỗi."""
    api_key = (settings.gemini_api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        return None
    target_model = (model or settings.gemini_model or "gemini-2.5-flash").strip()
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{target_model}:generateContent?key={api_key}"
    )
    payload: dict[str, Any] = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 1024},
    }
    if system_instruction:
        payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}
    try:
        async with httpx.AsyncClient(timeout=timeout_seconds) as client:
            resp = await client.post(url, json=payload)
        if resp.status_code != 200:
            logger.warning("Gemini API returned HTTP %s for model %s", resp.status_code, target_model)
            return None
        data = resp.json()
        text = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text")
        )
        return str(text).strip() if text else None
    except Exception:
        logger.warning("Gemini adapter failed, fallback to deterministic/retrieval", exc_info=True)
        return None


@dataclass
class Citation:
    id: str
    document_id: str
    document_title: str
    page_number: int | None
    time_seconds: int | None
    snippet: str


@dataclass
class AnswerResult:
    content: str
    origin: str  # "retrieval-only" | "gemini" | "openai"
    billed: bool
    citations: list[dict[str, Any]] = field(default_factory=list)


async def search_chunks_in_db(
    db: AsyncSession,
    query_text: str,
    course_id: str | None = None,
    document_id: str | None = None,
    limit: int = 3,
) -> list[tuple[TextChunk, str]]:
    """Tìm các chunk văn bản phù hợp trong tài liệu môn học.

    Chấm điểm theo tỷ lệ từ khóa khớp sau khi loại từ dừng tiếng Việt:
    chỉ nhận chunk khi khớp >= 2 từ khóa (hoặc duy nhất 1 từ khóa khi câu
    hỏi chỉ có 1 từ khóa). Điều này tránh "Maya?" bị khớp nhờ 1 từ rác
    ("biến") — câu hỏi ngoài tài liệu phải trả về rỗng.
    """
    words = re.findall(r"\w+", query_text.lower(), flags=re.UNICODE)
    stopwords = {
        "và",
        "của",
        "có",
        "là",
        "gì",
        "này",
        "kia",
        "đó",
        "một",
        "các",
        "những",
        "cho",
        "được",
        "bị",
        "mà",
        "thì",
        "nào",
        "như",
        "tại",
        "từ",
        "với",
        "bạn",
        "theo",
        "khi",
        "đã",
        "vẫn",
        "cũng",
        "biến",
        "năm",
        "nước",
        "mất",
        "nền",
    }
    keywords = [w for w in words if len(w) >= 2 and w not in stopwords][:8]
    if not keywords:
        return []

    stmt = select(TextChunk, Document.title).join(Document, TextChunk.document_id == Document.id)
    if document_id:
        stmt = stmt.where(TextChunk.document_id == document_id)
    elif course_id:
        stmt = stmt.where(Document.course_id == course_id)

    stmt = stmt.where(or_(*[TextChunk.content.ilike(f"%{kw}%") for kw in keywords])).limit(50)
    candidates = (await db.execute(stmt)).all()

    # Chấm điểm: số từ khóa phân biệt thực sự có trong nội dung chunk.
    scored: list[tuple[int, TextChunk, str]] = []
    for chunk, doc_title in candidates:
        content_lower = chunk.content.lower()
        hits = sum(1 for kw in keywords if kw in content_lower)
        need = min(2, len(keywords))
        if hits >= need:
            scored.append((hits, chunk, doc_title))

    scored.sort(key=lambda t: t[0], reverse=True)
    return [(chunk, title) for _, chunk, title in scored[:limit]]


async def answer_question(
    db: AsyncSession,
    question: str,
    course_id: str | None = None,
    document_id: str | None = None,
) -> AnswerResult:
    """Trả lời câu hỏi theo chiến lược: retrieval-only (mặc định) hoặc adapter LLM nếu có key."""
    chunks_with_doc = await search_chunks_in_db(
        db, query_text=question, course_id=course_id, document_id=document_id, limit=3
    )

    if not chunks_with_doc:
        return AnswerResult(
            content=(
                "Không tìm thấy thông tin phù hợp trong tài liệu của môn học này. "
                "Bạn có thể tham khảo thêm các câu hỏi thường gặp (FAQ) "
                "hoặc chuyển câu hỏi tới giảng viên."
            ),
            # Hợp đồng frontend (src/types/ai.ts): 'no-context' để UI hiện
            # 3 lựa chọn miễn phí (FAQ / gửi giảng viên / đăng diễn đàn).
            origin="no-context",
            billed=False,
            citations=[],
        )

    citations = []
    snippets = []
    for idx, (chunk, doc_title) in enumerate(chunks_with_doc, 1):
        clean_snippet = " ".join(chunk.content.split())[:180]
        snippets.append(f"- ({doc_title}): {clean_snippet}")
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

    context_text = "\n".join(snippets)

    # 1. Thử adapter LLM nếu có biến môi trường
    gemini_key = (settings.gemini_api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    openai_key = os.getenv("OPENAI_API_KEY")

    if gemini_key:
        prompt = (
            f"Dựa trên các đoạn tài liệu học tập sau đây:\n{context_text}\n\n"
            f"Hãy trả lời ngắn gọn và chính xác câu hỏi: {question}"
        )
        ans = await generate_gemini_answer(prompt)
        if ans:
            return AnswerResult(
                content=ans,
                origin="document-small-model",
                billed=True,
                citations=citations,
            )

    if openai_key:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "Bạn là trợ lý học tập. Trả lời dựa trên ngữ cảnh được cấp."
                                ),
                            },
                            {
                                "role": "user",
                                "content": f"Ngữ cảnh:\n{context_text}\n\nCâu hỏi: {question}",
                            },
                        ],
                    },
                )
                if resp.status_code == 200:
                    ans = resp.json()["choices"][0]["message"]["content"]
                    if ans:
                        return AnswerResult(
                            content=ans.strip(),
                            origin="strong-model",
                            billed=True,
                            citations=citations,
                        )
        except Exception:
            logger.warning("OpenAI adapter failed, fallback to retrieval-only", exc_info=True)

    # 2. Retrieval-only (mặc định)
    primary_doc_title = chunks_with_doc[0][1]
    primary_content = " ".join(chunks_with_doc[0][0].content.split())
    if len(primary_content) > 300:
        primary_content = primary_content[:300] + "..."

    answer_content = (
        f"Theo học liệu **{primary_doc_title}**:\n\n"
        f"> {primary_content}\n\n"
        f"Bạn có thể bấm vào nguồn trích dẫn bên dưới để xem chi tiết đoạn tài liệu này."
    )

    return AnswerResult(
        content=answer_content,
        # Hợp đồng frontend: 'document-retrieval' = chỉ liệt kê đoạn tài liệu
        # liên quan kèm nguồn, không gọi model nên miễn phí.
        origin="document-retrieval",
        billed=False,
        citations=citations,
    )
