# QA-01 - Chương 3: Kỹ thuật kiểm thử hộp trắng: Độ phủ dòng lệnh, Độ phủ nhánh & Đường đi

> **Học phần:** QA-01  
> **Chủ đề chính:** Kỹ thuật kiểm thử hộp trắng: Độ phủ dòng lệnh, Độ phủ nhánh & Đường đi  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Kỹ thuật kiểm thử hộp trắng: Độ phủ dòng lệnh, Độ phủ nhánh & Đường đi`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```python
def calculate_discount(is_vip: bool, total_amount: float) -> float:
    """Tính toán chiết khấu học phí dựa trên điều kiện tài khoản."""
    discount = 0.0
    if is_vip:
        discount += 0.10
    if total_amount > 1000000:
        discount += 0.05
    return discount

# Kiểm thử đạt 100% độ phủ nhánh (Branch Coverage):
# Nhánh 1: is_vip=True, total > 1M (Cả 2 if đều True)
assert calculate_discount(True, 2000000) == 0.15
# Nhánh 2: is_vip=False, total <= 1M (Cả 2 if đều False)
assert calculate_discount(False, 500000) == 0.0
print("100% Branch Coverage dat thanh cong!")
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
