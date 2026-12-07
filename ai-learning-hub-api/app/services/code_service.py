"""Domain service for code practice problems, judge submissions, and drafts."""

from __future__ import annotations

import hashlib
import os
import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import (
    AiQuotaUsage,
    CodeHintUsageRecord,
    CodeProblemRecord,
    CodeSubmissionRecord,
    CodeTestCaseRecord,
    User,
)
from app.services.judge.runner import aggregate_submission_results, execute_function_test_case, execute_test_case


def sanitize_problem_for_student(
    problem: CodeProblemRecord,
    test_cases: list[CodeTestCaseRecord],
    hint_levels_unlocked: set[int] | None = None,
) -> dict[str, Any]:
    """Sanitize problem detail for student view by hiding test cases and solution."""
    hints_unlocked = hint_levels_unlocked or set()
    raw_hints = problem.hints or []
    # Normalise hints: accept both str and dict formats
    normalised_hints: list[dict[str, Any]] = []
    for h in raw_hints:
        if isinstance(h, str):
            normalised_hints.append({"level": 1, "content": h})
        elif isinstance(h, dict):
            normalised_hints.append(h)
        # skip anything else
    visible_hints = [
        h
        for h in normalised_hints
        if int(h.get("level", 1)) in hints_unlocked or int(h.get("level", 1)) == 1
    ]

    # Only include public test cases
    visible_tests = [
        {
            "id": str(tc.id),
            "index": tc.index,
            "ord": tc.ord or tc.index,
            "input": tc.input_data,
            "expectedOutput": tc.expected_output,
            "isHidden": False,
            "isSample": tc.is_sample,
            "weight": tc.weight,
            "explanation": tc.explanation_md or tc.explanation or "",
            "explanationMd": tc.explanation_md or tc.explanation or "",
            "timeLimitMs": tc.time_limit_ms,
            "memoryLimitMb": tc.memory_limit_mb,
            "ignoreOrder": tc.ignore_order,
            "sqlSetup": tc.sql_setup,
        }
        for tc in test_cases
        if not tc.is_hidden
    ]

    return {
        "id": str(problem.id),
        "slug": problem.slug,
        "title": problem.title,
        "description": problem.description_markdown,
        "statementMd": problem.statement_md or problem.description_markdown,
        "constraintsMd": problem.constraints_md or "",
        "inputFormat": problem.input_format or "",
        "outputFormat": problem.output_format or "",
        "difficulty": problem.difficulty,
        "language": problem.language,
        "supportedLanguages": problem.supported_languages,
        "starterCode": problem.starter_code or {},
        "hints": visible_hints,
        "tags": problem.tags,
        "topicTags": problem.topic_tags or problem.tags or [],
        "timeLimitMs": problem.time_limit_ms,
        "memoryLimitMb": problem.memory_limit_mb,
        "moduleCode": problem.module_code,
        "weekNumber": problem.week_number,
        "status": problem.status,
        "courseId": problem.course_id,
        "chapterId": problem.chapter_id,
        "orderIndex": problem.order_index,
        "testCases": visible_tests,
        # CUR-11: function-style fields
        "style": getattr(problem, "style", "legacy_stdin") or "legacy_stdin",
        "functionName": getattr(problem, "function_name", None),
        "params": getattr(problem, "params", None) or [],
        "returnType": getattr(problem, "return_type", None),
        "signatureByLang": getattr(problem, "signature_by_lang", None) or {},
        "createdAt": problem.created_at.isoformat(),
        "updatedAt": problem.updated_at.isoformat(),
        # Strict invariants: student NEVER receives solutionCode or solutionApproach here
    }


def problem_for_teacher(
    problem: CodeProblemRecord,
    test_cases: list[CodeTestCaseRecord],
) -> dict[str, Any]:
    """Return complete problem detail for teacher/admin including hidden tests & solution."""
    all_tests = [
        {
            "id": str(tc.id),
            "index": tc.index,
            "ord": tc.ord or tc.index,
            "input": tc.input_data,
            "expectedOutput": tc.expected_output,
            "isHidden": tc.is_hidden,
            "isSample": tc.is_sample,
            "weight": tc.weight,
            "timeLimitMs": tc.time_limit_ms,
            "memoryLimitMb": tc.memory_limit_mb,
            "ignoreOrder": tc.ignore_order,
            "sqlSetup": tc.sql_setup,
            "explanation": tc.explanation_md or tc.explanation or "",
            "explanationMd": tc.explanation_md or tc.explanation or "",
            "argsJson": getattr(tc, "args_json", None),
            "expectedJson": getattr(tc, "expected_json", None),
        }
        for tc in test_cases
    ]

    return {
        "id": str(problem.id),
        "slug": problem.slug,
        "title": problem.title,
        "description": problem.description_markdown,
        "statementMd": problem.statement_md or problem.description_markdown,
        "constraintsMd": problem.constraints_md or "",
        "inputFormat": problem.input_format or "",
        "outputFormat": problem.output_format or "",
        "difficulty": problem.difficulty,
        "language": problem.language,
        "supportedLanguages": problem.supported_languages,
        "starterCode": problem.starter_code or {},
        "solutionCode": problem.solution_code or problem.reference_solution or "",
        "solutionApproach": problem.solution_approach or problem.editorial_md or "",
        "referenceSolution": problem.reference_solution or problem.solution_code or "",
        "editorialMd": problem.editorial_md or problem.solution_approach or "",
        "hints": problem.hints or [],
        "tags": problem.tags,
        "topicTags": problem.topic_tags or problem.tags or [],
        "timeLimitMs": problem.time_limit_ms,
        "memoryLimitMb": problem.memory_limit_mb,
        "moduleCode": problem.module_code,
        "weekNumber": problem.week_number,
        "status": problem.status,
        "courseId": problem.course_id,
        "chapterId": problem.chapter_id,
        "orderIndex": problem.order_index,
        "testCases": all_tests,
        # CUR-11: function-style fields
        "style": getattr(problem, "style", "legacy_stdin") or "legacy_stdin",
        "functionName": getattr(problem, "function_name", None),
        "params": getattr(problem, "params", None) or [],
        "returnType": getattr(problem, "return_type", None),
        "signatureByLang": getattr(problem, "signature_by_lang", None) or {},
        "createdAt": problem.created_at.isoformat(),
        "updatedAt": problem.updated_at.isoformat(),
    }


async def list_problems(
    db: AsyncSession,
    difficulty: str | None = None,
    language: str | None = None,
    course_id: str | None = None,
    tag: str | None = None,
    search: str | None = None,
    status: str | None = None,
    sort_by: str | None = None,
    current_user: User | None = None,
) -> list[dict[str, Any]]:
    """List code problems with summary metadata."""
    from sqlalchemy import String, cast, or_
    from app.core.search_utils import sql_ilike_unaccent

    stmt = select(CodeProblemRecord).order_by(
        CodeProblemRecord.order_index, CodeProblemRecord.created_at
    )
    if not (current_user and current_user.role in {"teacher", "admin"}):
        stmt = stmt.where(CodeProblemRecord.status == "published")
    if difficulty and difficulty != "all":
        stmt = stmt.where(CodeProblemRecord.difficulty == difficulty)
    if language and language != "all":
        stmt = stmt.where(CodeProblemRecord.language == language)
    if course_id and course_id != "all":
        stmt = stmt.where(CodeProblemRecord.course_id == course_id)
    if search and search.strip():
        kw = search.strip()
        stmt = stmt.where(
            or_(
                sql_ilike_unaccent(CodeProblemRecord.title, kw),
                sql_ilike_unaccent(func.replace(CodeProblemRecord.slug, "-", " "), kw),
                sql_ilike_unaccent(func.coalesce(CodeProblemRecord.statement_md, ""), kw),
                sql_ilike_unaccent(func.coalesce(CodeProblemRecord.description_markdown, ""), kw),
                sql_ilike_unaccent(func.replace(func.coalesce(cast(CodeProblemRecord.topic_tags, String), ""), "-", " "), kw),
                sql_ilike_unaccent(func.replace(func.coalesce(cast(CodeProblemRecord.tags, String), ""), "-", " "), kw),
            )
        )

    problems = (await db.scalars(stmt)).all()
    out: list[dict[str, Any]] = []

    for p in problems:
        if tag and tag not in (p.tags or []) and tag not in (p.topic_tags or []):
            continue

        # Count total public testcases
        tc_count = (
            await db.scalar(
                select(func.count(CodeTestCaseRecord.id)).where(
                    CodeTestCaseRecord.problem_id == p.id,
                    CodeTestCaseRecord.is_hidden.is_(False),
                )
            )
        ) or 0

        # Check solved/attempted status for current user if student
        is_solved = False
        user_status = "not-started"
        if current_user and current_user.role == "student":
            solved_sub = await db.scalar(
                select(CodeSubmissionRecord.id)
                .where(
                    CodeSubmissionRecord.problem_id == p.id,
                    CodeSubmissionRecord.user_id == current_user.id,
                    CodeSubmissionRecord.status == "accepted",
                )
                .limit(1)
            )
            is_solved = solved_sub is not None
            if is_solved:
                user_status = "solved"
            else:
                any_sub = await db.scalar(
                    select(CodeSubmissionRecord.id)
                    .where(
                        CodeSubmissionRecord.problem_id == p.id,
                        CodeSubmissionRecord.user_id == current_user.id,
                    )
                    .limit(1)
                )
                if any_sub is not None:
                    user_status = "attempted"

        if status and status != "all" and user_status != status:
            continue

        is_kid = bool(p.slug and p.slug.startswith("kid-"))

        out.append(
            {
                "id": str(p.id),
                "slug": p.slug,
                "title": p.title,
                "difficulty": p.difficulty,
                "language": p.language,
                "tags": p.tags or [],
                "topicTags": p.topic_tags or p.tags or [],
                "moduleCode": p.module_code,
                "weekNumber": p.week_number,
                "status": p.status,
                "courseId": p.course_id,
                "testCaseCount": tc_count,
                "isSolved": is_solved,
                "userStatus": user_status,
                "isKid": is_kid,
            }
        )

    if sort_by == "difficulty":
        rank = {"easy": 0, "medium": 1, "hard": 2}
        out.sort(key=lambda x: rank.get(x["difficulty"], 9))
    elif sort_by == "acceptance":
        out.sort(key=lambda x: 1 if x["isSolved"] else 0, reverse=True)

    return out


async def get_problem_by_id_or_slug(
    db: AsyncSession,
    identifier: str,
) -> tuple[CodeProblemRecord, list[CodeTestCaseRecord]]:
    """Look up problem by UUID string or slug, plus test cases."""
    prob: CodeProblemRecord | None = None
    try:
        uid = uuid.UUID(identifier)
        prob = await db.get(CodeProblemRecord, uid)
    except ValueError:
        prob = await db.scalar(
            select(CodeProblemRecord).where(CodeProblemRecord.slug == identifier)
        )

    if not prob:
        raise HTTPException(status_code=404, detail=f"Bài tập code '{identifier}' không tồn tại.")

    test_cases = (
        await db.scalars(
            select(CodeTestCaseRecord)
            .where(CodeTestCaseRecord.problem_id == prob.id)
            .order_by(CodeTestCaseRecord.index)
        )
    ).all()

    return prob, list(test_cases)


async def execute_run_code(
    db: AsyncSession,
    problem_id: str,
    language: str,
    code: str,
    custom_input: str | None = None,
    use_samples: bool = False,
    custom_args: list[Any] | None = None,
) -> dict[str, Any]:
    """Execute code against custom input or public sample testcases without scoring."""
    prob, test_cases = await get_problem_by_id_or_slug(db, problem_id)
    is_function = getattr(prob, "style", "legacy_stdin") == "function"
    fn_name = getattr(prob, "function_name", "solve") or "solve"
    ret_type = getattr(prob, "return_type", "int") or "int"

    # --- Function-style: custom args ---
    if is_function and custom_args is not None:
        import json as _json
        res = execute_function_test_case(
            language=language or prob.language,
            code=code,
            function_name=fn_name,
            args=custom_args,
            expected_value=None,
            return_type=ret_type,
            time_limit_ms=getattr(prob, "time_limit_ms", 2000) or 2000,
        )
        return {
            "status": res["status"],
            "stdout": res.get("stdout", ""),
            "stderr": res.get("stderr", ""),
            "compileError": res.get("compile_error"),
            "timeMs": res.get("time_ms", 0),
            "resultValue": res.get("result_value"),
            "resultType": res.get("result_type"),
            "wrongAnswerDetail": res.get("wrong_answer_detail"),
        }

    # --- Legacy: custom stdin input ---
    if not is_function and custom_input is not None and not use_samples:
        res = execute_test_case(
            language=language or prob.language,
            code=code,
            input_data=custom_input,
            expected_output="",
            time_limit_ms=2000,
        )
        return {
            "status": res["status"],
            "stdout": res.get("stdout", ""),
            "stderr": res.get("stderr", ""),
            "compileError": res.get("compile_error"),
            "timeMs": res.get("time_ms", 0),
        }

    # --- Run against public sample testcases ---
    public_cases = [tc for tc in test_cases if not tc.is_hidden]
    if not public_cases:
        public_cases = test_cases[:2]

    case_results = []
    short_circuit_status: str | None = None
    first_compile_error: str | None = None
    first_stderr: str | None = None
    tle_count = 0
    for tc in public_cases:
        if short_circuit_status is not None:
            r = {"status": short_circuit_status, "compile_error": first_compile_error, "stderr": first_stderr or "", "time_ms": 0}
        elif is_function and tc.args_json is not None:
            r = execute_function_test_case(
                language=language or prob.language,
                code=code,
                function_name=fn_name,
                args=tc.args_json,
                expected_value=tc.expected_json,
                return_type=ret_type,
                time_limit_ms=tc.time_limit_ms,
            )
        else:
            r = execute_test_case(
                language=language or prob.language,
                code=code,
                input_data=tc.input_data,
                expected_output=tc.expected_output,
                sql_setup=tc.sql_setup,
                ignore_order=tc.ignore_order,
                time_limit_ms=tc.time_limit_ms,
            )
        if first_compile_error is None and r.get("compile_error"):
            first_compile_error = r.get("compile_error")
        if first_stderr is None and r.get("stderr"):
            first_stderr = r.get("stderr")
        if short_circuit_status is None:
            if r["status"] == "compile_error":
                short_circuit_status = "compile_error"
            elif r["status"] == "time_limit":
                tle_count += 1
                if tle_count >= 2:
                    short_circuit_status = "time_limit"

        if is_function and tc.args_json is not None:
            import json as _json
            case_results.append({
                "index": tc.index,
                "status": r["status"],
                "passed": r["status"] == "accepted",
                "input": _json.dumps(tc.args_json, ensure_ascii=False) if tc.args_json else "",
                "expectedOutput": _json.dumps(tc.expected_json, ensure_ascii=False) if tc.expected_json is not None else "",
                "actualOutput": _json.dumps(r.get("result_value"), ensure_ascii=False) if r.get("result_value") is not None else "",
                "stdout": r.get("stdout", ""),
                "stderr": r.get("stderr", ""),
                "timeMs": r.get("time_ms", 0),
                "wrongAnswerDetail": r.get("wrong_answer_detail", ""),
                "args": tc.args_json,
                "expectedValue": tc.expected_json,
                "actualValue": r.get("result_value"),
            })
        else:
            case_results.append({
                "index": tc.index,
                "status": r["status"],
                "passed": r["status"] == "accepted",
                "input": tc.input_data,
                "expectedOutput": tc.expected_output,
                "actualOutput": r.get("stdout", ""),
                "stderr": r.get("stderr", ""),
                "timeMs": r.get("time_ms", 0),
            })

    agg = aggregate_submission_results(public_cases, case_results)
    return {
        "problemId": str(prob.id),
        "language": language or prob.language,
        "mode": "run",
        "status": agg["status"],
        "passedCount": agg["passed_count"],
        "totalCount": agg["total_count"],
        "results": case_results,
        "totalMs": agg["total_ms"],
        "compileError": first_compile_error,
        "stderr": first_stderr or "",
    }


async def execute_submit_code(
    db: AsyncSession,
    problem_id: str,
    language: str,
    code: str,
    current_user: User,
) -> dict[str, Any]:
    """Execute code against all test cases (public + hidden) and record submission."""
    prob, test_cases = await get_problem_by_id_or_slug(db, problem_id)
    is_function = getattr(prob, "style", "legacy_stdin") == "function"
    fn_name = getattr(prob, "function_name", "solve") or "solve"
    ret_type = getattr(prob, "return_type", "int") or "int"

    case_results = []
    short_circuit_status: str | None = None
    first_compile_error: str | None = None
    tle_count = 0
    for tc in test_cases:
        if short_circuit_status is not None:
            r = {"status": short_circuit_status, "compile_error": first_compile_error, "time_ms": 0}
        elif is_function and tc.args_json is not None:
            r = execute_function_test_case(
                language=language or prob.language,
                code=code,
                function_name=fn_name,
                args=tc.args_json,
                expected_value=tc.expected_json,
                return_type=ret_type,
                time_limit_ms=tc.time_limit_ms,
            )
        else:
            r = execute_test_case(
                language=language or prob.language,
                code=code,
                input_data=tc.input_data,
                expected_output=tc.expected_output,
                sql_setup=tc.sql_setup,
                ignore_order=tc.ignore_order,
                time_limit_ms=tc.time_limit_ms,
            )
        if first_compile_error is None and r.get("compile_error"):
            first_compile_error = r.get("compile_error")
        if short_circuit_status is None:
            if r["status"] == "compile_error":
                short_circuit_status = "compile_error"
            elif r["status"] == "time_limit":
                tle_count += 1
                if tle_count >= 2:
                    short_circuit_status = "time_limit"
        is_passed = r["status"] == "accepted"

        # PRIVACY INVARIANT: Hide input & expected & actual outputs for hidden test cases
        if tc.is_hidden and current_user.role == "student":
            case_results.append(
                {
                    "index": tc.index,
                    "status": r["status"],
                    "passed": is_passed,
                    "input": "*",
                    "expectedOutput": "*",
                    "actualOutput": "*",
                    "timeMs": r.get("time_ms", 0),
                    "isHidden": True,
                }
            )
        else:
            import json as _json
            if is_function and tc.args_json is not None:
                case_results.append(
                    {
                        "index": tc.index,
                        "status": r["status"],
                        "passed": is_passed,
                        "input": _json.dumps(tc.args_json, ensure_ascii=False),
                        "expectedOutput": _json.dumps(tc.expected_json, ensure_ascii=False) if tc.expected_json is not None else "",
                        "actualOutput": _json.dumps(r.get("result_value"), ensure_ascii=False) if r.get("result_value") is not None else "",
                        "stdout": r.get("stdout", ""),
                        "timeMs": r.get("time_ms", 0),
                        "isHidden": tc.is_hidden,
                        "wrongAnswerDetail": r.get("wrong_answer_detail", ""),
                    }
                )
            else:
                case_results.append(
                    {
                        "index": tc.index,
                        "status": r["status"],
                        "passed": is_passed,
                        "input": tc.input_data,
                        "expectedOutput": tc.expected_output,
                        "actualOutput": r.get("stdout", ""),
                        "timeMs": r.get("time_ms", 0),
                        "isHidden": tc.is_hidden,
                    }
                )

    agg = aggregate_submission_results(test_cases, case_results)

    # Check if student already solved this problem before saving new submission
    already_solved = False
    if agg["status"] == "accepted":
        prev_acc = await db.scalar(
            select(CodeSubmissionRecord.id)
            .where(
                CodeSubmissionRecord.problem_id == prob.id,
                CodeSubmissionRecord.user_id == current_user.id,
                CodeSubmissionRecord.status == "accepted",
            )
            .limit(1)
        )
        already_solved = prev_acc is not None

    # Save CodeSubmissionRecord
    sub = CodeSubmissionRecord(
        id=uuid.uuid4(),
        problem_id=prob.id,
        user_id=current_user.id,
        language=language or prob.language,
        code=code,
        status=agg["status"],
        passed_count=agg["passed_count"],
        total_count=agg["total_count"],
        score=agg["score"],
        max_score=agg["max_score"],
        total_ms=agg["total_ms"],
        max_memory_kb=agg["max_memory_kb"],
        compile_error=case_results[0].get("compileError") if case_results else None,
        stdout=None,
        stderr=None,
        results=case_results,
        is_sample=False,
    )
    db.add(sub)
    await db.flush()
    await db.refresh(sub)

    if agg["status"] == "accepted" and not already_solved:
        from app.services.xp import award_xp
        diff_xp = {"easy": 25, "medium": 50, "hard": 100}.get(prob.difficulty or "easy", 25)
        await award_xp(
            db,
            current_user,
            "code_accepted",
            event_id=f"code_accepted:{prob.id}",
            points_override=diff_xp,
            reason=f"Hoàn thành bài code {prob.slug} ({prob.difficulty})",
        )

    return {
        "id": str(sub.id),
        "problemId": str(prob.id),
        "status": sub.status,
        "score": sub.score,
        "maxScore": sub.max_score,
        "passedCount": sub.passed_count,
        "totalCount": sub.total_count,
        "totalMs": sub.total_ms,
        "results": sub.results,
        "submittedAt": sub.submitted_at.isoformat(),
    }


async def unlock_problem_hint(
    db: AsyncSession,
    problem_id: str,
    level: int,
    current_user: User,
) -> dict[str, Any]:
    """Tiered hint unlock logic (level 1 -> level 2 -> solution)."""
    prob, _ = await get_problem_by_id_or_slug(db, problem_id)

    # Check already unlocked
    existing = await db.scalar(
        select(CodeHintUsageRecord).where(
            CodeHintUsageRecord.problem_id == prob.id,
            CodeHintUsageRecord.user_id == current_user.id,
            CodeHintUsageRecord.level == level,
        )
    )
    if existing:
        return {
            "status": "already-unlocked",
            "level": level,
            "unlockedAt": existing.unlocked_at.isoformat(),
        }

    # Tier condition: level 2 requires level 1
    if level == 2:
        h1 = await db.scalar(
            select(CodeHintUsageRecord).where(
                CodeHintUsageRecord.problem_id == prob.id,
                CodeHintUsageRecord.user_id == current_user.id,
                CodeHintUsageRecord.level == 1,
            )
        )
        if not h1:
            raise HTTPException(status_code=400, detail="Cần mở Gợi ý 1 trước khi mở Gợi ý 2.")

    # Tier condition: level 3 (solution) requires level 2 AND at least 2 submissions
    if level == 3:
        h2 = await db.scalar(
            select(CodeHintUsageRecord).where(
                CodeHintUsageRecord.problem_id == prob.id,
                CodeHintUsageRecord.user_id == current_user.id,
                CodeHintUsageRecord.level == 2,
            )
        )
        if not h2:
            raise HTTPException(status_code=400, detail="Cần mở Gợi ý 2 trước khi xem lời giải.")

        sub_count = (
            await db.scalar(
                select(func.count(CodeSubmissionRecord.id)).where(
                    CodeSubmissionRecord.problem_id == prob.id,
                    CodeSubmissionRecord.user_id == current_user.id,
                )
            )
        ) or 0
        if sub_count < 2:
            raise HTTPException(
                status_code=400,
                detail=f"Cần nộp bài ít nhất 2 lần trước khi mở lời giải (hiện có {sub_count} lần nộp).",
            )

    rec = CodeHintUsageRecord(
        id=uuid.uuid4(),
        problem_id=prob.id,
        user_id=current_user.id,
        level=level,
    )
    db.add(rec)
    await db.flush()
    await db.refresh(rec)

    return {
        "status": "unlocked",
        "level": level,
        "unlockedAt": rec.unlocked_at.isoformat(),
    }


async def get_problem_solution(
    db: AsyncSession,
    problem_id: str,
    current_user: User,
) -> dict[str, Any]:
    """Retrieve solution if permitted (teacher/admin, or student who accepted, or unlocked level 3)."""
    prob, _ = await get_problem_by_id_or_slug(db, problem_id)

    if current_user.role in {"teacher", "admin"}:
        return {
            "solutionCode": prob.solution_code or "",
            "solutionApproach": prob.solution_approach or "",
            "allowed": True,
        }

    # Student check: is accepted?
    has_accepted = await db.scalar(
        select(CodeSubmissionRecord.id).where(
            CodeSubmissionRecord.problem_id == prob.id,
            CodeSubmissionRecord.user_id == current_user.id,
            CodeSubmissionRecord.status == "accepted",
        )
    )
    # Student check: unlocked level 3 hint?
    has_unlocked = await db.scalar(
        select(CodeHintUsageRecord.id).where(
            CodeHintUsageRecord.problem_id == prob.id,
            CodeHintUsageRecord.user_id == current_user.id,
            CodeHintUsageRecord.level == 3,
        )
    )

    if not has_accepted and not has_unlocked:
        raise HTTPException(
            status_code=403,
            detail="Bạn chưa đủ điều kiện xem lời giải (cần đạt bài toán hoặc mở gợi ý mức 3).",
        )

    return {
        "solutionCode": prob.solution_code or "",
        "solutionApproach": prob.solution_approach or "",
        "allowed": True,
    }


SHARED_AI_EXPLAIN_CACHE: dict[str, dict[str, Any]] = {}


async def generate_ai_code_explanation(
    db: AsyncSession,
    problem_id: str,
    language: str,
    code: str,
    error_output: str,
    confirm_cost: bool,
    current_user: User,
) -> dict[str, Any]:
    """Generate educational AI explanation for runtime/syntax error without full solution."""
    _ = code
    if not confirm_cost:
        raise HTTPException(status_code=400, detail="Cần xác nhận chi phí AI (confirmCost: true).")

    prob, _ = await get_problem_by_id_or_slug(db, problem_id)

    today_vn = datetime.now(UTC).strftime("%Y-%m-%d")
    quota = await db.scalar(
        select(AiQuotaUsage).where(
            AiQuotaUsage.user_id == current_user.id, AiQuotaUsage.date == today_vn
        )
    )
    current_used = quota.used if quota else 0

    cache_hash = hashlib.sha256(
        f"{language}:{error_output.strip()}:{prob.id}".encode()
    ).hexdigest()[:16]

    # Shared cache: identical error on same problem uses shared cache without quota deduction
    if cache_hash in SHARED_AI_EXPLAIN_CACHE:
        cached = SHARED_AI_EXPLAIN_CACHE[cache_hash]
        return {
            "problemId": str(prob.id),
            "explanation": cached["explanation"],
            "guidance": cached["guidance"],
            "quotaRemaining": max(0, 30 - current_used),
            "cacheId": cache_hash,
            "fromCache": True,
            "isCached": True,
        }

    # If live LLM is required and no keys configured -> 503 LLM_NOT_CONFIGURED
    if (
        os.getenv("REQUIRE_LLM_KEY") == "true"
        and not os.getenv("GEMINI_API_KEY")
        and not os.getenv("OPENAI_API_KEY")
    ):
        raise HTTPException(
            status_code=503,
            detail="LLM_NOT_CONFIGURED: Mô hình AI chưa được cấu hình khoá API.",
        )

    # Deduct 1 AI quota
    if not quota:
        quota = AiQuotaUsage(user_id=current_user.id, date=today_vn, used=1)
        db.add(quota)
    else:
        if quota.used >= 30:
            raise HTTPException(
                status_code=429, detail="Bạn đã dùng hết hạn mức AI trong ngày (30 lượt)."
            )
        quota.used += 1

    await db.flush()

    # Rule-based educational advice
    advice = "Lỗi phát sinh do dữ liệu đầu vào hoặc con trỏ rỗng."
    if "SyntaxError" in error_output or "cú pháp" in error_output.lower():
        advice = (
            "Hãy kiểm tra lại dấu ngoặc tròn/ngoặc nhọn và dấu hai chấm ':' "
            "ở cuối dòng lệnh điều kiện/hàm."
        )
    elif "ZeroDivision" in error_output:
        advice = "Chú ý trường hợp chia cho 0 khi mẫu số bằng 0. Cần thêm câu lệnh kiểm tra if divisor != 0."
    elif "IndexError" in error_output or "out of range" in error_output:
        advice = "Truy cập phần tử vượt quá kích thước mảng. Chú ý chỉ số chạy từ 0 đến N-1."
    elif "Time limit" in error_output or "time_limit" in error_output:
        advice = (
            "Độ phức tạp thuật toán quá lớn hoặc có vòng lặp vô hạn. "
            "Hãy cân nhắc cấu trúc dữ liệu tối ưu hơn (O(N) thay vì O(N^2))."
        )

    res = {
        "problemId": str(prob.id),
        "explanation": f"Phân tích lỗi ({language}): {advice}",
        "guidance": "Gợi ý sửa: Hãy thử in biến trung gian bằng lệnh in hoặc kiểm tra lại điều kiện biên trước khi nộp lại.",
        "quotaRemaining": max(0, 30 - quota.used),
        "cacheId": cache_hash,
        "fromCache": False,
        "isCached": False,
    }
    SHARED_AI_EXPLAIN_CACHE[cache_hash] = res
    return res
