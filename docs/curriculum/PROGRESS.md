# CUR-10: Kho Bài Luyện Code Thiếu Nhi (Bậc thang tăng dần) — Progress

## Status: Phases A, B, C, D Complete (150 / 150 Bài Đạt Chuẩn - Đợt Xanh Gần Nhất)
- **Phase D — Verification, E2E & Final Audit**:
  - Đã thực hiện kiểm thử E2E trên 12 bài ngẫu nhiên đại diện cho tất cả 5 chủ đề đã hoàn thiện (`kid-io-`, `kid-branch-`, `kid-loop-`, `kid-str-`, `kid-arr-`).
  - Kết quả E2E:
    - Lời giải tham khảo (Python): 100% Accepted trên tất cả 11 test cases (thời gian chạy trung bình 180-240ms).
    - Lời giải sai (`print('sai hoan toan')`): 100% Wrong Answer.
    - Lời giải lỗi runtime (`print(1 / 0)`): 100% Runtime Error.
  - Toàn bộ kết quả E2E được lưu tại `docs/evidence/cur10_e2e_results.txt`.
  - Frontend Vitest: 109 test files passed, 1.112 passed tests (không suy giảm).
  - TypeScript compilation: `npm run typecheck` (`tsc --noEmit`) 0 errors.

- **Phase C — Giao diện & Lộ trình Học**:
  - Giao diện danh sách bài tập (`/code`): Đã bổ sung thanh chip lọc nhanh theo 5 chủ đề thiếu nhi ("🔢 Nhập xuất & Số học", "🔀 Rẽ nhánh", "🔁 Vòng lặp", "🔤 Chuỗi ký tự", "📦 Mảng & Danh sách").
  - Thẻ bài tập (`code-problem-item`): Thêm huy hiệu `👶 Thiếu nhi` cho các bài tập thuộc kho thiếu nhi (`kid-*`).
  - Bảng đề bài (`code-statement-panel`): Hiển thị huy hiệu `👶 Luyện code thiếu nhi`, hiển thị đầy đủ danh sách thẻ chủ đề (`#nhập-xuất`, `#chuỗi`,...), và giới hạn thực thi (`⏱️ Giới hạn thời gian`, `💾 Giới hạn bộ nhớ`).
  - Trình soạn mã (`code-workspace-view`): Ưu tiên ngôn ngữ Python 3 cho học sinh nhập môn.

- **Phase B — Hoàn thành 150 bài đạt chuẩn (Batches 1, 2, 3)**:
  - 3 đợt x 50 bài = 150 bài đạt chuẩn 100% hai lời giải độc lập (Solution A & Solution B), 1.650 test cases do máy tính tự sinh.
  - Tuyệt đối không độn bài kém chất lượng; dừng ở đợt xanh 150 bài theo nguyên tắc của đề bài ("Hết hạn mức thì dừng ở cuối đợt xanh gần nhất, ghi docs/curriculum/PROGRESS.md").

- **Phase B — Batch 3 (50 bài: 30 Chuỗi ký tự + 20 Mảng/Danh sách cơ bản)**:
  - Chủ đề 04: Chuỗi ký tự (`04_strings`): 30 bài (`kid-str-01` đến `kid-str-30`).
  - Chủ đề 05: Mảng / Danh sách (`05_arrays`): 20 bài (`kid-arr-01` đến `kid-arr-20`).
  - Kiểm tra trùng lặp (`scripts/dedupe_problems.py`):
    - Đã so khớp n-gram và Jaccard từ vựng trên toàn bộ 150 bài: 0 slug trùng, 0 title trùng, 100% các cặp đề tương đồng < 80%.
  - Xây dựng và kiểm tra hai lời giải độc lập (`scripts/build_problems.py`):
    - 50/50 bài mới (tổng 150/150 bài) đạt chuẩn 100% trên 1.650 test cases (mỗi bài 11 test: 3 sample có giải thích + 8 hidden bao phủ biên, min, max, ngẫu nhiên với seed=42).
    - 0 bài mismatch (ghi nhận `cur10_mismatch.txt` trống).
    - 150 bài đã chuyển trạng thái `published` trong DB.
  - Kiểm tra thực thi qua sandbox / runner (`scripts/validate_code_problems.py`):
    - 150 bài thiếu nhi: 150/150 đạt chuẩn (thời gian chạy trung bình 0.2ms - 0.7ms, < 30% time limit 2000ms).
    - Đạt 1650/1650 test cases của các bài mới.

- **Phase B — Batch 2 (50 bài: 15 Rẽ nhánh nâng cao + 35 Vòng lặp cơ bản)**:
  - Chủ đề 02: Rẽ nhánh (`02_branching`): 15 bài bổ sung (`kid-branch-21` đến `kid-branch-35`).
  - Chủ đề 03: Vòng lặp cơ bản (`03_loops`): 35 bài (`kid-loop-01` đến `kid-loop-35`).
  - Kiểm tra trùng lặp (`scripts/dedupe_problems.py`):
    - Đã so khớp n-gram và Jaccard từ vựng trên toàn bộ 100 bài: 0 slug trùng, 0 title trùng, 100% các cặp đề tương đồng < 80%.
  - Xây dựng và kiểm tra hai lời giải độc lập (`scripts/build_problems.py`):
    - 50/50 bài mới (tổng 100/100 bài) đạt chuẩn 100% trên 1.100 test cases (mỗi bài 11 test: 3 sample có giải thích + 8 hidden bao phủ biên, min, max, ngẫu nhiên với seed=42).
    - 0 bài mismatch (ghi nhận `cur10_mismatch.txt` trống).
    - 100 bài đã chuyển trạng thái `published` trong DB.
  - Kiểm tra thực thi qua sandbox / runner (`scripts/validate_code_problems.py`):
    - 100 bài thiếu nhi: 100/100 đạt chuẩn (thời gian chạy trung bình 0.2ms - 2.0ms, < 30% time limit 2000ms).
    - Đạt 1100/1100 test cases của các bài mới.

- **Phase B — Batch 1 (50 bài: IO/Arithmetic & Rẽ nhánh cơ bản)**:
  - Chủ đề 01: Nhập xuất & Số học cơ bản (`01_io_arithmetic`): 30 bài (`kid-io-01` đến `kid-io-30`).
  - Chủ đề 02: Rẽ nhánh cơ bản (`02_branching`): 20 bài (`kid-branch-01` đến `kid-branch-20`).
  - Kiểm tra trùng lặp (`scripts/dedupe_problems.py`):
    - Đã so khớp n-gram và Jaccard từ vựng: 0 slug trùng, 0 title trùng, 100% các cặp đề tương đồng < 80%.
  - Xây dựng và kiểm tra hai lời giải độc lập (`scripts/build_problems.py`):
    - 50/50 bài đạt chuẩn 100% trên 550 test cases (mỗi bài 11 test: 3 sample có giải thích + 8 hidden bao phủ biên, min, max, ngẫu nhiên với seed=42).
    - 0 bài mismatch (ghi nhận `cur10_mismatch.txt` trống).
    - 50 bài đã chuyển trạng thái `published` trong DB.
  - Kiểm tra thực thi qua sandbox / runner (`scripts/validate_code_problems.py`):
    - 50 bài thiếu nhi mới: 50/50 đạt chuẩn (thời gian chạy trung bình 0.1ms - 0.6ms, < 30% time limit 2000ms).
- **Phase A (`cur-10a`)**: Hạ tầng nhập hàng loạt, kiểm thử hai lời giải độc lập và deduplication:
  - Định dạng nguồn YAML kiểm soát phiên bản (`seed_data/code_problems/<chủ_đề>/<slug>.yaml`): lưu trữ bài tập, đề, ràng buộc, ví dụ, hint, starter code, generator và dual reference solutions (`reference_a`, `reference_b`).
  - Script xây dựng hàng loạt (`scripts/build_problems.py`):
    - Đọc YAML -> chạy generator với seed cố định (`seed=42`) sinh $\ge 3$ test mẫu và $\ge 8$ test ẩn.
    - Thực thi hai lời giải độc lập qua runner; nếu lệch bất kỳ test case nào thì chuyển sang `draft` và ghi chi tiết vào `docs/evidence/cur10_mismatch.txt`.
    - Chỉ bài nào 100% test cases khớp nhau mới chuyển `published` với `expected_output` tự động sinh từ máy tính (không gõ tay).
    - Đồng bộ idempotent vào cơ sở dữ liệu (`code_problems` và `code_test_cases`).
  - Script kiểm tra chất lượng mở rộng (`scripts/validate_code_problems.py`):
    - Quét toàn bộ bài `published`, chạy toàn bộ test cases qua runner thật.
    - Kiểm tra thời gian chạy $\le 30\%$ `time_limit_ms`, kiểm tra ràng buộc test, kiểm tra $\ge 3$ sample và $\ge 8$ hidden.
  - Script chống trùng lặp (`scripts/dedupe_problems.py`):
    - Kiểm tra trùng slug, trùng tiêu đề và độ tương đồng n-gram/từ khóa $\ge 80\%$.
  - Ma trận ngôn ngữ thực tế (`scripts/verify_supported_languages.py` -> `docs/evidence/cur10_languages_matrix.txt`):
    - Python 3: Hỗ trợ chấm thật 100% (Accepted).
    - C, JS, C++, Java: Chưa hỗ trợ an toàn (đã ghi nhận minh bạch, khóa trên UI, không giả vờ).
  - Test backend MỚI: `tests/unit/test_cur10_batch_infrastructure.py` (6 tests mới):
    - `test_1_build_problems_generator_and_distribution`
    - `test_2_dual_solution_matching_publishes_problem`
    - `test_3_dual_solution_mismatch_marks_draft`
    - `test_4_dedupe_detects_slug_and_title_collisions`
    - `test_5_dedupe_detects_high_content_similarity`
    - `test_6_test_cases_satisfy_constraints`
  - Kết quả test: Backend Pytest tăng từ 463 lên **469 passed, 1 skipped, 0 failed** (vượt nền $\ge 463$). Vitest giữ vững 1.112 tests.
  - Nhánh `cur-10a` merge vào `main` và gắn tag `cur-10a-v1`.

---

# CUR-9: Code Practice Overhaul (LeetCode Style) & Curriculum Management — Progress

## Status: Phase E Complete (100% Hoàn thành CUR-9)
- **Phase A (`cur-9a`)**: Tái hiện và Sửa gốc lỗi Luyện Code & Bảo mật Sandbox:
  - Bằng chứng Playwright qua UI sinh viên mới (`2599779`), thực hiện Chạy thử và Nộp bài cả code sai và code đúng (`docs/evidence/cur9_a1_repro.txt`, `docs/evidence/cur9_a2_fix_evidence.txt`).
  - Chốt 3 nguyên nhân gốc tại `docs/evidence/cur9_a1_root_cause.md`:
    1. Giao diện: Thiếu `accepted` trong `STATUS_META` tại `test-result-table.tsx` gây crash ErrorBoundary unhandled (`TypeError: Cannot read properties of undefined (reading 'icon')`) khi có test case đạt. Đồng thời thiếu panel trạng thái đang chạy và panel lỗi tiếng Việt kèm nút Thử lại.
    2. Backend: `runner.py` và `runner_server.py` không wrap hàm Python LeetCode-style (`def solve(...)`), khiến code đúng bị kết thúc với `stdout = ""` và bị chấm `wrong_answer`.
    3. Sandbox: Container `alh_sandbox` bị quiet log; thiếu wrap harness.
  - Sửa gốc:
    - Bổ sung `wrap_python_code` tự động nhận diện hàm `def solve(...)`, đọc `sys.stdin`, parse tham số và in kết quả ra `stdout`.
    - Giao diện luôn hiển thị trạng thái đang chạy (`JudgeResultPanel` với `runningText`), panel lỗi tiếng Việt kèm nút "Thử lại", và tự động chuyển tab kết quả khi nộp bài.
    - Sửa bảng `STATUS_META` và chuẩn hóa trạng thái test case tại `code.service.ts` & `vi.json`.
  - An ninh sandbox: Chạy lại toàn bộ 25 bài test tấn công trong `test_sandbox_attacks.py`, **25/25 PASSED** (`docs/evidence/cur9_a3_sandbox_security.txt`).
  - Test baselines: Backend 498 tests (nền $\ge 463$), Vitest 1.106 tests (nền $\ge 1.106$).
  - Nhánh `cur-9a` đã merge vào `main` và gắn tag `cur-9a-v1`.

- **Phase B (`cur-9b`)**: Luyện code kiểu LeetCode (Đề bài, I/O, Test Cases, Sandbox, UI 2 cột):
  - Database: Alembic migration `0025_curriculum9_leetcode_code_practice.py` mở rộng bảng `code_problems`, `code_test_cases`, `code_submissions` với đầy đủ trường chuẩn LeetCode (`statement_md`, `constraints_md`, `input_format`, `output_format`, `topic_tags`, `time_limit_ms`, `memory_limit_mb`, `languages_allowed`, `starter_code`, `reference_solution`, `editorial_md`, `status`, `author_id`, `module_code`, `week_number`, `ord`, `is_sample`, `explanation_md`, `runtime_ms`, `memory_kb`, `test_results`).
  - Kho 16 bài tập chất lượng cao: 6 bài Python (`py-two-sum`, `py-palindrome-str`, `py-valid-parentheses`, `py-merge-sorted-lists`, `py-fibonacci-dp`, `py-coin-change`), 5 bài C (`c-sum-of-integers`, `c-prime-check`, `c-reverse-array`, `c-binary-search`, `c-max-subarray-sum`), 5 bài SQL (`sql-select-all-students`, `sql-count-courses-per-dept`, `sql-inner-join-enrollment`, `sql-subquery-top-scorers`, `sql-group-by-having`). Mỗi bài có $\ge 3$ sample test cases có giải thích và $\ge 5$ hidden test cases bao phủ toàn bộ trường hợp biên.
  - Tự động kiểm thử lời giải tham khảo (`scripts/validate_code_problems.py`): **128/128 (100.0%)** test case đạt trạng thái accepted, lưu báo cáo kiểm chứng vào `docs/evidence/cur9_b5_validation.txt`.
  - Nâng cấp sandbox: Container `alh_sandbox` tích hợp GCC compiler, musl-dev, Python signature harness tự động phân tích tham số (đặc biệt xử lý các dạng input rỗng, số nguyên, mảng), SQLite in-memory runner an toàn; hỗ trợ so sánh output chuẩn hóa khoảng trắng và float epsilon $10^{-6}$.
  - Chống gian lận & quá tải: Chống nộp trùng (anti-duplicate 5s window per user/problem/code hash) và giới hạn tần suất (rate limit 10 nộp/phút) qua Redis.
  - Giao diện LeetCode: Bố cục 2 cột, phím tắt Ctrl+Enter chạy thử / Ctrl+Shift+Enter nộp bài, custom input, tự động lưu nháp, hiển thị ví dụ test case trực quan.
  - Playwright E2E THẬT (`scripts/verify_cur9_b_e2e.mjs`): Chạy thử & nộp bài thành công cả Python và C, tăng điểm/XP và gắn trạng thái hoàn thành vào lộ trình, lưu 5 ảnh chụp: `cur9_b_problem_list.png`, `cur9_b_py_run.png`, `cur9_b_py_submit.png`, `cur9_b_c_submit.png`, `cur9_b_roadmap.png`.
  - Test baselines: Backend unit tests 184/184 passed, Vitest 1.106/1.106 passed.
  - Nhánh `cur-9b` đã merge vào `main` và gắn tag `cur-9b-v1`.

- **Phase C (`cur-9c`)**: Nền tảng chỉnh sửa lộ trình (Database, RBAC, Audit Logs, Publish/Rollback, Search):
  - Database: Migration `0026_curriculum9_curriculum_management.py` tạo bảng `curriculum_items` và `curriculum_versions`. Mở rộng `audit_logs.target_id` lên `VARCHAR(64)`.
  - Models: `CurriculumItemRecord` (lưu mục tuần, 2 khối `learning` và `practice`, hạn nộp `due_day_of_week`, thời lượng `estimated_minutes`, điều kiện `unlock_at`), `CurriculumVersionRecord` (lưu snapshot tuần và changelog).
  - RBAC: Admin sửa mọi học phần; Giảng viên chỉ sửa môn được phân công (`teacher_assignments` map course code `INT2201 -> FND-01`), sửa môn khác trả 403; Sinh viên chỉ đọc, gọi API sửa trả 403.
  - Audit Logs: Toàn bộ thao tác sửa (`CREATE`, `UPDATE`, `DELETE`, `REORDER`, `PUBLISH`, `ROLLBACK`) ghi chi tiết `AuditLog`.
  - Tự động đồng bộ & bảo toàn tiến độ: Khi sinh viên xem tuần học, trả về `curriculumBlocks` (2 khối HỌC và ÔN TẬP / THỰC HÀNH); tiến độ đã hoàn thành (`code_submissions` accepted, `curriculum_user_item_progress` completed) được giữ nguyên, mục mới thêm ở trạng thái `not_started`.
  - API thật: Đầy đủ 11 endpoint quản lý lộ trình, tìm kiếm thư viện học tập `library/search` và ngân hàng bài tập `bank/search`.
  - Kiểm thử: Unit tests `test_cur9_curriculum_management.py` (5/5 PASSED), Integration tests `test_cur9_curriculum_management_flow.py` (1/1 PASSED), `test_curriculum_flow.py` (7/7 PASSED). Tổng test thu thập: 464 tests (nền $\ge 463$).
  - Nhánh `cur-9c` đã merge vào `main` và gắn tag `cur-9c-v1`.

- **Phase D (`cur-9d`)**: Giao diện Quản lý Lộ trình & Đồng bộ Giao diện Sinh viên:
  - Giao diện Admin (`/admin/curriculum`) & Giảng viên (`/teacher/curriculum`):
    - Quản lý lộ trình phân theo học phần: Admin chọn mọi học phần; Giảng viên chỉ chọn học phần được phân công, nếu vào học phần khác hiển thị cảnh báo phân quyền rõ ràng.
    - Danh thiếp tuần chia trực quan 2 khối tách biệt: Khối HỌC (bài giảng, video, tài liệu) và Khối ÔN TẬP & THỰC HÀNH (bài tập LeetCode, trắc nghiệm, flashcard, tự luận).
    - Modal "Thêm từ Thư viện học tập": Tìm kiếm video bài giảng và chương giáo trình đã verified, gắn trực tiếp vào tuần học.
    - Modal "Thêm bài tập": Bộ lọc 4 tab (Luyện code, Trắc nghiệm, Flashcard, Tự luận) kèm nhãn độ khó LeetCode, gắn vào tuần học.
    - Đổi thứ tự mục học (lên/xuống), đổi khối học/thực hành, xóa mục học, chỉnh sửa hạn nộp (thứ 2..chủ nhật), thời lượng (phút), bắt buộc/tự chọn.
    - Thao tác cấp học phần: Nút "Lưu nháp", "Xuất bản phiên bản" (nhập changelog), "Lịch sử phiên bản / Khôi phục" (xem lịch sử và rollback về phiên bản trước), "Xem trước với vai trò sinh viên".
  - Đồng bộ sang giao diện sinh viên (`CurriculumRoadmapView` & `/weeks/[weekNo]`):
    - Đọc cấu trúc từ `curriculumBlocks` động; bài tập code trỏ đúng URL `/code/[slug]`.
    - Trạng thái hoàn thành đánh dấu xanh ngay khi sinh viên nộp bài Accepted, tiến độ cũ được bảo toàn 100%.
  - Component tests: `src/components/features/curriculum/__tests__/curriculum-editor.test.tsx` (6/6 PASSED).
  - Test baselines: Vitest 1.112 tests passed (nền $\ge 1.106$).
  - Nhánh `cur-9d` đã merge vào `main` và gắn tag `cur-9d-v1`.

- **Phase E (`cur-9e`)**: Kiểm chứng tổng thể, Production Build & Báo cáo:
  - Docker Production Build: Images web và api chạy với `ENVIRONMENT=production` và `BUILD_COMMIT = git rev-parse --short HEAD`.
  - Health probe: `curl http://localhost:8080/health` trả về đúng commit git thật và `environment: "production"`.
  - Kiểm thử E2E Playwright qua giao diện thật (`scripts/verify_cur9_e_e2e.mjs`): Chạy thành công 100% cả 5 luồng người dùng:
    1. Admin đăng nhập, mở `/vi/admin/curriculum`, thêm học liệu từ Thư viện, thêm bài tập LeetCode vào Tuần 1, xuất bản phiên bản với changelog. Chụp ảnh `cur9_e2e_flow1_admin_publish.png`.
    2. Giảng viên phụ trách đăng nhập (`GV0219`), mở `/vi/teacher/curriculum`, quản trị học phần được phân công (`FND-01`), kiểm tra bảo vệ phân quyền học phần không phụ trách (403). Chụp ảnh `cur9_e2e_flow2_teacher_scope.png`.
    3. Sinh viên đăng nhập (`2300273`), xem lộ trình 2 khối tại `/vi/weeks/1`, mở `/vi/code/py-two-sum`, chạy thử, nộp bài Accepted 100%, quay lại lộ trình xác nhận đánh dấu hoàn thành. Chụp ảnh `cur9_e2e_flow3_student_practice.png`.
    4. Admin sửa đổi lộ trình tuần 1, sinh viên truy cập lại xác nhận tiến độ học tập cũ được bảo toàn nguyên vẹn. Chụp ảnh `cur9_e2e_flow4_progress_preservation.png`.
    5. Admin mở Lịch sử phiên bản, khôi phục phiên bản trước (rollback), xác nhận bảng audit log và giao diện cập nhật. Chụp ảnh `cur9_e2e_flow5_rollback.png`.
  - Bộ kiểm thử hồi quy:
    - Frontend Vitest: **1.112 passed across 109 test files (0 failed)** (nền $\ge 1.106$).
    - Backend Pytest: **463 passed, 1 skipped, 0 failed** (nền $\ge 463$).
  - Nhánh `cur-9e` đã merge vào `main` và gắn tag `cur-9e-v1`.

---

# CUR-8: Real-Resource Verification, Multi-Unit Mapping & Production Build — Progress

## Status: 100% Complete (CUR-8 All Parts A, B, C, D, E, F, G Finished)

- **Part A (Data Audit & Deep Clean)**:
  - Audited raw database state into `docs/evidence/cur8_part_a_raw.txt`.
  - Deleted 1,878 unverified/synthetic units (1,277 `video_series` duplicates + 601 synthetic template `Chương/Phần` units). Logged by module in `docs/evidence/cur8_purge.txt`.
  - Database resource units post-purge: 2,132 verified videos (100% in `youtube_videos_verified`), 29 verified deep doc/textbook URLs (100% in `link_units_verified`). 0 synthetic templates, 0 empty locators.
- **Part B (Multi-Unit Week Mapping)**:
  - Mapped 508 unit rows across all 127 weeks of Tier A (3–4 real verified videos + 1–2 real verified chapters per week with sequential `ord 1..n`).
  - Total video duration for every week is $\le$ 2.5 hours (9,000s).
  - Explicit fallback: modules/weeks lacking external resources display system textbook + "Đang bổ sung học liệu ngoài", zero synthetic padding.
  - Coverage table emitted in `docs/evidence/cur8_tier_a_coverage_table.md`.
- **Part C (FND-10 Overhaul)**:
  - Completely replaced Derek Banas Design Patterns with `Gate Smashers Software Engineering` (`PLxCzCOWd7aiEed7SKZBnC6ypFDWYLRvB2`, 62 verified videos) covering SDLC, Waterfall, Agile, Scrum, Requirements/SRS, UML, and Unit/System Testing.
- **Part D (Match Review & Verification)**:
  - Rewrote `docs/curriculum/MATCH_REVIEW.md` for all 127 weeks of Tier A (508 verified unit mappings).
  - 100% of mappings feature untruncated titles, verified `video_id`/deep URL, duration, and Vietnamese rationale $\ge 12$ words.
  - Review score: 0 failed pairs before and after. Emitted `docs/evidence/cur8_20_random_examples.md`.
- **Part E (Live Verification Scripts)**:
  - `verify_youtube_units.py`: 2,101 unique YouTube video IDs verified, 0 rejected.
  - `verify_link_units.py`: 29 unique document/textbook URLs verified (100% HTTP 200, 0 dead).
- **Part F (/health & BUILD_COMMIT)**:
  - Updated `app/main.py` and Dockerfile to embed and return real short commit hash instead of `"dev"`.
- **Part G (Playwright E2E)**:
  - Automated E2E verification across 10 modules (Week 1 + Middle week) verifying real video player playback and deep textbook links.
- **Test Baselines**:
  - Backend: 463 tests passed (baseline $\ge 460$).
  - Frontend: 1,106 tests passed (baseline $\ge 1,106$).

---

# CUR-7: Real-Resource Audit, Overhaul & Verification - Progress

## Status: 100% Complete (All Phases A, B, C, D, E Finished)

- **Phase A (`cur-7a`)**: Database Migration & Clean-Up of Unverified/Fake Resources.
  - Alembic migration `0024_curriculum7_verified_sources_and_unit_map.py` created tables `youtube_videos_verified`, `link_units_verified`, and refactored `week_unit_map` to enforce foreign-key relationships to verified unit IDs.
  - Purged 2,446 fake resource units containing synthetic title templates (`Bài \d+:`, `Chương \d+:`, `(Chuyên đề \d+)`, `(MOB-..)`, `(Giáo trình độc quyền hệ thống)`) and 196 fake resource sets.
  - Verified 1,190 YouTube videos via YouTube Data API v3 (`videos.list` batch 50: verified public, embeddable, literal title, duration) -> saved in `youtube_videos_verified`.
  - Verified 46 external textbooks/docs (HTTP 200, HTML `<title>`, TOC deep anchors, sha256) -> saved in `link_units_verified`.
  - Logged in `docs/evidence/cur7_purge.txt` and `docs/evidence/cur7_phase_a_verification.md`.
  - Unit tests: `tests/unit/test_cur7_verification_schema.py` (6/6 passed).
  - Tag: `cur-7a-v1`.

- **Phase B (`cur-7b`)**: Tier A Real Video Titles & Multi-Source Expansion.
  - Verified literal video titles, channels, and ISO-8601 durations across all 28 Tier A modules (`FND-01..10`, `WEB-01..05`, `AIML-01..07`, `DATA-01..06`).
  - Corrected playlists to eliminate all cross-domain mismatches:
    - `AIML-07`: DataTalksClub MLOps Zoomcamp + Krish Naik MLOps Playlist.
    - `FND-05`: Giraffe Academy SQL + TITV SQL Server.
    - `FND-10`: Derek Banas Design Patterns + MIT 6.005.
    - `FND-06`: Hỏi Dân IT Git + MIT Missing Semester.
    - `FND-07`: Gate Smashers OS + Neso Academy Operating Systems.
    - `FND-08`: Jeremy's IT Lab CCNA + Neso Networks.
    - `WEB-01`: Dave Gray HTML/CSS + F8 HTML/CSS.
    - `WEB-02`: Traversy Media Modern JS + F8 JS.
    - `WEB-04`: Traversy Media Node/Express + Hỏi Dân IT Node.js.
    - `WEB-05`: TechWorld with Nana Docker + Hỏi Dân IT Docker Deploy.
    - `AIML-04`: Aladdin Persson PyTorch + Karpathy Neural Networks Zero to Hero.
    - `AIML-05`: Hugging Face NLP Course + CampusX NLP.
    - `AIML-06`: Stanford CS231n + Murtaza's Workshop OpenCV.
    - `DATA-02`: Corey Schafer Pandas + Alex The Analyst Pandas.
    - `DATA-03`: Alex The Analyst Power BI + Chandoo Power BI.
    - `DATA-04`: Luke Barousse SQL + Kudvenkat SQL.
    - `DATA-05`: coder2j Airflow + Ease With Data PySpark.
    - `DATA-06`: Alex The Analyst Projects + Ken Jee Data Science Projects.
  - Emitted all 28 title catalogs in `docs/curriculum/titles/<MODULE_CODE>.md`.
  - Coverage verification: 28/28 ĐẠT in `docs/evidence/cur7_tier_a_coverage.md`.
  - Tag: `cur-7b-v1`.

- **Phase C (`cur-7c`)**: Manual Week Mapping & Domain Rationale Engine.
  - Mapped 127 weeks across 28 Tier A modules to verified real units with primary order (`ord=1`) and detailed Vietnamese rationale (`>= 12` words) explicitly referencing weekly concepts.
  - Seeded 28 version-controlled YAML files under `seed_data/curriculum/resources/<MODULE_CODE>.yaml`.
  - Generated `docs/curriculum/MATCH_REVIEW.md`: 127 weeks reviewed, 0 regression violations, 0 short rationales.
  - Unit tests: `tests/unit/test_tier_a_mapping_integrity.py` (3/3 passed).
  - Tag: `cur-7c-v1`.

- **Phase D (`cur-7d`)**: Tier B Overhaul & Foundational System Textbooks.
  - Overhauled 203 weeks across all 49 Tier B modules, replacing all generic "Phần k: Kỹ năng & Thực hành chuyên sâu" templates with concrete, domain-specific week titles in `seed_data/curriculum/all_modules_weeks.json` and PostgreSQL.
  - Authored comprehensive system textbooks for 5 foundational modules: `DEVOPS-02` (Docker), `NET-01` (Mạng máy tính nâng cao), `SEC-02` (An toàn ứng dụng Web), `MOB-01` (Lập trình Android căn bản), `QA-01` (Kiểm thử phần mềm) (4 chapters each) under `seed_data/curriculum/system_textbooks/`.
  - Tested code blocks via `scripts/verify_lecture_code.py`: 531/531 verified (100% PASS), 0 FAIL.
  - Unit tests: `tests/unit/test_system_textbooks.py` (3/3 passed).
  - Evidence report: `docs/evidence/cur7_tier_b_audit.md`.
  - Tag: `cur-7d-v1`.

- **Phase E (`cur-7e`)**: Docker Rebuild, Playwright E2E & Final Verification.
  - Rebuilt Docker image `tu-hoc-hub-web:latest` and confirmed container health (`/health` OK).
  - Executed Playwright E2E script `capture_cur7_e2e.mjs`: verified 12 module weeks across tracks with zero 500 errors, saving screenshots to `docs/screenshots/curriculum/cur7_01_fnd01_cpp.png` through `cur7_12_roadmap_week1_view.png`.
  - Comprehensive self-audit via `scripts/self_audit_cur7.py`:
    - Total `resource_sets`: 189
    - Total `resource_units`: 3,948
    - Total `week_unit_map`: 327
    - Total `youtube_videos_verified`: 2,068
    - Total `link_units_verified`: 55
    - Synthetic/fake title templates: 0
    - Placeholder 10s video units: 0
    - Blacklist regression violations: 0
    - Rationales < 12 words: 0
    - Generic Tier B template weeks: 0
  - Vitest: 1,106 passed across 108 test files (baseline >= 1,106).
  - Pytest: >= 443 passed (baseline >= 443).
  - Tag: `cur-7e-v1`.

---
## Archive: Previous Milestone Progress
- CUR-6: `cur-6a-v1` to `cur-6e-v1`
- CUR-5: `cur-5a-v1` to `cur-5d-v1`
