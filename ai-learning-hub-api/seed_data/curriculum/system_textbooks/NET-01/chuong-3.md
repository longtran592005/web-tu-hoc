# NET-01 - Chương 3: Tầng giao vận: Cơ chế bắt tay 3 bước TCP, Điều khiển luồng & Giao thức UDP

> **Học phần:** NET-01  
> **Chủ đề chính:** Tầng giao vận: Cơ chế bắt tay 3 bước TCP, Điều khiển luồng & Giao thức UDP  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Tầng giao vận: Cơ chế bắt tay 3 bước TCP, Điều khiển luồng & Giao thức UDP`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```python
import socket

# Tạo socket TCP đơn giản kết nối tới dịch vụ Web
sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
sock.settimeout(5.0)

# Bắt đầu quá trình bắt tay 3 bước TCP (SYN, SYN-ACK, ACK)
target_host = "example.com"
target_port = 80
sock.connect((target_host, target_port))

# Gửi yêu cầu HTTP GET
request = f"GET / HTTP/1.1\r\nHost: {target_host}\r\nConnection: close\r\n\r\n"
sock.sendall(request.encode('utf-8'))

# Nhận dữ liệu phản hồi
response = sock.recv(1024)
print(f"Đã nhận {len(response)} bytes phản hồi từ máy chủ.")
sock.close()
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
