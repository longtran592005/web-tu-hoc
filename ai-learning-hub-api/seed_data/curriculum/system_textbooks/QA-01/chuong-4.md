# QA-01 - Chương 4: Quy trình viết Test Case chuyên nghiệp, Quản lý vòng đời lỗi Bug Lifecycle trên Jira

> **Học phần:** QA-01  
> **Chủ đề chính:** Quy trình viết Test Case chuyên nghiệp, Quản lý vòng đời lỗi Bug Lifecycle trên Jira  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Quy trình viết Test Case chuyên nghiệp, Quản lý vòng đời lỗi Bug Lifecycle trên Jira`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```json
{
  "test_case_id": "TC_AUTH_001",
  "test_summary": "Xác thực đăng nhập với mật khẩu đúng và tài khoản hợp lệ",
  "pre_conditions": "Người dùng đã kích hoạt tài khoản sinh viên thành công",
  "test_data": {
    "username": "sinhvien_test_2026@tuhoc.edu.vn",
    "password": "Password123!"
  },
  "expected_result": "Đăng nhập thành công, nhận JWT Token và điều hướng về trang chủ",
  "status": "PASS"
}
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
