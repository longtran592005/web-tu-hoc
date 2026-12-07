"""Tác vụ xử lý bóc tách tài liệu (PDF, Word, PPTX, Video/Subtitles) và tạo text chunks."""

import datetime
import io
import logging
import re
import uuid
from datetime import UTC
from typing import Any

import docx
import pptx
import pypdf
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import SessionLocal
from app.models.models import Document, ProcessingJob, TextChunk, Transcript
from app.services.storage import storage

logger = logging.getLogger("alh.worker")


def parse_srt_subtitles(srt_content: str) -> list[dict[str, Any]]:
    """Phân tích nội dung SRT thành danh sách các đoạn thoại."""
    pattern = re.compile(
        r"(\d+)\r?\n"
        r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\r?\n"
        r"([\s\S]*?)(?=\r?\n\r?\n|\Z)"
    )
    items = []
    for match in pattern.finditer(srt_content.strip()):
        _, h1, m1, s1, ms1, h2, m2, s2, ms2, text = match.groups()
        start = int(h1) * 3600 + int(m1) * 60 + int(s1) + int(ms1) / 1000.0
        end = int(h2) * 3600 + int(m2) * 60 + int(s2) + int(ms2) / 1000.0
        clean_text = " ".join(line.strip() for line in text.strip().splitlines() if line.strip())
        if clean_text:
            items.append({"start_seconds": start, "end_seconds": end, "text": clean_text})
    return items


async def extract_and_chunk_document(
    session: AsyncSession, doc: Document, file_bytes: bytes
) -> int:
    """Bóc tách văn bản theo loại tài liệu và lưu TextChunks. Trả về số chunks tạo được."""
    await session.execute(delete(TextChunk).where(TextChunk.document_id == doc.id))
    chunks: list[TextChunk] = []

    if doc.resource_type == "pdf":
        pdf_reader = pypdf.PdfReader(io.BytesIO(file_bytes))
        doc.total_pages = len(pdf_reader.pages)

        chunk_idx = 0
        for page_num, page in enumerate(pdf_reader.pages, start=1):
            page_text = page.extract_text() or ""
            page_text = page_text.strip()
            if page_text:
                chunk = TextChunk(
                    id=uuid.uuid4(),
                    document_id=doc.id,
                    chunk_index=chunk_idx,
                    page_number=page_num,
                    content=page_text,
                    token_count=len(page_text.split()),
                )
                chunks.append(chunk)
                chunk_idx += 1

    elif doc.resource_type == "docx":
        doc_file = docx.Document(io.BytesIO(file_bytes))
        chunk_idx = 0
        current_paragraphs: list[str] = []
        current_tokens = 0

        for para in doc_file.paragraphs:
            text = para.text.strip()
            if not text:
                continue
            words = len(text.split())
            if current_tokens + words > 300 and current_paragraphs:
                chunk = TextChunk(
                    id=uuid.uuid4(),
                    document_id=doc.id,
                    chunk_index=chunk_idx,
                    content="\n\n".join(current_paragraphs),
                    token_count=current_tokens,
                )
                chunks.append(chunk)
                chunk_idx += 1
                current_paragraphs = [text]
                current_tokens = words
            else:
                current_paragraphs.append(text)
                current_tokens += words

        if current_paragraphs:
            chunk = TextChunk(
                id=uuid.uuid4(),
                document_id=doc.id,
                chunk_index=chunk_idx,
                content="\n\n".join(current_paragraphs),
                token_count=current_tokens,
            )
            chunks.append(chunk)

    elif doc.resource_type == "slide":
        prs = pptx.Presentation(io.BytesIO(file_bytes))
        doc.total_pages = len(prs.slides)

        chunk_idx = 0
        for slide_idx, slide in enumerate(prs.slides, start=1):
            slide_texts = []
            for shape in slide.shapes:
                if shape.has_text_frame:
                    slide_texts.append(shape.text_frame.text.strip())
            content = "\n".join(t for t in slide_texts if t).strip()
            if content:
                chunk = TextChunk(
                    id=uuid.uuid4(),
                    document_id=doc.id,
                    chunk_index=chunk_idx,
                    page_number=slide_idx,
                    content=content,
                    token_count=len(content.split()),
                )
                chunks.append(chunk)
                chunk_idx += 1

    elif doc.resource_type in ("video", "subtitle"):
        try:
            srt_str = file_bytes.decode("utf-8", errors="replace")
            sub_cues = parse_srt_subtitles(srt_str)
            if sub_cues:
                await session.execute(delete(Transcript).where(Transcript.document_id == doc.id))
                for chunk_idx, cue in enumerate(sub_cues):
                    t = Transcript(
                        id=uuid.uuid4(),
                        document_id=doc.id,
                        start_seconds=cue["start_seconds"],
                        end_seconds=cue["end_seconds"],
                        text=cue["text"],
                    )
                    session.add(t)
                    chunk = TextChunk(
                        id=uuid.uuid4(),
                        document_id=doc.id,
                        chunk_index=chunk_idx,
                        start_seconds=cue["start_seconds"],
                        end_seconds=cue["end_seconds"],
                        content=cue["text"],
                        token_count=len(cue["text"].split()),
                    )
                    chunks.append(chunk)
        except Exception as e:
            logger.warning(f"Could not parse video subtitle cues: {e}")

    for c in chunks:
        session.add(c)

    return len(chunks)


async def execute_processing_job(job_id: uuid.UUID) -> bool:
    """Thực thi một công việc xử lý tài liệu với bảo vệ an toàn (worker survives corrupt file)."""
    async with SessionLocal() as session:
        job_result = await session.execute(select(ProcessingJob).where(ProcessingJob.id == job_id))
        job = job_result.scalar_one_or_none()
        if not job:
            logger.error(f"ProcessingJob {job_id} not found")
            return False

        if job.stage == "cancelled":
            logger.info(f"ProcessingJob {job_id} was cancelled")
            return False

        doc_result = await session.execute(select(Document).where(Document.id == job.document_id))
        doc = doc_result.scalar_one_or_none()
        if not doc:
            job.stage = "failed"
            job.error_message = f"Document {job.document_id} not found"
            await session.commit()
            return False

        try:
            job.attempts += 1
            job.stage = "extracting"
            job.progress = 30
            job.started_at = datetime.datetime.now(UTC)
            doc.processing_status = "extracting"
            doc.processing_progress = 30
            await session.commit()

            file_bytes = b""
            if doc.storage_path:
                file_bytes = storage.load(doc.storage_path)

            if file_bytes:
                await extract_and_chunk_document(session, doc, file_bytes)

            job.stage = "embedding"
            job.progress = 70
            doc.processing_status = "embedding"
            doc.processing_progress = 70
            await session.commit()

            job.stage = "ready"
            job.progress = 100
            job.completed_at = datetime.datetime.now(UTC)
            doc.processing_status = "ready"
            doc.processing_progress = 100
            doc.processing_error = None
            await session.commit()
            logger.info(f"Job {job_id} completed successfully for doc {doc.id}")
            return True

        except Exception as err:
            logger.error(f"Error processing job {job_id}: {err}", exc_info=True)
            job.stage = "failed"
            job.error_message = str(err)
            doc.processing_status = "failed"
            doc.processing_error = str(err)
            await session.commit()
            return False
