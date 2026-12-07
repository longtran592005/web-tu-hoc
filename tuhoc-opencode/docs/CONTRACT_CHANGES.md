# GHI CHÚ CHÊNH LỆCH VÀ BỔ SUNG SO VỚI API CONTRACT (B1c.2)

> **Cập nhật:** 2026-11-01  
> **Tài liệu nguồn:** `docs/API_CONTRACT.md`

Tài liệu này ghi lại các điểm bổ sung kỹ thuật và cải tiến an ninh giữa backend FastAPI thực tế và hợp đồng API ban đầu, cùng hướng dẫn tích hợp cho frontend.

---

## 0. Bổ sung B1c.2 — token chỉ cookie; bỏ token khỏi body

- **`POST /api/v1/auth/login` và `POST /api/v1/auth/refresh` KHÔNG còn trả
  `accessToken`/`refreshToken` trong body.** Token chỉ được cấp qua cookie
  httpOnly `alh_session` / `alh_refresh` (đúng như §2 hợp đồng đã mô tả —
  **hợp đồng KHÔNG bị sửa**).
- Frontend: `AuthSession.accessToken` / `refreshToken` chuyển thành
  `?: string` (optional) trong `src/types/user.ts` — chỉ lớp mock cũ còn gán
  giá trị này; backend thật không gửi.
- Bổ sung flow đặt lại mật khẩu (thuộc §7 auth):
  - `POST /auth/forgot-password` `{email}` → **phản hồi đồng nhất** (không dò
    email được), token `ALH-XXXXXXXX` một lần, TTL 30 phút, không trả HTTP.
  - `POST /auth/reset-password` `{token, password, confirmPassword}` → đổi
    mật khẩu, thu hồi toàn bộ phiên, xóa lockout Redis, audit `password.reset`.
- Bảng §0 giữ đúng 319 row: 60 row B1 (auth 10, users 7, courses 9,
  notifications 6, admin 28) — trong đó admin có 16 row THẬT + 4 stub B4
  (impact/evaluation) + 8 row còn lại 501 chờ B2. Hai endpoint dùng cho UI
  ngoài §0 (`GET /users`, `GET /notifications`) được mount THẬT và được
  parity test liệt kê là "extra" (không fail).

---

## 1. Danh Sách Điểm Bổ Sung / Chênh Lệch Kỹ Thuật

### 1.1. Bổ sung endpoint `POST /api/v1/auth/refresh`
- **Mục đích:** Cung cấp cơ chế xoay vòng token (Refresh Token Rotation) cho phiên làm việc Web và Mobile mà không bắt người dùng đăng nhập lại thường xuyên.
- **Cơ chế an ninh:**
  - Token refresh được cấp dưới dạng JWT có chứa định danh duy nhất `jti` và chuỗi định danh dòng họ `family`.
  - Cơ sở dữ liệu chỉ lưu chuỗi băm SHA-256 (`token_hash`) trong bảng `refresh_tokens`, không lưu token thô.
  - Khi token được dùng để đổi cặp token mới: token cũ được đánh dấu `used_at = now()`.
  - **Phát hiện tái sử dụng (Reuse Detection):** Nếu một refresh token đã từng sử dụng (`used_at IS NOT NULL`) được gửi lại, hệ thống lập tức coi đây là hành vi đánh cắp phiên, từ chối với HTTP 401 Unauthorized và đánh dấu thu hồi (`is_revoked = true`) toàn bộ dòng họ token (`family`) của người dùng.

### 1.2. Mã phản hồi HTTP `423 Locked` khi tài khoản bị khóa
- **Bối cảnh:** Theo chính sách an ninh B1, người dùng nhập sai mật khẩu 5 lần liên tiếp sẽ bị khóa tạm thời 15 phút.
- **Trạng thái HTTP:** Thay vì trả về HTTP 400 chung chung, server trả về mã chuẩn **HTTP 423 Locked** kèm payload:
  ```json
  {
    "success": false,
    "error": {
      "code": "UNAUTHORIZED",
      "message": "Tài khoản tạm thời bị khóa do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau 15 phút.",
      "status": 423,
      "details": {
        "locked_until": "2026-10-30T09:15:00Z"
      }
    }
  }
  ```

### 1.3. Bổ sung các Endpoint Giám sát Hệ thống (Health / Ready Probes)
- **`GET /health`:** Liveness probe (trả về 200 OK ngay khi app FastAPI khởi động).
- **`GET /ready`:** Readiness probe (kiểm tra khả năng kết nối thực tế tới PostgreSQL và Redis trước khi nhận lưu lượng mạng).

### 1.4. Trả về HTTP 501 Not Implemented cho các phân hệ ngoài B1
- Mọi endpoint thuộc các phân hệ chưa hoàn thành (B2/B3: `ai`, `code`, `documents`, `flashcards`, `quiz`...) khi được gọi từ client đều trả về HTTP 501 Not Implemented kèm envelope lỗi chuẩn (`app/api/v1/stubs.py`):
  ```json
  {
    "success": false,
    "error": {
      "code": "STUB_ENDPOINT",
      "message": "Chức năng chưa triển khai (B1 gồm xác thực, phiên, quản trị người dùng).",
      "status": 501,
      "details": {
        "endpoint": "/courses",
        "method": "GET",
        "phase": "B2+"
      }
    }
  }
  ```
  Tuyệt đối không trả về 200 giả mạo hoặc mock data trên môi trường backend thật.

---

## 2. Hướng Dẫn Tích Hợp Frontend (Cookie Mutations & Header CSRF)

Nhằm chống tấn công giả mạo yêu cầu qua trình duyệt (Cross-Site Request Forgery - CSRF), backend triển khai chính sách bảo vệ kép đối với các yêu cầu mang Cookie session (`alh_session`):

1. **Origin Verification:** Kiểm tra header `Origin` hoặc `Referer` phải khớp với danh sách tin cậy trong cấu hình `CORS_ORIGINS` (ví dụ `http://localhost:3000`).
2. **Custom Header Requirement:** Đối với các phương thức thay đổi trạng thái (`POST`, `PUT`, `PATCH`, `DELETE`), nếu trình duyệt không gửi `Origin` hoặc chạy qua proxy nội bộ, frontend **phải gửi kèm một custom header**:
   - `X-Requested-With: XMLHttpRequest` **(Khuyến nghị)**
   hoặc:
   - `X-CSRF-Token: <token>`

### Cấu hình mẫu trên Frontend Next.js (`src/services/http/client.ts`):
```typescript
const defaultHeaders: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest', // Bảo vệ CSRF cho mọi cookie mutation
};

export async function httpRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = {
    ...defaultHeaders,
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include', // Mang cookie session
  });

  // Xử lý envelope...
}
```

