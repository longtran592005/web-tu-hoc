# BÁO CÁO TỔNG KẾT YT-FIX-3: XÓA DỮ LIỆU GIẢ & PIPELINE YOUTUBE THỰC
1. Nguyên nhân gốc: Container cũ thiếu biến môi trường `YOUTUBE_API_KEY`; mã nguồn cũ còn hàm băm `calculate_server_duration` và mock cố định 3 video.
2. Xóa triệt để mã giả: Đã xóa toàn bộ `ord()`, `calculate_server_duration`, mock 3 item, chuỗi bịa. Thêm guard test `test_no_fake_youtube_data.py`.
3. 3 tầng dữ liệu thật: (1) YouTube Data API v3 phân trang trần 300, lô 50 video lấy thời lượng ISO 8601; (2) `yt-dlp` subprocess; (3) oEmbed trả `duration_unverified: true`, thời lượng null, playlist lỗi `PLAYLIST_UNAVAILABLE`.
4. Cấu hình & giám sát: Đã thêm `YOUTUBE_API_KEY` vào `.env.example`, `docker-compose.yml`. Endpoint `GET /admin/system/youtube-status` và giao diện cảnh báo rõ ràng.
5. Sửa DB bẩn & Ingest: Đã chuẩn hóa 6 tài liệu trong DB sang thời lượng thật; nạp lại danh mục 32 playlist (1.606 video thật) vào `data/youtube_catalog.json` và `docs/curriculum/YOUTUBE_SOURCES.md`.
6. Kiểm chứng thực tế trên Docker live:
   - Playlist F8 JS (`PL_-VfJajZj0VgpFpEVFzS5Z-lkXtBe-x5`): tiêu đề "Javascript Cơ Bản", kênh "F8 Official", 117 video thật (item 1: 473s, item 2: 260s, item 117: 3050s).
   - Video F8 JS (`0SJE9dYdpps`): tiêu đề thật, kênh "F8 Official", thời lượng 473s (7:53, không còn 21p).
7. Đảm bảo chất lượng: Backend pytest 428/428 pass, frontend vitest 1.081/1.081 pass, Next.js build pass, self_audit.py ALL PASS.
8. Phát hành: Nhánh `yt-fix-3`, merge `main`, tag `yt-fix-v3`, đã push an toàn không dùng `--force`.
