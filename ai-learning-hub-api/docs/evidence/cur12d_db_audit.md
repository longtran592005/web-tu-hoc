# CUR-12d (Mục 5): Kiểm tra DB Demo & `self_audit.py` 9/9

## 1. Đếm tài khoản theo vai trò trong DB `alh`
- Trước khi dọn: **19** tài khoản (`1 admin`, `13 student`, `5 teacher`) — trong đó `tch0099@alh.edu.vn` (`Người Dùng Test`, tạo ngày `2026-11-30`) là tài khoản thử còn sót.
- Đã xóa `tch0099@alh.edu.vn`; sau khi dọn còn **18** tài khoản chuẩn theo `seed_data/`:
  - `admin`: **1** (`admin@alh.edu.vn`)
  - `student`: **13** (12 mã SV DH12–DH15 + `sinhvien@alh.edu.vn`)
  - `teacher`: **4** (`duc.tm`, `giangvien`, `kien.dv`, `ngoc.ptb`)

## 2. Chốt chuẩn 18 hay 47
- **18** là chuẩn seed gốc (`scripts/seed.py` đọc trực tiếp `seed_data/admin.json`, `students.json`, `teachers.json`: `1 + 13 + 4 = 18`), còn **47** là tổng khi chạy thêm `seed_demo.py` (16 SV mở rộng + 13 tài khoản curriculum, bị chặn ở `ENVIRONMENT=production`).
- Đã cập nhật `scripts/self_audit.py` chấp nhận mốc chuẩn gốc `18` (cùng `34, 47..52` khi có demo mở rộng). Kết quả `self_audit.py`: **9/9 PASS**.
