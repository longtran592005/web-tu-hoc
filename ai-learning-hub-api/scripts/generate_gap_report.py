#!/usr/bin/env python3
"""AUDIT-1: Sinh GAP_REPORT.md + gap_report.json đầy đủ (mục A-G).

Nguồn dữ liệu:
- docs/audit/backend_endpoints_audit.json  (A: 319 endpoint, gọi thật qua OpenAPI)
- docs/audit/frontend_routes_audit.json    (B: 59 route, chụp trình duyệt thật)
- docs/audit/_features.json                (D: 30 nhóm chức năng)
- docs/audit/_debts.json                   (E: 25 item nợ kỹ thuật)
- PostgreSQL thật qua docker compose exec  (C1: đếm mọi bảng)

Không sửa mã ứng dụng; chỉ ghi docs/audit/{GAP_REPORT.md,gap_report.json}.
"""

import json
import subprocess
from datetime import UTC, datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
AUDIT_DIR = Path(__file__).resolve().parents[1] / "docs" / "audit"

with (AUDIT_DIR / "backend_endpoints_audit.json").open(encoding="utf-8") as f:
    endpoints_audit = json.load(f)
with (AUDIT_DIR / "frontend_routes_audit.json").open(encoding="utf-8") as f:
    routes_audit = json.load(f)
with (AUDIT_DIR / "_features.json").open(encoding="utf-8") as f:
    features = json.load(f)
with (AUDIT_DIR / "_debts.json").open(encoding="utf-8") as f:
    debts = json.load(f)


# ----------------------------------------------------------------------------
# C1: đếm mọi bảng thật ([ĐÃ CHẠY] qua psql \gexec)
# ----------------------------------------------------------------------------
TABLE_MODULE = {
    "admin_profiles": "admin",
    "ai_conversations": "ai",
    "ai_messages": "ai",
    "alembic_version": "hệ thống",
    "app_settings": "admin/system",
    "audit_logs": "admin/chi phí AI (ai_query)",
    "chapters": "courses/knowledge",
    "concepts": "knowledge/roadmap",
    "courses": "courses",
    "document_concepts": "knowledge/documents",
    "document_favorites": "library",
    "document_notes": "notes",
    "document_versions": "documents",
    "documents": "library/video/PDF",
    "embeddings": "AI semantic search (pgvector)",
    "enrollments": "courses",
    "faculties": "school",
    "flashcard_decks": "flashcards",
    "flashcard_reviews": "flashcards SM-2",
    "flashcards": "flashcards",
    "forum_answers": "forum",
    "forum_questions": "forum",
    "forum_votes": "forum",
    "lecture_note_versions": "bài giảng GV",
    "lecture_notes": "bài giảng GV",
    "login_attempts": "auth/rate-limit",
    "majors": "school",
    "notification_preferences": "notifications",
    "notifications": "notifications",
    "password_reset_tokens": "auth/quên mật khẩu",
    "processing_jobs": "admin/worker",
    "quiz_attempts": "quiz",
    "quiz_drafts": "quiz",
    "quiz_questions": "quiz",
    "quiz_review_items": "quiz/ôn lại",
    "rag_evaluations": "admin AI",
    "semesters": "courses",
    "sessions": "auth (phiên)",
    "student_profiles": "users",
    "study_bookmarks": "bookmark",
    "study_heartbeats": "giờ học/chống gian lận",
    "study_sessions": "giờ học",
    "teacher_assignments": "giảng viên phân công",
    "teacher_profiles": "users",
    "text_chunks": "AI retrieval/video transcript",
    "transcripts": "video phụ đề",
    "user_gamification": "gamification",
    "users": "auth/tất cả module",
}

GEXEC = (
    "select format('select %L, count(*) from %I', relname, relname) "
    "from pg_stat_user_tables order by relname\n\\gexec\n"
)


def count_tables() -> list[dict]:
    out = subprocess.run(
        [
            "docker",
            "compose",
            "exec",
            "-T",
            "postgres_db",
            "psql",
            "-U",
            "alh_user",
            "-d",
            "alh",
            "-t",
            "-A",
            "-F",
            "|",
        ],
        input=GEXEC,
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=BASE_DIR,
        check=True,
    ).stdout
    tables = []
    for raw_line in out.splitlines():
        line = raw_line.strip()
        if "|" in line:
            name, cnt = line.split("|", 1)
            try:
                rows = int(cnt)
            except ValueError:
                continue
            src = (
                "trống"
                if rows == 0
                else (
                    "runtime"
                    if name
                    in {
                        "sessions",
                        "login_attempts",
                        "audit_logs",
                        "study_heartbeats",
                        "study_sessions",
                        "document_favorites",
                        "flashcard_reviews",
                        "quiz_attempts",
                        "quiz_drafts",
                        "user_gamification",
                        "notification_preferences",
                        "ai_conversations",
                        "ai_messages",
                    }
                    else "seed/E2E"
                )
            )
            tables.append(
                {
                    "table": name,
                    "rows": rows,
                    "source": src,
                    "module": TABLE_MODULE.get(name, "?"),
                }
            )
    return tables


tables = count_tables()


# ----------------------------------------------------------------------------
# A2/A3: tổng hợp từ endpoints audit
# ----------------------------------------------------------------------------
def a2_rows():
    rows = []
    for mod, st in endpoints_audit["summary"]["module_stats"].items():
        stub_groups = {
            "code": "Luyện code (judge), playground, problems, submissions",
            "essays": "Tự luận: đề, nộp bài, chấm, rubric",
            "roadmap": "Lộ trình học, cột mốc, tiến độ lộ trình",
            "knowledge": "Sơ đồ kiến thức, khái niệm liên quan",
            "career": "Hướng nghiệp, khảo sát nghề, gợi ý nghề",
            "placement": "Kiểm tra đầu vào: đề + làm bài + kết quả",
            "calendar": "Lịch học: sự kiện, nhắc việc",
            "notes": "Ghi chú cá nhân /notes",
            "groups": "Nhóm học tập",
            "contributions": "Đóng góp: điểm đóng góp, bảng đóng góp",
            "pomodoro": "Pomodoro (chỉ summary thật)",
            "search": "Tìm kiếm toàn cục",
            "survey": "Khảo sát SUS",
            "teacher-analytics": "Dashboard GV + cảnh báo sớm",
            "learning-events": "Sự kiện học tập (adaptive)",
            "admin": "Một phần admin (jobs, một số cấu hình)",
            "ai": "cache + forum-threads trả rỗng cứng",
            "gamification": "badge/quest/streak còn stub",
            "documents": "1 stub (processing/worker)",
            "flashcards": "1 stub",
            "forum": "1 stub",
        }
        rows.append(
            {
                "module": mod,
                "total": st["total"],
                "real": st["real"],
                "stub": st["stub"],
                "missing_test": st["missing_test"],
                "user_impact": stub_groups.get(mod, "—"),
            }
        )
    return rows


a2 = a2_rows()

eps = endpoints_audit["endpoints"]
frontend_not_in_contract = endpoints_audit.get("frontend_not_in_contract", [])
contract_not_called = [e for e in eps if not (e.get("frontend_callers") or [])]


# ----------------------------------------------------------------------------
# B3: map theo tệp service frontend (từ frontend_callers)
# ----------------------------------------------------------------------------
def b3_rows():
    agg: dict[str, dict[str, int]] = {}
    for e in eps:
        status = e["status"]
        for caller in e.get("frontend_callers") or []:
            f = caller.replace("\\", "/").split("/")[-1]
            d = agg.setdefault(f, {"endpoints": 0, "THẬT": 0, "STUB": 0})
            d["endpoints"] += 1
            d["THẬT" if status != "STUB 501" else "STUB"] += 1
    return [
        {"file": k, **v}
        for k, v in sorted(agg.items(), key=lambda kv: (-kv[1]["endpoints"], kv[0]))
    ]


b3 = b3_rows()

# ----------------------------------------------------------------------------
# B2: nav "chờ backend" suy ra từ routes audit (không còn mục planned trong nav)
# ----------------------------------------------------------------------------
b2 = [r for r in routes_audit if r["category"] != "(1) Hoạt động đầy đủ có dữ liệu"]

# ----------------------------------------------------------------------------
# C2/C3/C4/F/G: phân tích có định hướng (bằng chứng tham chiếu artifacts)
# ----------------------------------------------------------------------------
c2 = [
    {
        "module": "Người dùng demo",
        "have": "users 18 (13 SV, 4 GV, 1 admin), student_profiles 13",
        "need": "thêm ~15-25 SV phân bố lớp/khoa, có tiến độ khác nhau",
        "source": "script sinh (chấp nhận: gắn nhãn dữ liệu mẫu)",
        "license": "—",
    },
    {
        "module": "Môn học / khái niệm",
        "have": "courses 11, concepts 76, chapters 3, semesters 3",
        "need": "xác nhận bộ khái niệm (đặc biệt cpt_ai_llm) bởi giảng viên",
        "source": "seed có sẵn; GV xác nhận",
        "license": "nội dung khoa",
    },
    {
        "module": "Học liệu (PDF/video)",
        "have": "documents 1 (video C, có 1 text_chunk)",
        "need": "10-15 tài liệu/3 môn: 4-6 PDF + 4-6 video có phụ đề + chapters",
        "source": "tái sử dụng mock documents.ts (88 KB) + video mẫu; giáo trình thật cần GV",
        "license": "video/PDF tự soạn OK; giáo trình bản quyền",
    },
    {
        "module": "Transcript/chunks AI",
        "have": "text_chunks 1, transcripts 0",
        "need": "phụ đề + chunks cho mọi video",
        "source": "script sinh từ phụ đề; hoặc YouTube transcript",
        "license": "—",
    },
    {
        "module": "Bài giảng GV",
        "have": "lecture_notes 1 (đã xuất bản)",
        "need": "3-5 bài giảng (2 nháp + 2 xuất bản) để demo duyệt/soạn",
        "source": "tái sử dụng mock lecture-notes.ts (13 KB)",
        "license": "tự soạn",
    },
    {
        "module": "Flashcard",
        "have": "decks 1, flashcards 3, reviews 2",
        "need": "40-60 thẻ theo môn, phân bố trạng thái SM-2 khác nhau",
        "source": "tái sử dụng mock flashcards.ts (20 KB)",
        "license": "tự soạn",
    },
    {
        "module": "Ngân hàng câu hỏi",
        "have": "quiz_questions 168 (mẫu, chưa GV duyệt)",
        "need": "đề thi thật/khái niệm; attempts 30+ phân bố điểm cho dashboard GV",
        "source": "hiện có (mẫu) + GV cung cấp đề thật",
        "license": "đề thi: nội dung khoa",
    },
    {
        "module": "Giờ học / biểu đồ",
        "have": "study_sessions 10, heartbeats 7",
        "need": "~200 phiên trải 30 ngày, nhiều SV",
        "source": "script sinh",
        "license": "—",
    },
    {
        "module": "Gamification",
        "have": "user_gamification 1",
        "need": "gamification cho mọi SV demo + bảng xếp hạng sống động",
        "source": "script sinh",
        "license": "—",
    },
    {
        "module": "Diễn đàn",
        "have": "forum_questions 1, answers 1, votes 0",
        "need": "10-15 câu hỏi + trả lời + vote + 1 câu GV xác minh",
        "source": "tái sử dụng mock community.ts (42 KB)",
        "license": "tự soạn",
    },
    {
        "module": "AI hội thoại/FAQ/hộp thư",
        "have": "conversations 3, messages 4, audit ai_query 2",
        "need": "~20 hội thoại, 10 FAQ, 3-5 mục hộp thư, usage-log cho dashboard chi phí",
        "source": "script sinh + GV soạn FAQ",
        "license": "FAQ: GV duyệt",
    },
    {
        "module": "Embeddings/pgvector",
        "have": "embeddings 0 (chưa dùng)",
        "need": "nếu làm semantic search: embedding cho chunks",
        "source": "cần khóa API LLM (ngoài) hoặc model local",
        "license": "—",
    },
    {
        "module": "Thông báo",
        "have": "notifications 0",
        "need": "5-10 thông báo/SV demo",
        "source": "script sinh",
        "license": "—",
    },
    {
        "module": "Ghi chú / lịch",
        "have": "document_notes 0, learning_events 0",
        "need": "5 ghi chú + 5 sự kiện lịch",
        "source": "tái sử dụng mock calendar.ts (7.7 KB) + script",
        "license": "—",
    },
    {
        "module": "Nhóm học tập",
        "have": "chưa có bảng/endpoint (6 STUB)",
        "need": "bảng + seed 2-3 nhóm, thành viên, bài đăng",
        "source": "mock community.ts + viết mới",
        "license": "—",
    },
    {
        "module": "Luyện code",
        "have": "STUB toàn bộ (22), seed 0",
        "need": "10-20 bài (algorithms/DSA/OOP/SQL) + test case",
        "source": "tái sử dụng code-seeds*.ts (77 KB); judge cần sandbox",
        "license": "bài tập tự soạn",
    },
    {
        "module": "Tự luận",
        "have": "STUB toàn bộ (18), seed 0",
        "need": "2-4 đề + rubric + bài nộp mẫu",
        "source": "tái sử dụng mock essays.ts (23.6 KB)",
        "license": "tự soạn; rubric GV",
    },
    {
        "module": "Placement/roadmap/career/knowledge",
        "have": "STUB toàn bộ (8/14/10/5)",
        "need": "bộ đề kiểm tra đầu vào, đồ thị khái niệm (edges), dữ liệu nghề",
        "source": "tái sử dụng concepts.ts (35 KB)/roadmap.ts (14 KB)/career.ts (16.7 KB)",
        "license": "nội dung khoa xác nhận",
    },
    {
        "module": "SUS / đánh giá thực nghiệm",
        "have": "survey 3 STUB; 0 dữ liệu",
        "need": "phiên khảo sát thật với SV tham gia",
        "source": "cần người thật (không sinh được)",
        "license": "kết quả khảo sát",
    },
]

c3 = [
    {
        "mock_file": "questions.ts (102 KB)",
        "moved": "CÓ — 168 câu chuyển vào seed_data/quiz_questions.json → seed_sample_bfast.py",
        "auto_reusable": "đã tái sử dụng (converter một lần)",
    },
    {
        "mock_file": "documents.ts (88 KB)",
        "moved": "CHƯA (documents 1 dòng)",
        "auto_reusable": "một phần — cần script map id/format + upload tệp PDF/video thật",
    },
    {
        "mock_file": "community.ts (42 KB)",
        "moved": "CHƯA (forum 1/1)",
        "auto_reusable": "có thể converter (JSON → forum_questions/answers/votes)",
    },
    {
        "mock_file": "ai-corpus.ts (56 KB) + ai.ts (31.8 KB)",
        "moved": "CHƯA (FAQ/semantic cache trống)",
        "auto_reusable": "một phần — corpus FAQ convert; mock-router không chuyển được (logic client)",
    },
    {
        "mock_file": "concepts.ts (35.4 KB)",
        "moved": "CÓ (concepts 76 dòng)",
        "auto_reusable": "đã chuyển; edges knowledge-graph CHƯA",
    },
    {
        "mock_file": "courses.ts (24.3 KB)",
        "moved": "CÓ (courses 11, chapters, semesters)",
        "auto_reusable": "đã chuyển",
    },
    {
        "mock_file": "code-seeds*.ts (77 KB)",
        "moved": "CHƯA (module code toàn STUB)",
        "auto_reusable": "converter khả thi khi làm backend code",
    },
    {
        "mock_file": "essays.ts (23.6 KB)",
        "moved": "CHƯA (toàn STUB)",
        "auto_reusable": "converter khả thi khi làm backend essays",
    },
    {
        "mock_file": "flashcards.ts (20.1 KB)",
        "moved": "CHƯA (3 thẻ)",
        "auto_reusable": "converter dễ (front/back/hint)",
    },
    {
        "mock_file": "career.ts (16.7 KB) / roadmap.ts (14 KB) / lecture-notes.ts (13 KB) / users.ts (12.4 KB) / gamification.ts (16.3 KB) / notifications.ts (6.2 KB) / calendar.ts (7.7 KB)",
        "moved": "CHƯA hoặc cục bộ",
        "auto_reusable": "converter từng module khi backend tương ứng ra đời",
    },
]

c4 = {
    "auto_ok": [
        "tài khoản demo (SV/GV/admin), phiên học 30 ngày, XP/gamification, quiz attempts, thông báo, hội thoại AI, điểm diễn đàn, ghi chú, sự kiện lịch",
        "— điều kiện: gắn nhãn 'dữ liệu mẫu' trên UI + doc (đã thực hiện cho ngân hàng câu hỏi)",
    ],
    "need_teacher": [
        "giáo trình/PDF/video bài giảng thật (bản quyền nội dung khoa)",
        "đề thi + ngân hàng câu hỏi được duyệt (thay 168 câu mẫu)",
        "xác nhận bộ khái niệm/đồ thị kiến thức (cpt_ai_llm — docs/OPEN_QUESTIONS.md)",
        "xác nhận hiển thị tên cán bộ (trang Giới thiệu)",
        "nội dung FAQ chính thức",
    ],
    "need_real_people": [
        "khảo sát SUS với người dùng thật",
        "đánh giá thực nghiệm (pre/post-test, nhóm đối chứng)",
    ],
}

f_deps = [
    {
        "item": "Khóa API LLM (GEMINI_API_KEY/OPENAI_API_KEY)",
        "who": "chủ dự án/user",
        "blocks": "AI trả lời sinh động ngoài retrieval; embedding/semantic search. Hiện retrieval-only vẫn demo được.",
        "evidence": "[ĐỌC MÃ] .env không có biến khóa; llm_provider.py:127-128,194-210",
    },
    {
        "item": "Tài liệu/giáo trình + video bài giảng thật của khoa",
        "who": "giảng viên/khoa",
        "blocks": "demo nội dung học liệu phong phú; transcript AI; ngân hàng câu hỏi chính thức",
        "evidence": "[ĐỌC MÃ] documents 1 dòng; KNOWN_LIMITATIONS mục dữ liệu mẫu",
    },
    {
        "item": "Xác nhận khái niệm thứ 76 (cpt_ai_llm)",
        "who": "giảng viên",
        "blocks": "sơ đồ kiến thức/roadmap hiển thị 'chính thức'",
        "evidence": "[ĐỌC MÃ] docs/OPEN_QUESTIONS.md",
    },
    {
        "item": "Xác nhận hiển thị tên cán bộ",
        "who": "giảng viên/khoa",
        "blocks": "trang Giới thiệu/school công bố",
        "evidence": "[ĐỌC MÃ] KNOWN_LIMITATIONS backend",
    },
    {
        "item": "Khảo sát SUS + thực nghiệm với sinh viên thật",
        "who": "nhóm nghiên cứu",
        "blocks": "chương đánh giá đồ án",
        "evidence": "[SUY RA] survey STUB; không tự sinh dữ liệu người thật",
    },
    {
        "item": "Quyền Docker/máy chủ (cổng 3000/5433/6380/8080)",
        "who": "user máy",
        "blocks": "chạy compose demo",
        "evidence": "[ĐÃ CHẠY] compose đang sống",
    },
    {
        "item": "Kho GitHub + đăng nhập push (Git Credential Manager)",
        "who": "user",
        "blocks": "đẩy mã; không --force nếu kho có commit khởi tạo",
        "evidence": "[SUY RA] history frontend có merge 'commit khởi tạo GitHub (LICENSE)'",
    },
    {
        "item": "SMTP server (quên mật khẩu thật)",
        "who": "user/IT khoa",
        "blocks": "forgot-password end-to-end; hiện token chỉ log server",
        "evidence": "[ĐỌC MÃ] auth.py:510-560, _debts.json",
    },
    {
        "item": "Hosting HTTPS/domain nếu triển khai công khai",
        "who": "user/khoa",
        "blocks": "triển khai ngoài localhost",
        "evidence": "[ĐỌC MÃ] compose không có TLS",
    },
    {
        "item": "Duyệt dữ liệu mẫu (gỡ nhãn 'dữ liệu mẫu')",
        "who": "giảng viên",
        "blocks": "chuyển nội dung demo thành chính thức",
        "evidence": "[ĐỌC MÃ] docs/KNOWN_LIMITATIONS.md mục 14",
    },
]

g1 = [
    {
        "batch": "1. Xương sống dữ liệu demo",
        "scope": "Seed mở rộng: 20-30 SV nhiều tiến độ, 10-15 học liệu, 40-60 flashcard, attempts phân bố, 200 phiên học 30 ngày, gamification, thông báo, diễn đàn",
        "endpoints": "0 (không code mới)",
        "data": "converter mock→seed cho documents/flashcards/community",
        "ui": "0 (trang đã render khi có dữ liệu)",
        "deps": "—",
        "effort": "S (giả định: converter JSON định dạng phẳng ~2-3h/module)",
        "value": "cao",
        "risk": "thấp",
    },
    {
        "batch": "2. AI củng cố + chi phí",
        "scope": "AiUsageLog model thật; /ai/usage-logs trả dữ liệu thật; quota lưu DB (bỏ in-memory); /ai/cache + /ai/forum-threads dữ liệu thật; seed 10 FAQ",
        "endpoints": "5 làm thật (hiện stub/rỗng)",
        "data": "FAQ từ mock ai-corpus.ts",
        "ui": "admin/ai + advisor đã sẵn UI",
        "deps": "1",
        "effort": "M",
        "value": "cao",
        "risk": "thấp",
    },
    {
        "batch": "3. Dashboard giảng viên + cảnh báo sớm",
        "scope": "7 endpoint teacher-analytics thật từ study_sessions/quiz_attempts/flashcard_reviews có sẵn",
        "endpoints": "7",
        "data": "cần đợt 1 (nhiều SV có tiến độ)",
        "ui": "/teacher + /teacher/at-risk đã có",
        "deps": "1",
        "effort": "M",
        "value": "cao",
        "risk": "thấp",
    },
    {
        "batch": "4. Kiến thức: sơ đồ + lộ trình",
        "scope": "knowledge (5) thật từ bảng concepts + edges mới; roadmap (14 → thu gọn 6 endpoint đọc seed)",
        "endpoints": "11",
        "data": "edges từ concepts.ts",
        "ui": "đã có sẵn",
        "deps": "—",
        "effort": "L",
        "value": "vừa",
        "risk": "trung bình (cần xác nhận khái niệm)",
    },
    {
        "batch": "5. Kiểm tra đầu vào (placement)",
        "scope": "8 endpoint: đề (tái dùng quiz_questions), làm bài, lưu kết quả, gợi ý lộ trình",
        "endpoints": "8",
        "data": "bộ đề phân loại",
        "ui": "đã có",
        "deps": "1",
        "effort": "M",
        "value": "vừa",
        "risk": "thấp",
    },
    {
        "batch": "6. Ghi chú + lịch + nhóm",
        "scope": "notes (4), calendar (5), groups (6) CRUD đơn giản + bảng mới",
        "endpoints": "15",
        "data": "mock calendar/community",
        "ui": "đã có",
        "deps": "—",
        "effort": "M",
        "value": "vừa",
        "risk": "thấp",
    },
    {
        "batch": "7. Luyện code (judge)",
        "scope": "22 endpoint: chọn sandbox Python trong container (giới hạn tài nguyên) hoặc engine đơn giản; bài từ code-seeds*.ts",
        "endpoints": "22",
        "data": "bài + test case từ mock",
        "ui": "đã có; đang 4 console error ở /vi/code",
        "deps": "—",
        "effort": "L",
        "value": "cao",
        "risk": "cao (bảo mật sandbox)",
    },
    {
        "batch": "8. Tự luận",
        "scope": "18 endpoint: CRUD đề, nộp bài, chấm tay GV + rubric",
        "endpoints": "18",
        "data": "mock essays.ts",
        "ui": "đã có; /essays/review 21 console error cần sửa",
        "deps": "—",
        "effort": "M",
        "value": "vừa",
        "risk": "thấp",
    },
    {
        "batch": "9. Nhóm nhỏ còn lại",
        "scope": "career (10), contributions (6), pomodoro (3), search (3), survey (3), learning-events (3)",
        "endpoints": "28",
        "data": "mock tương ứng",
        "ui": "đã có",
        "deps": "1",
        "effort": "M",
        "value": "thấp-vừa",
        "risk": "thấp",
    },
    {
        "batch": "10. Test debt + regression",
        "scope": "sửa conftest (NameError async_sessionmaker); bổ sung test cho 121 endpoint THẬT thiếu test (ưu tiên write-endpoint); pytest ổn định lại",
        "endpoints": "0 (test)",
        "data": "—",
        "ui": "—",
        "deps": "—",
        "effort": "L",
        "value": "cao (chất lượng)",
        "risk": "trung bình",
    },
    {
        "batch": "11. Bảo mật/ops",
        "scope": "HTTPS, script sao lưu DB, fix 3 critical npm audit, rate-limit cho endpoint viết mới, quét virus upload (tùy chọn)",
        "endpoints": "0",
        "data": "—",
        "ui": "—",
        "deps": "—",
        "effort": "M",
        "value": "vừa",
        "risk": "thấp",
    },
]

g2 = [
    "Sửa conftest.py:86 thiếu import async_sessionmaker → pytest chạy lại được (~10 phút, chặn toàn bộ kiểm thử backend)",
    "Seed đợt 1 cho users/study_sessions/gamification → /stats, /dashboard, leaderboard có số liệu ngay",
    "Seed thông báo (notifications) → chuông thông báo không trống",
    "Seed 10 FAQ → nhãn 'Từ FAQ' + kênh miễn phí demo được ngay",
    "Gắn badge 'Dữ liệu mẫu'/'Sắp ra mắt' cho các trang category (3)/(4) thay vì nội dung lỗi",
    "Sửa 21 console error ở /essays/review và 4 ở /vi/code (không cần backend: defensive render)",
    "README quickstart 2 kho + .env.example chỉ placeholder (kiểm tra lại sau các commit perf)",
    "Trang /school + /about: chèn nội dung TBU chính thức đã có từ mốc school-info",
]

g3 = [
    {
        "item": "Streaming SSE thật cho AI",
        "why": "frontend đã giả lập stream ổn định từ POST /ai/messages; giá trị demo thấp so với công sức backend SSE",
    },
    {
        "item": "pgvector/semantic search + embeddings",
        "why": "cần khóa API/model ngoài + toàn bộ pipeline embedding; retrieval từ khóa đang đủ cho demo tài liệu ít",
    },
    {
        "item": "Sandbox judge đa ngôn ngữ (C/Java…)",
        "why": "rủi ro bảo mật cao; nên làm Python-only hoặc dùng engine mock backend trước",
    },
    {
        "item": "Đa ngôn ngữ en nâng cao (bổ sung bản dịch thiếu)",
        "why": "mục tiêu đồ án là tiếng Việt; số khóa vi/en đã đối soát",
    },
    {"item": "Video đa nguồn (Vimeo/local CDN)", "why": "YouTube + file hiện đủ"},
    {
        "item": "Đổi thư viện biểu đồ / micro-frontend hóa",
        "why": "chỉ làm khi hiệu năng thực sự chặn demo (Lighthouse 46 mobile đã ghi nhận, ưu tiên lazy-load đã làm)",
    },
]

g4 = [
    "Mỗi đợt: 1 nhánh riêng, gate tối thiểu ruff + mypy --strict + pytest (số test không giảm) cho backend; lint + tsc + vitest cho frontend; đếm test trước/sau và ghi vào báo cáo đợt",
    "Dữ liệu mẫu đi kèm mỗi đợt: seed idempotent (chạy lại không nhân đôi), file trong scripts/seed_*.py, gắn nhãn 'dữ liệu mẫu' trên UI + KNOWN_LIMITATIONS",
    "API_CONTRACT.md cập nhật cùng commit với code (không để lệch 182 endpoint như hiện tại)",
    "Không push/merge khi chưa được lệnh; commit local; báo cáo kèm bằng chứng lệnh + số liệu",
    "Mọi endpoint stub mới phải trả 501 rõ (không trả rỗng giả 200) để audit script phát hiện được",
]


# ----------------------------------------------------------------------------
# Metadata
# ----------------------------------------------------------------------------
def git(path: Path) -> str:
    return subprocess.run(
        ["git", "log", "--oneline", "-n", "1"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=path,
        check=True,
    ).stdout.strip()


backend_dir = Path(__file__).resolve().parents[1]
backend_head = git(backend_dir)
frontend_dir = backend_dir.parent / "tuhoc-opencode"
frontend_head = git(frontend_dir)

metadata = {
    "task": "AUDIT-1 — kiểm kê toàn bộ những gì chưa làm / chưa có dữ liệu mẫu / chưa phát triển",
    "generated_at": datetime.now(UTC).isoformat(),
    "branch": "audit-1",
    "backend_head": backend_head,
    "frontend_head": frontend_head,
    "backend_commit_date": subprocess.run(
        ["git", "log", "-n", "1", "--format=%ci"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=BASE_DIR,
        check=True,
    ).stdout.strip(),
    "frontend_commit_date": subprocess.run(
        ["git", "log", "-n", "1", "--format=%ci"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=frontend_dir,
        check=True,
    ).stdout.strip(),
    "env": "docker compose 4 container healthy (api/worker/postgres/redis); "
    "frontend production build NEXT_PUBLIC_USE_MOCK=false trên cổng 3000",
    "evidence_levels": "[ĐÃ CHẠY]=lệnh thật; [ĐỌC MÃ]=đã đọc tệp (đường dẫn:dòng); [SUY RA]=suy luận có lý do",
}

gap_report = {
    "audit_metadata": metadata,
    "endpoints": eps,
    "routes": routes_audit,
    "tables": tables,
    "features": features,
    "debts": debts,
    "batches": g1,
    "external_deps": f_deps,
    "a2_modules": a2,
    "a3_frontend_not_in_contract": frontend_not_in_contract,
    "a3_contract_not_called_count": len(contract_not_called),
    "b2_nav_pending": b2,
    "b3_services": b3,
    "c2_sample_data": c2,
    "c3_mock_reuse": c3,
    "c4_classification": c4,
    "g2_quick_wins": g2,
    "g3_drop_or_defer": g3,
    "g4_rules": g4,
}

with (AUDIT_DIR / "gap_report.json").open("w", encoding="utf-8") as f:
    json.dump(gap_report, f, indent=2, ensure_ascii=False)

# ----------------------------------------------------------------------------
# GAP_REPORT.md
# ----------------------------------------------------------------------------
L = []
add = L.append

add("# AUDIT-1 — Báo cáo kiểm kê khoảng trống (GAP REPORT)")
add("")
add(f"- Sinh lúc: {metadata['generated_at']} — nhánh `audit-1` (commit LOCAL, chưa merge/push)")
add(f"- Backend HEAD: `{backend_head}` (commit lúc {metadata['backend_commit_date']})")
add(f"- Frontend HEAD: `{frontend_head}` (commit lúc {metadata['frontend_commit_date']})")
add(f"- Môi trường đo: {metadata['env']}")
add(f"- Mức bằng chứng: {metadata['evidence_levels']}")
add("")
add("## Mục lục")
for h, a in [
    ("A. Kiểm kê endpoint backend", "a-kiểm-kê-endpoint-backend"),
    ("B. Kiểm kê giao diện", "b-kiểm-kê-giao-diện"),
    ("C. Kiểm kê dữ liệu mẫu", "c-kiểm-kê-dữ-liệu-mẫu"),
    ("D. Chức năng theo đặc tả", "d-chức-năng-theo-đặc-tả"),
    ("E. Nợ kỹ thuật và rủi ro", "e-nợ-kỹ-thuật-và-rủi-ro"),
    ("F. Phụ thuộc người dùng/bên ngoài", "f-phụ-thuộc-người-dùngbên-ngoài"),
    ("G. Kế hoạch hoàn thiện", "g-kế-hoạch-hoàn-thiện"),
]:
    add(f"- [{h}](#{a})")
add("")

# --- A ---
s = endpoints_audit["summary"]
add("## A. Kiểm kê endpoint backend")
add("")
add(
    "**[ĐÃ CHẠY]** Duyệt OpenAPI thật (GET /openapi.json) + gọi thật từng endpoint với token phù hợp "
    "(student/teacher/admin) — `scripts/audit_backend_endpoints.py`, kết quả `docs/audit/backend_endpoints_audit.json`."
)
add("")
add(f"- Hợp đồng docs/API_CONTRACT.md: {s['total_contract']} endpoint; OpenAPI thật: {len(eps)}")
add(f"- THẬT: {s['total_real']} (trong đó {s['total_missing_test']} THẬT NHƯNG THIẾU TEST)")
add(f"- STUB 501: {s['total_stub_501']}")
add("")
add("### A2. Tổng hợp theo module")
add("")
add("| Module | Tổng | THẬT | STUB 501 | Thiếu test | Nhóm chức năng người dùng bị ảnh hưởng |")
add("|---|---:|---:|---:|---:|---|")
for r in a2:
    add(
        f"| {r['module']} | {r['total']} | {r['real']} | {r['stub']} | {r['missing_test']} | {r['user_impact']} |"
    )
add("")
add("### A3. Đối chiếu hợp đồng ↔ frontend")
add("")
add("Frontend gọi nhưng KHÔNG có trong hợp đồng:")
add("")
add("| Method | Path | Frontend callers |")
add("|---|---|---|")
for x in frontend_not_in_contract:
    add(f"| {x['method']} | {x['path']} | {', '.join(x['callers'][:2])} |")
add("")
add(
    f"Endpoint trong OpenAPI nhưng frontend KHÔNG gọi: **{len(contract_not_called)}** "
    f"(chi tiết cột `frontend_callers` rỗng trong `gap_report.json:endpoints`)."
)
add("")
add("### A1. Bảng đầy đủ 319 endpoint")
add("")
add("| Service | Method | Path | Trạng thái | HTTP thật | Test | Frontend gọi |")
add("|---|---|---|---|---|---|---|")
for e in eps:
    st = e["status"]
    tests = len(set(e.get("test_files") or []))
    callers = e.get("frontend_callers") or []
    add(
        f"| {e['service']} | {e['method']} | `{e['path']}` | {st} | {e['live_http_code']} | "
        f"{tests} file | {len(callers)} |"
    )
add("")

# --- B ---
add("## B. Kiểm kê giao diện")
add("")
add(
    "**[ĐÃ CHẠY]** Playwright trình duyệt thật, đăng nhập từng vai trò (form UI), backend thật "
    "(production build USE_MOCK=false) — `scripts/audit_frontend_routes.mjs`, kết quả "
    "`docs/audit/frontend_routes_audit.json` + 60 ảnh `docs/audit/screenshots/`."
)
add("")
cnt = {}
for r in routes_audit:
    cnt[r["category"]] = cnt.get(r["category"], 0) + 1
add("### B1. Phân loại 59 route")
add("")
for k in sorted(cnt):
    add(f"- {k}: **{cnt[k]}**")
add("")
add("| Route | Vai trò | Loại | Endpoint 501 liên quan | Console errors |")
add("|---|---|---|---|---:|")
for r in routes_audit:
    e501 = ", ".join(r.get("http501Endpoints") or []) or "—"
    add(f"| `{r['path']}` | {r['role']} | {r['category']} | {e501} | {r['consoleErrorsCount']} |")
add("")
add("### B2. Nav/nút không làm gì")
add("")
add(
    "- Không còn mục nav `status: 'planned'` trong `src/lib/navigation.ts` (tất cả đánh `ready`) [ĐỌC MÃ]."
)
add(
    "- Nav dẫn tới trang trống/chờ backend (đồng nghĩa B1 loại 3/4/5): "
    + ", ".join(f"`{r['path']}`" for r in b2 if r["role"] != "public")
)
add(
    "- Nút bấm không hiệu quả: xem chi tiết `frontend_routes_audit.json:notes` (ví dụ các hành động ở trang "
    "/code, /essays bấm → 501 từ backend stub)."
)
add("")
add("### B3. Service frontend: mock ↔ http ↔ backend")
add("")
add("| Tệp service | Số endpoint gọi | Vào backend THẬT | Vào STUB 501 |")
add("|---|---:|---:|---:|")
for r in b3:
    add(f"| `{r['file']}` | {r['endpoints']} | {r['THẬT']} | {r['STUB']} |")
add("")
add(
    "Logic frontend tính ở client CHƯA có ở server (cần chuẩn hóa xuống server): "
    "SM-2 xem trước ở UI (server đã có SM-2 thật `app/services/sm2.py` — chỉ còn UI preview), "
    "mastery/roadmap/placement/ai-router (4 chế độ + scope)/judge (MetCode…)/XP hiển thị — "
    "chi tiết từng mục trong bảng D."
)
add("")

# --- C ---
add("## C. Kiểm kê dữ liệu mẫu")
add("")
add("### C1. Đếm mọi bảng [ĐÃ CHẠY]")
add("")
add("psql `\\gexec` đếm `count(*)` từng bảng trên DB dev `alh` (docker compose).")
add("")
add("| Bảng | Số dòng | Nguồn | Module |")
add("|---|---:|---|---|")
for t in tables:
    add(f"| `{t['table']}` | {t['rows']} | {t['source']} | {t['module']} |")
add("")
add("### C2. Dữ liệu mẫu tối thiểu theo module")
add("")
add("| Module | Hiện có | Cần thêm | Nguồn tạo | Bản quyền |")
add("|---|---|---|---|---|")
for r in c2:
    add(f"| {r['module']} | {r['have']} | {r['need']} | {r['source']} | {r['license']} |")
add("")
add("### C3. Đối chiếu mock frontend ↔ seed backend")
add("")
add("| Tệp mock | Đã chuyển sang backend? | Tái sử dụng tự động? |")
add("|---|---|---|")
for r in c3:
    add(f"| `{r['mock_file']}` | {r['moved']} | {r['auto_reusable']} |")
add("")
add("### C4. Phân loại dữ liệu")
add("")
add("**(a) Sinh tự động — chấp nhận, gắn nhãn 'dữ liệu mẫu':** " + "; ".join(c4["auto_ok"]))
add("")
add("**(b) Cần giảng viên/khoa cung cấp:**")
for x in c4["need_teacher"]:
    add(f"- {x}")
add("")
add("**(c) Cần người thật:**")
for x in c4["need_real_people"]:
    add(f"- {x}")
add("")

# --- D ---
add("## D. Chức năng theo đặc tả gốc")
add("")
demo = {"có": 0, "một phần": 0, "không": 0}
for f_ in features:
    demo[f_["demo_ready"]] += 1
add(
    f"**Tổng: {len(features)} nhóm — đủ demo: {demo['có']} · một phần: {demo['một phần']} · không: {demo['không']}**"
)
add("")
add(
    "| Chức năng | Frontend (mock) | Backend thật | Dữ liệu mẫu | Đủ demo? | Còn thiếu | Bằng chứng |"
)
add("|---|---|---|---|---|---|---|")
for f_ in features:
    add(
        f"| {f_['group']} | {f_['frontend_mock']} | {f_['backend']} | {f_['sample_data']} | "
        f"**{f_['demo_ready']}** | {f_['missing']} | {f_['evidence']} |"
    )
add("")
add("### AI hiện chạy cách nào")
add("")
for line in [
    "- **retrieval-only mặc định**: `.env` KHÔNG có `GEMINI_API_KEY`/`OPENAI_API_KEY` → không gọi model nào [ĐỌC MÃ llm_provider.py:127-128,194-210].",
    "- **Streaming SSE: KHÔNG có** ở backend; frontend giả lập stream từ `POST /ai/messages` [ĐỌC MÃ src/services/ai.service.ts:236-275].",
    "- **Citation thật**: từ `text_chunks` (đã chạy tay → 201 với citation kind=video) [ĐÃ CHẠY].",
    "- **Routing FAQ/cache/forum**: FAQ thật (miễn quota khi khớp `is_faq`); cache + forum-threads trả rỗng cứng [ĐỌC MÃ ai.py:555-562].",
    "- **Quota 20/ngày**: thật nhưng lưu in-memory (`DAILY_QUOTA_USAGE`) — mất khi restart [ĐỌC MÃ ai.py:22-26].",
    "- **AiUsageLog**: KHÔNG có model riêng; log ghi qua `AuditLog(action='ai_query')` (2 dòng) [ĐÃ CHẠY SQL].",
    "- **embedding/pgvector**: bảng `embeddings` 0 dòng — chưa dùng; không semantic cache [ĐÃ CHẠY C1].",
    "- **ai-router mock frontend CHƯA có ở backend**: 4 chế độ (rag/socratic/code-explain/career-advice), scope tìm kiếm, semantic search, suggestions — payload backend chỉ nhận `content/conversationId/courseId/documentId` [ĐỌC MÃ ai.py:43-48].",
]:
    add(line)
add("")

# --- E ---
add("## E. Nợ kỹ thuật và rủi ro")
add("")
cat_cnt = {}
for d in debts:
    cat_cnt[d["category"]] = cat_cnt.get(d["category"], 0) + 1
add(
    "Số item: "
    + " · ".join(f"{k}: {v}" for k, v in sorted(cat_cnt.items()))
    + f" — tổng {len(debts)}"
)
add("")
add("| Nhóm | Mục | Mức | Bằng chứng |")
add("|---|---|---|---|")
for d in debts:
    add(f"| {d['category']} | {d['title']} | **{d['severity']}** | {d['evidence']} |")
add("")
add("### E3 Hiệu năng [ĐÃ CHẠY]")
add("")
add(
    "- `/ready` trung bình 43.3 ms; `/vi/dashboard` (prod) trung bình 141.3 ms; `/api/v1/courses` 401 sau ~4.7 ms."
)
add(
    "- Lighthouse lưu sẵn: mobile dashboard 46/100, desktop 61/100 (đã lazy-load recharts, giảm 40 chunk ban đầu)."
)
add("")
add("### E4 Số kiểm thử [ĐÃ CHẠY]")
add("")
add(
    "- Backend: **pytest KHÔNG chạy được** trên audit-1 — `tests/integration/conftest.py:86` thiếu import `async_sessionmaker` (NameError khi collect; regression commit 2026-11-14). Đếm tĩnh: 147 hàm test (110 integration + 33 unit + 4 contract). Lần chạy đầy đủ gần nhất đạt 178 passed (2026-11-08, b-fast-2)."
)
add(
    "- Frontend: ~1024 test vitest (đếm tĩnh 102 file, chưa chạy full); Playwright: 95 test mock (chromium), real-backend 3 + admin 5 + journey 11."
)
add("")

# --- F ---
add("## F. Phụ thuộc người dùng / bên ngoài")
add("")
add("| Việc | Ai cần làm | Chặn chức năng gì | Bằng chứng |")
add("|---|---|---|---|")
for x in f_deps:
    add(f"| {x['item']} | {x['who']} | {x['blocks']} | {x['evidence']} |")
add("")

# --- G ---
add("## G. Kế hoạch hoàn thiện")
add("")
add("### G1. Các đợt đề xuất (trước: cơ bản chạy được → sau: nâng cao)")
add("")
add(
    "| Đợt | Phạm vi | Endpoint cần làm | Dữ liệu mẫu | UI cần nối/sửa | Phụ thuộc | Công sức | Giá trị demo | Rủi ro |"
)
add("|---|---|---|---|---|---|---|---|---|")
for b in g1:
    add(
        f"| {b['batch']} | {b['scope']} | {b['endpoints']} | {b['data']} | {b['ui']} | {b['deps']} | {b['effort']} | **{b['value']}** | {b['risk']} |"
    )
add("")
add("### G2. Quick wins (< 1 giờ)")
add("")
for x in g2:
    add(f"- {x}")
add("")
add("### G3. Nên bỏ / hoãn")
add("")
for x in g3:
    add(f"- **{x['item']}** — {x['why']}")
add("")
add("### G4. Quy tắc làm việc cho các đợt sau")
add("")
for x in g4:
    add(f"- {x}")
add("")
add("---")
add(
    "*Báo cáo sinh tự động bởi `scripts/generate_gap_report.py`; artifacts gốc: "
    "`backend_endpoints_audit.json`, `frontend_routes_audit.json`, `_features.json`, `_debts.json`, `screenshots/`.*"
)

with (AUDIT_DIR / "GAP_REPORT.md").open("w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(L))

print(
    f"OK: gap_report.json ({len(eps)} endpoints, {len(routes_audit)} routes, {len(tables)} tables, "
    f"{len(features)} features, {len(debts)} debts, {len(g1)} batches)"
)
print(f"OK: GAP_REPORT.md ({len(L)} dòng)")
