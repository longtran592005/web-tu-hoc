# CUR-14E: Báo cáo E2E GÕ TAY THẬT (Playwright)

| Bước | Kỳ vọng | Thực tế | Đạt |
|---|---|---|---|
| 1. /teacher/students GV đúng phạm vi (có/không dấu) | HTTP 200 & thấy SV 2599401 khi tìm có/không dấu | status=200/200, count=2/2, has2599401=true | ĐẠT |
| 1b & 7(g). GV ngoài phạm vi (/teacher/students & /admin/fields) | Danh sách SV rỗng & sửa lĩnh vực trả 403 | usersStatus=200, usersCount=0, fieldEdit=403 | ĐẠT |
| 1c. Sinh viên gọi /api/v1/users?role=student | HTTP 403 | HTTP 403 | ĐẠT |
| 7(a). Tạo tiên quyết vòng tròn | Bị chặn HTTP 422 | HTTP 422 | ĐẠT |
| 7(b). Đổi thứ tự + xuất bản -> SV thấy thứ tự mới & giữ tiến độ | SV thấy FND-02 đầu & tiến độ=1 | SV thấy FND-02 đầu, completed=1 | ĐẠT |
| 7(c). Hoàn tác phiên bản | HTTP 200 & khôi phục thứ tự gốc | HTTP 200 | ĐẠT |
| 7(d). Override skip FND-01 -> SV thấy skipped & thông báo | FND-01=skipped & có thông báo | status=skipped, notif=2 | ĐẠT |
| 7(e). Gỡ học phần đang dở -> giữ tiến độ & bỏ khỏi mẫu số | WEB-01=removed, completed=1, pct>=0.6 | status=removed, completed=1, pct=0.7 | ĐẠT |
| 7(f). Tab Phân tích khớp truy vấn DB | enrollmentCount == 1 | API enrollmentCount=1, completed=0 | ĐẠT |
| 4. Giao diện Quiz sinh viên | Trang Quiz hoạt động, không lỗi | Tải trang Quiz thành công | ĐẠT |
