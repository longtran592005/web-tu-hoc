# QUY CHUẨN AN TOÀN THÔNG TIN & VẬN HÀNH (SECURITY & OPERATIONS)
## Hệ thống Tự học ALH

---

## 1. Kiểm soát Truy cập Dựa trên Vai trò (RBAC)

Hệ thống phân định 3 vai trò rõ ràng với nguyên tắc đặc quyền tối thiểu (Least Privilege):

| Quyền hạn / Nghiệp vụ | Sinh viên (Student) | Giảng viên (Teacher) | Quản trị viên (Admin) |
|---|---|---|---|
| Làm bài kiểm tra, nộp code, tự luận | ✅ Cá nhân | ❌ | ❌ |
| Xem lịch sử học tập, ghi chú, bookmark | ✅ Cá nhân | ❌ | ❌ |
| Xem bài nộp sinh viên trong lớp phân công | ❌ | ✅ | ✅ |
| Chấm điểm rubric, phản hồi bài tự luận | ❌ | ✅ | ✅ |
| Xem test ẩn và lời giải bài code | ❌ (Chỉ xem khi mở gợi ý) | ✅ | ✅ |
| Cấu hình mô hình AI, xem chi phí token | ❌ | ❌ | ✅ |
| Quản lý tài khoản, khóa/mở tài khoản | ❌ | ❌ | ✅ |
| Xem nội dung chat AI cá nhân của sinh viên | ✅ Chỉ của chính mình | ❌ CẤM | ❌ CẤM |

> [!IMPORTANT]
> **Quy tắc bất biến**: Phạm vi giảng viên được xác định chặt chẽ từ phiên đăng nhập (`current_user.id`), tuyệt đối không nhận `teacherId` gửi lên từ phía client để ngăn chặn leo thang đặc quyền.

---

## 2. Quản lý Bí mật & Môi trường

- Mọi bí mật (JWT Secret Key, Database Password, Redis Password, Gemini API Key, SMTP Password) được truyền qua biến môi trường (.env / Docker secret).
- Không in khóa bí mật hoặc mật khẩu người dùng vào log (Masking trong Logger).
- Bảng `ai_usage_logs` chỉ lưu độ dài ký tự và lượng token tiêu thụ, tuyệt đối không lưu nội dung prompt/response.

---

## 3. Tiêu chuẩn HTTPS & Bảo mật Trình duyệt

Cấu hình máy chủ Proxy (Caddyfile / Nginx) tuân thủ nghiêm ngặt các tiêu chuẩn:

1. **HSTS (HTTP Strict Transport Security)**:
   ```http
   Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
   ```
2. **Giao thức TLS**: Bắt buộc TLS 1.3, cấm các giao thức lỗi thời (SSLv3, TLS 1.0, TLS 1.1).
3. **CSP (Content Security Policy)**:
   ```http
   Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' ws: wss: https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self';
   ```
4. **Chống Clickjacking & MIME-Sniffing**:
   - `X-Frame-Options: DENY`
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: strict-origin-when-cross-origin`

---

## 4. Cơ chế Giới hạn Tần suất (Rate Limiting) & Khóa Tài khoản (Lockout)

- **Thuật toán Token Bucket**:
  - AI chat: Tối đa 30 yêu cầu/phút.
  - Nộp mã nguồn / Chạy code: Tối đa 15 yêu cầu/phút.
  - Phản hồi mã lỗi 429 luôn kèm tiêu đề HTTP `Retry-After: <số giây>` chuẩn RFC.
- **Bảo vệ Đăng nhập (Brute-Force Protection)**:
  - Sai mật khẩu liên tiếp 5 lần: Tài khoản bị khóa tạm thời 15 phút (Mã HTTP 423 Account Locked).
  - Ghi nhận `LoginAttempt` và cảnh báo `AuditLog` phục vụ giám sát an ninh.

---

## 5. Quy trình Sao lưu & Phục hồi (Disaster Recovery)

- **Tự động sao lưu định kỳ**:
  - Script: `scripts/backup.sh` (hoặc `scripts/backup.py`).
  - Phạm vi: Cơ sở dữ liệu PostgreSQL (nén gzip), Redis snapshot, tệp học liệu `data/storage`.
  - Tính toàn vẹn: Tạo file `manifest.json` ký mã băm SHA-256 cho từng tệp thành phần.
- **Phục hồi an toàn**:
  - Script: `scripts/restore.sh` (hoặc `scripts/restore.py`).
  - Kiểm tra đối chiếu mã SHA-256 trước khi giải nén. Nếu phát hiện tệp bị can thiệp/sửa đổi, tiến trình lập tức từ chối phục hồi nhằm bảo vệ hệ thống.

---

## 6. Nhật ký Kiểm toán (Audit Logs)

Mọi thao tác quản trị và nhạy cảm đều được ghi nhận vào bảng `audit_logs` bao gồm:
- Khóa / Mở khóa tài khoản sinh viên.
- Thay đổi vai trò người dùng (Role update).
- Đặt lại mật khẩu người dùng.
- Thay đổi cấu hình AI hệ thống.
- Giảng viên truy cập chi tiết cảnh báo rủi ro học tập của sinh viên.
- Giảng viên duyệt hoặc từ chối bài đóng góp học liệu.
- Quản trị viên thực hiện tra cứu danh tính sinh viên tiêu thụ token bất thường (Reveal).
