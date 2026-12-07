"""Seed sample B2a documents for E2E only; never run this in production."""

import asyncio
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from sqlalchemy import select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.models import Course, Document, DocumentVersion, ProcessingJob, User
from app.services.storage import storage
from app.services.upload_security import (
    calculate_sha256,
    detect_mime_and_validate,
)


async def seed(frontend_root: Path) -> None:
    if settings.is_production:
        raise SystemExit("Refusing sample seed in production")

    sample_dir = frontend_root / "public" / "sample"
    samples = (
        ("tai-lieu-mau.pdf", "crs_dsa"),
        ("video-bai-giang-mau.mp4", "crs_db"),
        ("phu-de-bai-giang.vtt", "crs_db"),
    )
    seeded = 0
    skipped = 0
    async with SessionLocal() as db:
        owner = (await db.execute(select(User).where(User.role == "admin").limit(1))).scalar_one()
        for filename, course_id in samples:
            source = sample_dir / filename
            if not source.is_file():
                raise FileNotFoundError(source)
            content = source.read_bytes()
            resource_type, mime_type = detect_mime_and_validate(filename, content, len(content))
            digest = calculate_sha256(content)
            exists = await db.scalar(select(Document.id).where(Document.sha256_hash == digest))
            if exists:
                skipped += 1
                continue
            doc_id = f"sample_{uuid.uuid4().hex[:12]}"
            key, relative_path, size = storage.save(content, filename, subfolder=doc_id)
            course = await db.scalar(select(Course).where(Course.id == course_id))
            doc = Document(
                id=doc_id,
                title=f"Dữ liệu mẫu E2E: {filename}",
                resource_type=resource_type,
                scope="school",
                status="published",
                course_id=course.id if course else None,
                uploaded_by=owner.id,
                file_url=f"/api/v1/documents/{doc_id}/file",
                file_size=size,
                storage_path=relative_path,
                storage_key=key,
                sha256_hash=digest,
                mime_type=mime_type,
                processing_status="queued",
            )
            db.add(doc)
            db.add(
                DocumentVersion(
                    id=uuid.uuid4(),
                    document_id=doc_id,
                    version_number=1,
                    storage_path=relative_path,
                    storage_key=key,
                    file_size=size,
                    sha256_hash=digest,
                    created_by=owner.id,
                )
            )
            db.add(ProcessingJob(id=uuid.uuid4(), document_id=doc_id))
            seeded += 1
        await db.commit()
    print(f"Sample documents seeded: {seeded}; already present: {skipped}")


if __name__ == "__main__":
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("../tuhoc-opencode")
    asyncio.run(seed(root.resolve()))
