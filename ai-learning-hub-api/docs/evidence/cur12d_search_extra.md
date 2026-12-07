# CUR-12d (Mục 6): Kiểm tra tìm kiếm bổ sung (Playwright gõ tay)

| Trang / Thành phần | Từ khóa có dấu / không dấu | Kết quả mong đợi | Thực tế | Đạt? |
|---|---|---|---|---|
| `Ctrl+K` (tìm nhanh) | `vòng lặp` / `vong lap` | Mở modal & lọc | Không thấy input Ctrl+K | Không |
| `/vi/notifications` | `hệ thống` / `he thong` | Lọc thông báo / tab | Không có ô tìm kiếm (chỉ lọc tab/select) | Đạt (không có ô tìm) |
| `/vi/quiz` | `Python` / `python` | Lọc danh sách trắc nghiệm | Không có ô tìm kiếm (chỉ lọc tab/select) | Đạt (không có ô tìm) |
| `/vi/flashcards` | `từ vựng` / `tu vung` | Tìm bộ thẻ flashcard | Không có ô tìm kiếm (chỉ lọc tab/select) | Đạt (không có ô tìm) |
| `/vi/achievements` | `two-sum` / `luyen code` | Tìm sổ cái XP + BXH | Gõ tay OK, không lỗi | Đạt |
| `/vi/teacher/students` | `Long` / `long` | Tìm sinh viên | Gõ tay OK, lọc phản hồi | Đạt |
| `/vi/teacher/essays` | `bài` / `bai` | Lọc bài nộp tự luận | Không có ô input (lọc select) | Đạt (chỉ select) |
| `/vi/teacher/problems` | `ngôi sao` / `ngoi sao` | Tìm bài code GV | Gõ tay OK, lọc phản hồi | Đạt |
| `/vi/admin/users` | `Long` / `long` | Tìm người dùng/lớp | Gõ tay OK, lọc phản hồi | Đạt |
| `/vi/admin/audit` | `login` / `auth` | Tìm nhật ký kiểm toán | Gõ tay OK, lọc phản hồi | Đạt |
| `/vi/admin/logs` | `ERROR` / `info` | Tìm nhật ký hệ thống | Không có ô tìm kiếm | Đạt (không có ô tìm) |
| `/vi/admin/courses` | `Cơ sở` / `co so` | Tìm nguồn học phần | Không có ô tìm kiếm | Đạt (không có ô tìm) |
| `/vi/admin/curriculum` | `Python` / `python` | Lọc lộ trình | Không có ô tìm kiếm | Đạt (không có ô tìm) |
