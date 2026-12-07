"""CUR-13 A2: Parse CTĐT docx into seed_data/ctdt/dhtb_cntt.yaml, docs/evidence/cur13_import_report.md, and idempotently seed DB."""

from __future__ import annotations

import argparse
import asyncio
import re
import sys
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal  # noqa: E402
from app.models.program import (  # noqa: E402
    Program,
    ProgramCourse,
    ProgramElectiveGroup,
    ProgramPrerequisite,
    ProgramVersion,
)

DEFAULT_DOCX = ROOT / "seed_data" / "ctdt" / "source" / "CTĐT-gửi_Long_làm_ĐATN.docx"
FALLBACK_DOCX = ROOT.parent / "seed_data" / "ctdt" / "source" / "CTĐT-gửi Long làm ĐATN.docx"
DEFAULT_YAML = ROOT / "seed_data" / "ctdt" / "dhtb_cntt.yaml"
DEFAULT_REPORT = ROOT / "docs" / "evidence" / "cur13_import_report.md"

SYNTHETIC_CODES: dict[str, str] = {
    "nhập môn công nghệ số": "DHTB-M1-AI",
    "văn hóa việt nam": "DHTB-M1-VH",
    "chính trị học đại cương": "DHTB-M2-CT",
    "quản lý xã hội": "DHTB-M2-QL",
    "tiếng anh cho ngành cntt": "DHTB-M4-ENG",
    "khởi nghiệp và đổi mới sáng tạo": "DHTB-BT-01",
    "quy hoạch và phân tích thực nghiệm": "DHTB-BT-02",
    "kỹ năng quản lý và làm việc nhóm": "DHTB-BT-03",
}

EXCLUDE_REASONS: dict[str, str] = {
    "002321": "Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT",
    "000994": "Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT",
    "002322": "Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT",
    "002323": "Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT",
    "001701": "Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT",
    "002324": "Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT",
    "DHTB-M1-VH": "Kiến thức giáo dục đại cương (M1) ngoài phạm vi chuyên ngành CNTT",
    "000436": "Giáo dục quốc phòng - an ninh (M1) ngoài phạm vi chuyên ngành CNTT",
    "000388": "Giáo dục thể chất (M1) ngoài phạm vi chuyên ngành CNTT",
    "DHTB-M2-CT": "Kiến thức cơ sở liên ngành (M2) ngoài phạm vi chuyên ngành CNTT",
    "DHTB-M2-QL": "Kiến thức cơ sở liên ngành (M2) ngoài phạm vi chuyên ngành CNTT",
    "000640": "Ngoài phạm vi chuyên ngành CNTT (Kỹ thuật an toàn và môi trường công nghiệp)",
    "003630": "Ngoài phạm vi hiển thị (Thực tập 1 — chờ khoa xác nhận)",
    "003192": "Ngoài phạm vi chuyên ngành CNTT (AutoCad trong kỹ thuật)",
    "DHTB-BT-01": "Học phần bổ trợ ngoài phạm vi chuyên ngành CNTT",
    "DHTB-BT-02": "Học phần bổ trợ ngoài phạm vi chuyên ngành CNTT",
    "DHTB-BT-03": "Học phần bổ trợ ngoài phạm vi chuyên ngành CNTT",
}


def _split_vi_en(raw: str) -> tuple[str, str | None]:
    m = re.match(r"^(.*?)\(([^()]+)\)\s*$", raw.strip())
    if not m:
        return raw.strip(), None
    left, right = m.group(1).strip(), m.group(2).strip()
    # Keep Vietnamese qualifier like (Python) or (ngành CNTT) if another English paren precedes or if it's purely Vietnamese
    if right.lower() in {"python", "ngành cntt"} or right.startswith("*"):
        return raw.strip(), None
    return left, right


def _parse_credits(raw: str) -> tuple[int, int, int, int]:
    m = re.match(r"^\s*(\d+)\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)", raw)
    if m:
        return int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4))
    m2 = re.match(r"^\s*(\d+)", raw)
    if m2:
        tot = int(m2.group(1))
        return tot, 0, 0, 0
    return 0, 0, 0, 0


def _parse_semester(raw: str) -> int | None:
    m = re.search(r"\d+", raw or "")
    return int(m.group(0)) if m else None


def _synthetic_code(name: str) -> str:
    low = name.lower()
    for k, code in SYNTHETIC_CODES.items():
        if k in low:
            return code
    return f"DHTB-AUTO-{abs(hash(name)) % 10000:04d}"


def parse_ctdt_docx(docx_path: Path) -> dict[str, Any]:
    with zipfile.ZipFile(docx_path) as z:
        root = ET.fromstring(z.read("word/document.xml"))
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    tbl = root.findall(".//w:tbl", ns)[0]

    block = "M1"
    requirement = "required"
    elective_group: str | None = None
    courses: list[dict[str, Any]] = []
    ord_idx = 0

    for row in tbl.findall(".//w:tr", ns):
        cells = [" ".join("".join(t.text or "" for t in c.findall(".//w:t", ns)).split()) for c in row.findall(".//w:tc", ns)]
        if not cells or cells[0] == "STT/ Mã HP" or cells[0].startswith("Các học phần theo"):
            continue

        first = cells[0]
        if first.startswith("M1."):
            block, requirement, elective_group = "M1", "required", None
            continue
        if first.startswith("M2."):
            block, requirement, elective_group = "M2", "required", None
            continue
        if first.startswith("M3."):
            block, requirement, elective_group = "M3", "required", None
            continue
        if first.startswith("M4."):
            block, requirement, elective_group = "M4", "required", None
            continue
        if first.startswith("M5."):
            block, requirement, elective_group = "M5", "required", None
            continue
        if first == "Học phần bắt buộc":
            requirement, elective_group = "required", None
            continue
        if "Chọn 2 trong 4" in first:
            requirement, elective_group = "elective", "M4_ELECTIVE"
            continue
        if "chọn 4/8" in first:
            requirement, elective_group = "elective", "M5_ELECTIVE"
            continue
        if first == "Học phần tốt nghiệp":
            block, requirement, elective_group = "graduation", "graduation", None
            continue
        if first.startswith("Học phần thay thế"):
            block, requirement, elective_group = "graduation", "alternative", None
            continue
        if first == "II":
            block, requirement, elective_group = "supplementary", "required", None
            continue

        if len(cells) < 5:
            continue

        raw_code = cells[0].strip()
        raw_name = cells[1].strip()
        raw_credits = cells[2].strip()
        raw_prereq = cells[3].strip()
        raw_sem = cells[4].strip()
        raw_note = cells[5].strip() if len(cells) > 5 else ""

        if not raw_name or not raw_credits:
            continue

        ord_idx += 1
        source_note_parts: list[str] = []
        if raw_code in {"", "1", "2", "3"}:
            course_code = _synthetic_code(raw_name)
            source_note_parts.append(f"Chưa có mã HP 6 chữ số trong nguồn (raw='{raw_code}'); gán mã định danh {course_code}")
        else:
            course_code = raw_code

        name_vi, name_en = _split_vi_en(raw_name)
        c_tot, c_th, c_pr, c_self = _parse_credits(raw_credits)
        prereqs = re.findall(r"\d{6}", raw_prereq)
        sem = _parse_semester(raw_sem)

        is_optional_scope = course_code == "DHTB-M1-AI"
        exclude_reason = EXCLUDE_REASONS.get(course_code)
        is_in_scope = exclude_reason is None
        if is_optional_scope:
            source_note_parts.append("Học phần tùy chọn phạm vi (is_optional_scope=true); chờ khoa xác nhận")
        if raw_note:
            source_note_parts.append(raw_note)

        courses.append(
            {
                "ord": ord_idx,
                "course_code": course_code,
                "raw_code": raw_code,
                "name_vi": name_vi,
                "name_en": name_en,
                "credits_total": c_tot,
                "credits_theory": c_th,
                "credits_practice": c_pr,
                "credits_self": c_self,
                "block": block,
                "requirement": requirement,
                "elective_group": elective_group,
                "semester_suggested": sem,
                "prerequisites": prereqs,
                "is_in_scope": is_in_scope,
                "is_optional_scope": is_optional_scope,
                "exclude_reason": exclude_reason,
                "source_note": "; ".join(source_note_parts) if source_note_parts else None,
            }
        )

    elective_groups = [
        {
            "code": "M4_ELECTIVE",
            "name": "Học phần tự chọn M4 (Chọn 2 trong 4 học phần)",
            "pick_count": 2,
            "credits_min": 6,
            "credits_max": 10,
            "note": "Nguồn ghi 8 tín chỉ nhưng 4 môn gồm 3/3/5/5 tín -> khoảng hợp lệ [6, 10] tín (chờ khoa xác nhận).",
        },
        {
            "code": "M5_ELECTIVE",
            "name": "Học phần tự chọn M5 (Chọn 4 trong 8 học phần)",
            "pick_count": 4,
            "credits_min": 12,
            "credits_max": 18,
            "note": "Nguồn ghi 15 tín chỉ nhưng 8 môn từ 3-5 tín -> khoảng hợp lệ [12, 18] tín (chờ khoa xác nhận).",
        },
    ]

    return {
        "program": {
            "code": "dhtb-cntt",
            "name_vi": "Chương trình đào tạo Công nghệ thông tin — ĐH Thái Bình",
            "name_en": "Information Technology Curriculum — Thai Binh University",
            "institution": "Trường Đại học Thái Bình",
            "major": "Công nghệ thông tin",
            "version": 1,
            "applies_to_cohorts": ["DH12", "DH13", "DH14", "DH15"],
            "status": "published",
            "source_note": f"Nhập từ tệp {docx_path.name}",
        },
        "elective_groups": elective_groups,
        "courses": courses,
    }


def write_yaml_and_report(data: dict[str, Any], yaml_path: Path, report_path: Path) -> None:
    yaml_path.parent.mkdir(parents=True, exist_ok=True)
    yaml_path.write_text(yaml.safe_dump(data, allow_unicode=True, sort_keys=False), encoding="utf-8")

    lines = [
        "# CUR-13 (A2): Báo cáo nhập CTĐT Công nghệ thông tin — ĐH Thái Bình\n",
        f"- Nguồn: `{data['program']['source_note']}`",
        f"- Tổng số học phần đọc từ bảng nguồn: **{len(data['courses'])}**",
        f"- Trong phạm vi hiển thị (`is_in_scope=true`): **{sum(1 for c in data['courses'] if c['is_in_scope'])}** (gồm 1 học phần tùy chọn `is_optional_scope=true`: `DHTB-M1-AI`)",
        f"- Ngoài phạm vi (`is_in_scope=false`): **{sum(1 for c in data['courses'] if not c['is_in_scope'])}**\n",
        "| # | Mã HP | Tên học phần | Khối | Tín chỉ | HK | Phạm vi | Lý do loại / Ghi chú |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for c in data["courses"]:
        scope_label = "IN (optional)" if c["is_optional_scope"] else ("IN" if c["is_in_scope"] else "OUT")
        note = c["exclude_reason"] or c["source_note"] or "—"
        lines.append(
            f"| {c['ord']} | `{c['course_code']}` | {c['name_vi']} | {c['block']} | {c['credits_total']}({c['credits_theory']},{c['credits_practice']},{c['credits_self']}) | {c['semester_suggested'] or '—'} | {scope_label} | {note} |"
        )
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


async def seed_ctdt_to_db(db: AsyncSession, data: dict[str, Any]) -> dict[str, int]:
    p_meta = data["program"]
    program = await db.scalar(select(Program).where(Program.code == p_meta["code"]))
    if program is None:
        program = Program(
            id=uuid.uuid4(),
            code=p_meta["code"],
            name_vi=p_meta["name_vi"],
            name_en=p_meta.get("name_en"),
            institution=p_meta["institution"],
            major=p_meta["major"],
            version=p_meta.get("version", 1),
            applies_to_cohorts=p_meta.get("applies_to_cohorts", []),
            status=p_meta.get("status", "published"),
            source_note=p_meta.get("source_note"),
        )
        db.add(program)
        await db.flush()
    else:
        program.name_vi = p_meta["name_vi"]
        program.name_en = p_meta.get("name_en")
        program.institution = p_meta["institution"]
        program.major = p_meta["major"]
        program.applies_to_cohorts = p_meta.get("applies_to_cohorts", [])
        program.source_note = p_meta.get("source_note")

    group_map: dict[str, ProgramElectiveGroup] = {}
    for g in data["elective_groups"]:
        grp = await db.scalar(
            select(ProgramElectiveGroup).where(
                ProgramElectiveGroup.program_id == program.id,
                ProgramElectiveGroup.code == g["code"],
            )
        )
        if grp is None:
            grp = ProgramElectiveGroup(
                id=uuid.uuid4(),
                program_id=program.id,
                code=g["code"],
                name=g["name"],
                pick_count=g["pick_count"],
                credits_min=g["credits_min"],
                credits_max=g["credits_max"],
                note=g.get("note"),
            )
            db.add(grp)
            await db.flush()
        else:
            grp.name = g["name"]
            grp.pick_count = g["pick_count"]
            grp.credits_min = g["credits_min"]
            grp.credits_max = g["credits_max"]
            grp.note = g.get("note")
        group_map[g["code"]] = grp

    course_map: dict[str, ProgramCourse] = {}
    for c in data["courses"]:
        grp_id = group_map[c["elective_group"]].id if c.get("elective_group") in group_map else None
        pc = await db.scalar(
            select(ProgramCourse).where(
                ProgramCourse.program_id == program.id,
                ProgramCourse.course_code == c["course_code"],
            )
        )
        if pc is None:
            pc = ProgramCourse(
                id=uuid.uuid4(),
                program_id=program.id,
                course_code=c["course_code"],
                name_vi=c["name_vi"],
                name_en=c.get("name_en"),
                credits_total=c["credits_total"],
                credits_theory=c["credits_theory"],
                credits_practice=c["credits_practice"],
                credits_self=c["credits_self"],
                block=c["block"],
                requirement=c["requirement"],
                elective_group_id=grp_id,
                semester_suggested=c.get("semester_suggested"),
                is_in_scope=c["is_in_scope"],
                is_optional_scope=c["is_optional_scope"],
                exclude_reason=c.get("exclude_reason"),
                ord=c["ord"],
                source_note=c.get("source_note"),
            )
            db.add(pc)
            await db.flush()
        else:
            pc.name_vi = c["name_vi"]
            pc.name_en = c.get("name_en")
            pc.credits_total = c["credits_total"]
            pc.credits_theory = c["credits_theory"]
            pc.credits_practice = c["credits_practice"]
            pc.credits_self = c["credits_self"]
            pc.block = c["block"]
            pc.requirement = c["requirement"]
            pc.elective_group_id = grp_id
            pc.semester_suggested = c.get("semester_suggested")
            pc.is_in_scope = c["is_in_scope"]
            pc.is_optional_scope = c["is_optional_scope"]
            pc.exclude_reason = c.get("exclude_reason")
            pc.ord = c["ord"]
            pc.source_note = c.get("source_note")
        course_map[c["course_code"]] = pc

    # Rebuild prerequisite edges idempotently
    course_ids = [pc.id for pc in course_map.values()]
    if course_ids:
        await db.execute(delete(ProgramPrerequisite).where(ProgramPrerequisite.course_id.in_(course_ids)))
    prereq_count = 0
    for c in data["courses"]:
        pc = course_map[c["course_code"]]
        for req_code in c.get("prerequisites", []):
            req_pc = course_map.get(req_code)
            if req_pc is not None:
                db.add(
                    ProgramPrerequisite(
                        id=uuid.uuid4(),
                        course_id=pc.id,
                        requires_course_id=req_pc.id,
                        kind="prerequisite",
                    )
                )
                prereq_count += 1

    # Initial ProgramVersion v1 if none exists
    existing_ver = await db.scalar(select(ProgramVersion).where(ProgramVersion.program_id == program.id))
    if existing_ver is None:
        db.add(
            ProgramVersion(
                id=uuid.uuid4(),
                program_id=program.id,
                version=program.version,
                snapshot_json=data,
                note="Khởi tạo phiên bản 1 từ tệp nguồn CTĐT ĐH Thái Bình",
            )
        )

    await db.commit()
    return {
        "courses": len(course_map),
        "in_scope": sum(1 for c in course_map.values() if c.is_in_scope),
        "elective_groups": len(group_map),
        "prerequisites": prereq_count,
    }


async def _main_async(docx_path: Path, yaml_path: Path, report_path: Path, apply_db: bool) -> None:
    data = parse_ctdt_docx(docx_path)
    write_yaml_and_report(data, yaml_path, report_path)
    print(f"[import_ctdt] YAML written: {yaml_path} ({len(data['courses'])} courses)")
    print(f"[import_ctdt] Report written: {report_path}")
    if apply_db:
        async with SessionLocal() as db:
            stats = await seed_ctdt_to_db(db, data)
            print(f"[import_ctdt] DB seeded: {stats}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Import CTĐT docx into YAML + DB")
    parser.add_argument("--source", type=Path, default=DEFAULT_DOCX if DEFAULT_DOCX.exists() else FALLBACK_DOCX)
    parser.add_argument("--yaml", type=Path, default=DEFAULT_YAML)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument("--no-db", action="store_true")
    args = parser.parse_args()
    asyncio.run(_main_async(args.source, args.yaml, args.report, apply_db=not args.no_db))


if __name__ == "__main__":
    main()
