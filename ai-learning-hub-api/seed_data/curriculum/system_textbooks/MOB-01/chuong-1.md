# MOB-01 - Chương 1: Cú pháp ngôn ngữ Dart hiện đại: Null Safety, Hướng đối tượng & Lập trình bất đồng bộ

> **Học phần:** MOB-01  
> **Chủ đề chính:** Cú pháp ngôn ngữ Dart hiện đại: Null Safety, Hướng đối tượng & Lập trình bất đồng bộ  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Cú pháp ngôn ngữ Dart hiện đại: Null Safety, Hướng đối tượng & Lập trình bất đồng bộ`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```dart
void main() async {
  // Dart Sound Null Safety
  String? nullableName;
  String displayName = nullableName ?? 'Hoc vien ALH';
  print('Xin chao, $displayName!');

  // Lập trình bất đồng bộ với Future
  print('Dang tai du lieu...');
  String data = await fetchUserData();
  print('Ket qua: $data');
}

Future<String> fetchUserData() async {
  await Future.delayed(const Duration(seconds: 1));
  return 'Thong tin sinh vien: Nguyen Van A - Diem 9.5';
}
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
