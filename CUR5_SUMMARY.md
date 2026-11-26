# CUR-5 SUMMARY: LỘ TRÌNH HỌC TẬP & SƠ ĐỒ KIẾN THỨC TOÀN DIỆN
- **Pha A (cur-5a-v1)**: Sửa gốc hoàn thành mục ("Xong") & tính tỉ lệ học/ôn động.
  + Backend auto-resolve `enrollment_id`, kiểm tra điều kiện completion từng loại (lecture/quiz/code).
  + Frontend hiển thị rõ điều kiện tiếng Việt, badge tỉ lệ học/ôn động (≥60% xanh, 40-59% vàng, <40% đỏ).
- **Pha B (cur-5b-v1)**: Hệ thống ghép học liệu thông minh & làm giàu Tier A.
  + Xóa gán nguồn bừa bãi vòng tròn của CUR-4; thêm model `CurriculumModuleResource`, `CurriculumWeekResource`.
  + `CurriculumMatcher`: chuẩn hóa không dấu, blacklist chéo lĩnh vực, mở rộng từ đồng nghĩa 2 chiều.
  + Seed 43 giáo trình, playlist, docs chuẩn; bổ sung ≥2 bài giảng/tuần cho 127 tuần Tier A (100% khớp).
  + Kiểm thử 257 khối code bài giảng đạt 100%; xuất báo cáo `docs/curriculum/MATCH_AUDIT.md`.
  + Trang tài liệu học phần `/roadmap/[track]/module/[moduleCode]` & khối học liệu tuần Section A.
- **Pha C (cur-5c-v1)**: Sơ đồ kiến thức DAG cá nhân hóa theo lộ trình đã đăng ký.
  + Backend: Endpoint `GET /enrollments/{id}/graph` trả DAG phân cấp phi chu trình (FND nền tảng).
  + Frontend: Thay thế hoàn toàn 76 khái niệm rời rạc bằng React Flow DAG Left-to-Right.
  + Hỗ trợ nhiều tab lộ trình (WEB, AIML, DEVOPS, NET), drawer chi tiết môn học, chuyển đổi bảng danh sách.
- **Pha D (cur-5d-v1)**: E2E Playwright trên Docker & Đóng gói.
  + Rebuild image `tu-hoc-hub-web` với `next build` sạch (123 trang tĩnh/động, 0 lỗi).
  + Chụp 10 ảnh E2E Playwright tại `docs/screenshots/curriculum/` (mỗi ảnh 195KB - 254KB > 50KB).
  + Self-audit 9/9 tiêu chí: `ALL PASS` (seed users: 50, zero unverified claims, zero secret leaks).
  + Pytest backend: 435 tests collected (nền ≥ 428); Vitest frontend: 1.098/1.098 passed across 107 files (nền ≥ 1.096).
  + Đã merge `main`, gắn tag `cur-5a-v1`..`cur-5d-v1`, push origin thành công (không dùng `--force`).
