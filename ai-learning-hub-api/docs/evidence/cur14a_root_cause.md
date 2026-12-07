# CUR-14 A3: Nguyên nhân gốc khiến Production bị trống/thiếu dữ liệu

1. **`docker-compose.yml:85-92`**: Toàn bộ khối seed khởi động container `api` bị bọc trong `if [ "$$ENVIRONMENT" != "production" ]; then ... fi`. Khi chạy `ENVIRONMENT=production`, không một script seed nào tự động chạy.
2. **`docker-compose.yml:87-91`**: Ngay cả khi chạy ngoài production, startup chỉ gọi 5 script (`seed.py`, `seed_sample_bfast.py`, `seed_demo.py`, `seed_phase_a_data.py`, `seed_phase_b_data.py`). 13 script nội dung khác (`seed_career_db.py`, `seed_curriculum_catalog.py`, `seed_curriculum_phase2_content.py`, `seed_curriculum_tier_a_content.py`, `seed_cur9_problems.py`, `import_ctdt.py`, `seed_cur13_phase_b.py`, `seed_gold_questions.py`, ...) phải chạy tay hoặc bị bỏ qua.
3. **Seed trộn lẫn tài khoản/mô phỏng với nội dung**:
   - `scripts/seed.py:194` & `scripts/seed_demo.py:13` chặn toàn bộ khi `ENVIRONMENT=production` (để không tạo tài khoản mật khẩu `123456` ở prod), khiến các bảng nội dung phụ thuộc cũng trống theo.
   - `scripts/seed_curriculum_catalog.py:288-340` tạo `curriculum_tracks/modules` nhưng lại nhúng luôn tạo tài khoản demo với `hash_password("123456")`.
   - `scripts/seed_sample_bfast.py` và `scripts/seed_sample_documents.py` cũng bị gắn `is_production` guard.
   - `scripts/seed_ai_usage_logs.py` & `scripts/seed_sus_surveys.py` nạp dữ liệu mô phỏng (`ai_usage_logs`, `sus_surveys`) mà không tách khỏi quy trình seed nội dung.
4. **Migration (`alembic/versions/*.py`)**: Chỉ tạo schema (DDL), không nạp dữ liệu tham chiếu (`app_settings` đang 0 dòng).
5. **Lỗi phát hiện thêm khi crawl A2 trên bản production (`cur14a_crawl_before.md`)**:
   - `app/api/v1/programs.py:474`: dùng `CurriculumUserItemProgress.completed.is_(True)` thay vì `status == "completed"` → gây HTTP 500 trên `/api/v1/me/program/progress` khi có item trong lộ trình! (Đã sửa trong `cur-14a`).
   - `/api/v1/career/matches` trả 500 khi `career_tracks` đang 0 dòng (`RỖNG`).
   - `/vi/teacher/students` gọi `/api/v1/users` (admin-only) trả 403 cho giảng viên.
