# CUR-15 SUMMARY (A -> G)

## 1. Vấn đề đã xử lý (11 mục + đăng ký)
- **(1) Danh sách SV cho GV (`/teacher/students` + `/teacher/students/[id]`)**: thêm API phân trang, tìm có/không dấu, lọc lớp/lĩnh vực/rủi ro, CSV BOM, gửi nhắc học, AuditLog, và sửa `/teacher/at-risk` đọc cả `TeacherProfile.assigned_class_names` (hết `0/0`).
- **(2) `/achievements`**: nhiệm vụ bám dữ liệu thật (`LearningEventRecord`, `FlashcardReview`, `StudySession`, `QuizAttempt`, `CodeSubmissionRecord`); `claim_quest_reward` commit + `409` chống nhận lặp; reload giữ `Đã nhận`, header XP cập nhật ngay.
- **(3) Pomodoro**: mở khóa sidebar `/tools/pomodoro`, bỏ nhãn `Sắp ra mắt`.
- **(4) Điều hướng**: ẩn `Lịch & deadline`, `Tìm kiếm`, `Đóng góp học liệu`, `Nhóm học tập`, `Duyệt đóng góp`; route cũ chuyển hướng về `/dashboard`; giữ `Ctrl+K`.
- **(5) Thống kê (`/study/stats`)**: tính từ bảng thật (`flashcardsReviewed`, `quizCount`, `quizAccuracy`, `codeAccepted`, `streakDays`, `masteredConcepts`).
- **(6)-(8) Lộ trình & học liệu**: đồng bộ 753 tiêu đề YouTube (`0` lệch), sửa 1.058 liên kết (`1512/1512` hợp lệ), soạn 454 bài giảng markdown (`454/454` Python block chạy sạch), sửa định tuyến `lecture`/`reading` -> `/documents/{id}`.
- **(9) Placement**: trả `codeSnippet`/`codeLanguage`, tự nộp khi hết câu (hết treo ~10 câu), trả `trackDecision` + `POST /curriculum/placement/accept`.
- **(10) Tìm kiếm `Ctrl+K`**: sửa lỗi `.tags` undefined + `SearchErrorBoundary`.
- **(11) Header**: `GET /me/header-stats` từ `XpLedgerEntry` (đối soát 10/10 user `0` lệch), ẩn chip XP/streak ở GV/Admin.
- **(+) Đăng ký**: `RegisterPayload` khớp `min_length=6` và email rỗng.

## 2. Kiểm thử & Bằng chứng
- `pytest` (container `api`, bỏ qua 4 tệp host-layout & `e2e`): **518 passed, 1 skipped** + `test_z_migration_cycle.py`: **1 passed** (tổng **519 passed**, trước: `509`).
- `vitest`: **115 files / 1119 passed** (`>= 1119`); `tsc --noEmit`: 0 lỗi; `next lint`: 0 lỗi.
- Playwright gõ/bấm tay 3 vai trò (`2599511`, `GV0219`, `AD99511`) trên `http://localhost:3000`: **0 failures**, 0 lỗi 500/pageerror; tài khoản tạm đã xóa (`DELETE 3`).
- `self_audit.py`: **ALL PASS (9/9)**; `reconcile_header` & `reconcile_stats`: **0 mismatches**; `check_titles`: **0**; `check_roadmap_links`: **1512/1512 ok**.
- Chi tiết lưu tại `docs/evidence/cur15a_audit.md`, `cur15c_roadmap_links.md`, `cur15g_e2e_report.md`, `PROGRESS.md`.
