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
