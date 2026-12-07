# SEC-02 - Chương 2: Hàm băm mật mã SHA-256, Chữ ký số điện tử & Cơ sở hạ tầng khóa công khai PKI

> **Học phần:** SEC-02  
> **Chủ đề chính:** Hàm băm mật mã SHA-256, Chữ ký số điện tử & Cơ sở hạ tầng khóa công khai PKI  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Hàm băm mật mã SHA-256, Chữ ký số điện tử & Cơ sở hạ tầng khóa công khai PKI`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```python
import hashlib
import hmac

message = b"Chuyen khoan 5,000,000 VND toi tai khoan 123456"
secret_key = b"Khoa_Bi_Mat_Chia_Se_Chung"

# Tạo chữ ký mã xác thực thông điệp HMAC-SHA256
signature = hmac.new(secret_key, message, hashlib.sha256).hexdigest()
print(f"Noi dung: {message.decode('utf-8')}")
print(f"Chu ky HMAC-SHA256: {signature}")

# Xác minh tính toàn vẹn chữ ký
is_valid = hmac.compare_digest(
    signature,
    hmac.new(secret_key, message, hashlib.sha256).hexdigest()
)
print(f"Ket qua xac minh tinh toan ven: {is_valid}")
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
