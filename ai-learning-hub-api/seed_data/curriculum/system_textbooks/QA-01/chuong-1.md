# QA-01 - Chương 1: Tổng quan kiểm định phần mềm, Quy trình STLC & Vai trò của QA trong dự án Agile

> **Học phần:** QA-01  
> **Chủ đề chính:** Tổng quan kiểm định phần mềm, Quy trình STLC & Vai trò của QA trong dự án Agile  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Tổng quan kiểm định phần mềm, Quy trình STLC & Vai trò của QA trong dự án Agile`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```markdown
### Mẫu Báo cáo Lỗi (Defect Bug Report) Chuẩn Quốc tế
- **Bug ID**: BUG-ALH-2026-001
- **Tiêu đề**: Không thể cập nhật tiến độ học tập khi ngắt kết nối mạng tạm thời
- **Mức độ nghiêm trọng (Severity)**: High
- **Độ ưu tiên (Priority)**: P1
- **Các bước tái hiện (Steps to Reproduce)**:
  1. Đăng nhập vào tài khoản sinh viên.
  2. Bắt đầu phiên học tại tuần 1 học phần FND-01.
  3. Bật chế độ Airplane Mode trên thiết bị trong 5 giây rồi tắt.
  4. Bấm nút 'Hoàn thành bài học'.
- **Kết quả thực tế (Actual)**: Ứng dụng báo lỗi 500 không có cơ chế tự động thử lại.
- **Kết quả kỳ vọng (Expected)**: Hệ thống ghi nhận tiến độ vào hàng đợi lưu trữ cục bộ và đồng bộ khi có mạng.
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
