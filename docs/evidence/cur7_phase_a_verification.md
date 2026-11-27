# Báo cáo Xác minh CUR-7 Phase A (Dọn sạch & Khung Xác minh Dữ liệu Thật)

- **Mục tiêu**: Loại bỏ 100% tài liệu/unit giả mẫu ("Bài N:", "Chương N:", "(Chuyên đề N)", nhãn lặp "(MOB-01)..."), thiết lập schema xác minh YouTube Data API và HTTP link verification, đảm bảo không còn dữ liệu sai lệch.
- **Thời gian thực hiện**: 2026-11-27
- **Nhánh**: `cur-7a`

## 1. Kết quả Dọn sạch Dữ liệu Mẫu/Giả (A1)
- **Tổng số resource_units đã xóa khỏi PostgreSQL**: 2.446 units
- **Tổng số resource_sets giả đã xóa**: 196 sets
- **Các mẫu bị loại trừ triệt để**:
  - `^(Bài|Chương|Phần)\s+\d+:\s+`
  - `\(Chuyên đề \d+\)`
  - `\(MOB-\d+\)`, `\(SEC-\d+\)`, `\(DEVOPS-\d+\)`, `\(NET-\d+\)`, `\(IOT-\d+\)`, `\(GAME-\d+\)`, `\(QA-\d+\)`, `\(SE-\d+\)`, `\(CP-\d+\)`
  - `\(Giáo trình độc quyền hệ thống\)`
- **Chi tiết log xóa**: Xem file `docs/evidence/cur7_purge.txt`.

## 2. Kết quả Xác minh YouTube Data API (A2)
- **Phương thức**: Gọi YouTube Data API v3 (`videos.list?part=snippet,contentDetails,status`) theo lô 50 video_id.
- **Bảng lưu trữ**: `youtube_videos_verified` (id, title, channel_id, channel_title, duration_seconds, embeddable, privacy_status, status, rejection_reason, fetched_at).
- **Tổng số video IDs được kiểm tra**: 1.194 videos
- **Video hợp lệ (embeddable=True, public)**: 1.190 videos
- **Video bị từ chối (embeddable=False hoặc deleted)**: 4 videos
- Đồng bộ tiêu đề thật và độ dài thực tế vào các đơn vị `resource_units` tương ứng.

## 3. Kết quả Xác minh Link / Textbook Units (A3)
- **Phương thức**: HTTP GET với trích xuất `<title>`, cấu trúc tiêu đề (TOC `h1`-`h3`), băm SHA256.
- **Bảng lưu trữ**: `link_units_verified` (id, url, http_status, title, content_hash, toc_json, verified_at).
- **Tổng số URL kiểm tra**: 55 URLs
- **Hợp lệ (HTTP 200)**: 46 URLs
- **Thất bại/Cần thay thế**: 9 URLs

## 4. Cập nhật Bảng week_unit_map (A4)
- Bổ sung cột `unit_id` (UUID trỏ trực tiếp tới 1 unit duy nhất).
- Bổ sung cột `ord` (thứ tự ưu tiên trong tuần).
- Bổ sung cột `rationale_vi` (lý do khớp >= 12 từ nêu rõ khái niệm tuần học).
- Migration: `0024_curriculum7_verified_sources_and_unit_map.py` đã áp dụng thành công.

## 5. Kiểm thử Tự động (A5)
- Bộ test `tests/unit/test_cur7_verification_schema.py`: 6/6 passed.
