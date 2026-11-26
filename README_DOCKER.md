# Chạy AI Learning Hub bằng Docker

## Khởi động toàn bộ hệ thống

Mở PowerShell tại thư mục `WEB-TU-HOC`:

```powershell
docker compose up -d --build
```

Sau khi các container healthy:

- Frontend: http://localhost:3000
- API: http://localhost:8080
- Swagger: http://localhost:8080/docs
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

Backend tự động chạy migration và seed tài khoản demo khi khởi động.

## Tài khoản demo

- Sinh viên: `2300273` / `123456`
- Giảng viên: `GV0219` / `123456`
- Quản trị: `AD0001` / `123456`

## Dừng hệ thống

```powershell
docker compose down
```

Xoá cả dữ liệu PostgreSQL và Redis:

```powershell
docker compose down -v
```

## Kiểm tra và dọn dung lượng Docker

Xem thành phần nào đang chiếm dung lượng:

```powershell
docker system df -v
```

Sau nhiều lần `--build`, xoá cache build không còn dùng:

```powershell
docker builder prune -af
```

Lệnh trên không xoá image/container đang chạy và không xoá volume database.
Chỉ dùng `docker volume prune` khi chắc chắn các volume không còn cần thiết.

## Đổi cổng khi máy đang có dịch vụ chiếm cổng

```powershell
$env:WEB_PORT=3001
$env:API_PORT=8082
$env:POSTGRES_PORT=5435
$env:REDIS_PORT=6381
docker compose up -d --build
```

Frontend sẽ tự gọi API tại `http://localhost:8082/api/v1`.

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
