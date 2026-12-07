# GHI CHÚ PHÁT HÀNH BẢN ỨNG VIÊN 1.0 (RELEASE CANDIDATE 1.0 — rc-1)
## Hệ thống Tự học Thông minh & Đánh giá Năng lực Sinh viên (ALH)
### Ngày phát hành: 22/11/2026 | Phiên bản: Release Candidate 1.0 (rc-1) | Tag: rc-1 / verify2-b-v1

---

## 🌟 Tổng quan Hành trình Phát triển & Nghiệm thu (VERIFY-2)

Bản phát hành ứng viên **Release Candidate 1.0 (rc-1)** đánh dấu sự hoàn thiện toàn diện của hệ thống AI Learning Hub sau các đợt siết chặt sandbox, xác minh cô lập dữ liệu và kiểm thử phủ 100% endpoint:
- **Giai đoạn A (verify2-a)**: Siết chặt Sandbox chạy mã độc lập (service `sandbox` riêng trong compose, `network_mode: none`, `read_only: true`, `tmpfs: /tmp`, `cap_drop: ALL`, `pids_limit: 64`, non-root user 1000:1000). Vượt qua bộ test 19 ca tấn công an ninh mạng độc hại (average 68.4ms, p95 78.8ms). Bảo vệ dữ liệu kiểm thử ẩn và khóa phân tầng gợi ý.
- **Giai đoạn B (verify2-b)**: Bổ sung kiểm thử phủ 100% endpoint THẬT (`scripts/endpoints_without_tests.py` báo cáo **0 endpoint thiếu**, toàn bộ 351/351 endpoint THẬT có test tích hợp). Xác minh cô lập dữ liệu cá nhân (ghi chú, lịch, pomodoro, khảo sát nghề, bài nộp tự luận), chống tự duyệt đóng góp, giới hạn XP hàng ngày (1000 XP) và kiểm duyệt ngôn từ nhóm học tập.

---

## 📊 Thống kê Chất lượng & Chỉ số Kiểm thử

| Tiêu chí | Trạng thái Nghiệm thu |
|---|---|
| **Tổng số bài kiểm thử Backend (Pytest)** | **388 passed** (100% xanh, 0 failed, 0 rớt) |
| **Kiểm thử Tấn công Sandbox (Security Attack Suite)** | **19/19 passed** (Ngăn chặn 100% hành vi độc hại) |
| **Kiểm tra Phủ Endpoint THẬT (endpoints_without_tests)** | **351 / 351 covered (0 thiếu)** |
| **Kiểm thử Luân chuyển Migration (Round-trip)** | **1 passed** (Nâng cấp & hạ cấp DB sạch sẽ) |
| **Kiểm tra cú pháp & kiểu tĩnh Backend** | Ruff: 0 lỗi; Mypy: 0 lỗi trên 91 tệp nguồn |
| **Tổng số bài kiểm thử Frontend (Vitest)** | **1058 passed** (101 tệp test, 100% xanh) |
| **Kiểm tra cú pháp & kiểu tĩnh Frontend** | ESLint: 0 warning/error; TypeScript: 0 lỗi |
| **Biên dịch Production Frontend** | Build thành công 121/121 routes SSG & dynamic |
| **Độ khớp Hợp đồng API (API Parity)** | SHA-256 khớp 100% giữa backend và frontend |
| **Tỷ lệ Endpoint THẬT** | **351 / 354 (99.15%)** — chỉ 3 STUB 501 có chủ đích |
| **Dịch vụ Docker Compose** | **6 containers** (`api`, `worker`, `postgres_db`, `redis_cache`, `web`, `sandbox`) |

---

## 🔒 Cam kết Bất biến về Bảo mật & Quyền riêng tư

1. **Quyền riêng tư hội thoại AI**: Nội dung trao đổi của sinh viên với trợ giảng AI tuyệt đối chỉ chủ sở hữu tài khoản mới có quyền đọc. Giảng viên và quản trị viên chỉ có thể xem số liệu tổng hợp (tokens, cost).
2. **Kiểm soát phân quyền giảng viên**: Phạm vi phụ trách của giảng viên được suy ra tuyệt đối từ phiên đăng nhập an toàn (`current_user.id`), máy chủ từ chối mọi mã định danh giả mạo từ client.
3. **Sandbox thực thi mã nguồn an toàn**: Mã sinh viên chạy trong container sandbox cô lập hoàn toàn (`network_mode: none`, không mount volume nhạy cảm, không có thông tin DB/Redis), AST và danh sách cấm là lớp phòng vệ bổ trợ.
4. **Bảo mật dữ liệu kiểm thử**: Toàn bộ dữ liệu kiểm thử ẩn và mã giải thuật mẫu không bao giờ bị rò rỉ tới sinh viên trước khi đáp ứng đủ điều kiện mở khóa.

---

## 📋 Human Backlog (Hạng mục Cần Triển khai Thực tế trên Người dùng Thật)

Các hạng mục sau được ghi nhận trung thực là **chưa tiến hành hoặc phụ thuộc vào điều kiện triển khai thực địa**, hệ thống hiện sử dụng dữ liệu mẫu/môi trường kiểm thử kỹ thuật:
1. **Khảo sát SUS & NPS trên Người dùng Thật**: Tiến hành khảo sát System Usability Scale (SUS) và Net Promoter Score (NPS) với sinh viên và giảng viên tại trường Đại học trong kỳ học chính thức (chưa triển khai khảo sát thực địa; toàn bộ số liệu hiện tại là DỮ LIỆU MẪU, KHÔNG PHẢI KẾT QUẢ NGHIÊN CỨU).
2. **Mở rộng Trình biên dịch C trong Sandbox**: Nâng cấp môi trường gcc trong sandbox lên hệ thống chấm thi thuật toán đầy đủ (hỗ trợ cgroups v2 memory limits nâng cao và thư viện chuyên dụng ICPC).
3. **Đánh giá RAG trên Câu hỏi Thực tế Quy mô Lớn**: Mở rộng tập đánh giá RAG từ bộ 82 câu hỏi vàng sang hàng nghìn câu hỏi phát sinh thực tế từ sinh viên trong quá trình học tập.
4. **Hoàn thiện 3 Endpoint STUB 501**: Triển khai nghiệp vụ cho `POST /admin/jobs/:id/trigger`, `GET /ai/config`, `PATCH /ai/config` khi có yêu cầu quản trị luồng xử lý nâng cao.
