# NET-01 - Chương 2: Tầng mạng: Cấu trúc gói tin IPv4, Kỹ thuật chia mạng con VLSM & CIDR

> **Học phần:** NET-01  
> **Chủ đề chính:** Tầng mạng: Cấu trúc gói tin IPv4, Kỹ thuật chia mạng con VLSM & CIDR  
> **Thời lượng học tập khuyến nghị:** 90–120 phút  
> **Đơn vị biên soạn:** Hệ thống Tự học ALH (AI hỗ trợ & Giảng viên kiểm duyệt)

---

## I. MỤC TIÊU BÀI GIẢNG & NỀN TẢNG LÝ THUYẾT

Chương học này trang bị cho sinh viên kiến thức chuyên sâu về `Tầng mạng: Cấu trúc gói tin IPv4, Kỹ thuật chia mạng con VLSM & CIDR`, đáp ứng đầy đủ chuẩn đầu ra kỹ năng của kỹ sư công nghệ.

### Mục tiêu then chốt:
- Hiểu rõ bản chất kỹ thuật, kiến trúc và nguyên lý hoạt động của hệ thống.
- Cài đặt, cấu hình và thực thi thành thạo các câu lệnh thực tế.
- Nhận diện các lỗi phổ biến và áp dụng các nguyên tắc thiết kế an toàn.

---

## II. HƯỚNG DẪN THỰC HÀNH & MÃ NGUỒN CHUẨN

Dưới đây là đoạn mã nguồn thực thi minh họa trực quan cho chủ đề tuần này:

```python
import ipaddress

# Khởi tạo một dải mạng con CIDR /24
network = ipaddress.IPv4Network('192.168.1.0/24')
print(f"Địa chỉ mạng (Network Address): {network.network_address}")
print(f"Mặt nạ mạng (Subnet Mask):      {network.netmask}")
print(f"Địa chỉ quảng bá (Broadcast):  {network.broadcast_address}")
print(f"Tổng số máy trạm khả dụng:    {network.num_addresses - 2}")

# Chia nhỏ dải mạng thành 4 mạng con /26 (VLSM)
subnets = list(network.subnets(new_prefix=26))
for idx, s in enumerate(subnets, 1):
    print(f" Mạng con {idx}: {s.network_address}/{s.prefixlen}")
```

---

## III. CÂU HỎI CỦNG CỐ & BÀI TẬP TỰ LUYỆN

1. Phân tích sự khác biệt cốt lõi giữa kiến trúc truyền thống và kiến trúc được áp dụng trong chương này.
2. Hãy giải thích ý nghĩa từng dòng lệnh trong đoạn mã trên và cải tiến xử lý lỗi biên.
3. Thực hiện bài lab thực hành trên môi trường cá nhân và kiểm tra kết quả đầu ra.
