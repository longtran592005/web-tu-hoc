import asyncio
import json
from pathlib import Path
from sqlalchemy import select
from app.core.db import SessionLocal
from app.models.models import CareerTrackRecord, CareerSurveyQuestionRecord

ROOT = Path(__file__).resolve().parents[1]
SEED_DIR = ROOT / "seed_data"

async def seed():
    async with SessionLocal() as db:
        # 1. Career tracks
        t_path = SEED_DIR / "career_tracks.json"
        if t_path.exists():
            tracks_data = json.loads(t_path.read_text(encoding="utf-8"))
            for idx, t in enumerate(tracks_data):
                existing = await db.scalar(select(CareerTrackRecord).where(CareerTrackRecord.id == t["id"]))
                if not existing:
                    rec = CareerTrackRecord(
                        id=t["id"],
                        name=t["name"],
                        description=t.get("description", ""),
                        icon=t.get("icon", "briefcase"),
                        color_hex=t.get("colorHex", "#2563eb"),
                        core_skills=t.get("coreSkills", []),
                        salary_range=t.get("salaryRange", ""),
                        demand_level=t.get("demandLevel", "high"),
                        typical_roles=t.get("typicalRoles", []),
                        order_index=idx,
                        required_concept_ids=t.get("requiredConceptIds", []),
                        is_sample=False,
                    )
                    db.add(rec)
            print(f"Seeded {len(tracks_data)} career tracks.")

        # 2. Career questions
        q_path = SEED_DIR / "career_questions.json"
        if q_path.exists():
            questions_data = json.loads(q_path.read_text(encoding="utf-8"))
            for idx, q in enumerate(questions_data):
                existing_q = await db.scalar(select(CareerSurveyQuestionRecord).where(CareerSurveyQuestionRecord.id == q["id"]))
                if not existing_q:
                    q_rec = CareerSurveyQuestionRecord(
                        id=q["id"],
                        question=q["question"],
                        type=q.get("type", "single"),
                        options=q.get("options", []),
                        order_index=q.get("orderIndex", idx),
                        is_sample=False,
                    )
                    db.add(q_rec)
            print(f"Seeded {len(questions_data)} career questions.")

        await db.commit()
        print("Career data seed committed successfully.")

if __name__ == "__main__":
    asyncio.run(seed())
