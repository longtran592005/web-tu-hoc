# SEC-02 - Chương 1: Mật mã học đối xứng AES, DES & Chế độ vận hành khối mã (Block Cipher Modes)

> **Học phần:** SEC-02  
> **Chủ đề chính:** Mật mã học đối xứng AES, DES & Chế độ vận hành khối mã (Block Cipher Modes)  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Mật mã học đối xứng AES, DES & Chế độ vận hành khối mã (Block Cipher Modes)`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```python
import os
import hashlib

# Minh họa nguyên lý dẫn xuất khóa và mã hóa đối xứng
plaintext = b"Thong tin bi mat can bao ve tren he thong ALH"
salt = os.urandom(16)
# Dẫn xuất khóa 256-bit bằng PBKDF2 HMAC SHA-256
key = hashlib.pbkdf2_hmac('sha256', b'MatKhauManh123!', salt, 100000, dklen=32)
print(f"Khoa doi xung 256-bit: {key.hex()}")
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
