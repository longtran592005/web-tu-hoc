# SEC-02 - Chương 3: Tường lửa (Firewall), Hệ thống phát hiện xâm nhập IDS/IPS & DMZ

> **Học phần:** SEC-02  
> **Chủ đề chính:** Tường lửa (Firewall), Hệ thống phát hiện xâm nhập IDS/IPS & DMZ  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Tường lửa (Firewall), Hệ thống phát hiện xâm nhập IDS/IPS & DMZ`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```bash
# Thiết lập chính sách mặc định từ chối toàn bộ kết nối đến
sudo iptables -P INPUT DROP
sudo iptables -P FORWARD DROP
sudo iptables -P OUTPUT ACCEPT

# Cho phép các kết nối lặp nội bộ (Loopback)
sudo iptables -A INPUT -i lo -j ACCEPT

# Cho phép các gói tin thuộc kết nối đã được thiết lập trước đó
sudo iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT

# Mở cổng HTTP (80) và HTTPS (443) an toàn cho người dùng Web
sudo iptables -A INPUT -p tcp --dport 80 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
