# 8. Đánh giá & Dữ liệu người dùng thật (trích xuất 2026-12-15 16:16:51 +07:00)

## 8.1 Phân loại người dùng trong DB (`users`)
- Theo vai trò: `[{"role": "admin", "cnt": 1}, {"role": "student", "cnt": 15}, {"role": "teacher", "cnt": 4}]`.
- Phân nhóm seed/demo vs E2E vs tài khoản khác: `[{"bucket": "other_or_real", "role": "student", "cnt": 2}, {"bucket": "seed_demo", "role": "admin", "cnt": 1}, {"bucket": "seed_demo", "role": "student", "cnt": 13}, {"bucket": "seed_demo", "role": "teacher", "cnt": 4}]`.

## 8.2–8.3 Dữ liệu hoạt động, SUS, RAG, AI
- `sus_surveys`: tổng `4`, `is_sample = false`: `4`.
- `rag_evaluations`: `0`; `rag_gold_questions`: `82`.
- `learner_concept_history` (`is_synthetic = false`): `[]`.
- **Đánh giá ngoại tuyến AUC (8.3b)**: **KHÔNG ĐỦ DỮ LIỆU** (yêu cầu `>= 30` lượt trả lời thật có gắn `concept_id`; hiện `learner_concept_history` chưa đủ ngưỡng). Tuyệt đối không dùng dữ liệu `MÔ PHỎNG`/seed làm kết quả đánh giá.

## 8.4 Tính năng thu thập dữ liệu nghiên cứu có sẵn
- Form khảo sát SUS trong web: `/vi/sus` (`tuhoc-opencode/src/app/[locale]/(app)/sus/page.tsx`).
- Xuất dữ liệu học tập cá nhân JSON: `GET /api/v1/personalization/data/export` (tại `/vi/mastery`).
- Trang báo cáo đánh giá Admin: `/vi/admin/evaluation` + API `GET /api/v1/personalization/evaluation/summary` (lọc cứng `is_synthetic = FALSE`).
