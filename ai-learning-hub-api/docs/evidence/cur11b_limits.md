# CUR-11b: Hạn chế đã biết & Bảng trạng thái ngôn ngữ

## Bảng ngôn ngữ × trạng thái

| Ngôn ngữ | Trạng thái | Kiểu chấm | Phạm vi bài |
|---|---|---|---|
| Python | Chạy được (sandbox thật) | Dạng hàm `solve(...)` (`args_json` / `expected_json`) | 150 bài `kid-*` + 6 bài `py-*` |
| C | Chạy được (sandbox thật) | Kiểu nhập `stdin` / `stdout` (chưa theo dạng hàm) | 5 bài C (`CUR-9`) |
| SQL | Chạy được (sandbox thật) | Truy vấn SQLite in-memory | 5 bài SQL (`CUR-9`) |
| JavaScript | Khóa | — | — |
| C++ | Khóa | — | — |
| Java | Khóa | — | — |

## Hạn chế đã biết (dùng cho báo cáo đồ án)

Hiện tại hệ thống chấm bài tự động hỗ trợ thực thi thật trong sandbox cô lập cho ba ngôn ngữ: **Python** (156 bài, chấm theo dạng hàm `def solve(...)` với `args_json`/`expected_json`), **C** (5 bài thuộc `CUR-9`, biên dịch bằng `gcc` và chấm theo luồng nhập/xuất chuẩn `stdin`/`stdout`, chưa chuyển sang dạng hàm), và **SQL** (5 bài thuộc `CUR-9`, thực thi trên SQLite in-memory). Ba ngôn ngữ còn lại (**JavaScript**, **C++**, **Java**) đang được khóa trên giao diện và ở tầng thực thi do chưa hoàn tất bộ kiểm thử an toàn sandbox và bộ sinh test tương ứng; người học vẫn thấy rõ nhãn trạng thái từng ngôn ngữ và nhãn `Kiểu nhập stdin (chưa dạng hàm)` / `Truy vấn SQLite` ngay trên trang `/code`.
