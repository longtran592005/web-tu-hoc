"""CUR-13 A3: University Curriculum (CTĐT) endpoints (/programs, /me/program)."""

from __future__ import annotations

import io
import tempfile
import uuid
import xml.etree.ElementTree as ET
import zipfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select

from app.api.deps import DB, CurrentUser
from app.api.v1.curriculum import get_teacher_allowed_modules
from app.core.search_utils import normalize_vn
from app.models.curriculum import (
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumUserItemProgress,
    CurriculumWeekItem,
)
from app.models.models import AuditLog
from app.models.program import (
    Program,
    ProgramCourse,
    ProgramCourseModule,
    ProgramElectiveGroup,
    ProgramPrerequisite,
    ProgramVersion,
    StudentElectiveChoice,
    StudentProgramEnrollment,
)


def ok(data: Any) -> dict[str, Any]:
    return {"success": True, "data": data}

router = APIRouter(tags=["programs"])


class EnrollProgramPayload(BaseModel):
    programCode: str = Field(default="dhtb-cntt", min_length=1, max_length=64)
    cohort: str | None = None
    learningMode: str = Field(default="ctdt", pattern="^(ctdt|track|both)$")
    startSemester: int = Field(default=1, ge=1, le=12)
    currentSemester: int | None = Field(default=None, ge=1, le=12)


class ElectiveChoicePayload(BaseModel):
    programCode: str = Field(default="dhtb-cntt", min_length=1, max_length=64)
    groupId: str
    courseIds: list[str]


def _infer_semester_from_code(student_code: str | None) -> int:
    if not student_code or len(student_code) < 2 or not student_code[:2].isdigit():
        return 1
    entry_year = 2000 + int(student_code[:2])
    now = datetime.now(UTC)
    years_elapsed = max(0, now.year - entry_year)
    # Academic year starts ~September: Aug-Dec = odd semester, Jan-Jul = even semester
    sem = years_elapsed * 2 + (1 if now.month >= 8 else 0)
    return max(1, min(8, sem))


async def _load_program_or_404(db: DB, code: str) -> Program:
    prog = await db.scalar(select(Program).where(Program.code == code))
    if prog is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Không tìm thấy chương trình đào tạo '{code}'.")
    return prog


async def _build_course_maps(
    db: DB, program_id: uuid.UUID
) -> tuple[list[ProgramCourse], dict[uuid.UUID, list[str]], dict[uuid.UUID, list[dict[str, Any]]], dict[uuid.UUID, ProgramElectiveGroup]]:
    courses = (
        await db.scalars(
            select(ProgramCourse)
            .where(ProgramCourse.program_id == program_id, ProgramCourse.is_in_scope.is_(True))
            .order_by(ProgramCourse.semester_suggested.asc().nullslast(), ProgramCourse.ord.asc())
        )
    ).all()
    all_courses = (
        await db.scalars(select(ProgramCourse).where(ProgramCourse.program_id == program_id))
    ).all()
    id_to_code = {c.id: c.course_code for c in all_courses}

    c_ids = [c.id for c in courses]
    prereq_map: dict[uuid.UUID, list[str]] = {cid: [] for cid in c_ids}
    module_map: dict[uuid.UUID, list[dict[str, Any]]] = {cid: [] for cid in c_ids}

    if c_ids:
        prereqs = (await db.scalars(select(ProgramPrerequisite).where(ProgramPrerequisite.course_id.in_(c_ids)))).all()
        for p in prereqs:
            req_code = id_to_code.get(p.requires_course_id)
            if req_code:
                prereq_map[p.course_id].append(req_code)

        mods = (await db.scalars(select(ProgramCourseModule).where(ProgramCourseModule.course_id.in_(c_ids)))).all()
        for m in mods:
            module_map[m.course_id].append({"moduleCode": m.module_code, "coverage": m.coverage, "note": m.note})

    groups = (await db.scalars(select(ProgramElectiveGroup).where(ProgramElectiveGroup.program_id == program_id))).all()
    grp_map = {g.id: g for g in groups}
    return list(courses), prereq_map, module_map, grp_map


def _serialize_course(
    c: ProgramCourse,
    prereq_map: dict[uuid.UUID, list[str]],
    module_map: dict[uuid.UUID, list[dict[str, Any]]],
    grp_map: dict[uuid.UUID, ProgramElectiveGroup],
) -> dict[str, Any]:
    grp = grp_map.get(c.elective_group_id) if c.elective_group_id else None
    mods = module_map.get(c.id, [])
    has_material = any(m["coverage"] in {"full", "partial"} for m in mods)
    return {
        "id": str(c.id),
        "courseCode": c.course_code,
        "nameVi": c.name_vi,
        "nameEn": c.name_en,
        "creditsTotal": c.credits_total,
        "creditsTheory": c.credits_theory,
        "creditsPractice": c.credits_practice,
        "creditsSelf": c.credits_self,
        "block": c.block,
        "requirement": c.requirement,
        "electiveGroupId": str(c.elective_group_id) if c.elective_group_id else None,
        "electiveGroupCode": grp.code if grp else None,
        "semesterSuggested": c.semester_suggested,
        "isInScope": c.is_in_scope,
        "isOptionalScope": c.is_optional_scope,
        "ord": c.ord,
        "sourceNote": c.source_note,
        "prerequisites": prereq_map.get(c.id, []),
        "modules": mods,
        "contentStatus": "ready" if has_material else "pending",
        "contentBadge": None if has_material else "Đang bổ sung",
    }


@router.get("/programs")
async def list_programs(db: DB, _current_user: CurrentUser) -> dict[str, Any]:
    programs = (
        await db.scalars(select(Program).where(Program.status == "published").order_by(Program.code.asc()))
    ).all()
    items = []
    for p in programs:
        in_scope_courses = (
            await db.scalars(
                select(ProgramCourse).where(ProgramCourse.program_id == p.id, ProgramCourse.is_in_scope.is_(True))
            )
        ).all()
        items.append(
            {
                "id": str(p.id),
                "code": p.code,
                "nameVi": p.name_vi,
                "nameEn": p.name_en,
                "institution": p.institution,
                "major": p.major,
                "version": p.version,
                "appliesToCohorts": p.applies_to_cohorts,
                "status": p.status,
                "sourceNote": p.source_note,
                "inScopeCount": len(in_scope_courses),
            }
        )
    return ok(items)


@router.get("/programs/{code}")
async def get_program_detail(
    code: str,
    db: DB,
    _current_user: CurrentUser,
    q: str | None = Query(default=None),
) -> dict[str, Any]:
    prog = await _load_program_or_404(db, code)
    if prog.status != "published" and _current_user.role not in {"admin", "teacher"}:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chương trình đào tạo chưa được xuất bản.")

    courses, prereq_map, module_map, grp_map = await _build_course_maps(db, prog.id)
    if q and q.strip():
        qn = normalize_vn(q)
        courses = [
            c
            for c in courses
            if qn in normalize_vn(c.name_vi)
            or qn in normalize_vn(c.name_en or "")
            or qn in normalize_vn(c.course_code)
        ]

    return ok(
        {
            "id": str(prog.id),
            "code": prog.code,
            "nameVi": prog.name_vi,
            "nameEn": prog.name_en,
            "institution": prog.institution,
            "major": prog.major,
            "version": prog.version,
            "appliesToCohorts": prog.applies_to_cohorts,
            "status": prog.status,
            "sourceNote": prog.source_note,
            "electiveGroups": [
                {
                    "id": str(g.id),
                    "code": g.code,
                    "name": g.name,
                    "pickCount": g.pick_count,
                    "creditsMin": g.credits_min,
                    "creditsMax": g.credits_max,
                    "note": g.note,
                }
                for g in grp_map.values()
            ],
            "courses": [_serialize_course(c, prereq_map, module_map, grp_map) for c in courses],
        }
    )


@router.get("/programs/{code}/graph")
async def get_program_graph(code: str, db: DB, _current_user: CurrentUser) -> dict[str, Any]:
    prog = await _load_program_or_404(db, code)
    courses, prereq_map, module_map, _grp_map = await _build_course_maps(db, prog.id)
    in_codes = {c.course_code for c in courses}

    nodes = []
    edges = []
    for c in courses:
        mods = module_map.get(c.id, [])
        nodes.append(
            {
                "id": c.course_code,
                "courseId": str(c.id),
                "label": c.name_vi,
                "credits": c.credits_total,
                "semester": c.semester_suggested or 8,
                "block": c.block,
                "requirement": c.requirement,
                "isSharedWithTrack": len(mods) > 0,
                "moduleCodes": [m["moduleCode"] for m in mods],
            }
        )
        for req_code in prereq_map.get(c.id, []):
            if req_code in in_codes:
                edges.append({"source": req_code, "target": c.course_code, "kind": "prerequisite"})

    return ok({"programCode": prog.code, "nodes": nodes, "edges": edges})


@router.get("/me/program")
async def get_my_program(db: DB, current_user: CurrentUser) -> dict[str, Any]:
    enr = await db.scalar(
        select(StudentProgramEnrollment).where(StudentProgramEnrollment.user_id == current_user.id)
    )
    if enr is None:
        return ok(
            {
                "enrolled": False,
                "suggestedSemester": _infer_semester_from_code(current_user.student_code),
                "enrollment": None,
            }
        )
    prog = await db.get(Program, enr.program_id)
    return ok(
        {
            "enrolled": True,
            "suggestedSemester": _infer_semester_from_code(current_user.student_code),
            "enrollment": {
                "id": str(enr.id),
                "programId": str(enr.program_id),
                "programCode": prog.code if prog else "dhtb-cntt",
                "programName": prog.name_vi if prog else "",
                "cohort": enr.cohort,
                "learningMode": enr.learning_mode,
                "startSemester": enr.start_semester,
                "currentSemester": enr.current_semester,
                "status": enr.status,
            },
        }
    )


@router.post("/me/program")
async def enroll_my_program(payload: EnrollProgramPayload, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    prog = await _load_program_or_404(db, payload.programCode)
    inferred_sem = payload.currentSemester or _infer_semester_from_code(current_user.student_code)
    enr = await db.scalar(
        select(StudentProgramEnrollment).where(
            StudentProgramEnrollment.user_id == current_user.id,
            StudentProgramEnrollment.program_id == prog.id,
        )
    )
    if enr is None:
        enr = StudentProgramEnrollment(
            id=uuid.uuid4(),
            user_id=current_user.id,
            program_id=prog.id,
            cohort=payload.cohort,
            learning_mode=payload.learningMode,
            start_semester=payload.startSemester,
            current_semester=inferred_sem,
            status="active",
        )
        db.add(enr)
    else:
        enr.cohort = payload.cohort or enr.cohort
        enr.learning_mode = payload.learningMode
        enr.start_semester = payload.startSemester
        enr.current_semester = inferred_sem
        enr.status = "active"
    await db.commit()
    await db.refresh(enr)
    return ok(
        {
            "id": str(enr.id),
            "programCode": prog.code,
            "cohort": enr.cohort,
            "learningMode": enr.learning_mode,
            "startSemester": enr.start_semester,
            "currentSemester": enr.current_semester,
            "status": enr.status,
        }
    )


@router.get("/me/program/electives")
async def get_my_electives(
    db: DB,
    current_user: CurrentUser,
    programCode: str = Query(default="dhtb-cntt"),
) -> dict[str, Any]:
    prog = await _load_program_or_404(db, programCode)
    groups = (
        await db.scalars(select(ProgramElectiveGroup).where(ProgramElectiveGroup.program_id == prog.id))
    ).all()
    choices = (
        await db.scalars(select(StudentElectiveChoice).where(StudentElectiveChoice.user_id == current_user.id))
    ).all()
    by_group: dict[uuid.UUID, list[str]] = {}
    for ch in choices:
        by_group.setdefault(ch.group_id, []).append(str(ch.course_id))

    return ok(
        [
            {
                "groupId": str(g.id),
                "code": g.code,
                "name": g.name,
                "pickCount": g.pick_count,
                "creditsMin": g.credits_min,
                "creditsMax": g.credits_max,
                "note": g.note,
                "selectedCourseIds": by_group.get(g.id, []),
            }
            for g in groups
        ]
    )


@router.put("/me/program/electives")
async def update_my_electives(payload: ElectiveChoicePayload, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    prog = await _load_program_or_404(db, payload.programCode)
    try:
        grp_uuid = uuid.UUID(payload.groupId)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="groupId không hợp lệ.") from exc

    grp = await db.get(ProgramElectiveGroup, grp_uuid)
    if grp is None or grp.program_id != prog.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy nhóm tự chọn.")

    unique_ids = list(dict.fromkeys(payload.courseIds))
    try:
        course_uuids = [uuid.UUID(cid) for cid in unique_ids]
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Danh sách courseIds chứa mã không hợp lệ.") from exc

    courses = (
        await db.scalars(
            select(ProgramCourse).where(
                ProgramCourse.id.in_(course_uuids),
                ProgramCourse.program_id == prog.id,
                ProgramCourse.elective_group_id == grp.id,
                ProgramCourse.is_in_scope.is_(True),
            )
        )
    ).all() if course_uuids else []

    if len(courses) != len(course_uuids):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Có học phần không thuộc nhóm tự chọn này hoặc nằm ngoài phạm vi.",
        )

    if len(courses) != grp.pick_count:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Nhóm '{grp.name}' yêu cầu chọn đúng {grp.pick_count} học phần (hiện chọn {len(courses)}).",
        )

    total_credits = sum(c.credits_total for c in courses)
    if total_credits < grp.credits_min or total_credits > grp.credits_max:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Tổng tín chỉ tự chọn ({total_credits}) phải nằm trong khoảng {grp.credits_min}-{grp.credits_max} tín chỉ.",
        )

    await db.execute(
        delete(StudentElectiveChoice).where(
            StudentElectiveChoice.user_id == current_user.id,
            StudentElectiveChoice.group_id == grp.id,
        )
    )
    for c in courses:
        db.add(
            StudentElectiveChoice(
                id=uuid.uuid4(),
                user_id=current_user.id,
                group_id=grp.id,
                course_id=c.id,
            )
        )
    await db.commit()
    return ok(
        {
            "groupId": str(grp.id),
            "selectedCourseIds": [str(c.id) for c in courses],
            "totalCredits": total_credits,
        }
    )


@router.get("/me/program/progress")
async def get_my_program_progress(
    db: DB,
    current_user: CurrentUser,
    programCode: str = Query(default="dhtb-cntt"),
) -> dict[str, Any]:
    prog = await _load_program_or_404(db, programCode)
    courses, prereq_map, module_map, grp_map = await _build_course_maps(db, prog.id)

    choices = (
        await db.scalars(select(StudentElectiveChoice).where(StudentElectiveChoice.user_id == current_user.id))
    ).all()
    chosen_ids = {ch.course_id for ch in choices}

    # Compute module completion from CurriculumUserItemProgress (shared between H1 and H2, never double-counted)
    all_mod_codes = {m["moduleCode"] for mods in module_map.values() for m in mods}
    module_progress: dict[str, float] = {}
    if all_mod_codes:
        mods_db = (await db.scalars(select(CurriculumModule).where(CurriculumModule.code.in_(all_mod_codes)))).all()
        mod_id_by_code = {m.code: m.id for m in mods_db}
        mod_ids = list(mod_id_by_code.values())
        if mod_ids:
            weeks = (await db.scalars(select(CurriculumModuleWeek).where(CurriculumModuleWeek.module_id.in_(mod_ids)))).all()
            week_to_mod = {w.id: w.module_id for w in weeks}
            week_ids = list(week_to_mod.keys())
            items = (await db.scalars(select(CurriculumWeekItem).where(CurriculumWeekItem.week_id.in_(week_ids)))).all() if week_ids else []
            item_ids = [it.id for it in items]
            done_ids = set(
                (
                    await db.scalars(
                        select(CurriculumUserItemProgress.item_id).where(
                            CurriculumUserItemProgress.user_id == current_user.id,
                            CurriculumUserItemProgress.item_id.in_(item_ids),
                            CurriculumUserItemProgress.status == "completed",
                        )
                    )
                ).all()
            ) if item_ids else set()

            mod_totals: dict[uuid.UUID, int] = {}
            mod_done: dict[uuid.UUID, int] = {}
            for it in items:
                mid = week_to_mod.get(it.week_id)
                if mid:
                    mod_totals[mid] = mod_totals.get(mid, 0) + 1
                    if it.id in done_ids:
                        mod_done[mid] = mod_done.get(mid, 0) + 1
            for code_m, mid in mod_id_by_code.items():
                tot = mod_totals.get(mid, 0)
                module_progress[code_m] = round((mod_done.get(mid, 0) / tot) * 100.0, 1) if tot > 0 else 0.0

    completed_codes: set[str] = set()
    course_rows = []
    for c in courses:
        mods = module_map.get(c.id, [])
        pct = 0.0
        if mods:
            pct = round(sum(module_progress.get(m["moduleCode"], 0.0) for m in mods) / len(mods), 1)
        is_completed = pct >= 100.0
        if is_completed:
            completed_codes.add(c.course_code)
        course_rows.append((c, pct, is_completed))

    total_credits = 0
    completed_credits = 0
    by_semester: dict[int, dict[str, Any]] = {}
    course_progress_list = []

    for c, pct, is_completed in course_rows:
        # Count required/graduation/chosen-elective credits once (do not double-count alternative or unchosen electives)
        counts_toward_total = c.requirement in {"required", "graduation"} or (
            c.requirement == "elective" and c.id in chosen_ids
        )
        if counts_toward_total and not c.is_optional_scope:
            total_credits += c.credits_total
            if is_completed:
                completed_credits += c.credits_total

        sem = c.semester_suggested or 8
        sem_bucket = by_semester.setdefault(sem, {"semester": sem, "totalCredits": 0, "completedCredits": 0, "courseCount": 0})
        sem_bucket["courseCount"] += 1
        if counts_toward_total and not c.is_optional_scope:
            sem_bucket["totalCredits"] += c.credits_total
            if is_completed:
                sem_bucket["completedCredits"] += c.credits_total

        unmet = [rc for rc in prereq_map.get(c.id, []) if rc not in completed_codes]
        course_progress_list.append(
            {
                "courseCode": c.course_code,
                "nameVi": c.name_vi,
                "creditsTotal": c.credits_total,
                "semesterSuggested": sem,
                "progressPct": pct,
                "completed": is_completed,
                "unmetPrerequisites": unmet,
                "prerequisiteWarning": f"Chưa hoàn thành tiên quyết: {', '.join(unmet)}" if unmet else None,
            }
        )

    return ok(
        {
            "programCode": prog.code,
            "totalCredits": total_credits,
            "completedCredits": completed_credits,
            "progressPct": round((completed_credits / total_credits) * 100.0, 1) if total_credits > 0 else 0.0,
            "bySemester": [by_semester[k] for k in sorted(by_semester)],
            "courses": course_progress_list,
        "electiveGroupCount": len(grp_map),
        }
    )


# ========================= CUR-13 PHASE D: ADMIN & TEACHER EDITOR =========================


class CourseModuleLinkPayload(BaseModel):
    moduleCode: str = Field(min_length=1, max_length=64)
    coverage: str = Field(default="full", pattern="^(full|partial|none)$")
    note: str | None = None


class AdminCourseUpdatePayload(BaseModel):
    nameVi: str | None = Field(default=None, min_length=1, max_length=255)
    nameEn: str | None = None
    semesterSuggested: int | None = Field(default=None, ge=1, le=12)
    creditsTotal: int | None = Field(default=None, ge=0, le=30)
    creditsTheory: int | None = Field(default=None, ge=0, le=30)
    creditsPractice: int | None = Field(default=None, ge=0, le=30)
    creditsSelf: int | None = Field(default=None, ge=0, le=30)
    requirement: str | None = Field(default=None, pattern="^(required|elective|alternative|graduation)$")
    electiveGroupId: str | None = None
    isInScope: bool | None = None
    isOptionalScope: bool | None = None
    excludeReason: str | None = None
    prerequisiteCodes: list[str] | None = None
    modules: list[CourseModuleLinkPayload] | None = None


class AdminElectiveGroupUpdatePayload(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    pickCount: int | None = Field(default=None, ge=1, le=20)
    creditsMin: int | None = Field(default=None, ge=0, le=60)
    creditsMax: int | None = Field(default=None, ge=0, le=60)
    note: str | None = None


class AdminPublishPayload(BaseModel):
    note: str | None = None


def _require_admin(user: CurrentUser) -> None:
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ quản trị viên mới có quyền thực hiện thao tác này trên CTĐT.",
        )


def _require_admin_or_teacher(user: CurrentUser) -> None:
    if user.role not in {"admin", "teacher"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sinh viên không có quyền chỉnh sửa chương trình đào tạo.",
        )


def _has_prereq_cycle(
    course_code: str,
    new_prereqs: list[str],
    all_edges: dict[str, list[str]],
) -> bool:
    graph = {k: list(v) for k, v in all_edges.items()}
    graph[course_code] = list(new_prereqs)
    visiting: set[str] = set()
    visited: set[str] = set()

    def dfs(node: str) -> bool:
        if node in visiting:
            return True
        if node in visited:
            return False
        visiting.add(node)
        for nxt in graph.get(node, []):
            if dfs(nxt):
                return True
        visiting.remove(node)
        visited.add(node)
        return False

    return any(dfs(n) for n in graph)


async def _teacher_allowed_set(db: DB, user: CurrentUser) -> set[str]:
    if user.role == "admin":
        return {"*"}
    return await get_teacher_allowed_modules(user.id, db)


def _serialize_admin_course(
    c: ProgramCourse,
    prereq_map: dict[uuid.UUID, list[str]],
    module_map: dict[uuid.UUID, list[dict[str, Any]]],
    grp_map: dict[uuid.UUID, ProgramElectiveGroup],
    can_edit: bool,
) -> dict[str, Any]:
    data = _serialize_course(c, prereq_map, module_map, grp_map)
    data["isInScope"] = c.is_in_scope
    data["excludeReason"] = c.exclude_reason
    data["canEdit"] = can_edit
    return data


async def _load_full_program_payload(db: DB, prog: Program, user: CurrentUser) -> dict[str, Any]:
    all_courses = (
        await db.scalars(
            select(ProgramCourse)
            .where(ProgramCourse.program_id == prog.id)
            .order_by(ProgramCourse.ord.asc())
        )
    ).all()
    id_to_code = {c.id: c.course_code for c in all_courses}
    c_ids = [c.id for c in all_courses]
    prereq_map: dict[uuid.UUID, list[str]] = {cid: [] for cid in c_ids}
    module_map: dict[uuid.UUID, list[dict[str, Any]]] = {cid: [] for cid in c_ids}

    if c_ids:
        prereqs = (await db.scalars(select(ProgramPrerequisite).where(ProgramPrerequisite.course_id.in_(c_ids)))).all()
        for p in prereqs:
            req_code = id_to_code.get(p.requires_course_id)
            if req_code:
                prereq_map[p.course_id].append(req_code)

        mods = (await db.scalars(select(ProgramCourseModule).where(ProgramCourseModule.course_id.in_(c_ids)))).all()
        for m in mods:
            module_map[m.course_id].append({"moduleCode": m.module_code, "coverage": m.coverage, "note": m.note})

    groups = (await db.scalars(select(ProgramElectiveGroup).where(ProgramElectiveGroup.program_id == prog.id))).all()
    grp_map = {g.id: g for g in groups}

    allowed = await _teacher_allowed_set(db, user)
    is_admin = user.role == "admin"

    courses_out = []
    for c in all_courses:
        if not is_admin and not c.is_in_scope:
            continue
        mods = module_map.get(c.id, [])
        can_edit = is_admin or (
            c.course_code.upper() in allowed
            or any(m["moduleCode"].upper() in allowed for m in mods)
        )
        courses_out.append(_serialize_admin_course(c, prereq_map, module_map, grp_map, can_edit))

    versions = (
        await db.scalars(
            select(ProgramVersion)
            .where(ProgramVersion.program_id == prog.id)
            .order_by(ProgramVersion.version.desc())
        )
    ).all()

    return {
        "id": str(prog.id),
        "code": prog.code,
        "nameVi": prog.name_vi,
        "nameEn": prog.name_en,
        "institution": prog.institution,
        "major": prog.major,
        "version": prog.version,
        "appliesToCohorts": prog.applies_to_cohorts,
        "status": prog.status,
        "sourceNote": prog.source_note,
        "electiveGroups": [
            {
                "id": str(g.id),
                "code": g.code,
                "name": g.name,
                "pickCount": g.pick_count,
                "creditsMin": g.credits_min,
                "creditsMax": g.credits_max,
                "note": g.note,
            }
            for g in groups
        ],
        "courses": courses_out,
        "versions": [
            {
                "id": str(v.id),
                "version": v.version,
                "note": v.note,
                "createdAt": v.created_at.isoformat() if v.created_at else None,
            }
            for v in versions
        ],
    }


async def _update_program_course_impl(
    code: str,
    course_id: str,
    payload: AdminCourseUpdatePayload,
    db: DB,
    current_user: CurrentUser,
    *,
    allow_teacher: bool,
) -> dict[str, Any]:
    if allow_teacher:
        _require_admin_or_teacher(current_user)
    else:
        _require_admin(current_user)

    prog = await _load_program_or_404(db, code)
    try:
        cid = uuid.UUID(course_id)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ID học phần không hợp lệ.") from err

    course = await db.scalar(
        select(ProgramCourse).where(ProgramCourse.id == cid, ProgramCourse.program_id == prog.id)
    )
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy học phần trong CTĐT.")

    if current_user.role == "teacher":
        allowed = await _teacher_allowed_set(db, current_user)
        mods = (await db.scalars(select(ProgramCourseModule).where(ProgramCourseModule.course_id == course.id))).all()
        can_edit = course.course_code.upper() in allowed or any(m.module_code.upper() in allowed for m in mods)
        if not can_edit:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Giảng viên chỉ được chỉnh sửa học phần CTĐT thuộc môn được phân công.",
            )

    if payload.nameVi is not None:
        course.name_vi = payload.nameVi.strip()
    if payload.nameEn is not None:
        course.name_en = payload.nameEn.strip() or None
    if payload.semesterSuggested is not None:
        course.semester_suggested = payload.semesterSuggested
    if payload.creditsTotal is not None:
        course.credits_total = payload.creditsTotal
    if payload.creditsTheory is not None:
        course.credits_theory = payload.creditsTheory
    if payload.creditsPractice is not None:
        course.credits_practice = payload.creditsPractice
    if payload.creditsSelf is not None:
        course.credits_self = payload.creditsSelf
    if payload.requirement is not None:
        course.requirement = payload.requirement
    if payload.electiveGroupId is not None:
        if payload.electiveGroupId == "":
            course.elective_group_id = None
        else:
            try:
                gid = uuid.UUID(payload.electiveGroupId)
            except ValueError as err:
                raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="electiveGroupId không hợp lệ.") from err
            grp = await db.scalar(select(ProgramElectiveGroup).where(ProgramElectiveGroup.id == gid, ProgramElectiveGroup.program_id == prog.id))
            if grp is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy nhóm tự chọn.")
            course.elective_group_id = gid
    if payload.isInScope is not None:
        if not payload.isInScope and not (payload.excludeReason or course.exclude_reason):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Cần ghi rõ lý do loại khỏi phạm vi hiển thị (excludeReason).",
            )
        course.is_in_scope = payload.isInScope
    if payload.isOptionalScope is not None:
        course.is_optional_scope = payload.isOptionalScope
    if payload.excludeReason is not None:
        course.exclude_reason = payload.excludeReason.strip() or None

    if payload.prerequisiteCodes is not None:
        all_courses = (await db.scalars(select(ProgramCourse).where(ProgramCourse.program_id == prog.id))).all()
        by_code = {c.course_code: c for c in all_courses}
        by_id = {c.id: c.course_code for c in all_courses}
        for req_code in payload.prerequisiteCodes:
            if req_code not in by_code:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Mã học phần tiên quyết không tồn tại: {req_code}",
                )
        all_prereqs = (
            await db.scalars(select(ProgramPrerequisite).where(ProgramPrerequisite.course_id.in_([c.id for c in all_courses])))
        ).all()
        edges: dict[str, list[str]] = {c.course_code: [] for c in all_courses}
        for p in all_prereqs:
            src = by_id.get(p.course_id)
            dst = by_id.get(p.requires_course_id)
            if src and dst:
                edges[src].append(dst)
        if _has_prereq_cycle(course.course_code, payload.prerequisiteCodes, edges):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Đồ thị tiên quyết bị tạo chu trình, không thể lưu.",
            )
        await db.execute(delete(ProgramPrerequisite).where(ProgramPrerequisite.course_id == course.id))
        for req_code in payload.prerequisiteCodes:
            db.add(
                ProgramPrerequisite(
                    id=uuid.uuid4(),
                    course_id=course.id,
                    requires_course_id=by_code[req_code].id,
                    kind="prerequisite",
                )
            )

    if payload.modules is not None:
        await db.execute(delete(ProgramCourseModule).where(ProgramCourseModule.course_id == course.id))
        for m in payload.modules:
            db.add(
                ProgramCourseModule(
                    id=uuid.uuid4(),
                    course_id=course.id,
                    module_code=m.moduleCode,
                    coverage=m.coverage,
                    note=m.note,
                )
            )

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="program_course_update",
            target_type="program_course",
            target_id=str(course.id),
            description=f"Cập nhật học phần CTĐT {course.course_code} ({course.name_vi})",
            details={"programCode": prog.code, "courseCode": course.course_code},
        )
    )
    await db.commit()
    return ok({"updated": True, "courseId": str(course.id), "courseCode": course.course_code})


@router.get("/admin/programs/{code}")
async def admin_get_program(code: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin(current_user)
    prog = await _load_program_or_404(db, code)
    return ok(await _load_full_program_payload(db, prog, current_user))


@router.put("/admin/programs/{code}/courses/{course_id}")
async def admin_update_program_course(
    code: str,
    course_id: str,
    payload: AdminCourseUpdatePayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    return await _update_program_course_impl(code, course_id, payload, db, current_user, allow_teacher=False)


@router.put("/admin/programs/{code}/elective-groups/{group_id}")
async def admin_update_elective_group(
    code: str,
    group_id: str,
    payload: AdminElectiveGroupUpdatePayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    _require_admin(current_user)
    prog = await _load_program_or_404(db, code)
    try:
        gid = uuid.UUID(group_id)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ID nhóm tự chọn không hợp lệ.") from err
    grp = await db.scalar(
        select(ProgramElectiveGroup).where(ProgramElectiveGroup.id == gid, ProgramElectiveGroup.program_id == prog.id)
    )
    if grp is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy nhóm tự chọn.")
    if payload.name is not None:
        grp.name = payload.name.strip()
    if payload.pickCount is not None:
        grp.pick_count = payload.pickCount
    if payload.creditsMin is not None:
        grp.credits_min = payload.creditsMin
    if payload.creditsMax is not None:
        grp.credits_max = payload.creditsMax
    if grp.credits_min > grp.credits_max:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Số tín chỉ tối thiểu không được lớn hơn tối đa.",
        )
    if payload.note is not None:
        grp.note = payload.note.strip() or None

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="program_elective_group_update",
            target_type="program_elective_group",
            target_id=str(grp.id),
            description=f"Cập nhật nhóm tự chọn {grp.code}",
            details={"programCode": prog.code, "pickCount": grp.pick_count, "min": grp.credits_min, "max": grp.credits_max},
        )
    )
    await db.commit()
    return ok({"updated": True, "groupId": str(grp.id)})


@router.post("/admin/programs/{code}/publish")
async def admin_publish_program(
    code: str,
    db: DB,
    current_user: CurrentUser,
    payload: AdminPublishPayload | None = None,
) -> dict[str, Any]:
    _require_admin(current_user)
    prog = await _load_program_or_404(db, code)
    full_data = await _load_full_program_payload(db, prog, current_user)
    new_version = prog.version + 1
    prog.version = new_version
    prog.status = "published"

    snapshot = {
        "courses": [
            {
                "id": c["id"],
                "courseCode": c["courseCode"],
                "nameVi": c["nameVi"],
                "semesterSuggested": c["semesterSuggested"],
                "creditsTotal": c["creditsTotal"],
                "requirement": c["requirement"],
                "isInScope": c["isInScope"],
                "excludeReason": c.get("excludeReason"),
            }
            for c in full_data["courses"]
        ]
    }
    db.add(
        ProgramVersion(
            id=uuid.uuid4(),
            program_id=prog.id,
            version=new_version,
            snapshot_json=snapshot,
            note=(payload.note if payload else None) or f"Xuất bản phiên bản {new_version}",
            created_by=current_user.id,
        )
    )

    # Check if any student's elective choice is now out of scope (preserve choice, return warning)
    in_scope_ids = {
        c.id
        for c in (await db.scalars(select(ProgramCourse).where(ProgramCourse.program_id == prog.id, ProgramCourse.is_in_scope.is_(True)))).all()
    }
    choices = (
        await db.scalars(
            select(StudentElectiveChoice).where(
                StudentElectiveChoice.group_id.in_([uuid.UUID(g["id"]) for g in full_data["electiveGroups"]])
            )
        )
    ).all() if full_data["electiveGroups"] else []
    affected_choices = sum(1 for ch in choices if ch.course_id not in in_scope_ids)
    warnings = []
    if affected_choices > 0:
        warnings.append(f"Có {affected_choices} lựa chọn tự chọn của sinh viên đang trỏ tới học phần ngoài phạm vi.")

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="program_publish",
            target_type="program",
            target_id=str(prog.id),
            description=f"Xuất bản CTĐT {prog.code} phiên bản v{new_version}",
            details={"programCode": prog.code, "version": new_version, "warnings": warnings},
        )
    )
    await db.commit()
    return ok({"published": True, "version": new_version, "warnings": warnings})


@router.post("/admin/programs/{code}/revert/{version}")
async def admin_revert_program(
    code: str,
    version: int,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    _require_admin(current_user)
    prog = await _load_program_or_404(db, code)
    ver_row = await db.scalar(
        select(ProgramVersion).where(ProgramVersion.program_id == prog.id, ProgramVersion.version == version)
    )
    if ver_row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Không tìm thấy phiên bản v{version}.")

    snap_courses = {c["courseCode"]: c for c in (ver_row.snapshot_json or {}).get("courses", [])}
    db_courses = (await db.scalars(select(ProgramCourse).where(ProgramCourse.program_id == prog.id))).all()
    for c in db_courses:
        snap = snap_courses.get(c.course_code)
        if snap:
            c.name_vi = snap.get("nameVi", c.name_vi)
            c.semester_suggested = snap.get("semesterSuggested", c.semester_suggested)
            c.credits_total = snap.get("creditsTotal", c.credits_total)
            c.requirement = snap.get("requirement", c.requirement)
            c.is_in_scope = snap.get("isInScope", c.is_in_scope)
            c.exclude_reason = snap.get("excludeReason", c.exclude_reason)

    prog.version = prog.version + 1
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="program_revert",
            target_type="program",
            target_id=str(prog.id),
            description=f"Khôi phục CTĐT {prog.code} về nội dung phiên bản v{version}",
            details={"programCode": prog.code, "revertedTo": version, "newVersion": prog.version},
        )
    )
    await db.commit()
    return ok({"reverted": True, "revertedTo": version, "version": prog.version})


def _parse_uploaded_ctdt(filename: str, content: bytes) -> list[dict[str, Any]]:
    ext = Path(filename or "").suffix.lower()
    if ext == ".docx":
        from scripts.import_ctdt import parse_ctdt_docx  # noqa: PLC0415

        with tempfile.NamedTemporaryFile(suffix=".docx", delete=False) as tmp:
            tmp.write(content)
            tmp_path = Path(tmp.name)
        try:
            return list(parse_ctdt_docx(tmp_path).get("courses", []))
        finally:
            tmp_path.unlink(missing_ok=True)
    if ext == ".xlsx":
        rows: list[tuple[Any, ...]] = []
        try:
            import openpyxl  # noqa: PLC0415

            wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
            ws = wb.active
            rows = list(ws.iter_rows(values_only=True))
        except ImportError:
            with zipfile.ZipFile(io.BytesIO(content)) as zf:
                shared: list[str] = []
                if "xl/sharedStrings.xml" in zf.namelist():
                    ss_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
                    for si in ss_root.iter():
                        if si.tag.endswith("}t") and si.text:
                            shared.append(si.text)
                sheet_name = next((n for n in sorted(zf.namelist()) if n.startswith("xl/worksheets/sheet") and n.endswith(".xml")), None)
                if sheet_name:
                    sh_root = ET.fromstring(zf.read(sheet_name))
                    for row_el in sh_root.iter():
                        if not row_el.tag.endswith("}row"):
                            continue
                        vals: list[Any] = []
                        for cell in row_el:
                            if not cell.tag.endswith("}c"):
                                continue
                            ctype = cell.attrib.get("t", "")
                            v_el = next((ch for ch in cell if ch.tag.endswith("}v")), None)
                            val = v_el.text if v_el is not None else None
                            if ctype == "s" and val is not None and val.isdigit():
                                idx_s = int(val)
                                val = shared[idx_s] if idx_s < len(shared) else val
                            vals.append(val)
                        rows.append(tuple(vals))
        if not rows:
            return []
        parsed: list[dict[str, Any]] = []
        for idx, row in enumerate(rows[1:], start=1):
            if not row or not row[0]:
                continue
            code = str(row[0]).strip()
            name_vi = str(row[1]).strip() if len(row) > 1 and row[1] else code
            credits_total = int(row[2]) if len(row) > 2 and row[2] is not None else 3
            sem = int(row[3]) if len(row) > 3 and row[3] is not None else None
            block = str(row[4]).strip() if len(row) > 4 and row[4] else "M4"
            req = str(row[5]).strip() if len(row) > 5 and row[5] else "required"
            parsed.append(
                {
                    "course_code": code,
                    "name_vi": name_vi,
                    "name_en": None,
                    "credits_total": credits_total,
                    "credits_theory": credits_total,
                    "credits_practice": 0,
                    "credits_self": 0,
                    "block": block,
                    "requirement": req if req in {"required", "elective", "alternative", "graduation"} else "required",
                    "semester_suggested": sem,
                    "is_in_scope": True,
                    "is_optional_scope": False,
                    "exclude_reason": None,
                    "ord": idx,
                }
            )
        return parsed
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="Chỉ hỗ trợ tệp .docx hoặc .xlsx.",
    )


@router.post("/admin/programs/{code}/import/preview")
async def admin_import_preview(
    code: str,
    db: DB,
    current_user: CurrentUser,
    file: Annotated[UploadFile, File(...)],
) -> dict[str, Any]:
    _require_admin(current_user)
    prog = await _load_program_or_404(db, code)
    content = await file.read()
    parsed = _parse_uploaded_ctdt(file.filename or "", content)
    existing = {
        c.course_code: c
        for c in (await db.scalars(select(ProgramCourse).where(ProgramCourse.program_id == prog.id))).all()
    }
    added = []
    updated = []
    unchanged = 0
    for item in parsed:
        cc = item["course_code"]
        ex = existing.get(cc)
        if ex is None:
            added.append({"courseCode": cc, "nameVi": item["name_vi"], "creditsTotal": item["credits_total"]})
        elif ex.name_vi != item["name_vi"] or ex.credits_total != item["credits_total"]:
            updated.append({"courseCode": cc, "nameVi": item["name_vi"], "creditsTotal": item["credits_total"]})
        else:
            unchanged += 1
    return ok({"programCode": prog.code, "totalParsed": len(parsed), "added": added, "updated": updated, "unchangedCount": unchanged})


@router.post("/admin/programs/{code}/import/apply")
async def admin_import_apply(
    code: str,
    db: DB,
    current_user: CurrentUser,
    file: Annotated[UploadFile, File(...)],
) -> dict[str, Any]:
    _require_admin(current_user)
    prog = await _load_program_or_404(db, code)
    content = await file.read()
    parsed = _parse_uploaded_ctdt(file.filename or "", content)
    existing = {
        c.course_code: c
        for c in (await db.scalars(select(ProgramCourse).where(ProgramCourse.program_id == prog.id))).all()
    }
    added_count = 0
    updated_count = 0
    for item in parsed:
        cc = item["course_code"]
        ex = existing.get(cc)
        if ex is None:
            db.add(
                ProgramCourse(
                    id=uuid.uuid4(),
                    program_id=prog.id,
                    course_code=cc,
                    name_vi=item["name_vi"],
                    name_en=item.get("name_en"),
                    credits_total=item["credits_total"],
                    credits_theory=item.get("credits_theory", item["credits_total"]),
                    credits_practice=item.get("credits_practice", 0),
                    credits_self=item.get("credits_self", 0),
                    block=item.get("block", "M4"),
                    requirement=item.get("requirement", "required"),
                    semester_suggested=item.get("semester_suggested"),
                    is_in_scope=item.get("is_in_scope", True),
                    is_optional_scope=item.get("is_optional_scope", False),
                    exclude_reason=item.get("exclude_reason"),
                    ord=item.get("ord", 999),
                )
            )
            added_count += 1
        else:
            ex.name_vi = item["name_vi"]
            ex.credits_total = item["credits_total"]
            if item.get("semester_suggested") is not None:
                ex.semester_suggested = item["semester_suggested"]
            updated_count += 1

    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="program_import_apply",
            target_type="program",
            target_id=str(prog.id),
            description=f"Nhập file {file.filename} vào CTĐT {prog.code}: +{added_count}, ~{updated_count}",
            details={"added": added_count, "updated": updated_count},
        )
    )
    await db.commit()
    return ok({"applied": True, "addedCount": added_count, "updatedCount": updated_count})


@router.get("/teacher/programs/{code}")
async def teacher_get_program(code: str, db: DB, current_user: CurrentUser) -> dict[str, Any]:
    _require_admin_or_teacher(current_user)
    prog = await _load_program_or_404(db, code)
    return ok(await _load_full_program_payload(db, prog, current_user))


@router.put("/teacher/programs/{code}/courses/{course_id}")
async def teacher_update_program_course(
    code: str,
    course_id: str,
    payload: AdminCourseUpdatePayload,
    db: DB,
    current_user: CurrentUser,
) -> dict[str, Any]:
    return await _update_program_course_impl(code, course_id, payload, db, current_user, allow_teacher=True)
