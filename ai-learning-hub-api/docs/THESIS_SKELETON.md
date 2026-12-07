# KHUNG ĐỀ CƯƠNG LUẬN VĂN TỐT NGHIỆP / BÁO CÁO NCKH (THESIS SKELETON)
## Đề tài: Nghiên cứu và Phát triển Nền tảng Tự học Thông minh Hỗ trợ Cá nhân hóa Dựa trên Mô hình Ngôn ngữ Lớn (ALH)

---

## LỜI CẢM ƠN & LỜI CAM ĐOAN
- Lời cam đoan tính trung thực của số liệu: Mọi số liệu đo lường kỹ thuật trong báo cáo được trích xuất trực tiếp từ các kịch bản kiểm thử tự động đã ghi nhận trong thư mục `docs/evidence/`. Các số liệu khảo sát người dùng thực tế được ghi chú rõ ràng là dữ liệu mẫu giả lập phục vụ kiểm chứng giao diện, không suy diễn thành kết quả nghiên cứu khoa học khi chưa tiến hành khảo sát thực địa.

---

## CHƯƠNG 1: MỞ ĐẦU (INTRODUCTION)
### 1.1. Bối cảnh và Tính cấp thiết của Đề tài
- Sự phát triển nhanh chóng của các nền tảng giáo dục trực tuyến (E-Learning, MOOCs) và nhu cầu tự học có định hướng của sinh viên ngành Công nghệ Thông tin.
- Thách thức của các hệ thống tự học truyền thống: thiếu tính tương tác tức thời, phản hồi chung chung, không có khả năng giải thích lỗi lập trình và khó khăn trong việc cá nhân hóa lộ trình học theo năng lực thực tế.
- Tiềm năng của Mô hình Ngôn ngữ Lớn (LLMs) và công nghệ Truy xuất Tăng cường (RAG) trong việc đóng vai trò Trợ lý Học tập (AI Tutor) hỗ trợ 24/7.
### 1.2. Mục tiêu Nghiên cứu
- **Mục tiêu tổng quát**: Xây dựng một nền tảng tự học thông minh toàn diện, an toàn và tối ưu cho sinh viên đại học.
- **Mục tiêu cụ thể**:
  1. Thiết kế và triển khai kiến trúc micro-service / container hóa bảo mật cao với môi trường chấm mã cô lập (Sandbox).
  2. Xây dựng trợ lý AI có khả năng trả lời chính xác dựa trên giáo trình nội bộ (in-corpus RAG) và từ chối ngoài phạm vi (out-of-corpus safeguard).
  3. Xây dựng hệ thống bài tập tương tác (trắc nghiệm, flashcard SM-2, lập trình tự động, tự luận có chấm điểm AI hỗ trợ giảng viên).
  4. Đảm bảo hiệu năng cao: phản hồi p95 < 50ms, không có lỗi N+1 truy vấn SQL, đáp ứng chuẩn Accessibility WCAG 2.1 AA.
### 1.3. Đối tượng và Phạm vi Nghiên cứu
- **Đối tượng**: Sinh viên, giảng viên và quản trị viên trong môi trường đào tạo đại học ngành CNTT.
- **Phạm vi**: 11 học phần cơ sở và chuyên ngành; hệ thống thử nghiệm tại chỗ (on-premises) thông qua Docker container.
### 1.4. Phương pháp Nghiên cứu
- Phương pháp phân tích - tổng hợp tài liệu chuyên ngành.
- Phương pháp thiết kế hệ thống hướng kiểm thử (Test-Driven Development - TDD).
- Phương pháp thực nghiệm đo lường hiệu năng và tấn công kiểm thử bảo mật tự động.
### 1.5. Đóng góp của Đề tài
- Đóng góp về mặt giải pháp kiến trúc: Hệ thống Sandbox container hóa hoàn toàn độc lập, mạng cô lập `network_mode: none` hoặc mạng nội bộ, giới hạn bộ nhớ/CPU/PID, chống jailbreak hiệu quả.
- Đóng góp về mặt sản phẩm: Nền tảng hoàn chỉnh với hơn 350 API endpoint chuẩn RESTful, hơn 1.400 ca kiểm thử tự động ở cả frontend và backend.

---

## CHƯƠNG 2: CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ NỀN TẢNG
### 2.1. Lý thuyết Tự học và Đánh giá Năng lực Cá nhân hóa
- Chu trình học tập tự điều chỉnh (Self-Regulated Learning).
- Thuật toán lặp lại ngắt quãng (Spaced Repetition) và biến thể SM-2 trong thẻ ghi nhớ (Flashcards).
- Phương pháp Gamification (XP, chuỗi ngày học streak, huy hiệu) và các cơ chế chống lạm phát điểm thưởng (Category cap, Daily cap).
### 2.2. Mô hình Ngôn ngữ Lớn & Kỹ thuật RAG (Retrieval-Augmented Generation)
- Cơ chế hoạt động của Transformer và LLMs hiện đại (Google Gemini, OpenAI GPT).
- Kỹ thuật RAG: Phân mảnh văn bản (Chunking), Biểu diễn nhúng ngữ nghĩa (Text Embeddings) và tìm kiếm tương đồng vector (Cosine similarity qua pgvector).
- Kỹ thuật Semantic Cache nhằm giảm độ trễ và tiết kiệm chi phí gọi API.
### 2.3. Kỹ thuật Sandbox & An toàn Thực thi Mã Nguồn
- Phân tích rủi ro khi thực thi mã không an toàn (Untrusted Code Execution).
- Cơ chế cô lập tiến trình Linux: cgroups, namespaces, tmpfs, capability dropping (`cap_drop: ALL`), và cấm nâng quyền (`no-new-privileges`).
### 2.4. Tiêu chuẩn Đánh giá Giao diện và Trải nghiệm Người dùng
- Bộ tiêu chuẩn tiếp cận nội dung Web WCAG 2.1 (AA level).
- Thang đo tính khả dụng hệ thống (System Usability Scale - SUS) và phương pháp luận khảo sát khoa học.

---

## CHƯƠNG 3: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG ALH
### 3.1. Phân tích Yêu cầu Hệ thống
- Yêu cầu chức năng theo 3 tác nhân chính: Sinh viên (12 phân hệ), Giảng viên (4 phân hệ), Quản trị viên (5 phân hệ).
- Yêu cầu phi chức năng: Bảo mật (OWASP Top 10), Hiệu năng (Latency < 200ms), Độ tin cậy (Health checks, Cold boot), Tính riêng tư (Cô lập dữ liệu A/B).
### 3.2. Thiết kế Kiến trúc Hệ thống (Kiến trúc C4)
- Sơ đồ Bối cảnh Hệ thống (System Context Diagram).
- Sơ đồ Container (Frontend Next.js, API FastAPI, Sandbox Runner, Postgres 16 pgvector, Redis 7).
- Sơ đồ Thành phần (Component Diagram) của module AI Router và Judge Runner.
### 3.3. Thiết kế Cơ sở Dữ liệu Quan hệ & Vector
- Lược đồ cơ sở dữ liệu với hơn 40 thực thể (Users, Enrollments, Courses, Concepts, Documents, CodeProblems, Flashcards, Quizzes, Essays, AuditLogs,...).
- Thiết kế trường nhúng vector (`vector(1536)`) cho tìm kiếm học liệu và lưu vết ngữ nghĩa.
### 3.4. Thiết kế Cơ chế Bảo mật và Phân quyền (RBAC)
- Xác thực dựa trên Cookie HttpOnly, SameSite=Lax, CSRF Double-Submit Cookie và JWT có cơ chế thu hồi tức thì (Session Revocation).
- Kiểm soát truy cập dựa trên vai trò (Role-Based Access Control) kết hợp Scoping theo lớp và môn học.

---

## CHƯƠNG 4: HIỆN THỰC HÓA VÀ KIỂM THỬ HỆ THỐNG
### 4.1. Hiện thực hóa Backend (FastAPI & Python 3.12)
- Cấu trúc module hóa Clean Architecture: `api/v1/`, `core/`, `models/`, `schemas/`, `services/`.
- Quản lý giao dịch cơ sở dữ liệu phi đồng bộ (SQLAlchemy 2.0 Async Session) và QueryCounter giám sát N+1.
### 4.2. Hiện thực hóa Frontend (Next.js 14 App Router & TypeScript)
- Server-Side Rendering kết hợp Client Components; Hệ thống thiết kế Design System dựa trên TailwindCSS & Radix UI.
- Trình soạn thảo mã nguồn Monaco Editor tích hợp SQL/Python WASM và bảng ký hiệu KaTeX.
### 4.3. Hiện thực hóa Dịch vụ Chấm mã Sandbox
- Xây dựng HTTP Runner Daemon độc lập (`runner_server.py`) chạy trong container Alpine tối giản.
- Cơ chế xác thực Token nội bộ (`X-Sandbox-Key`), giới hạn CPU (1.0), RAM (128MB), PID (64), thời gian timeout tự hủy (kill process group).
### 4.4. Chiến lược Kiểm thử Tự động Đa tầng
- **Unit & Integration Tests**: 397 ca kiểm thử backend bao phủ 100% 351 endpoint thực tế.
- **Frontend Component Tests**: 1.058 ca kiểm thử Vitest bao phủ toàn diện UI components, state machines và forms.
- **End-to-End Real Backend Tests**: 21 bước hành trình người dùng toàn vẹn trên production container thật bằng Playwright.
- **Bộ Kiểm thử Tấn công Sandbox**: 25 ca tấn công giả lập (AST bypass, cgroup access, fork bomb, OOM, infinite loop, network escape).

---

## CHƯƠNG 5: ĐÁNH GIÁ THỰC NGHIỆM VÀ KẾT QUẢ
### 5.1. Kết quả Đo đạc Hiệu năng và Độ trễ (Latency Benchmarks)
- Kết quả kiểm thử tải 200 lượt/endpoint trên 5 API cốt lõi: p50 từ 7.33ms đến 13.06ms; p95 từ 8.28ms đến 16.46ms.
- Số lượng truy vấn SQL: từ 5 đến 11 queries cố định cho mỗi endpoint, loại trừ hoàn toàn rủi ro N+1.
### 5.2. Kết quả Đo đạc Sandbox Chấm mã
- Độ trễ thực thi trung bình: p50 = 18.68ms, p95 = 26.77ms đối với lời gọi trực tiếp; p50 = 10.36ms qua cổng API.
- Tỷ lệ bắt lỗi và an toàn: 100% các ca tấn công bị vô hiệu hóa an toàn, DB và API duy trì trạng thái hoạt động bình thường.
### 5.3. Kết quả Kiểm định Tính Tiếp cận & Tối ưu Gói ứng dụng
- Kiểm tra Axe-core trên 3 trang chính: 0 lỗi vi phạm nghiêm trọng (Critical/Serious violations).
- Kích thước JavaScript chunk lớn nhất trên Dashboard: 138 kB gzip (thấp hơn nhiều so với giới hạn 350 kB); tổng dung lượng tải ban đầu 570 kB gzip (ngân sách 1.5 MB).

---

## CHƯƠNG 6: KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN
### 6.1. Kết luận
- Đề tài đã hoàn thành toàn diện các mục tiêu đề ra, xây dựng thành công nền tảng ALH với chất lượng mã nguồn cao, kiểm thử tự động chặt chẽ và kiến trúc an toàn.
### 6.2. Hạn chế Còn Tồn tại
- Chưa tổ chức khảo sát diện rộng lấy ý kiến người dùng thật (SUS/NPS) trên quy mô toàn trường; dữ liệu khảo sát hiện tại là dữ liệu mẫu giả lập.
- Thư viện phụ thuộc Node.js (Next 14, Zod 3) còn một số cảnh báo bảo mật upstream cần lên kế hoạch nâng cấp phiên bản major an toàn.
### 6.3. Hướng Phát triển Tiếp theo
- Triển khai thử nghiệm thực địa (Pilot Study) tại khoa CNTT trong kỳ học chính khóa để thu thập số liệu thực tế về hiệu quả học tập.
- Nghiên cứu mô hình Agentic Workflow tự động tạo đề thi và lộ trình học thích ứng sâu dựa trên Đồ thị Tri thức (Knowledge Graph).

---

## TÀI LIỆU THAM KHẢO & PHỤ LỤC
- Danh mục tệp bằng chứng thực nghiệm chi tiết: `docs/evidence/`
- Danh mục hợp đồng API: `docs/API_CONTRACT.md`
