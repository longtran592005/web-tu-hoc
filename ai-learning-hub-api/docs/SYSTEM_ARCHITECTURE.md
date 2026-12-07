# TÀI LIỆU KIẾN TRÚC HỆ THỐNG (SYSTEM ARCHITECTURE)
## Dự án: Nền tảng Học tập Thông minh & Đánh giá Năng lực Sinh viên (ALH)

---

## 1. Tổng quan Kiến trúc C4

### 1.1 Sơ đồ Context (Bối cảnh Hệ thống)

```mermaid
graph TD
    UserStudent[Sinh viên - Web App] -->|HTTPS / WSS| ALHSystem[Hệ thống Tự học ALH]
    UserTeacher[Giảng viên - Web App] -->|HTTPS| ALHSystem
    UserAdmin[Quản trị viên - Web App] -->|HTTPS| ALHSystem
    ALHSystem -->|Email SMTP| MailServer[Máy chủ Mail SMTP]
    ALHSystem -->|REST API| GeminiAPI[Google Gemini 2.5 Pro / Flash API]
    ALHSystem -->|Dữ liệu mô phỏng| LocalStorage[Lưu trữ tệp cục bộ / Storage]
```

### 1.2 Sơ đồ Container

```mermaid
graph LR
    subgraph Frontend [Giao diện Người dùng - Port 3000]
        NextApp[Next.js 14 App Router + TailwindCSS + Monaco Editor + KaTeX]
    end

    subgraph ReverseProxy [Cổng Biên Bảo mật - Port 443]
        Caddy[Caddy / Nginx Reverse Proxy - HSTS, TLS 1.3, CSP]
    end

    subgraph Backend [Dịch vụ Máy chủ - Port 8080]
        FastAPIApp[FastAPI REST API + Starlette WebSocket]
        JudgeRunner[Judge Sandbox Runner - Python / JS / SQL / C]
        AIRouterEngine[AI Router & RAG Semantic Search]
    end

    subgraph StorageLayer [Lớp Lưu trữ Dữ liệu]
        Postgres[(PostgreSQL 16 - Port 5433)]
        RedisCache[(Redis 7 - Port 6380)]
        MediaStorage[Tệp học liệu - data/storage]
    end

    NextApp --> Caddy
    Caddy --> FastAPIApp
    FastAPIApp --> JudgeRunner
    FastAPIApp --> AIRouterEngine
    FastAPIApp --> Postgres
    FastAPIApp --> RedisCache
    FastAPIApp --> MediaStorage
    AIRouterEngine --> GeminiAPI[Google Gemini API]
```

---

## 2. Các Luồng Nghiệp vụ Cốt lõi

### 2.1 Luồng AI Trợ giảng & RAG Đa tầng (5 Tầng Phễu)

```mermaid
flowchart TD
    A[Câu hỏi sinh viên] --> B{1. FAQ Cache / Hash}
    B -- Hit (0s, $0.000) --> RespFAQ[Phản hồi từ FAQ]
    B -- Miss --> C{2. Cache ngữ nghĩa Redis}
    C -- Hit (Cosine >= 0.95, $0.000) --> RespCache[Phản hồi từ Cache]
    C -- Miss --> D{3. Tìm kiếm Diễn đàn}
    D -- Hit (Điểm cao, $0.000) --> RespForum[Gợi ý chủ đề liên quan]
    D -- Miss --> E[4. RAG Truy xuất Học liệu]
    E --> F{Có học liệu phù hợp?}
    F -- Không --> RejectOut[Từ chối ngoài tài liệu - 0 Quota]
    F -- Có --> G[5. Gọi Mô hình AI - Gemini 2.5]
    G --> CheckQuota{Hạn mức ngày < 30?}
    CheckQuota -- Hết hạn --> Err429[429 Hết quota ngày]
    CheckQuota -- Còn --> GenStream[Sinh câu trả lời kèm Trích dẫn]
```

### 2.2 Luồng Chấm mã nguồn Tự động (Sandbox Judge)

- **Trình thực thi đa ngôn ngữ**: Hỗ trợ Python 3.12, JavaScript (Node.js), SQL (SQLite in-memory isolated), C (GCC -O2).
- **Kiểm tra tĩnh AST (Abstract Syntax Tree)**:
  - Phân tích cú pháp trước khi chạy. Chặn ngay lập tức các module nguy hiểm: `os`, `subprocess`, `shutil`, `socket`, `ctypes`, `requests`, `urllib`, `pty`.
  - Cấm các hàm nguy hiểm: `eval()`, `exec()`, `open()`, `__import__()`.
- **Giới hạn tài nguyên**:
  - Timeout: Python/JS/SQL tối đa 2.0 giây; C tối đa 5.0 giây.
  - Bộ nhớ tối đa: 128 MB.
  - Output tối đa: 4000 ký tự (chống tràn bộ đệm).
- **Bảo mật ca kiểm thử ẩn (Hidden Test Cases)**:
  - Sinh viên chỉ nhận kết quả Pass/Fail/Time/Memory, nội dung dữ liệu kiểm thử ẩn được che mặt nạ (`*`).
  - Giảng viên và Admin được xem đầy đủ chi tiết ca kiểm thử.

### 2.3 Luồng Chấm bài Tự luận theo Tiêu chí (Rubric Grading)

- **Định lượng Rubric**: Tổng trọng số các tiêu chí buộc phải bằng chính xác 100%. Điểm tối đa mỗi tiêu chí được chuẩn hóa theo thang điểm bài tập.
- **Tiền kiểm tra tự động (Precheck)**: Đếm từ thực tế, kiểm tra từ khóa bắt buộc, gợi ý trích dẫn IEEE mà không trừ hạn mức AI.
- **Phát hiện trùng lặp (Plagiarism Check)**: Dùng thuật toán Jaccard N-gram similarity trên toàn bộ bài nộp trong cùng bài tập.
- **Phúc khảo & Đánh giá lại**: Sinh viên có quyền mở lại bài nộp (Reopen) kèm lý do giải trình; mọi sửa đổi điểm của giảng viên được ghi nhận lịch sử vào `essay_grade_revisions`.

### 2.4 Luồng Gamification & Động lực Học tập

- Hệ thống tính điểm kinh nghiệm (XP) từ:
  - Hoàn thành bài trắc nghiệm: +10-30 XP.
  - Giải đúng bài code: +50-100 XP.
  - Nộp bài tự luận được chấm: +80-150 XP.
  - Duy trì chuỗi ngày học tập (Streak): thưởng nhân hệ số.
- Bảng xếp hạng học tập (Leaderboard): Tự động loại trừ tài khoản giảng viên và admin. Cho phép sinh viên bật chế độ ẩn danh nhằm bảo vệ quyền riêng tư cá nhân.

---

## 3. Quyết định Kiến trúc Trọng yếu (ADR)

1. **ADR-01: Kiến trúc Monolith Mô-đun hóa (Modular Monolith)**
   - *Bối cảnh*: Cần triển khai nhanh, dễ kiểm thử toàn diện, nhất quán dữ liệu ACID.
   - *Quyết định*: Sử dụng FastAPI với cấu trúc phân tầng Router -> Service -> Model, kết hợp SQLAlchemy 2.0 Async Session.
2. **ADR-02: Phễu Router AI 5 Tầng tiết kiệm Chi phí**
   - *Bối cảnh*: Chi phí gọi API LLM lớn và độ trễ cao nếu truy vấn trực tiếp mọi yêu cầu.
   - *Quyết định*: Phễu lọc qua FAQ -> Cache -> Diễn đàn -> RAG -> Mô hình. Chỉ bước gọi mô hình cuối cùng mới trừ hạn mức ngày của người dùng.
3. **ADR-03: Cô lập Tuyệt đối Nội dung Hội thoại AI**
   - *Bối cảnh*: Quyền riêng tư của sinh viên đối với các trao đổi nhạy cảm hoặc cá nhân.
   - *Quyết định*: Nội dung hội thoại AI chỉ chủ sở hữu tài khoản mới đọc được. Giảng viên và Admin chỉ xem số liệu tổng hợp (tokens, cost, thời gian), không có quyền đọc prompt/response.
