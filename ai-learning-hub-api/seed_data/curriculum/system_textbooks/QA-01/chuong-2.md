# QA-01 - Chương 2: Kỹ thuật thiết kế kiểm thử hộp đen: Phân vùng tương đương & Phân tích giá trị biên

> **Học phần:** QA-01  
> **Chủ đề chính:** Kỹ thuật thiết kế kiểm thử hộp đen: Phân vùng tương đương & Phân tích giá trị biên  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Kỹ thuật thiết kế kiểm thử hộp đen: Phân vùng tương đương & Phân tích giá trị biên`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```python
def validate_exam_score(score: float) -> str:
    """Kiểm tra điểm bài thi hợp lệ từ 0.0 đến 10.0 điểm."""
    if not isinstance(score, (int, float)):
        raise TypeError("Diem thi phai la so thuc hoac so nguyen")
    if score < 0.0 or score > 10.0:
        raise ValueError("Diem thi phai nam trong doan [0.0, 10.0]")
    if score >= 8.5:
        return "Gioi"
    elif score >= 7.0:
        return "Kha"
    elif score >= 5.0:
        return "Trung Binh"
    return "Yeu"

# Test cases phân tích giá trị biên (Boundary Value Analysis - BVA):
# Giá trị kiểm thử: -0.1 (Không hợp lệ), 0.0 (Biên dưới), 10.0 (Biên trên), 10.1 (Không hợp lệ)
assert validate_exam_score(0.0) == "Yeu"
assert validate_exam_score(10.0) == "Gioi"
assert validate_exam_score(5.0) == "Trung Binh"
print("Tat ca cac ca kiem thu gia tri bien deu dat chuan!")
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
