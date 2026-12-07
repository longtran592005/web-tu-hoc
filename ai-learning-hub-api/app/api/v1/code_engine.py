"""Code Engine minimal endpoints (B-FAST & FIX-1)."""

from typing import Any

from fastapi import APIRouter

router = APIRouter(prefix="/code", tags=["code"])


@router.get("/summary")
async def get_code_summary() -> dict[str, Any]:
    return {
        "success": True,
        "data": {
            "totalSolved": 0,
            "easySolved": 0,
            "mediumSolved": 0,
            "hardSolved": 0,
            "totalProblems": 0,
            "recentSubmissions": [],
        },
    }


@router.get("/problems")
async def get_code_problems() -> dict[str, Any]:
    return {
        "success": True,
        "data": {
            "items": [],
            "total": 0,
            "page": 1,
            "pageSize": 20,
        },
    }
