# CUR-13 Phase B: Báo cáo ánh xạ học phần, bổ sung học liệu Python & Độ phủ CTĐT

## 1. Kiểm tra & hiệu chỉnh bảng ánh xạ B1
- Đã đối chiếu toàn bộ mã học phần trong DB (`56` module thuộc `AIML`, `DATA`, `FND`, `IOT`, `MOB`, `NET`, `SE`, `SEC`, `WEB`).
- **Hiệu chỉnh**: Mã `SE` đơn lẻ không tồn tại (trong DB là `SE-01..SE-05`), nên `003447 - Công nghệ phần mềm` được ánh xạ sang `FND-10` (partial) + `SE-03` (`Design pattern & Clean code`, partial).

## 2. Bảng bao phủ học liệu Python bổ sung (B3)
| Học phần | Số chuỗi video bổ sung | Nguồn video xác thực (YouTube Data API v3) | % Tuần phủ |
|---|---|---|---|
| `FND-03` (CTDL & GT) | +1 chuỗi (4 video Python DSA) | `pkYVOmU3MgA`, `ybe6EGe_wjo`, `Z_c4byLrNBU`, `RpLnQnurpLY` (freeCodeCamp.org) | 100% (8/8 tuần) |
| `FND-09` (Python cơ bản / OOP) | +1 chuỗi (3 video Python OOP) | `e4fwY9ZsxPw` (CS50P L8), `JeznW_7DlB0` (Tech With Tim), `iLRZi0Gu8Go` (freeCodeCamp.org) | 100% (4/4 tuần) |

## 3. Bảng bao phủ 31 học phần CTĐT trong phạm vi (`is_in_scope=true`) (B4)
| Mã HP | Tên học phần | Liên kết module (coverage) | Có đề cương tuần? | % Tuần có học liệu thật | Cần khoa cung cấp gì |
|---|---|---|---|---|---|
| `DHTB-M1-AI` | Nhập môn công nghệ số và ứng dụng trí tuệ nhân tạo | `CTDT-DIGI-AI` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `001603` | Toán trong kỹ thuật | `AIML-01` (partial) | Có (theo module lộ trình) | 100% | Đề cương chi tiết chuẩn ĐH Thái Bình |
| `003424` | Kỹ thuật lập trình (Python) | `FND-09` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `000321` | Mạng máy tính | `FND-08` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `001904` | Toán học rời rạc | `FND-04` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `001906` | Cấu trúc dữ liệu và giải thuật (Python) | `FND-03` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `001905` | Cơ sở dữ liệu và Hệ quản trị Cơ sở dữ liệu | `FND-05` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `003194` | Công nghệ IoT | `IOT-01` (full), `IOT-02` (full), `IOT-03` (full), `IOT-04` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `002177` | Kiến trúc máy tính và quản lý hệ thống máy tính | `CTDT-ARCH` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `001926` | Lập trình hướng đối tượng | `FND-09` (partial), `FND-02` (partial) | Có (theo module lộ trình) | 100% | Đề cương chi tiết chuẩn ĐH Thái Bình |
| `003608` | Thực tập 2 (ngành CNTT) | `CTDT-INTERN2` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `001907` | Nguyên lý hệ điều hành | `FND-07` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `002456` | Phân tích thiết kế các hệ thống thông tin | `FND-10` (partial) | Có (theo module lộ trình) | 100% | Đề cương chi tiết chuẩn ĐH Thái Bình |
| `003026` | Trí tuệ nhân tạo | `AIML-03` (partial), `AIML-04` (partial), `AIML-05` (partial) | Có (theo module lộ trình) | 94% | Đề cương chi tiết chuẩn ĐH Thái Bình |
| `DHTB-M4-ENG` | Tiếng Anh cho ngành CNTT | `CTDT-ENG` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `001928` | Thu thập và phân tích yêu cầu | `FND-10` (partial) | Có (theo module lộ trình) | 100% | Đề cương chi tiết chuẩn ĐH Thái Bình |
| `003449` | Học máy | `AIML-01` (full), `AIML-03` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `003433` | Đồ họa máy tính | `CTDT-GRAPHICS` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `003420` | Thiết kế và quản trị mạng máy tính | `NET-01` (full), `NET-02` (full), `NET-03` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `003436` | Lập trình nâng cao | `CTDT-ADVPROG` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `003028` | Mạng máy tính nâng cao | `NET-02` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `001916` | Mạng không dây | `CTDT-WIRELESS` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `003419` | Phát triển ứng dụng Web | `WEB-01` (full), `WEB-02` (full), `WEB-03` (full), `WEB-04` (full), `WEB-05` (full) | Có (theo module lộ trình) | 91% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `003422` | Xử lý ngôn ngữ tự nhiên | `AIML-05` (partial) | Có (theo module lộ trình) | 100% | Đề cương chi tiết chuẩn ĐH Thái Bình |
| `001932` | Phát triển ứng dụng di động | `MOB-01` (full), `MOB-02` (full), `MOB-03` (full), `MOB-04` (full), `MOB-05` (full) | Có (theo module lộ trình) | 100% | Đã đủ học liệu nền tảng (có thể bổ sung giáo trình nội bộ) |
| `003033` | Khai phá dữ liệu | `DATA-01` (full), `DATA-02` (full), `DATA-03` (full), `AIML-03` (partial) | Có (theo module lộ trình) | 100% | Đề cương chi tiết chuẩn ĐH Thái Bình |
| `003447` | Công nghệ phần mềm | `FND-10` (partial), `SE-03` (partial) | Có (theo module lộ trình) | 100% | Đề cương chi tiết chuẩn ĐH Thái Bình |
| `001921` | Các hệ thống thương mại điện tử | `CTDT-ECOM` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `003598` | Thực tập tốt nghiệp | `CTDT-GRAD-INTERN` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `003604` | Đồ án tốt nghiệp | `CTDT-THESIS` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
| `003453` | Dự án CNTT | `CTDT-PROJECT` (none) | Chưa có (Đang bổ sung) | 0% | Đề cương chi tiết theo tuần + tài liệu/mẫu báo cáo của khoa |
