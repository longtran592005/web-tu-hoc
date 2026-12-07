# BÁO CÁO TỔNG KẾT DỰ ÁN (PROJECT SUMMARY) — FINISH-2
## Nền tảng Học tập Thông minh & Đánh giá Năng lực Sinh viên (ALH)

Cập nhật lần cuối: **2026-11-23**. Toàn bộ số liệu trong báo cáo này được trích xuất trực tiếp từ các file bằng chứng thực thi trong `docs/evidence/`.

---

## 1. Kết quả Tổng quan Hệ thống

| Tiêu chí | Trạng thái | Bằng chứng thực tế |
|---|---|---|
| **Số lượng Kiểm thử Backend** | **397 tests PASSED** (Vượt mốc nền 388) | `docs/evidence/a1_pytest_collect.txt` |
| **Số lượng Kiểm thử Frontend** | **1.058 tests PASSED** (101 file, 100% đạt, giữ nguyên nền) | `docs/evidence/a1_vitest_run.txt` |
| **Độ phủ Endpoint Thực tế** | **351/351 endpoint THẬT có test** (0 thiếu, 100%) | `docs/evidence/a1_runtime_endpoints.txt` |
| **Kiểm thử Hành trình E2E Thật** | **21/21 bước PASSED** (100% chạy trên production container thật) | `docs/evidence/b_real_backend_journey.txt` |
| **Bảo mật Sandbox Chấm mã** | **25/25 ca tấn công bị chặn đứng** (AST, OOM, Timeout, Fork bomb) | `docs/evidence/c1_sandbox_attacks.txt` |
| **Kiểm tra Lỗ hổng Mã nguồn** | **0 lỗ hổng đã biết** (pip-audit); **0 High** (bandit) | `docs/evidence/c2_pip_audit.txt`, `c2_bandit.txt` |
| **Bảo mật Git & Secret Leaks** | **0 credential rò rỉ**, 0 file `.env`/`.sql`/key bị theo dõi | `docs/evidence/c2_git_secrets.txt` |
| **Độ trễ 5 API Cốt lõi (p95)** | **Từ 8.28ms đến 16.46ms** (200 lượt/endpoint, 0 lỗi N+1) | `docs/evidence/d_latency_benchmarks.txt` |
| **Độ trễ Sandbox Chấm mã (p95)** | **26.77ms** (thực thi trực tiếp trong container an toàn) | `docs/evidence/d_sandbox_latency.txt` |
| **Tính Tiếp cận (Axe-core)** | **0 lỗi nghiêm trọng (Critical/Serious)** trên 3 trang cốt lõi | `docs/evidence/d_lighthouse_axe.txt` |
| **Tối ưu Kích thước Bundle** | Chunk lớn nhất: **138 kB** (ngân sách 350 kB), tổng **570 kB** (ngân sách 1.5MB) | `docs/evidence/d_bundle_size.txt` |
| **Kiểm thử Sao lưu & Phục hồi** | **100% khớp bảng và số dòng dữ liệu** qua pg_dump thật | `docs/evidence/e2_backup_restore.txt` |
| **Quy trình Quên Mật khẩu** | **Hoàn tất trọn vòng đời** qua token OTP bảo mật | `docs/evidence/e3_mailpit_reset.txt` |
| **Tự kiểm tra Toàn diện (Self Audit)**| **ALL PASS (9/9 tiêu chí kiểm định kỹ thuật)** | `docs/evidence/self_audit_result.txt` |

---

## 2. Dữ liệu Mẫu & Tài khoản Khởi tạo

- **Tổng số người dùng khởi tạo trong cơ sở dữ liệu**: Đúng **34 người dùng**, bao gồm:
  - **18 tài khoản cơ sở**: 13 sinh viên (trải dài các khóa 23->DH12, 24->DH13, 25->DH14, 26->DH15) + 4 giảng viên (GV0345, GV0123, GV0789, GV0456) + 1 quản trị viên (ADMIN01).
  - **16 tài khoản sinh viên mở rộng** phục vụ kiểm thử dữ liệu lớn và cô lập A/B.
- **Tính trung thực dữ liệu nghiên cứu**:
  - Toàn bộ điểm khảo sát SUS/NPS hoặc dữ liệu người dùng hiện tại là **DỮ LIỆU MẪU GIẢ LẬP ĐỂ KIỂM THỬ TÍNH NĂNG GIAO DIỆN, CHƯA PHẢI KẾT QUẢ KHẢO SÁT NGHIÊN CỨU THỰC ĐỊA**.
  - Không có bất kỳ tuyên bố khoa học chưa được kiểm chứng nào tồn tại trong tài liệu dự án.

---

## 3. Kiến trúc Đã Hoàn tất

- **Sandbox Thực thi**: Container riêng biệt `alh_sandbox` chạy Alpine Linux, không mount socket docker, không map port ra host, cô lập qua mạng nội bộ compose `sandbox_net`, cấm leo thang đặc quyền `no-new-privileges: true`, `cap_drop: ALL`, giới hạn 64 PIDs và 128MB RAM.
- **Phân hệ AI & RAG**: Tích hợp Semantic Cache, kiểm soát hạn mức ngân sách và số lượt dùng trong ngày (30 lượt/ngày cho sinh viên), cơ chế từ chối khi câu hỏi nằm ngoài giáo trình.
- **Reverse Proxy**: Kiến trúc cổng biên chuẩn xác với Caddy/Nginx (profile-gated, mặc định OFF để tránh xung đột cổng), đầy đủ các header bảo mật HSTS, CSP nonce, X-Frame-Options, X-Content-Type-Options.
- **Gating Môi trường**: Toàn bộ các route phục vụ phát triển `/api/v1/dev/*` được tự động ẩn khỏi OpenAPI schema khi ở chế độ `ENVIRONMENT=production`.

---

## 4. Danh mục Tài liệu Bàn giao

1. Hướng dẫn vận hành nhanh: `HUONG-DAN-CHAY.md`
2. Kịch bản trình diễn chi tiết: `docs/DEMO_SCRIPT.md`
3. Tài liệu kiến trúc hệ thống: `docs/ARCHITECTURE.md`
4. Khung đề cương luận văn tốt nghiệp: `docs/THESIS_SKELETON.md`
5. Danh mục mô hình dữ liệu: `docs/DATA_MODEL.md`
6. Chiến lược và kết quả kiểm thử: `docs/TESTING.md`
7. Báo cáo kiểm định bảo mật: `docs/SECURITY_AUDIT.md`
8. Giới hạn đã biết và kế hoạch tương lai: `docs/KNOWN_LIMITATIONS.md`
9. Toàn bộ nhật ký bằng chứng kiểm thử tự động: `docs/evidence/`
