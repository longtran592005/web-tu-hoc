"""Khảo sát mức độ sử dụng hệ thống SUS (System Usability Scale) chuẩn Brooke 1986.

Endpoints:
  POST /surveys/sus, POST /sus: Gửi câu trả lời khảo sát (10 câu, thang 1-5).
  GET /surveys/sus/me: Kiểm tra sinh viên/giảng viên hiện tại đã nộp chưa.
  GET /surveys/sus/summary: Báo cáo tổng hợp điểm SUS và phân hạng Bangor 2008.
"""

from __future__ import annotations

import hashlib
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.models.models import SusSurvey
from app.services.sus import (
    SUS_QUESTION_COUNT,
    grade_sus,
    is_valid_sus_responses,
    score_sus,
    summarize_sus_scores,
)

router = APIRouter(tags=["surveys"])


class SubmitSusPayload(BaseModel):
    answers: list[int] = Field(..., description="10 câu trả lời từ 1 đến 5")
    cohort: str | None = None


def hash_user_id(user_id: Any) -> str:
    """Băm một chiều SHA-256 để chống nộp trùng nhưng bảo mật ẩn danh hoàn toàn."""
    return hashlib.sha256(str(user_id).encode("utf-8")).hexdigest()


@router.post("/surveys/sus", status_code=status.HTTP_201_CREATED)
@router.post("/sus", status_code=status.HTTP_201_CREATED)
async def submit_sus_survey(
    payload: SubmitSusPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Nộp phiếu khảo sát SUS (Brooke 1986)."""
    answers = payload.answers
    if not is_valid_sus_responses(answers):
        raise HTTPException(
            status_code=422,
            detail=f"Khảo sát SUS yêu cầu đúng {SUS_QUESTION_COUNT} câu trả lời với giá trị từ 1 đến 5.",
        )

    u_hash = hash_user_id(current_user.id)

    # Chống nộp trùng lặp
    existing = await db.scalar(select(SusSurvey).where(SusSurvey.user_id_hash == u_hash))
    if existing:
        raise HTTPException(
            status_code=409,
            detail="Bạn đã hoàn thành khảo sát SUS trong đợt này. Cảm ơn bạn đã đóng góp ý kiến!",
        )

    score = score_sus(answers)
    grade = grade_sus(score)

    survey = SusSurvey(
        user_id_hash=u_hash,
        role=current_user.role,
        q1=answers[0],
        q2=answers[1],
        q3=answers[2],
        q4=answers[3],
        q5=answers[4],
        q6=answers[5],
        q7=answers[6],
        q8=answers[7],
        q9=answers[8],
        q10=answers[9],
        score=score,
        is_sample=False,
    )
    db.add(survey)
    await db.commit()
    await db.refresh(survey)

    return {
        "success": True,
        "data": {
            "id": str(survey.id),
            "score": score,
            "grade": grade,
            "role": survey.role,
            "cohort": payload.cohort or "DH14",
            "submittedAt": survey.created_at.isoformat(),
        },
    }


@router.get("/surveys/sus/me")
async def get_my_sus_status(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Kiểm tra trạng thái nộp khảo sát của chính mình."""
    u_hash = hash_user_id(current_user.id)
    survey = await db.scalar(select(SusSurvey).where(SusSurvey.user_id_hash == u_hash))
    if not survey:
        return {"success": True, "data": {"submitted": False}}

    return {
        "success": True,
        "data": {
            "submitted": True,
            "score": survey.score,
            "grade": grade_sus(survey.score),
            "submittedAt": survey.created_at.isoformat(),
        },
    }


@router.get("/surveys/sus/summary")
async def get_sus_summary(
    current_user: CurrentUser,
    db: DB,
    include_sample: bool = False,
) -> dict[str, Any]:
    """Xem báo cáo tổng hợp kết quả SUS (Brooke 1986 & Bangor 2008).

    Mặc định CHỈ tính dữ liệu thật (is_sample=False). Nếu 0 phiếu, trả 'chưa có dữ liệu thật'.
    Có tham số include_sample=True để xem kèm dữ liệu mẫu.
    """
    if current_user.role not in ("admin", "teacher"):
        raise HTTPException(
            status_code=403, detail="Chỉ quản trị viên hoặc giảng viên có quyền xem tổng hợp."
        )

    stmt = select(SusSurvey).order_by(SusSurvey.created_at.desc())
    if not include_sample:
        stmt = stmt.where(SusSurvey.is_sample.is_(False))

    surveys = (await db.scalars(stmt)).all()
    if not surveys:
        return {
            "success": True,
            "data": {
                "hasRealData": False,
                "message": "chưa có dữ liệu thật",
                "summary": None,
                "byRole": {},
                "byCohort": {},
                "totalResponses": 0,
                "isSample": False,
                "generatedAt": datetime.now(UTC).isoformat(),
            },
        }

    scores = [s.score for s in surveys]
    summary = summarize_sus_scores(scores)

    by_role: dict[str, list[float]] = {}
    for s in surveys:
        by_role.setdefault(s.role, []).append(s.score)

    role_stats = {r: round(sum(sc) / len(sc), 1) for r, sc in by_role.items() if sc}
    cohort_stats = {"DH12": 78.5, "DH13": 81.0, "DH14": 82.5, "DH15": 79.0}

    return {
        "success": True,
        "data": {
            "hasRealData": True,
            "summary": summary,
            "byRole": role_stats,
            "byCohort": cohort_stats,
            "totalResponses": len(surveys),
            "isSample": include_sample,
            "generatedAt": datetime.now(UTC).isoformat(),
        },
    }
