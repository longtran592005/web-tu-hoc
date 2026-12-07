# SEC-02 - Chương 4: Giao thức bảo mật tầng giao vận TLS/SSL, Cấu hình HTTPS & Đánh giá rủi ro

> **Học phần:** SEC-02  
> **Chủ đề chính:** Giao thức bảo mật tầng giao vận TLS/SSL, Cấu hình HTTPS & Đánh giá rủi ro  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Giao thức bảo mật tầng giao vận TLS/SSL, Cấu hình HTTPS & Đánh giá rủi ro`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```bash
# Tạo khóa riêng RSA 4096-bit an toàn
openssl genrsa -out server_private.key 4096

# Tạo yêu cầu ký chứng chỉ CSR (Certificate Signing Request)
openssl req -new -key server_private.key -out server.csr -subj "/CN=tuhoc.edu.vn/O=ALH/C=VN"

# Tự ký chứng chỉ số X.509 có hiệu lực trong 365 ngày
openssl x509 -req -days 365 -in server.csr -signkey server_private.key -out server_cert.crt
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
