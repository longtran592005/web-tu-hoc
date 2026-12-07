# CUR-14E Tổng kết (Production Readiness & Gaps Closed)

1. **`/teacher/students` & `programs.py:474`**: `GET /api/v1/users?role=student` cho phép `teacher` lọc SV thuộc `assigned_class_names`/`TeacherAssignment` (tìm có/không dấu `normalize_vn`), GV ngoài phạm vi trả `[]`, SV `403`, không kèm `role=student` trả `403 PERMISSION_DENIED`. Đã xác nhận `programs.py:474` dùng `status == "completed"`.
2. **Flashcards Tầng A**: `142/142` tuần Tầng A đạt `>= 1` bộ `>= 10` thẻ (`docs/evidence/cur14e_flashcards.md`).
3. **Placement**: 12/12 lĩnh vực có đủ `20` câu/lĩnh vực (7 easy / 8 medium / 5 hard), `20/20` gắn module/khái niệm (`docs/evidence/cur14e_placement.md`).
4. **Quiz & `audit_expectations.yaml`**: Kiểm `1.544` câu → `1.539` hợp lệ, `5` câu lỗi gắn `is_sample=True` và ẩn khỏi `/quiz/exam` & `/quiz/practice`; `approved=False` hiện nhãn `"Chưa được giảng viên duyệt"` + nút `"Báo lỗi"` (`quiz-question-panel.tsx`); `scripts/audit_expectations.yaml` lưu ngưỡng kiểm toán (`docs/evidence/cur14e_quiz_audit.md`).
5. **Giáo trình & RAG Chunks**: Bỏ giới hạn `modules[:40]`, nạp đủ `78` tài liệu / `334` chương / `667` `text_chunks` tách theo mục (TB `608.0` từ/chunk, kèm `[mã · Tuần X]`), `88` `curriculum_modules` (`77` Tầng A/B + `11` mở rộng CTĐT) (`docs/evidence/cur14e_documents_chunks.md`).
6. **Quy trình Prod & Forum**: `seed_content.py` tự chạy trên DB trống (`alh_test`, `ENVIRONMENT=production`) không cần lệnh tay, không chạy `seed_demo`, có `4` chuyên mục Forum mặc định (`docs/evidence/cur14e_empty_db_seed.md`).
7. **E2E GÕ TAY & Test mới**: Playwright `e2e_cur14e.mjs` đạt 10/10 bước `(a)–(g)` + `/teacher/students` + `/quiz`, đã xóa 4 tài khoản tạm (`users=18`); `test_fields_management.py` tăng từ `1` lên `9` test (`+8`).
8. **Gate**: `pytest` container `api` `509 passed, 1 skipped` + `test_z_migration_cycle.py` `1 passed` (`510`); `vitest` `115 files / 1119 tests passed`; `tsc --noEmit` & `next lint` & `self_audit.py` (9/9) PASS.
