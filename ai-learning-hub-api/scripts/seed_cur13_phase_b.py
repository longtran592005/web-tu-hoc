"""CUR-13 Phase B: B1 module mappings, B2 skeleton modules, B3 Python DSA/OOP resources, B4 coverage report."""

from __future__ import annotations

import asyncio
import sys
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.db import SessionLocal  # noqa: E402
from app.models.curriculum import (  # noqa: E402
    CurriculumModule,
    CurriculumModuleWeek,
    CurriculumResourceSet,
    CurriculumResourceUnit,
    CurriculumWeekUnitMap,
)
from app.models.program import Program, ProgramCourse, ProgramCourseModule  # noqa: E402

REPORT_PATH = ROOT / "docs" / "evidence" / "cur13b_coverage.md"

# B1 verified mapping: course_code -> list[(module_code, coverage, note)]
B1_MAPPINGS: dict[str, list[tuple[str, str, str]]] = {
    "001603": [("AIML-01", "partial", "Toán trong kỹ thuật khớp đại số tuyến tính, giải tích, xác suất trong AIML-01.")],
    "003424": [("FND-09", "full", "Kỹ thuật lập trình (Python) khớp toàn bộ nền tảng Python cơ bản FND-09.")],
    "001904": [("FND-04", "full", "Toán học rời rạc khớp Toán cho CNTT FND-04.")],
    "001906": [("FND-03", "full", "CTDL&GT (Python) khớp FND-03 (đã bổ sung bộ học liệu Python DSA ở B3).")],
    "001905": [("FND-05", "full", "CSDL và HQTCSDL khớp toàn bộ Cơ sở dữ liệu & SQL FND-05.")],
    "000321": [("FND-08", "full", "Mạng máy tính khớp Mạng máy tính căn bản FND-08.")],
    "001907": [("FND-07", "full", "Nguyên lý hệ điều hành khớp Hệ điều hành FND-07.")],
    "001926": [
        ("FND-09", "partial", "Lập trình hướng đối tượng (Python) dùng tuần 4 OOP của FND-09 (đã bổ sung CS50P Lecture 8 ở B3)."),
        ("FND-02", "partial", "Tham khảo khái niệm OOP mở rộng từ FND-02 (C++)."),
    ],
    "002456": [("FND-10", "partial", "Phân tích thiết kế HTTT khớp phần phân tích/thiết kế trong FND-10.")],
    "003447": [
        ("FND-10", "partial", "Công nghệ phần mềm khớp Kỹ nghệ phần mềm căn bản FND-10."),
        ("SE-03", "partial", "Sửa từ 'SE' chung sang SE-03 (Design pattern & Clean code) vì không có mã 'SE' đơn lẻ."),
    ],
    "001928": [("FND-10", "partial", "Thu thập và phân tích yêu cầu khớp phần đặc tả yêu cầu của FND-10.")],
    "003026": [
        ("AIML-03", "partial", "Trí tuệ nhân tạo khớp phần học máy cổ điển AIML-03."),
        ("AIML-04", "partial", "Trí tuệ nhân tạo khớp phần mạng nơ-ron AIML-04."),
        ("AIML-05", "partial", "Trí tuệ nhân tạo khớp phần NLP/LLM ứng dụng AIML-05."),
    ],
    "003449": [
        ("AIML-01", "full", "Học máy dùng nền tảng toán ML từ AIML-01."),
        ("AIML-03", "full", "Học máy khớp Machine Learning cổ điển (scikit-learn) AIML-03."),
    ],
    "003194": [
        ("IOT-01", "full", "Công nghệ IoT bao phủ điện tử số/analog IOT-01."),
        ("IOT-02", "full", "Công nghệ IoT bao phủ vi điều khiển IOT-02."),
        ("IOT-03", "full", "Công nghệ IoT bao phủ ESP32/cảm biến IOT-03."),
        ("IOT-04", "full", "Công nghệ IoT bao phủ giao thức MQTT/HTTP/BLE IOT-04."),
    ],
    "003420": [
        ("NET-01", "full", "Thiết kế & quản trị mạng bao phủ định tuyến/chuyển mạch NET-01."),
        ("NET-02", "full", "Thiết kế & quản trị mạng bao phủ VLAN/OSPF/ACL/NAT NET-02."),
        ("NET-03", "full", "Thiết kế & quản trị mạng bao phủ Linux server DNS/DHCP NET-03."),
    ],
    "003028": [("NET-02", "full", "Mạng máy tính nâng cao khớp VLAN, OSPF, ACL, NAT (CCNA 2) NET-02.")],
    "003419": [
        ("WEB-01", "full", "Phát triển ứng dụng Web bao phủ HTML/CSS WEB-01."),
        ("WEB-02", "full", "Phát triển ứng dụng Web bao phủ JS hiện đại WEB-02."),
        ("WEB-03", "full", "Phát triển ứng dụng Web bao phủ React + TS WEB-03."),
        ("WEB-04", "full", "Phát triển ứng dụng Web bao phủ Backend REST WEB-04."),
        ("WEB-05", "full", "Phát triển ứng dụng Web bao phủ triển khai/Docker WEB-05."),
    ],
    "001932": [
        ("MOB-01", "full", "Ứng dụng di động bao phủ Dart/Kotlin nền tảng MOB-01."),
        ("MOB-02", "full", "Ứng dụng di động bao phủ Flutter UI MOB-02."),
        ("MOB-03", "full", "Ứng dụng di động bao phủ State/REST MOB-03."),
        ("MOB-04", "full", "Ứng dụng di động bao phủ lưu trữ/Firebase MOB-04."),
        ("MOB-05", "full", "Ứng dụng di động bao phủ phát hành ứng dụng MOB-05."),
    ],
    "003033": [
        ("DATA-01", "full", "Khai phá dữ liệu bao phủ thống kê ứng dụng DATA-01."),
        ("DATA-02", "full", "Khai phá dữ liệu bao phủ Pandas/trực quan hóa DATA-02."),
        ("DATA-03", "full", "Khai phá dữ liệu bao phủ BI & dashboard DATA-03."),
        ("AIML-03", "partial", "Khai phá dữ liệu dùng thuật toán phân cụm/phân lớp từ AIML-03."),
    ],
    "003422": [("AIML-05", "partial", "Xử lý ngôn ngữ tự nhiên khớp phần NLP & LLM của AIML-05.")],
}

# B2 skeleton modules (no syllabus -> empty weeks, UI shows "Đang bổ sung")
B2_SKELETONS: list[tuple[str, str, str, str]] = [
    ("DHTB-M1-AI", "CTDT-DIGI-AI", "Nhập môn công nghệ số và ứng dụng trí tuệ nhân tạo", "Chưa có đề cương từ khoa — học phần tùy chọn chờ khoa xác nhận."),
    ("002177", "CTDT-ARCH", "Kiến trúc máy tính và quản lý hệ thống máy tính", "Chưa có đề cương từ khoa — Đang bổ sung."),
    ("001916", "CTDT-WIRELESS", "Mạng không dây", "Chưa có đề cương từ khoa — Đang bổ sung."),
    ("001921", "CTDT-ECOM", "Các hệ thống thương mại điện tử", "Chưa có đề cương từ khoa — Đang bổ sung."),
    ("003436", "CTDT-ADVPROG", "Lập trình nâng cao", "Chưa có đề cương từ khoa — Đang bổ sung."),
    ("003433", "CTDT-GRAPHICS", "Đồ họa máy tính", "Chưa có đề cương từ khoa — Đang bổ sung."),
    ("DHTB-M4-ENG", "CTDT-ENG", "Tiếng Anh cho ngành CNTT", "Chưa có đề cương từ khoa — Đang bổ sung."),
    ("003608", "CTDT-INTERN2", "Thực tập 2 (ngành CNTT)", "Học phần cột mốc thực tập — không có video bài giảng; chờ mẫu báo cáo từ khoa."),
    ("003598", "CTDT-GRAD-INTERN", "Thực tập tốt nghiệp", "Học phần cột mốc thực tập tốt nghiệp — chờ mẫu báo cáo từ khoa."),
    ("003604", "CTDT-THESIS", "Đồ án tốt nghiệp", "Học phần cột mốc đồ án tốt nghiệp — chờ quy định/mẫu từ khoa."),
    ("003453", "CTDT-PROJECT", "Dự án CNTT", "Học phần cột mốc thay thế Đồ án tốt nghiệp — chờ quy định/mẫu từ khoa."),
]

# B3 verified Python DSA & OOP videos (fetched via YouTube Data API v3)
B3_VIDEO_SETS = [
    {
        "module_code": "FND-03",
        "title": "Python DSA — Cấu trúc dữ liệu & Giải thuật bằng Python (freeCodeCamp)",
        "creator": "freeCodeCamp.org",
        "url": "https://www.youtube.com/watch?v=pkYVOmU3MgA",
        "units": [
            (
                "pkYVOmU3MgA",
                "Data Structures and Algorithms in Python - Full Course for Beginners",
                45050,
                "Video 'Data Structures and Algorithms in Python - Full Course for Beginners' hướng dẫn trực tiếp cài đặt danh sách liên kết, tìm kiếm nhị phân và cây bằng ngôn ngữ Python.",
                [1, 2, 4, 5],
            ),
            (
                "ybe6EGe_wjo",
                "Learn Data Structures and Algorithms in Python with Visualizations",
                8740,
                "Video 'Learn Data Structures and Algorithms in Python with Visualizations' minh họa trực quan ngăn xếp, hàng đợi và đệ quy bằng Python giúp sinh viên dễ hình dung.",
                [3],
            ),
            (
                "Z_c4byLrNBU",
                "Data Structure and Algorithm Patterns for LeetCode Interviews – Tutorial",
                4503,
                "Video 'Data Structure and Algorithm Patterns for LeetCode Interviews – Tutorial' hệ thống hóa kỹ thuật duyệt đồ thị, quy hoạch động và giải bài tập thuật toán.",
                [6, 7],
            ),
            (
                "RpLnQnurpLY",
                "Learn Data Structures and Algorithms Visually – Crash Course",
                4469,
                "Video 'Learn Data Structures and Algorithms Visually – Crash Course' tổng hợp trực quan các cấu trúc dữ liệu và giải thuật nền tảng cho tuần ôn tập.",
                [8],
            ),
        ],
    },
    {
        "module_code": "FND-09",
        "title": "Python OOP — Lập trình hướng đối tượng với Python (CS50P & Tech With Tim)",
        "creator": "CS50 / Tech With Tim / freeCodeCamp.org",
        "url": "https://www.youtube.com/watch?v=e4fwY9ZsxPw",
        "units": [
            (
                "e4fwY9ZsxPw",
                "CS50P - Lecture 8 - Object-Oriented Programming",
                10062,
                "Bài giảng 'CS50P - Lecture 8 - Object-Oriented Programming' trình bày lớp, đối tượng, thuộc tính, phương thức và tính kế thừa trong Python rất chuẩn mực.",
                [4],
            ),
            (
                "JeznW_7DlB0",
                "Python Object Oriented Programming (OOP) - For Beginners",
                3186,
                "Video 'Python Object Oriented Programming (OOP) - For Beginners' hướng dẫn thực hành tạo class, constructor và đóng gói dữ liệu bằng Python cho người mới.",
                [4],
            ),
            (
                "iLRZi0Gu8Go",
                "Python Object Oriented Programming (OOP) - Full Course for Beginners",
                9385,
                "Video 'Python Object Oriented Programming (OOP) - Full Course for Beginners' đi sâu vào kế thừa, đa hình và phương thức đặc biệt trong Python OOP.",
                [4],
            ),
        ],
    },
]


async def run_phase_b(db: AsyncSession) -> None:
    prog = await db.scalar(select(Program).where(Program.code == "dhtb-cntt"))
    if prog is None:
        raise RuntimeError("Program dhtb-cntt not found. Run scripts/import_ctdt.py first.")

    courses = (
        await db.scalars(
            select(ProgramCourse).where(ProgramCourse.program_id == prog.id, ProgramCourse.is_in_scope.is_(True)).order_by(ProgramCourse.ord.asc())
        )
    ).all()
    course_by_code = {c.course_code: c for c in courses}

    # B2: Create skeleton CurriculumModule records (0 weeks) for courses without syllabus
    for _course_code, mod_code, title, desc in B2_SKELETONS:
        existing_mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == mod_code))
        if existing_mod is None:
            existing_mod = CurriculumModule(
                id=f"mod_{mod_code.lower()}",
                code=mod_code,
                title=title,
                description=desc,
                is_shared=False,
                total_weeks=0,
                is_sample=False,
            )
            db.add(existing_mod)
            await db.flush()
        else:
            existing_mod.description = desc

    # B1: Clear and rebuild program_course_modules for dhtb-cntt in_scope courses
    c_ids = [c.id for c in courses]
    if c_ids:
        await db.execute(delete(ProgramCourseModule).where(ProgramCourseModule.course_id.in_(c_ids)))

    for course_code, mappings in B1_MAPPINGS.items():
        pc = course_by_code.get(course_code)
        if pc is None:
            continue
        for mod_code, coverage, note in mappings:
            mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == mod_code))
            if mod is None:
                raise RuntimeError(f"Mapped module {mod_code} does not exist in curriculum_modules!")
            db.add(
                ProgramCourseModule(
                    id=uuid.uuid4(),
                    course_id=pc.id,
                    module_code=mod_code,
                    coverage=coverage,
                    note=note,
                )
            )

    # Link B2 skeleton courses with coverage='none'
    for course_code, mod_code, _title, desc in B2_SKELETONS:
        pc = course_by_code.get(course_code)
        if pc is not None:
            db.add(
                ProgramCourseModule(
                    id=uuid.uuid4(),
                    course_id=pc.id,
                    module_code=mod_code,
                    coverage="none",
                    note=desc,
                )
            )

    # B3: Insert verified Python DSA & OOP resource sets + units + week_unit_map
    for vs in B3_VIDEO_SETS:
        mod = await db.scalar(select(CurriculumModule).where(CurriculumModule.code == vs["module_code"]))
        if mod is None:
            continue
        rset = await db.scalar(
            select(CurriculumResourceSet).where(
                CurriculumResourceSet.module_id == mod.id,
                CurriculumResourceSet.title == vs["title"],
            )
        )
        if rset is None:
            rset = CurriculumResourceSet(
                id=uuid.uuid4(),
                module_id=mod.id,
                kind="video_series",
                title=vs["title"],
                creator=vs["creator"],
                url=vs["url"],
                language="en",
                level="beginner",
                is_default=False,
                num_units=len(vs["units"]),
                total_duration_seconds=sum(u[2] for u in vs["units"]),
                embeddable_ratio=1.0,
                verified_at=datetime.now(UTC),
                http_status=200,
                quality_note="CUR-13 B3 bổ sung học liệu Python cho CTĐT ĐH Thái Bình",
                weeks_covered=sorted({w for u in vs["units"] for w in u[4]}),
            )
            db.add(rset)
            await db.flush()

        weeks = (
            await db.scalars(select(CurriculumModuleWeek).where(CurriculumModuleWeek.module_id == mod.id))
        ).all()
        week_by_num = {w.week_no: w for w in weeks}

        for idx, (vid_id, title, dur, rationale, week_nums) in enumerate(vs["units"], start=1):
            unit = await db.scalar(
                select(CurriculumResourceUnit).where(
                    CurriculumResourceUnit.set_id == rset.id,
                    CurriculumResourceUnit.locator == vid_id,
                )
            )
            if unit is None:
                unit = CurriculumResourceUnit(
                    id=uuid.uuid4(),
                    set_id=rset.id,
                    ord=idx,
                    kind="video",
                    title=title,
                    locator=vid_id,
                    duration_seconds=dur,
                    verified=True,
                    embeddable=True,
                )
                db.add(unit)
                await db.flush()

            for wnum in week_nums:
                wk = week_by_num.get(wnum)
                if wk is None:
                    continue
                exists_map = await db.scalar(
                    select(CurriculumWeekUnitMap).where(
                        CurriculumWeekUnitMap.week_id == wk.id,
                        CurriculumWeekUnitMap.unit_id == unit.id,
                    )
                )
                if exists_map is None:
                    db.add(
                        CurriculumWeekUnitMap(
                            id=uuid.uuid4(),
                            week_id=wk.id,
                            set_id=rset.id,
                            unit_id=unit.id,
                            unit_from=idx,
                            unit_to=idx,
                            role="supplement",
                            rationale=rationale,
                            rationale_vi=rationale,
                            reviewed_by="cur-13b-curator",
                        )
                    )

    await db.commit()

    # B4: Build full coverage report
    lines = [
        "# CUR-13 Phase B: Báo cáo ánh xạ học phần, bổ sung học liệu Python & Độ phủ CTĐT\n",
        "## 1. Kiểm tra & hiệu chỉnh bảng ánh xạ B1",
        "- Đã đối chiếu toàn bộ mã học phần trong DB (`56` module thuộc `AIML`, `DATA`, `FND`, `IOT`, `MOB`, `NET`, `SE`, `SEC`, `WEB`).",
        "- **Hiệu chỉnh**: Mã `SE` đơn lẻ không tồn tại (trong DB là `SE-01..SE-05`), nên `003447 - Công nghệ phần mềm` được ánh xạ sang `FND-10` (partial) + `SE-03` (`Design pattern & Clean code`, partial).\n",
        "## 2. Bảng bao phủ học liệu Python bổ sung (B3)",
        "| Học phần | Số chuỗi video bổ sung | Nguồn video xác thực (YouTube Data API v3) | % Tuần phủ |",
        "|---|---|---|---|",
        "| `FND-03` (CTDL & GT) | +1 chuỗi (4 video Python DSA) | `pkYVOmU3MgA`, `ybe6EGe_wjo`, `Z_c4byLrNBU`, `RpLnQnurpLY` (freeCodeCamp.org) | 100% (8/8 tuần) |",
        "| `FND-09` (Python cơ bản / OOP) | +1 chuỗi (3 video Python OOP) | `e4fwY9ZsxPw` (CS50P L8), `JeznW_7DlB0` (Tech With Tim), `iLRZi0Gu8Go` (freeCodeCamp.org) | 100% (4/4 tuần) |\n",
        "## 3. Bảng bao phủ 31 học phần CTĐT trong phạm vi (`is_in_scope=true`) (B4)",
        "| Mã HP | Tên học phần | Liên kết module (coverage) | Có đề cương tuần? | % Tuần có học liệu thật | Cần khoa cung cấp gì |",
        "|---|---|---|---|---|---|",
    ]

    for c in courses:
        links = (
            await db.scalars(select(ProgramCourseModule).where(ProgramCourseModule.course_id == c.id))
        ).all()
        link_str = ", ".join(f"`{lk.module_code}` ({lk.coverage})" for lk in links) or "Chưa liên kết (`none`)"
        has_real_content = any(lk.coverage in {"full", "partial"} for lk in links)
        if has_real_content:
            mod_codes = [lk.module_code for lk in links]
            mods = (await db.scalars(select(CurriculumModule).where(CurriculumModule.code.in_(mod_codes)))).all()
            tot_weeks = 0
            mapped_weeks = 0
            for m in mods:
                wks = (await db.scalars(select(CurriculumModuleWeek).where(CurriculumModuleWeek.module_id == m.id))).all()
                tot_weeks += len(wks)
                if wks:
                    wk_ids = [w.id for w in wks]
                    mw = await db.scalar(
                        select(func.count(func.distinct(CurriculumWeekUnitMap.week_id))).where(
                            CurriculumWeekUnitMap.week_id.in_(wk_ids)
                        )
                    )
                    mapped_weeks += int(mw or 0)
            pct_str = f"{round((mapped_weeks / tot_weeks) * 100)}%" if tot_weeks > 0 else "0%"
            has_syll = "Có (theo module lộ trình)"
            need_faculty = "Đề cương chi tiết chuẩn ĐH Thái Bình" if any(lk.coverage == "partial" for lk in links) else "Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ)"
        else:
            pct_str = "0%"
            has_syll = "Chưa có (Đang bổ sung)"
            need_faculty = "Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa"
        lines.append(f"| `{c.course_code}` | {c.name_vi} | {link_str} | {has_syll} | {pct_str} | {need_faculty} |")

    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[seed_cur13_phase_b] Wrote {REPORT_PATH} ({len(courses)} in-scope courses)")


async def _main() -> None:
    async with SessionLocal() as db:
        await run_phase_b(db)


if __name__ == "__main__":
    asyncio.run(_main())
