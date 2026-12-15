# INDEX — Tổng hợp dữ kiện báo cáo (CUR-17)

| Mục | Tệp | Trạng thái | Ghi chú |
|---|---|---|---|
| 1. Tổng quan hệ thống | `docs/report_facts/01_system.md` | Đủ | Docker, phiên bản, đếm dòng, cây thư mục, git tags/commits, sơ đồ `.mmd` |
| 2. Cơ sở dữ liệu | `docs/report_facts/02_database.md` | Đủ | 137 bảng từ `information_schema` & `SELECT count(*)`, ERD `.mmd`, 37 migration |
| 3. Cá nhân hóa (CUR-16) | `docs/report_facts/03_personalization.md` | Đủ | Công thức BKT/Elo/Confidence/NBA/CAT/ZPD/Error/Social + mô phỏng 3 hồ sơ |
| 4. Trợ lý AI Cố vấn | `docs/report_facts/04_ai_advisor.md` | Đủ | Pipeline 5 tầng, Gemini adapter, retrieval, log `ai_usage_logs`, RAG eval |
| 5. Sandbox & Bảo mật | `docs/report_facts/05_security.md` | Thiếu nhẹ | 26 ca tấn công sandbox pass; 1 ca DB live skip/error do Postgres `:5433` tắt |
| 6. Học liệu & Lộ trình | `docs/report_facts/06_content.md` | Đủ | Tracks, CTĐT ĐHTB trong/ngoài phạm vi, ngân hàng câu hỏi, XP/Level |
| 7. Kiểm thử & Hiệu năng | `docs/report_facts/07_testing.md` | Đủ | Kết quả `pytest`, `vitest`, `tsc`, `next lint`, `ruff`, `mypy`, `self_audit`, p50/p95 |
| 8. Đánh giá & Dữ liệu thật | `docs/report_facts/08_evaluation_data.md` | Thiếu dữ liệu thật | Chưa đủ `>= 30` quan sát thật có `concept_id` để tính ROC-AUC (ghi rõ `KHÔNG ĐỦ DỮ LIỆU`) |
| 9. Ảnh chụp giao diện | `docs/report_facts/09_screenshots.md` | Đủ (màn hình chính) | 16 ảnh 1920×1080 sáng/tối chụp từ bản production trong `docs/report_figures/` |
| 10. Danh mục API | `docs/report_facts/10_api.md` + `openapi.json` | Đủ | 394 paths từ `app.openapi()` |
| 11. Thư viện & Giấy phép | `docs/report_facts/11_dependencies_and_licenses.md` | Thiếu chi tiết license | Liệt kê đủ tên/phiên bản từ `package.json` & `pyproject.toml`; thiếu bảng license tự động từng gói |
| 12. Hạn chế đã biết | `docs/report_facts/12_limitations.md` | Đủ | Tổng hợp đầy đủ hạn chế kỹ thuật & việc cần con người |
