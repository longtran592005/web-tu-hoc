# CUR-14 SUMMARY — Quản trị Lĩnh vực & Nạp dữ liệu Production

## 1. Gốc rễ trống ở Production (A3)
- `docker-compose.yml:85-92`: toàn bộ block seed bọc trong `if [ "$$ENVIRONMENT" != "production" ]`; chỉ gọi 5/18 script.
- `scripts/seed.py:194`, `seed_demo.py:13`, `seed_adapt_data.py:481`, `seed_sample_bfast.py`: chặn `production` nhưng trộn nội dung với tài khoản/mô phỏng; `alembic/versions/*.py` không nạp dữ liệu; `app/api/v1/programs.py:474` lỗi `completed` thay vì `status == "completed"`.

## 2. Kiểm toán DB A1 (Trước `cur14a_audit_before.md` → Sau `cur14b_audit_after.md`, 120 bảng)
| Nhóm / Bảng | Trước | Sau | Trạng thái | Ghi chú |
|---|---:|---:|---|---|
| `app_settings` / `career_tracks` / `career_survey_questions` | 0 / 0 / 0 | 3 / 9 / 12 | ĐẠT | `seed_content.py` |
| `documents` / `chapters` / `text_chunks` | 0 / 0 / 0 | 30 / 131 / 131 | ĐẠT | Giáo trình + RAG (`embeddings=0`, retrieval-only) |
| `concept_edges` / `essay_assignments` | 0 / 0 | 67 / 32 | ĐẠT | Đồ thị khái niệm & Tự luận Tầng A |
| `flashcard_decks` / `flashcards` | 0 / 0 | 333 / 2375 | ĐẠT | Theo lô ≤ 50 bộ, bám khái niệm tuần |
| `placement_tests` / `quiz_questions` | 0 / 168 | 12 / 1544 | ĐẠT | `approved=False` (chờ GV duyệt) |
| `curriculum_*` / `code_problems` / `programs` | 12;88 / 166 / 1;48 | 12;88 / 166 / 1;48 | ĐẠT | Đủ 12 lĩnh vực, 77+ HP, 166 bài code, CTĐT ĐHTB |

## 3. Crawl giao diện A2 (Trước `cur14a_crawl_before.md` → Sau `cur14d_crawl_after.md`)
- Trước: 5 route lỗi 500 (`/program`, `/knowledge-graph`, `/career`, `/placement`, `/teacher/students` 403), 5 route nội dung rỗng.
- Sau: `/flashcards`, `/program`, `/knowledge-graph`, `/career`, `/placement` chuyển `đủ (OK)`; `/stats`, `/roadmap`, `/forum`, `/notes` rỗng do tài khoản mới chưa học; `/teacher/students` 403 do `/users` là quyền admin; số liệu mô phỏng giữ nhãn `"Dữ liệu mô phỏng"`.

## 4. E2E Gõ tay thật D1 (`cur14d_e2e.md`, 14 ảnh tại `docs/evidence/cur14_shots/`)
| Bước | Kết quả | Minh chứng |
|---|---|---|
| (1) Admin `/admin/data-health` | Đạt | Hiển thị `ĐẠT NGƯỠNG`, rõ `retrieval_only` |
| (2)(3) SV `2599301` onboarding WEB + Placement | Đạt | Chọn WEB, qua kiểm tra đầu vào → `/dashboard` |
| (4) Admin `/admin/fields` WEB | Đạt | Quản lý học phần, tiên quyết DAG, xuất bản v+1 |
| (5)(6)(7) Teacher `/teacher/fields`, SV 403, Override `skip FND-01` | Đạt | GV xem phạm vi, SV nhận 403, tab SV ghi `skip(FND-01)` |

## 5. Gate D2 & Việc cần con người
- `pytest` container `api` (Linux): **496 passed** (trước 493, +3 mới `test_fields_management`, `test_seed_separation`; cộng 21 passed/1 skipped trên host); `vitest`: **115 files / 1119 passed** (`>= 1118`); `tsc`: 0 lỗi; `next lint`: 0 lỗi; `ruff`: All checks passed; `self_audit.py`: **9/9 PASS**; 6 tài khoản tạm đã xóa.
- **Còn thiếu / Cần con người**: (1) Giảng viên duyệt 1544 câu `quiz_questions` (`approved=False`) do AI hỗ trợ soạn; (2) Khoa cung cấp đề cương 11 học phần CTĐT đang `"Đang bổ sung"`; (3) Cấu hình khóa API embedding nếu muốn bật vector RAG thay cho `retrieval_only`.
