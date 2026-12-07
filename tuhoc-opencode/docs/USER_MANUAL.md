# HƯỚNG DẪN SỬ DỤNG HỆ THỐNG (USER MANUAL)
## Nền tảng Tự học Thông minh & Đánh giá Năng lực Sinh viên (ALH)

---

## 1. Dành cho Sinh viên (Student)

### 1.1 Đăng ký & Đăng nhập
- Truy cập tuyến `/vi/login`.
- Đăng nhập bằng mã sinh viên (7 chữ số, ví dụ `2300273`) và mật khẩu.
- Trong trường hợp quên mật khẩu, chọn "Quên mật khẩu" tại `/vi/forgot-password` để nhận mã OTP khôi phục qua email.

### 1.2 Kiểm tra Đầu vào & Sơ đồ Tri thức Cá nhân hóa (Placement & Roadmap)
- Vào mục **Đánh giá năng lực** (`/vi/placement`): Làm bài kiểm tra thích ứng để xác định lỗ hổng kiến thức.
- Xem **Sơ đồ tri thức** (`/vi/knowledge-graph`): Các khái niệm màu đỏ thể hiện kiến thức yếu cần bù đắp; màu xanh thể hiện kiến thức đã vững.
- Theo dõi **Lộ trình học tập** (`/vi/roadmap`): Hệ thống tự động chia nhỏ mục tiêu theo số giờ rảnh mỗi tuần của sinh viên.

### 1.3 Luyện tập Mã nguồn (Code Practice)
- Vào mục **Luyện Code** (`/vi/code`): Chọn bài tập theo mức độ dễ, trung bình, khó hoặc theo ngôn ngữ (Python, JS, SQL, C).
- Chạy thử với Test Case mẫu hoặc nộp bài để chấm điểm tự động trên toàn bộ các ca kiểm thử ẩn.
- Nếu gặp lỗi cú pháp hoặc ngoại lệ, có thể yêu cầu **AI Giải thích lỗi** để nhận gợi ý phương pháp giải quyết mà không làm lộ lời giải đầy đủ.

### 1.4 Làm bài Tự luận (Essays)
- Vào mục **Tự luận** (`/vi/essays`): Đọc đề bài và tiêu chí chấm điểm (Rubric).
- Soạn thảo trực tiếp hoặc dán bài viết; dùng chức năng **Kiểm tra sơ bộ** để đếm từ và nhận gợi ý hoàn thiện.
- Sau khi giảng viên chấm bài, xem chi tiết điểm số từng tiêu chí và nhận xét. Có quyền **Yêu cầu phúc khảo (Reopen)** nếu thấy chưa thỏa đáng.

### 1.5 Công cụ Cá nhân & Cộng đồng
- **Ghi chú cá nhân** (`/vi/notes`): Tạo ghi chú Markdown, gắn thẻ, liên kết bài giảng.
- **Lịch học tập** (`/vi/calendar`): Quản lý sự kiện, nhắc nhở deadline và xuất tệp `.ics`.
- **Nhóm học tập** (`/vi/groups`): Thảo luận cùng các bạn trong lớp, chia sẻ kinh nghiệm học tập.
- **Đồng hồ Pomodoro** (`/vi/tools/pomodoro`): Tối ưu thời gian tập trung học tập.

---

## 2. Dành cho Giảng viên (Teacher)

### 2.1 Quản lý Học liệu & Bài giảng
- Truy cập mục **Học liệu Giảng viên** (`/vi/teacher/library`): Đăng tải slide, giáo trình, video bài giảng.
- Soạn thảo và phát hành **Ghi chú bài giảng** (`/vi/teacher/documents`), quản lý lịch sử các phiên bản tài liệu.

### 2.2 Chấm bài Tự luận theo Rubric
- Truy cập mục **Chấm tự luận** (`/vi/teacher/essays`):
  - Xem danh sách bài nộp của các lớp được phân công phụ trách.
  - Chấm điểm chi tiết trên từng tiêu chí định lượng của Rubric.
  - Viết phản hồi nhận xét sư phạm và duyệt các yêu cầu phúc khảo của sinh viên.

### 2.3 Phân tích & Cảnh báo Sớm (Early Warning)
- Truy cập mục **Phân tích Lớp học** (`/vi/teacher/at-risk`):
  - Xem danh sách sinh viên có nguy cơ rớt môn dựa trên số giờ học, tỷ lệ nộp bài và điểm số.
  - Mọi thao tác xem chi tiết hồ sơ cảnh báo đều được ghi nhận vào nhật ký kiểm toán nhằm bảo vệ tính bảo mật.

---

## 3. Dành cho Quản trị viên (Admin)

### 3.1 Quản lý Người dùng & Phân quyền
- Truy cập mục **Quản lý Tài khoản** (`/vi/admin/users`):
  - Tìm kiếm sinh viên/giảng viên, cấp lại mật khẩu, thay đổi vai trò hoặc khóa tạm thời tài khoản khi có dấu hiệu bất thường.
  - Nhập danh sách tài khoản hàng loạt qua tệp CSV.

### 3.2 Cấu hình AI & Quản trị Chi phí
- Truy cập mục **Cấu hình AI** (`/vi/admin/ai/config`):
  - Tinh chỉnh ngưỡng Semantic Cache, nhiệt độ mô hình (Temperature), bật/tắt các tầng Router.
  - Xem báo cáo **Chi phí Token** (`/vi/admin/ai/cost-analytics`) để theo dõi lượng ngân sách tiết kiệm được qua từng ngày.

### 3.3 Đánh giá RAG & Giám sát Hệ thống
- Truy cập mục **Đánh giá RAG** (`/vi/admin/evaluation`): Chạy kiểm thử tự động trên bộ 82 câu hỏi vàng để theo dõi chỉ số chính xác truy xuất và trích dẫn.
- Xem **Nhật ký Kiểm toán** (`/vi/admin/audit`): Giám sát toàn bộ hoạt động truy cập và thay đổi cấu hình trên hệ thống.
