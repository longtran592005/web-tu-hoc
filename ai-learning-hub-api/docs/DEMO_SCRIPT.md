# KỊCH BẢN TRÌNH DIỄN HỆ THỐNG (DEMO SCRIPT) — FINISH-2
## Dự án: Nền tảng Học tập Thông minh & Đánh giá Năng lực Cá nhân hóa (ALH)

Thời lượng gợi ý: **12–15 phút**. Chạy trên production build trong Docker (`Chay-web.bat -NoBrowser -Yes`), truy cập `http://localhost:3000`.

---

## 0. Chuẩn bị Môi trường

```powershell
# Chạy toàn bộ stack Docker (Backend FastAPI + Sandbox + Postgres + Redis + Web Next.js)
.\Chay-web.bat -NoBrowser -Yes
# Hoặc kiểm tra: docker compose ps
# Mở trình duyệt tại http://localhost:3000/vi/login
```

### Danh sách Tài khoản Trình diễn Chính thức (Seed Data)

| Vai trò | Mã đăng nhập | Mật khẩu | Họ và tên | Chú thích vai trò |
|---|---|---|---|---|
| **Sinh viên** | `2300273` | `123456` | Trần Văn Long | Lớp DH12-CNTT, GPA mục tiêu 3.4 |
| **Sinh viên** | `2400158` | `123456` | Phạm Thu Hà | Lớp DH13-KTPM, kiểm thử cô lập A/B |
| **Giảng viên** | `GV0345` | `123456` | PGS. TS. Lê Hoàng Nam | Giảng viên phụ trách Kỹ thuật phần mềm & AI |
| **Giảng viên** | `GV0123` | `123456` | ThS. Trần Thu Trang | Giảng viên môn Cơ sở dữ liệu |
| **Quản trị viên** | `ADMIN01` | `123456` | Quản trị viên Hệ thống | Toàn quyền cấu hình ngân sách AI, Audit, Users |

---

## 1. Hành trình Sinh viên: Đăng nhập & Học tập Cá nhân hóa (5 phút)

1. **Đăng nhập**: Truy cập `/vi/login`, nhập `2300273 / 123456`.
2. **Dashboard**:
   - Xem thống kê thời gian học thực tế (chỉ đếm khi tab active, gửi heartbeat định kỳ).
   - Điểm kinh nghiệm (XP) có trần theo loại (100 XP/ngày) và trần tổng (1.000 XP/ngày).
3. **Thư viện Học liệu & Video**:
   - Mở học phần *Cơ sở dữ liệu* hoặc *Cấu trúc dữ liệu*.
   - Mở video bài giảng: điểm ghi chú (bookmark) mở lại chính xác theo giây (timestamp).
4. **Trợ lý AI & RAG Học liệu**:
   - Mở hội thoại với Trợ lý AI. Đặt câu hỏi trong giáo trình: AI trích xuất ngữ cảnh và hiển thị nguồn tài liệu (citations).
   - Thử nghiệm câu hỏi ngoài phạm vi: AI từ chối lịch sự và hướng dẫn quay lại tài liệu học tập.
5. **Chấm mã tự động (Sandbox)**:
   - Truy cập module Lập trình: chọn bài tập Python/SQL.
   - Thử chạy đoạn mã cố ý lặp vô hạn `while True`: hệ thống bắt timeout chuẩn xác trong thời gian quy định, giao diện không bị treo.
   - Nộp mã đạt chuẩn: hệ thống trả kết quả PASSED và cộng XP tương ứng.

---

## 2. Hành trình Giảng viên: Quản trị Lớp học & Chấm bài (4 phút)

1. **Chuyển vai trò**: Đăng xuất, đăng nhập `GV0345 / 123456`.
2. **Bảng điều khiển Giảng viên** (`/vi/teacher`):
   - Xem danh sách sinh viên có nguy cơ tụt hậu (At-risk students). Xuất báo cáo CSV.
   - Kiểm tra cô lập lớp: Giảng viên chỉ xem được lớp được phân công phụ trách.
   - Thử nghiệm phân quyền: Đăng nhập bằng tài khoản sinh viên truy cập `/vi/teacher` bị chặn lỗi `403 Forbidden`.
3. **Chấm Tự luận & Chốt điểm**:
   - Xem danh sách bài nộp tự luận của sinh viên.
   - Xem gợi ý nhận xét từ AI, điều chỉnh điểm số và bấm **Chốt điểm chính thức**.
   - Sinh viên F5 trang cá nhân sẽ thấy điểm chính thức được cập nhật vĩnh viễn.

---

## 3. Hành trình Quản trị viên: Quản trị Hệ thống & Giám sát AI (3 phút)

1. **Đăng nhập**: Đăng xuất, đăng nhập `ADMIN01 / 123456` và truy cập `/vi/admin`.
2. **Giám sát Ngân sách AI** (`/vi/admin/ai`):
   - Xem tổng số token đã sử dụng, chi phí ước tính, tỷ lệ cache hit (Semantic Cache).
   - Kiểm tra ngưỡng cảnh báo ngân sách (Budget threshold) và trần chi phí hằng ngày.
3. **Audit Log & Bảo mật**:
   - Xem nhật ký kiểm toán (Audit Logs) ghi nhận mọi hành vi quan trọng (đăng nhập, đổi quyền, thu hồi phiên, chốt điểm).
   - Tốc độ tải nhật ký < 50ms, đầy đủ requestId và IP truy cập.

---

## 4. Tóm tắt Tiêu chuẩn Kỹ thuật

- **Bảo mật Sandbox**: Cách ly hoàn toàn qua container riêng biệt (`read_only: true`, `cap_drop: ALL`, `pids_limit: 64`, không map host ports).
- **Hiệu năng & Tối ưu**: p95 latency < 50ms trên toàn bộ 5 endpoint cốt lõi, không có lỗi N+1 truy vấn SQL.
- **Tuân thủ Chuẩn Accessibility**: Đạt chuẩn WCAG 2.1 AA (0 lỗi critical/serious trên axe-core).
