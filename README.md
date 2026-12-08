# AI Learning Hub

Xem hướng dẫn chi tiết tại [README_DOCKER.md](file:///D:/1_Tran%20Van%20Long/NCKH/WEB-TU-HOC/README_DOCKER.md).

## Khởi động nhanh (Quick Start)
- Chạy `Chay-web.bat` để khởi động toàn bộ hệ thống bằng Docker.
- Chạy `Cap-nhat.bat` để cập nhật mã nguồn mới nhất và tái xây dựng images.
- Chạy `Dung-web.bat` để dừng hệ thống.

## Khóa YouTube (tùy chọn)
Hệ thống hỗ trợ tự động trích xuất thông tin video và danh sách phát YouTube bằng dữ liệu thật:
- **Nếu không cấu hình khóa**: Hệ thống tự động sử dụng `yt-dlp` và `oEmbed` để lấy tiêu đề, kênh và thời lượng thực tế (tuyệt đối không bịa số hay danh sách giả).
- **Nếu có khóa YouTube Data API v3**: Tốc độ xử lý nhanh hơn và hỗ trợ phân trang danh mục lớn lên tới 300 video.

### Cách tạo và cấu hình khóa YouTube Data API v3:
1. Truy cập [Google Cloud Console](https://console.cloud.google.com/).
2. Tạo một Project mới hoặc chọn Project hiện có.
3. Vào **APIs & Services** > **Library**, tìm kiếm **YouTube Data API v3** và bấm **Enable**.
4. Vào **APIs & Services** > **Credentials**, bấm **Create Credentials** > **API Key**.
5. Sao chép khóa API vừa tạo, mở tệp `.env` tại thư mục gốc và dán vào:
   ```env
   YOUTUBE_API_KEY=AIzaSy...
   ```
6. Chạy `Cap-nhat.bat` hoặc `Chay-web.bat` để cập nhật và khởi chạy lại hệ thống.

## Sao lưu & Khôi phục Snapshot lên Neon (Admin Data Health)

- **Xuất snapshot từ máy local**: chạy `python -m scripts.export_snapshot` trong `ai-learning-hub-api` để đóng gói PostgreSQL 16 (`pg_dump --format=custom`) và tệp tải lên kèm manifest SHA-256 vào kho S3 riêng tư (`data/snapshots/` được `.gitignore` bỏ qua).
- **Khôi phục qua Admin (`/admin/data-health`)**:
  - Chỉ Admin (kèm CSRF và cụm xác nhận chính xác `RESTORE LOCAL SNAPSHOT`) mới được xếp hàng tác vụ khi `RESTORE_ENABLED=true`.
  - Trạng thái tác vụ lưu ở DB điều khiển riêng (`RESTORE_CONTROL_DATABASE_URL`); worker độc lập (cài PostgreSQL 18 client, chạy ngoài Vercel) sao lưu toàn bộ Neon DB + asset trước khi khôi phục nguyên tử trong 1 transaction.
  - Xem chi tiết biến môi trường, quy tắc tương thích PG 16 → Neon 18.7 / `pgvector` và xử lý tệp đính kèm cũ tại [ai-learning-hub-api/README.md](ai-learning-hub-api/README.md).
