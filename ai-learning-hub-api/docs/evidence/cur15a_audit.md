# CUR-15A: Báo cáo Tái hiện & Chốt gốc (11 mục + Đăng ký mới)

> Chi tiết bảng crawl 98 dòng xem tại [cur15a_crawl_raw.md](file:///D:/1_Tran%20Van%20Long/NCKH/WEB-TU-HOC/ai-learning-hub-api/docs/evidence/cur15a_crawl_raw.md).

## 1. Chốt gốc từng vấn đề (tệp:dòng)

| Mục | Mô tả người dùng | Tái hiện thực tế (trước sửa) | Nguyên nhân gốc (tệp:dòng) |
|---|---|---|---|
| (1) | Không có trang Danh sách SV; Cảnh báo sớm 0/0 | Sidebar GV chỉ có `/teacher/at-risk` ("Theo dõi sinh viên"); không có `/teacher/students` | `tuhoc-opencode/src/lib/navigation.ts` không có mục `/teacher/students`; `src/app/[locale]/(app)/teacher/students/page.tsx` redirect sang `/teacher/at-risk`. |
| (2) | `/achievements` nhiệm vụ không gắn thao tác thật, nhận thưởng lỗi/hiện lại | Claim không đọc/lưu đồng nhất event thật | `ai-learning-hub-api/app/api/v1/gamification.py` & `tuhoc-opencode/src/components/features/gamification/achievements-view.tsx`. |
| (3) | Sidebar Pomodoro "Sắp ra mắt" dù header mở được | Mục Pomodoro disabled + toast "Sắp ra mắt" | `tuhoc-opencode/src/components/layout/sidebar.tsx:28` đưa `'pomodoro'` vào danh sách coming-soon dù `/tools/pomodoro` đã có (`pomodoro-widget.tsx:80`). |
| (4) | Bỏ 4 mục + Duyệt đóng góp khỏi sidebar | 5 mục "Sắp ra mắt" + `/teacher/moderation` còn trên sidebar | `tuhoc-opencode/src/lib/navigation.ts` + `sidebar.tsx`. |
| (5) | Thống kê học tập chưa phản ánh đúng hoạt động | Hiển thị thiếu/chưa khớp ledger & session | `ai-learning-hub-api/app/api/v1/analytics.py` & `stats` view. |
| (6) | Tên bài lộ trình sai (VD F8 JS ghi "Giới thiệu C++") | Tiêu đề `curriculum_week_items.title` lấy tên tuần/mẫu cũ | `curriculum_week_items.title` chưa đồng bộ với `youtube_videos_verified.title` & `link_units_verified`. |
| (7) | Bấm bài lộ trình báo "Không tìm thấy tài liệu" | `454/454` mục `ref_type='document'` trỏ tới `ref_fnd-01_w1_lecture` không tồn tại trong `documents` | Kiểm DB: `TOTAL_WEEK_ITEMS=1512`, `DOC_ITEMS=454`, `MISSING_DOC_REFS=454` (`documents` dùng `doc_*` / chưa có `ref_*`). |
| (8) | Mọi bài/giáo trình lộ trình phải mở được | Thiếu tài liệu thật cho các `ref_*` | Cần ánh xạ sang `documents` thật hoặc tự soạn >= 400 từ có ví dụ code chạy được. |
| (9) | Placement thiếu code & treo ~10 câu | `/placement/start` trả 404; `/placement/questions` sinh câu mẫu không gắn `code_snippet` | `curriculum.py:1583` (`GET /placement/questions`) và `placement-session-view.tsx` không đồng bộ/thiếu `code_snippet`. |
| (10) | Bấm Tìm kiếm / Ctrl+K sập trang | `TypeError: Cannot read properties of undefined (reading 'join')` tại `ErrorBoundary` gốc | `tuhoc-opencode/src/components/layout/global-search-dialog.tsx:272,291,310,367` gọi `.tags.join(' ')` khi API trả `tags` undefined; `ErrorBoundary` đặt ở layout gốc. |
| (11) | Header `4750` `Cấp 1` `0` `20/20` trên cả 3 vai trò | Cả 3 vai trò thấy `4750` (DueCardsChip) + `Cấp 1` + `0` + `20/20` | `topbar.tsx:74-78` render `DueCardsChip` (tổng 4750 thẻ mới toàn hệ thống!) & `XpStreakChip` cho cả GV/Admin thay vì ẩn theo vai trò và dùng `/me/header-stats`. |
| (+) | Đăng ký mới báo dữ liệu không đúng | `/vi/register` | `auth.schemas.RegisterPayload` (`email` `min_length=3` nếu gửi `""`, `class_name` ngoài `allowed_classes`, mã SV ngoài `23-26`). |
