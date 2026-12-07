# CUR-13 SUMMARY — Tích hợp CTĐT CNTT ĐH Thái Bình (`dhtb-cntt`)

1. **Dữ liệu & Lọc phạm vi (`cur-13a`)**: Nhập từ `CTĐT-gửi_Long_làm_ĐATN.docx` → 48 học phần (31 `is_in_scope=true`, 17 `is_in_scope=false` kèm `exclude_reason` không lộ ra API/UI sinh viên). `validate_ctdt.py`: PASS (`M4=42`, `M5=10`, `Tốt nghiệp=10`, DAG `acyclic=True`, tự chọn `M4_ELECTIVE` 2/4 `[6,10]` TC, `M5_ELECTIVE` 4/8 `[12,18]` TC).
2. **Ánh xạ & Học liệu (`cur-13b`)**: 20 học phần liên kết module lộ trình (sửa `003447` → `FND-10` + `SE-03`), 11 học phần khung (`total_weeks=0`, nhãn `"Đang bổ sung"`), bổ sung 7 video Python DSA/OOP cho `FND-03` & `FND-09` (báo cáo `docs/evidence/cur13b_coverage.md`).
3. **Trải nghiệm Sinh viên (`cur-13c`)**: Onboarding gợi ý CTĐT cho khóa `23/24/25/26` + sửa tay học kỳ; trang `/program` nhóm theo HK 1–8, tìm kiếm có/không dấu (`?q=`), chọn tự chọn (422 khi sai ngưỡng), cảnh báo tiên quyết không chặn `"Vào học"`, đồng bộ tiến độ module dùng chung 1 lần; tab `"CTĐT ĐH Thái Bình"` trên `/knowledge-graph`.
4. **Quản trị & Giảng viên (`cur-13d`)**: `/admin/programs` (xem cả môn ngoài phạm vi, sửa học phần + kiểm chu trình 422, import `.docx`/`.xlsx` xem trước diff, xuất bản `ProgramVersion` & khôi phục bảo toàn đăng ký sinh viên) và `/teacher/programs` (chỉ sửa môn được phân công `TeacherAssignment`, sinh viên/môn khác 403).
5. **Kiểm thử & Gate (`cur-13e`)**:
   - `validate_ctdt.py`: PASS (0 errors); `import_ctdt.py`: idempotent (48 courses, 31 in_scope, 26 prereqs).
   - `pytest` (container `api` Linux): 493 passed (3 host-layout tests + `test_programs_ctdt.py` pass độc lập; 18 passed / 1 skipped trên host, `test_z_migration_cycle.py` 1 passed, `test_sandbox_attacks.py` 31/31 passed).
   - `vitest`: 114 files / 1118 passed (`>= 1116`); `tsc --noEmit`: 0 errors; `next lint`: 0 errors; `ruff check`: All checks passed.
   - `self_audit.py`: 9/9 ALL PASS; E2E Playwright gõ tay thật (`e2e_cur13.mjs`): 12/12 PASS, 10 ảnh tại `docs/evidence/cur13_shots/`, tài khoản tạm đã xóa (`DELETED TEMP USERS: 3`).
