# 12. Hạn chế đã biết & Việc cần con người (trích xuất 2026-12-15 16:16:51 +07:00)

| Mô tả hạn chế | Bằng chứng | Mức ảnh hưởng | Đề xuất xử lý |
|---|---|---|---|
| Thiếu dữ liệu người dùng thật (`>= 30` quan sát có `concept_id`) để đo ROC-AUC ngoại tuyến | `learner_concept_history` (`08_evaluation_data.md`) | Cao (cho báo cáo thực nghiệm) | Tổ chức thử nghiệm 15–30 sinh viên thật dùng quiz có gắn `concept_id` |
| Độ phủ `concept_id` trên `quiz_questions` mới đạt `168 / 1544` câu | Truy vấn Neon `quiz_questions` | Trung bình | Gắn `concept_id` cho các câu còn lại hoặc ánh xạ theo `topic` |
| Hook BKT real-time mới gắn tại `quiz.py`; `code.py`, `flashcards.py`, `placement.py` chưa tự đẩy từng phát | `app/api/v1/quiz.py:692-698` | Trung bình | Gắn `ingest_learning_observation` vào 3 router còn lại |
| `GET /api/v1/code/problems` thực hiện 499 queries (N+1) gây chậm trên DB từ xa | `perf_bench.py` (`p50=132.7s` qua mạng tới Neon US-East) | Cao | Eager-load / gom query theo batch |
| `GET /api/v1/me/header-stats` lỗi `ZoneInfoNotFoundError` trên Windows thiếu `tzdata` | `perf_bench.py` traceback `users.py:508` | Thấp (Vercel chạy Linux đã có tzdata) | Thêm `tzdata` vào `pyproject.toml` hoặc fallback `timezone(timedelta(hours=7))` |
| 2 Vitest unit tests fail do `docs/API_CONTRACT.md` & mock test chưa cập nhật endpoint mới | `vitest` (`api-contract-paths.test.ts`, `admin-privacy-recursive.test.ts`) | Thấp | Cập nhật `docs/API_CONTRACT.md` & danh sách method mock |
| `test_snapshot_storage_reference_audit.py` fail 2 tests vì chưa khai báo bảng mới `0033-0036` | `pytest` output | Thấp | Bổ sung bảng mới vào inventory của `snapshot_exporter` |
| Việc cần con người: giảng viên duyệt nội dung mẫu, khoa cấp đề cương đầy đủ, cấu hình `GEMINI_API_KEY` | `llm_provider.py:27`, banner *"Nội dung mẫu"* | Trung bình | Hội đồng/giảng viên rà soát và cấp key khi triển khai thật |
