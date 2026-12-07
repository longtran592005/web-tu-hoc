# DEVOPS-02 - Chương 4: Quản lý Docker Volume lưu trữ dữ liệu bền vững & Best Practices bảo mật

> **Học phần:** DEVOPS-02  
> **Chủ đề chính:** Quản lý Docker Volume lưu trữ dữ liệu bền vững & Best Practices bảo mật  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Quản lý Docker Volume lưu trữ dữ liệu bền vững & Best Practices bảo mật`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```bash
# Tạo một volume lưu trữ dữ liệu độc lập
docker volume create app_storage_volume

# Kiểm tra thông tin chi tiết của volume
docker volume inspect app_storage_volume

# Khởi chạy container với volume đã gắn kết và thiết lập user không có quyền root
docker run -d \
  --name secure_app \
  --user 1001:1001 \
  --read-only \
  -v app_storage_volume:/app/data \
  my-app:1.0.0
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
