# MOB-01 - Chương 3: Thiết kế giao diện người dùng: Bố cục Layout, Material 3 Theme & Xử lý sự kiện

> **Học phần:** MOB-01  
> **Chủ đề chính:** Thiết kế giao diện người dùng: Bố cục Layout, Material 3 Theme & Xử lý sự kiện  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Thiết kế giao diện người dùng: Bố cục Layout, Material 3 Theme & Xử lý sự kiện`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```dart
import 'package:flutter/material.dart';

Widget buildDashboard() {
  return Scaffold(
    appBar: AppBar(title: const Text('Khoa hoc truc tuyen ALH')),
    body: ListView.builder(
      itemCount: 10,
      itemBuilder: (context, index) {
        return ListTile(
          leading: CircleAvatar(child: Text('${index + 1}')),
          title: Text('Bai hoc so ${index + 1}: Kien thuc chuyen sau'),
          subtitle: const Text('Thoi luong: 45 phut - Thuc hanh code'),
          trailing: const Icon(Icons.arrow_forward_ios),
          onTap: () {},
        );
      },
    ),
  );
}
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
