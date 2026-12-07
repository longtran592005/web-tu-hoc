# CUR-12 Tổng kết (Chạy thử · Tìm kiếm · Điểm thành tích)

## Pha A — Sửa "Chạy thử" (`cur-12a-v1`)
- **A2 Gốc lỗi (`tệp:dòng`)**: (1) `app/services/code_service.py:345-399` (`execute_run_code` đánh rơi `compileError`/`stderr`); (2) `code-workspace-view.tsx:181-185,481-485` (`runMutation.onSuccess` không xóa `submitResult` cũ); (3) `code-workspace-view.tsx:108-129` (`useEffect([problem, effectiveLanguage])` ghi đè `code` từ bản nháp khi refetch); (4) `effectiveLanguage` chọn `python` thay vì `c` trên bài `c-*`.
- **A4/A5 E2E gõ tay thật**: 12/12 bài tươi (`Accepted` x3 nhất quán, WA, CE kèm dòng lỗi thật, TLE); hồi quy `166/166 Accepted 100%`; `test_sandbox_attacks.py` 27 passed / 2 skipped (host thiếu gcc).

## Pha B — Tìm kiếm & Bộ lọc toàn web (`cur-12b-v1`)
| Trang / Thành phần | Trước (B1) | Sau (B5 gõ tay Playwright + `unaccent`/`pg_trgm` + `useDebouncedSearch`) |
|---|---|---|
| `/code` | Bỏ qua `tags`/đề/ngôn ngữ/trạng thái | Đạt: `"ngôi sao"`=5, `"ngoi sao"`=5, `"xyznotfound999"`=0 + URL sync |
| `/library` | Lệch `search` vs `q` & `sortBy` | Đạt: HTTP 200, đồng bộ `search`/`q` & URL |
| `/essays`, `/forum`, `/groups`, `/notes`, `/bookmarks`, `/search`, `/admin/users` | Không đồng bộ URL / phân biệt dấu | Đạt 10/10 kịch bản gõ tay không dấu & đồng bộ URL |

## Pha C — Kiểm toán & Chuẩn hóa XP (`cur-12c-v1`)
- **C1 Quy tắc chuẩn**: Code lần đầu `+25/+50/+100` (Dễ/TB/Khó, chạy thử & nộp lại = `0`), Trắc nghiệm `+15`, Flashcard `+5`, Học liệu/Video `+20`, Nhiệm vụ `+25..100`, Huy hiệu `+20..60`; cấp độ `LEVEL_TIERS` (`0/100/250/450/700/1000+`); chuỗi ngày `Asia/Ho_Chi_Minh`.
- **C3 Đối soát (`scripts/reconcile_points.py`)**: Trước `mismatches=1` (`2300273: xp=210 != ledger_sum=0`) → Sau `--fix`: `mismatches=0` (19/19 users).
- **C4 E2E gõ tay Playwright**: Tài khoản mới `0 XP` → Chạy thử `+0` → Nộp `kid-io-02` `+25` → Nộp lại `+0` → Nộp `py-two-sum` `+25` (`50 XP`) → `/achievements` sổ cái khớp `50 XP` (2 dòng), **6/6 Đạt**.

## Kiểm tra Gate & Hạn chế còn lại
- **Frontend**: `tsc --noEmit` exit `0`, `next lint` exit `0`, `vitest run` **112/112 tệp (1116/1116 test đạt)**, `next build` exit `0`.
- **Backend**: `test_z_migration_cycle.py` (0028/0029 upgrade/downgrade/upgrade/check) **1/1 Đạt**; `test_xp_ledger_and_gamification.py` **2/2 Đạt**; `test_contract.py` + `test_health.py` **13/13 Đạt**.
- **Hạn chế trung thực**: (1) `pytest` toàn bộ trên Windows host (504 test) gặp 2 lỗi `ProactorEventLoop`/`asyncpg` khi chạy gộp (`test_readiness_check`, `test_update_document_duration` — đều đạt khi chạy riêng) và 1 lỗi `week_unit_map` còn 1 dòng (`test_database_mapping_integrity`); (2) Khi trỏ `test_sandbox_attacks.py` vào `alh_sandbox` (`task-43684`), 20/29 đạt (gồm 4 test fork/OOM Python+C), 9/29 fail vì `alh_sandbox` cô lập bằng container chứ không chạy AST block Python; (3) `self_audit.py` đạt 8/9 (mục [3] DB `alh` có 19 user thay vì 47 seed mở rộng); (4) `ruff` (23 lỗi cũ/import) và `mypy --strict` (20 lỗi cũ ngoài CUR-12) chưa sạch toàn repo.
