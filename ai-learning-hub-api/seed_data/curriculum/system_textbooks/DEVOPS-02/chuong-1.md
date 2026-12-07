# DEVOPS-02 - Chương 1: Kiến trúc Docker Engine, Quản lý Container & Vòng đời Docker Image

> **Học phần:** DEVOPS-02  
> **Chủ đề chính:** Kiến trúc Docker Engine, Quản lý Container & Vòng đời Docker Image  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Kiến trúc Docker Engine, Quản lý Container & Vòng đời Docker Image`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```bash
# Kiểm tra phiên bản Docker Engine
docker --version

# Kéo image Ubuntu chính thức từ Docker Hub
docker pull ubuntu:22.04

# Khởi chạy một container ở chế độ nền (detached) và gán cổng
docker run -d --name web_demo -p 8080:80 nginx:alpine

# Xem danh sách các container đang chạy
docker ps

# Dừng và xóa container sau khi hoàn tất
docker stop web_demo
docker rm web_demo
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
