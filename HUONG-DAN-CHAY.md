# Hướng Dẫn Chạy Nhanh AI Learning Hub (Easy-Run)

Hệ thống hỗ trợ tự học thông minh với trợ lý AI, trắc nghiệm tương tác, flashcard thuật toán và diễn đàn trao đổi.

---

## 1. Yêu Cầu Duy Nhất
* **Docker Desktop** (phiên bản Windows 10/11 64-bit). Đảm bảo Docker Desktop đã được cài đặt.

---

## 2. Khởi Động Bằng Một Cú Bấm Đúp
1. Bấm đúp chuột vào tệp **`Chay-web.bat`** tại thư mục gốc.
2. Hệ thống sẽ tự động:
   * Kiểm tra và kích hoạt Docker Desktop nếu chưa chạy.
   * Tạo tệp cấu hình an toàn `.env` nếu thiếu với mật khẩu và khóa bảo mật ngẫu nhiên.
   * Khởi tạo cơ sở dữ liệu PostgreSQL (pgvector), Redis cache, Backend API, Worker và Frontend Web.
   * Chờ các dịch vụ sẵn sàng và tự động mở trình duyệt tại: **http://localhost:3000** (hoặc **http://127.0.0.1:3000**).

---

## 3. Tài Khoản Dùng Thử Có Sẵn
Mật khẩu chung cho tất cả tài khoản mẫu là: **`123456`**

| Vai trò | Tên đăng nhập | Họ và tên | Chức năng chính |
| :--- | :--- | :--- | :--- |
| **Sinh viên** | `2300273` | Trần Văn Long (DH12) | Học tập, xem video, làm quiz, flashcard, hỏi đáp AI, diễn đàn |
| **Giảng viên** | `GV0219` | TS. Nguyễn Thị Hồng Nhung | Quản lý học liệu, ngân hàng đề, chấm tự luận, trả lời hộp thư |
| **Quản trị viên** | `AD0001` | Lê Quốc Bảo | Quản lý người dùng, phân quyền, cấu hình định mức & chi phí AI |

---

## 4. Các Tệp Điều Khiển Hữu Ích
| Tệp thực thi | Chức năng |
| :--- | :--- |
| **`Chay-web.bat`** | Bật toàn bộ hệ thống và tự động mở trình duyệt Web. |
| **`Dung-web.bat`** | Dừng toàn bộ hệ thống an toàn (giữ nguyên dữ liệu học tập đã lưu). |
| **`Reset-du-lieu.bat`** | Đặt lại và nạp lại kho dữ liệu mẫu chuẩn từ đầu (có hộp thoại xác nhận). |
| **`Xem-log.bat`** | Xem luồng nhật ký (logs) trực tiếp của toàn hệ thống hoặc từng dịch vụ. |
| **`Cap-nhat.bat`** | Tự động kéo mã nguồn Git mới nhất và xây dựng lại hệ thống. |

---

## 5. Tùy Chỉnh Nâng Cao (Không Bắt Buộc)
Mở tệp **`.env`** tại thư mục gốc để thay đổi:
* **Đổi cổng web nếu bị trùng cổng 3000**:
  ```env
  WEB_PORT=3001
  ```
  *(Sau khi đổi, truy cập tại http://localhost:3001)*
* **Tích hợp khóa API trí tuệ nhân tạo thật** (để dùng AI trực tiếp thay vì mô phỏng):
  ```env
  OPENAI_API_KEY=sk-...
  GEMINI_API_KEY=AIza...
  ```
*(Sau khi chỉnh sửa `.env`, chỉ cần chạy lại `Chay-web.bat` để áp dụng).*
