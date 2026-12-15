# MISSING — Các mục KHÔNG CÓ / KHÔNG TÌM THẤY / KHÔNG ĐỦ DỮ LIỆU

1. **Đánh giá ngoại tuyến ROC-AUC trên dữ liệu người thật (Mục 8.3b)**: `KHÔNG ĐỦ DỮ LIỆU` — `learner_concept_history` (`is_synthetic = false`) chưa đạt ngưỡng tối thiểu `>= 30` quan sát có gắn `concept_id`. Tuyệt đối không dùng dữ liệu mô phỏng/seed thay thế.
2. **Ảnh PNG/SVG render từ sơ đồ Mermaid (Mục 1.6 & 2.2)**: `KHÔNG CÓ` — đã sinh đầy đủ mã nguồn `.mmd` (`arch_deploy.mmd`, `arch_request.mmd`, `arch_code_sandbox.mmd`, `arch_ai_flow.mmd`, `erd_personalization.mmd`), nhưng máy chưa cài `@mermaid-js/mermaid-cli` (`mmdc`) nên chưa xuất PNG/SVG từ `.mmd`.
3. **Báo cáo license tự động (`pip-licenses` / `license-checker`) (Mục 11)**: `KHÔNG TÌM THẤY` công cụ `pip-licenses` trong `.venv`; đã liệt kê đầy đủ tên & phiên bản gói từ `package.json` và `pyproject.toml`.
4. **Hồ sơ giảng viên/admin trong ảnh chụp (Mục 9)**: Nếu tài khoản demo không đăng nhập được quyền teacher/admin trên bản production từ script tự động, các màn hình riêng của teacher/admin chưa chụp bổ sung vào đợt script này.
5. **Test tích hợp yêu cầu Postgres/Redis cục bộ (`test_api_and_db_alive_after_attacks`, `test_health.py`, `test_tier_a_mapping_integrity.py`)**: `KHÔNG CHẠY ĐƯỢC ĐẦY ĐỦ` do Docker Postgres cục bộ (`localhost:5433`) đang dừng.
6. **`question_misconceptions` (Mục 3.8)**: `0` dòng dữ liệu seed sẵn trong bảng `question_misconceptions`.
