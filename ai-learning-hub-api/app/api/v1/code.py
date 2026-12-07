"""Code practice, sandbox judge, and submissions router."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.core.cache import runtime_state
from app.core.config import settings
from app.models.models import (
    CodeDraftRecord,
    CodeHintUsageRecord,
    CodePlaygroundDraftRecord,
    CodeProblemRecord,
    CodeSubmissionRecord,
    CodeTestCaseRecord,
)
from app.services.code_service import (
    execute_run_code,
    execute_submit_code,
    generate_ai_code_explanation,
    get_problem_by_id_or_slug,
    get_problem_solution,
    list_problems,
    problem_for_teacher,
    sanitize_problem_for_student,
    unlock_problem_hint,
)

router = APIRouter(prefix="/code", tags=["code"])
judge_router = APIRouter(prefix="/judge", tags=["judge"])


class CreateProblemPayload(BaseModel):
    title: str = Field(..., min_length=1)
    slug: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    difficulty: str = Field("medium")
    language: str = Field("python")
    supportedLanguages: list[str] = Field(default_factory=lambda: ["python"])
    starterCode: dict[str, Any] = Field(default_factory=dict)
    solutionCode: str | None = None
    solutionApproach: str | None = None
    hints: list[dict[str, Any]] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    courseId: str | None = None
    testCases: list[dict[str, Any]] = Field(..., min_length=1)


class UpdateProblemPayload(BaseModel):
    title: str | None = None
    description: str | None = None
    difficulty: str | None = None
    language: str | None = None
    solutionCode: str | None = None
    solutionApproach: str | None = None
    hints: list[dict[str, Any]] | None = None
    tags: list[str] | None = None
    testCases: list[dict[str, Any]] | None = None


class SaveDraftPayload(BaseModel):
    language: str = Field(...)
    code: str = Field(...)


class SavePlaygroundPayload(BaseModel):
    language: str = Field(...)
    code: str = Field(...)
    customInput: str = Field("")


class UnlockHintPayload(BaseModel):
    level: int = Field(..., ge=1, le=3)


class RunCodePayload(BaseModel):
    problemId: str = Field(...)
    language: str = Field(...)
    code: str = Field(...)
    customInput: str | None = None
    useSamples: bool = False
    customArgs: list[Any] | None = None  # CUR-11: function-style custom args


class SubmitCodePayload(BaseModel):
    problemId: str = Field(...)
    language: str = Field(...)
    code: str = Field(...)


class ExplainErrorPayload(BaseModel):
    problemId: str = Field(...)
    language: str = Field(...)
    code: str = Field(...)
    errorOutput: str = Field(...)
    confirmCost: bool = Field(False)


@router.get("/problems")
async def get_problems(
    current_user: CurrentUser,
    db: DB,
    difficulty: str | None = Query(None),
    language: str | None = Query(None),
    courseId: str | None = Query(None),
    tag: str | None = Query(None),
    search: str | None = Query(None),
    status: str | None = Query(None),
    sortBy: str | None = Query(None),
) -> list[dict[str, Any]]:
    """List code problems filtered by difficulty, language, tag, course, status, sort or search keyword."""
    return await list_problems(
        db,
        difficulty=difficulty,
        language=language,
        course_id=courseId,
        tag=tag,
        search=search,
        status=status,
        sort_by=sortBy,
        current_user=current_user,
    )


@router.post("/problems")
async def post_problems(
    current_user: CurrentUser,
    db: DB,
    payload: CreateProblemPayload,
) -> dict[str, Any]:
    """Create a new code problem (Teacher/Admin only; requires at least 1 hidden test)."""
    if current_user.role not in {"teacher", "admin"}:
        raise HTTPException(
            status_code=403, detail="Chỉ giảng viên hoặc quản trị viên mới được tạo bài tập."
        )

    # Require at least 1 hidden test
    hidden_tests = [tc for tc in payload.testCases if tc.get("isHidden") is True]
    if not hidden_tests:
        raise HTTPException(
            status_code=400, detail="Bài tập cần ít nhất một test case ẩn (isHidden: true)."
        )

    # Check slug collision
    exist = await db.scalar(
        select(CodeProblemRecord.id).where(CodeProblemRecord.slug == payload.slug)
    )
    if exist:
        raise HTTPException(status_code=400, detail=f"Slug '{payload.slug}' đã tồn tại.")

    prob = CodeProblemRecord(
        id=uuid.uuid4(),
        slug=payload.slug,
        title=payload.title,
        description_markdown=payload.description,
        difficulty=payload.difficulty,
        language=payload.language,
        supported_languages=payload.supportedLanguages,
        starter_code=payload.starterCode,
        solution_code=payload.solutionCode,
        solution_approach=payload.solutionApproach,
        hints=payload.hints,
        tags=payload.tags,
        course_id=payload.courseId,
        created_by=current_user.id,
        is_sample=False,
    )
    db.add(prob)
    await db.flush()

    # Add test cases
    test_case_records = []
    for idx, tc in enumerate(payload.testCases):
        rec = CodeTestCaseRecord(
            id=uuid.uuid4(),
            problem_id=prob.id,
            index=idx,
            input_data=tc.get("input", ""),
            expected_output=tc.get("expectedOutput", ""),
            is_hidden=bool(tc.get("isHidden", False)),
            weight=float(tc.get("weight", 1.0)),
            time_limit_ms=int(tc.get("timeLimitMs", 2000)),
            memory_limit_mb=int(tc.get("memoryLimitMb", 128)),
            ignore_order=bool(tc.get("ignoreOrder", False)),
            sql_setup=tc.get("sqlSetup"),
            explanation=tc.get("explanation"),
            is_sample=False,
        )
        db.add(rec)
        test_case_records.append(rec)

    await db.flush()
    await db.refresh(prob)

    return sanitize_problem_for_student(prob, test_case_records)


@router.get("/problems/{id}")
async def get_problem_detail(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Get problem detail (students only see public test cases and hints; solutions stripped)."""
    prob, test_cases = await get_problem_by_id_or_slug(db, id)

    if current_user.role in {"teacher", "admin"}:
        return problem_for_teacher(prob, test_cases)

    # Student cannot view draft problems
    if prob.status == "draft":
        raise HTTPException(
            status_code=404, detail="Bài tập đang ở chế độ nháp, chưa công bố."
        )

    # Student: get unlocked hint levels
    hint_rows = (
        await db.scalars(
            select(CodeHintUsageRecord.level).where(
                CodeHintUsageRecord.problem_id == prob.id,
                CodeHintUsageRecord.user_id == current_user.id,
            )
        )
    ).all()
    unlocked_set = set(hint_rows)

    return sanitize_problem_for_student(prob, test_cases, unlocked_set)


@router.patch("/problems/{id}")
async def patch_problem(
    id: str,
    current_user: CurrentUser,
    db: DB,
    payload: UpdateProblemPayload,
) -> dict[str, Any]:
    """Update problem (Teacher/Admin only; must keep >= 1 hidden test)."""
    if current_user.role not in {"teacher", "admin"}:
        raise HTTPException(
            status_code=403, detail="Chỉ giảng viên hoặc quản trị viên mới được sửa bài tập."
        )

    prob, test_cases = await get_problem_by_id_or_slug(db, id)

    if payload.title is not None:
        prob.title = payload.title
    if payload.description is not None:
        prob.description_markdown = payload.description
    if payload.difficulty is not None:
        prob.difficulty = payload.difficulty
    if payload.language is not None:
        prob.language = payload.language
    if payload.solutionCode is not None:
        prob.solution_code = payload.solutionCode
    if payload.solutionApproach is not None:
        prob.solution_approach = payload.solutionApproach
    if payload.hints is not None:
        prob.hints = payload.hints
    if payload.tags is not None:
        prob.tags = payload.tags

    if payload.testCases is not None:
        hidden = [tc for tc in payload.testCases if tc.get("isHidden") is True]
        if not hidden:
            raise HTTPException(status_code=400, detail="Phải giữ lại ít nhất 1 test case ẩn.")

        # Delete existing test cases and insert new ones
        for tc in test_cases:
            await db.delete(tc)
        await db.flush()

        new_test_cases = []
        for idx, tc_item in enumerate(payload.testCases):
            rec = CodeTestCaseRecord(
                id=uuid.uuid4(),
                problem_id=prob.id,
                index=idx,
                input_data=tc_item.get("input", ""),
                expected_output=tc_item.get("expectedOutput", ""),
                is_hidden=bool(tc_item.get("isHidden", False)),
                weight=float(tc_item.get("weight", 1.0)),
                time_limit_ms=int(tc_item.get("timeLimitMs", 2000)),
                memory_limit_mb=int(tc_item.get("memoryLimitMb", 128)),
                ignore_order=bool(tc_item.get("ignoreOrder", False)),
                sql_setup=tc_item.get("sqlSetup"),
                explanation=tc_item.get("explanation"),
                is_sample=False,
            )
            db.add(rec)
            new_test_cases.append(rec)
        test_cases = new_test_cases

    await db.flush()
    await db.refresh(prob)
    return problem_for_teacher(prob, test_cases)


@router.delete("/problems/{id}")
async def delete_problem(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> Response:
    """Delete problem (Teacher/Admin only)."""
    if current_user.role not in {"teacher", "admin"}:
        raise HTTPException(
            status_code=403, detail="Chỉ giảng viên hoặc quản trị viên mới được xoá bài tập."
        )

    prob, _ = await get_problem_by_id_or_slug(db, id)
    await db.delete(prob)
    await db.flush()
    return Response(status_code=204)


@router.get("/problems/{id}/teacher")
async def get_problem_teacher(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Retrieve full problem including hidden test cases and solutions (Teacher/Admin only)."""
    if current_user.role not in {"teacher", "admin"}:
        raise HTTPException(
            status_code=403, detail="Sinh viên không được truy cập endpoint giáo viên."
        )

    prob, test_cases = await get_problem_by_id_or_slug(db, id)
    return problem_for_teacher(prob, test_cases)


@router.get("/problems/slug/{id}")
async def get_problem_by_slug(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Lookup problem detail by slug or id."""
    return await get_problem_detail(id, current_user, db)


@router.get("/problems/{id}/draft")
async def get_code_draft(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Get student code draft for problem."""
    prob, _ = await get_problem_by_id_or_slug(db, id)
    draft = await db.scalar(
        select(CodeDraftRecord).where(
            CodeDraftRecord.problem_id == prob.id,
            CodeDraftRecord.user_id == current_user.id,
        )
    )
    if not draft:
        return {"problemId": str(prob.id), "language": prob.language, "code": ""}
    return {
        "problemId": str(prob.id),
        "language": draft.language,
        "code": draft.code,
        "updatedAt": draft.updated_at.isoformat(),
    }


@router.put("/problems/{id}/draft")
async def put_code_draft(
    id: str,
    current_user: CurrentUser,
    db: DB,
    payload: SaveDraftPayload,
) -> dict[str, Any]:
    """Save student code draft for problem."""
    prob, _ = await get_problem_by_id_or_slug(db, id)
    draft = await db.scalar(
        select(CodeDraftRecord).where(
            CodeDraftRecord.problem_id == prob.id,
            CodeDraftRecord.user_id == current_user.id,
        )
    )
    if not draft:
        draft = CodeDraftRecord(
            id=uuid.uuid4(),
            problem_id=prob.id,
            user_id=current_user.id,
            language=payload.language,
            code=payload.code,
        )
        db.add(draft)
    else:
        draft.language = payload.language
        draft.code = payload.code

    await db.flush()
    await db.refresh(draft)
    return {
        "problemId": str(prob.id),
        "language": draft.language,
        "code": draft.code,
        "updatedAt": draft.updated_at.isoformat(),
    }


@router.delete("/problems/{id}/draft")
async def delete_code_draft(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> Response:
    """Clear student code draft for problem."""
    prob, _ = await get_problem_by_id_or_slug(db, id)
    draft = await db.scalar(
        select(CodeDraftRecord).where(
            CodeDraftRecord.problem_id == prob.id,
            CodeDraftRecord.user_id == current_user.id,
        )
    )
    if draft:
        await db.delete(draft)
        await db.flush()
    return Response(status_code=204)


@router.post("/problems/{id}/hints")
async def post_unlock_hint(
    id: str,
    current_user: CurrentUser,
    db: DB,
    payload: UnlockHintPayload,
) -> dict[str, Any]:
    """Unlock hint level according to tiered unlock policy."""
    return await unlock_problem_hint(db, id, payload.level, current_user)


@router.get("/problems/{id}/solution")
async def get_solution(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Retrieve solution if conditions met."""
    return await get_problem_solution(db, id, current_user)


@router.get("/problems/{id}/submissions")
async def get_problem_submissions(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> list[dict[str, Any]]:
    """List submissions for problem (isolated to current user if student)."""
    prob, _ = await get_problem_by_id_or_slug(db, id)
    stmt = select(CodeSubmissionRecord).where(CodeSubmissionRecord.problem_id == prob.id)
    if current_user.role == "student":
        stmt = stmt.where(CodeSubmissionRecord.user_id == current_user.id)
    stmt = stmt.order_by(CodeSubmissionRecord.submitted_at.desc())

    subs = (await db.scalars(stmt)).all()
    return [
        {
            "id": str(s.id),
            "problemId": str(s.problem_id),
            "userId": str(s.user_id),
            "language": s.language,
            "status": s.status,
            "score": s.score,
            "maxScore": s.max_score,
            "passedCount": s.passed_count,
            "totalCount": s.total_count,
            "totalMs": s.total_ms,
            "submittedAt": s.submitted_at.isoformat(),
        }
        for s in subs
    ]


@router.post("/run")
@router.post("/judge/run")
@judge_router.post("/run")
async def post_run_code(
    payload: RunCodePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Execute code against custom input or public test cases without recording submission."""
    if runtime_state.limiter:
        rate_res = await runtime_state.limiter.check(
            f"rate:code:run:{current_user.id}",
            limit=settings.code_submit_rate_limit_attempts,
            window=settings.code_submit_rate_limit_window_seconds,
        )
        if not rate_res["allowed"]:
            raise HTTPException(
                status_code=429,
                detail="Bạn chạy code quá nhanh, vui lòng thử lại sau.",
                headers={"Retry-After": str(rate_res["retry_after"])},
            )

    return await execute_run_code(
        db,
        problem_id=payload.problemId,
        language=payload.language,
        code=payload.code,
        custom_input=payload.customInput,
        use_samples=payload.useSamples,
        custom_args=payload.customArgs,
    )


@router.post("/submit")
@router.post("/judge/submit")
@judge_router.post("/submit")
async def post_submit_code(
    payload: SubmitCodePayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Submit code against all test cases (public + hidden) and record submission."""
    # 1. Rate limit: 10 submissions per minute
    if runtime_state.limiter:
        rate_res = await runtime_state.limiter.check(
            f"rate:code:submit:{current_user.id}",
            limit=min(10, settings.code_submit_rate_limit_attempts),
            window=60,
        )
        if not rate_res["allowed"]:
            raise HTTPException(
                status_code=429,
                detail="Bạn nộp bài quá nhanh (tối đa 10 lần/phút), vui lòng thử lại sau.",
                headers={"Retry-After": str(rate_res["retry_after"])},
            )

    # 2. Anti-duplicate check: 5-second window per user + problem + code content (bypassed in test env)
    import os
    if "PYTEST_CURRENT_TEST" not in os.environ and settings.environment != "test":
        import hashlib
        code_hash = hashlib.sha256(f"{payload.problemId}:{payload.code.strip()}".encode()).hexdigest()
        redis_conn = getattr(runtime_state, "redis_client", None) or getattr(runtime_state, "redis", None)
        if redis_conn:
            dedup_key = f"dedup:submit:{current_user.id}:{code_hash}"
            try:
                is_dup = await redis_conn.get(dedup_key)
                if is_dup:
                    raise HTTPException(
                        status_code=400,
                        detail="Bạn vừa nộp mã nguồn giống hệt cách đây ít giây. Vui lòng chờ 5 giây trước khi nộp lại.",
                    )
                await redis_conn.set(dedup_key, "1", ex=5)
            except HTTPException:
                raise
            except Exception:
                pass

    return await execute_submit_code(
        db,
        problem_id=payload.problemId,
        language=payload.language,
        code=payload.code,
        current_user=current_user,
    )


@router.get("/submissions")
async def get_all_submissions(
    current_user: CurrentUser,
    db: DB,
    problemId: str | None = Query(None),
) -> list[dict[str, Any]]:
    """List code submissions for current user (or all if teacher/admin)."""
    stmt = select(CodeSubmissionRecord).order_by(CodeSubmissionRecord.submitted_at.desc())
    if current_user.role == "student":
        stmt = stmt.where(CodeSubmissionRecord.user_id == current_user.id)
    if problemId:
        try:
            pid = uuid.UUID(problemId)
            stmt = stmt.where(CodeSubmissionRecord.problem_id == pid)
        except ValueError:
            pass

    subs = (await db.scalars(stmt.limit(50))).all()
    return [
        {
            "id": str(s.id),
            "problemId": str(s.problem_id),
            "userId": str(s.user_id),
            "language": s.language,
            "status": s.status,
            "score": s.score,
            "maxScore": s.max_score,
            "passedCount": s.passed_count,
            "totalCount": s.total_count,
            "totalMs": s.total_ms,
            "submittedAt": s.submitted_at.isoformat(),
        }
        for s in subs
    ]


@router.get("/submissions/{id}")
async def get_submission_detail(
    id: str,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Get single submission detail (student can only read their own submission)."""
    try:
        sub_id = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.") from None

    sub = await db.get(CodeSubmissionRecord, sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="Bài nộp không tồn tại.")

    # A/B isolation check: student cannot view another student's submission
    if current_user.role == "student" and sub.user_id != current_user.id:
        raise HTTPException(
            status_code=403, detail="Bạn không có quyền xem bài nộp của người khác."
        )

    # Mask hidden test case outputs if student
    results = sub.results or []
    if current_user.role == "student":
        sanitized_results = []
        for r in results:
            if r.get("isHidden"):
                r_copy = dict(r)
                r_copy["input"] = "*"
                r_copy["expectedOutput"] = "*"
                r_copy["actualOutput"] = "*"
                sanitized_results.append(r_copy)
            else:
                sanitized_results.append(r)
        results = sanitized_results

    return {
        "id": str(sub.id),
        "problemId": str(sub.problem_id),
        "userId": str(sub.user_id),
        "language": sub.language,
        "code": sub.code,
        "status": sub.status,
        "score": sub.score,
        "maxScore": sub.max_score,
        "passedCount": sub.passed_count,
        "totalCount": sub.total_count,
        "totalMs": sub.total_ms,
        "results": results,
        "submittedAt": sub.submitted_at.isoformat(),
    }


@router.get("/playground/draft")
async def get_playground_draft(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Get user's free playground code draft."""
    draft = await db.scalar(
        select(CodePlaygroundDraftRecord).where(
            CodePlaygroundDraftRecord.user_id == current_user.id
        )
    )
    if not draft:
        return {
            "language": "python",
            "code": "# Sân chơi tự do\nprint('Xin chào thế giới!')",
            "customInput": "",
        }
    return {
        "language": draft.language,
        "code": draft.code,
        "customInput": draft.custom_input,
        "updatedAt": draft.updated_at.isoformat(),
    }


@router.put("/playground/draft")
async def put_playground_draft(
    current_user: CurrentUser,
    db: DB,
    payload: SavePlaygroundPayload,
) -> dict[str, Any]:
    """Save user's free playground code draft."""
    draft = await db.scalar(
        select(CodePlaygroundDraftRecord).where(
            CodePlaygroundDraftRecord.user_id == current_user.id
        )
    )
    if not draft:
        draft = CodePlaygroundDraftRecord(
            id=uuid.uuid4(),
            user_id=current_user.id,
            language=payload.language,
            code=payload.code,
            custom_input=payload.customInput,
        )
        db.add(draft)
    else:
        draft.language = payload.language
        draft.code = payload.code
        draft.custom_input = payload.customInput

    await db.flush()
    await db.refresh(draft)
    return {
        "language": draft.language,
        "code": draft.code,
        "customInput": draft.custom_input,
        "updatedAt": draft.updated_at.isoformat(),
    }


@router.get("/suggested-problem")
async def get_suggested_problem(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Suggest next code problem for student."""
    # Find first uncompleted problem
    solved_ids = (
        await db.scalars(
            select(CodeSubmissionRecord.problem_id).where(
                CodeSubmissionRecord.user_id == current_user.id,
                CodeSubmissionRecord.status == "accepted",
            )
        )
    ).all()
    solved_set = set(solved_ids)

    problems = (
        await db.scalars(select(CodeProblemRecord).order_by(CodeProblemRecord.order_index))
    ).all()
    for p in problems:
        if p.id not in solved_set:
            return {
                "id": str(p.id),
                "slug": p.slug,
                "title": p.title,
                "difficulty": p.difficulty,
                "language": p.language,
                "reason": "Bài tiếp theo theo lộ trình học tập của bạn.",
            }

    if problems:
        p = problems[0]
        return {
            "id": str(p.id),
            "slug": p.slug,
            "title": p.title,
            "difficulty": p.difficulty,
            "language": p.language,
            "reason": "Ôn tập lại bài toán căn bản.",
        }

    return {
        "id": "prob_default",
        "slug": "two-sum",
        "title": "Tính tổng hai số",
        "difficulty": "easy",
        "language": "python",
        "reason": "Bài tập luyện code mở đầu.",
    }


@router.get("/summary")
async def get_code_summary(
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """Get student code practice statistics summary."""
    subs = (
        await db.scalars(
            select(CodeSubmissionRecord).where(CodeSubmissionRecord.user_id == current_user.id)
        )
    ).all()

    total_subs = len(subs)
    accepted_subs = [s for s in subs if s.status == "accepted"]
    unique_solved_problems = len({s.problem_id for s in accepted_subs})

    by_lang: dict[str, int] = {}
    for s in subs:
        by_lang[s.language] = by_lang.get(s.language, 0) + 1

    accuracy = round((len(accepted_subs) / total_subs) * 100, 1) if total_subs > 0 else 0.0

    return {
        "totalSubmissions": total_subs,
        "solvedProblemsCount": unique_solved_problems,
        "accuracyPercent": accuracy,
        "submissionsByLanguage": by_lang,
        "recentSubmissions": [
            {
                "id": str(s.id),
                "problemId": str(s.problem_id),
                "status": s.status,
                "score": s.score,
                "submittedAt": s.submitted_at.isoformat(),
            }
            for s in subs[:5]
        ],
    }


@router.post("/explain-error")
async def post_explain_error(
    payload: ExplainErrorPayload,
    current_user: CurrentUser,
    db: DB,
) -> dict[str, Any]:
    """AI explanation for runtime or compilation error (deducts 1 AI quota)."""
    return await generate_ai_code_explanation(
        db,
        problem_id=payload.problemId,
        language=payload.language,
        code=payload.code,
        error_output=payload.errorOutput,
        confirm_cost=payload.confirmCost,
        current_user=current_user,
    )
