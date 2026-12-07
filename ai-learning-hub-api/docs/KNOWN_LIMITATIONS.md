# Giới hạn đã biết & Kế hoạch hoàn thiện (B-FAST.2)

Tài liệu này công bố minh bạch các giới hạn kỹ thuật hiện tại của hệ thống, cơ chế bảo vệ chống gian lận, và lộ trình các hạng mục còn lại theo thứ tự ưu tiên.

---

## 1. Cơ chế khóa phiên học chống gian lận (SESSION_LOCKED - HTTP 423)

- **Nguyên tắc**: Tại mỗi thời điểm, một sinh viên chỉ được phép có **duy nhất một phiên học tích cực** (active session).
- **Phát hiện gian lận đa tab / đa thiết bị**: Nếu sinh viên mở đồng thời hai tab trình duyệt hoặc đăng nhập trên hai thiết bị để học song song (nhằm cày thời gian):
  - Tab/phiên thứ hai gọi `POST /study/sessions` sẽ bị máy chủ từ chối với mã lỗi **`423 SESSION_LOCKED`**.
  - Payload trả về chứa chi tiết `lockedBySessionId` và thông điệp cảnh báo.
  - Tab thứ hai sẽ tự động chuyển sang trạng thái tạm dừng ghi nhận thời gian và hiển thị huy hiệu `"Tạm dừng (tab khác đang học)"`.
- **Giới hạn nhịp tim (Heartbeat cap)**: Máy chủ hoàn toàn làm chủ việc tính thời gian học (`server-authoritative`). Mỗi nhịp tim chỉ được tính tối đa `min(activeSeconds, real_time_elapsed, 15)` giây. Tua video, treo tab, hoặc gửi yêu cầu song song không thể làm tăng thời gian nhanh hơn thời gian thực tế trôi qua.

---

## 2. Minh bạch về dữ liệu học liệu (Sample / Demo Data)

- **Dữ liệu mẫu demo**: Ngân hàng 168 câu trắc nghiệm (`crs_c`), các bộ thẻ flashcard SM-2 (`deck_c_pointers`), các tài liệu PDF/Video môn Lập trình C, và các chủ đề diễn đàn là **DỮ LIỆU MẪU** được đội ngũ kỹ thuật biên soạn nhằm phục vụ kiểm thử tính năng và nghiệm thu giao diện.
- **Tình trạng thẩm định**: Toàn bộ dữ liệu này **CHƯA ĐƯỢC GIẢNG VIÊN HOẶC HỘI ĐỒNG HỌC THUẬT NHÀ TRƯỜNG PHÊ DUYỆT CHÍNH THỨC**.
- **Hiển thị giao diện**: Giao diện quản lý ngân hàng câu hỏi và các trang học liệu đều hiển thị rõ nhãn cảnh báo `"Dữ liệu mẫu"`.

### 2.1. Bộ dữ liệu demo DATA-1 (`scripts/seed_demo.py`)

- Nguồn: 20 file JSON hợp đồng trong `seed_data/` (converter từ mock frontend) + 6 PDF giáo trình thật.
- Toàn bộ dòng demo mang cờ `is_sample=true`; script idempotent (chạy lại không nhân đôi, in đếm TRƯỚC/SAU để chứng minh); `--reset` chỉ xóa dòng `is_sample`.
- Tự động chạy trong `docker compose` sau `seed_sample_bfast.py`.
- **Giới hạn**: các sinh viên synthetic `2600001–2600038` chỉ tồn tại cho dữ liệu demo (password dùng `SEED_PASSWORD`, mặc định `123456`); timestamps demo sinh tương đối so với thời điểm chạy (không cố định theo ngày lịch); embedding của text chunk là placeholder, chưa phải vector ngữ nghĩa thật.
- **Video mẫu dùng chung một tệp**: các tài liệu `resource_type=video` trỏ tới CÙNG một tệp video mẫu ~10 giây (chỉ khác tiêu đề/mô tả/phụ đề) để kiểm thử trình phát, heartbeat và phụ đề; vài tài liệu khác dùng liên kết YouTube. Đây là giới hạn của dữ liệu demo, không phải nội dung bài giảng thật.

---

## 3. Danh sách Endpoint còn trả mã 501 (NOT_IMPLEMENTED / STUB_ENDPOINT)

Các endpoint dưới đây đã được định nghĩa trong hợp đồng API (`docs/API_CONTRACT.md`) và OpenAPI specification, nhưng chưa triển khai logic nghiệp vụ ở giai đoạn B-FAST (được mount tại `app/api/v1/stubs_contract.py`). Phía Frontend xử lý thân thiện bằng khối `"Tính năng đang phát triển"` và nhãn `"Sắp ra mắt"` trên thanh điều hướng:

1. **Đánh giá RAG & Kiểm thử mô hình**:
   - `POST /api/v1/admin/evaluation/run`
   - `GET /api/v1/admin/evaluation/runs`
   - `GET /api/v1/admin/evaluation/runs/{id}/export`
   - `GET /api/v1/admin/evaluation/sus`
   - `POST /api/v1/sus`
2. **Phân tích chi phí AI nâng cao**:
   - `GET /api/v1/admin/ai/cost-analytics`
   - `POST /api/v1/admin/ai/users/{id}/reveal`
   - `POST /api/v1/admin/ai/config/impact`
3. **Quản lý Job nền nâng cao**:
   - `POST /api/v1/admin/jobs/{id}/trigger`
4. **Hệ thống chấm Code trực tuyến (Judge0)**:
   - `POST /api/v1/judge/submissions`
   - `GET /api/v1/judge/submissions/{id}`
   - `GET /api/v1/judge/languages`
   *(Hiện tại Frontend sử dụng SQLite WASM để chấm SQL thật và Web Worker để chấm JS cô lập)*
5. **Chấm bài luận tự động (Essays)**:
   - `POST /api/v1/essays/submissions`
   - `GET /api/v1/essays/evaluations`
6. **Mô hình Embedding ngữ nghĩa (B4)**:
   - Giai đoạn embedding hiện sử dụng worker mô phỏng trạng thái `queued -> extracting -> embedding -> ready` với text retrieval-only, chưa kết nối model embedding chuyên dụng.
   - Dữ liệu demo DATA-1 gắn `document_concepts`/citations theo trang thật nhưng chưa có vector embedding thật.

---

## 4. Danh sách công việc còn lại theo mức độ ưu tiên

| Mức độ | Hạng mục | Trạng thái hiện tại | Kế hoạch tiếp theo |
| --- | --- | --- | --- |
| **P0** (Cốt lõi) | E2E hành trình chính Backend thật | **Đạt 100% (B-FAST.1 & B-FAST.2)** | Bảo trì và giám sát độ ổn định |
| **P0** (Cốt lõi) | Chống gian lận giờ học (423 lock, heartbeat cap) | **Đạt 100%** | Kiểm tra thêm khi tải người dùng cao |
| **P0** (Cốt lõi) | Bảo mật SSRF, RBAC, Quota AI 20 lượt/ngày | **Đạt 100% (15 test SSRF xanh)** | Giữ vững hàng rào bảo mật |
| **P1** (Tính năng) | Tích hợp hệ thống chấm Code Judge0 thật | Client WASM (SQL/JS) + 501 stub | Triển khai container Judge0 ở giai đoạn B3 |
| **P1** (Tính năng) | Triển khai mô hình Embedding & Vector search | Text retrieval + 501 stub | Kết nối pgvector với mô hình embedding thật ở B4 |
| **P1** (Tính năng) | Hoàn thiện các module phụ trợ có nhãn "Sắp ra mắt" | Hiển thị nhãn "Sắp ra mắt" trên Sidebar | Phát triển backend cho Lộ trình, Sơ đồ kiến thức, Hướng nghiệp, Nhóm |
| **P2** (Tối ưu) | PWA Offline Sync & Caching Service Worker | Offline queue IndexedDB cơ bản | Nâng cấp Workbox cache cho video chunks |
| **P2** (Tối ưu) | Streaming LLM Token qua SSE | REST response đóng gói | Nâng cấp giao thức Server-Sent Events cho Cố vấn AI |
| **P2** (Tối ưu) | Tối ưu dung lượng bundle & Lighthouse Performance | Đạt chỉ tiêu hiệu năng cơ bản | Code splitting cho Monaco Editor và React-PDF |
