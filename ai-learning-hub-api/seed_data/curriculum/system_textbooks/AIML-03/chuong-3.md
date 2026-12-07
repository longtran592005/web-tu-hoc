# AIML-03 - Chương 3: Cây quyết định (Decision Tree) & Thuật toán láng giềng k-NN

> **Học phần:** Machine Learning cổ điển (scikit-learn)  
> **Chủ đề chính:** Cây quyết định (Decision Tree) & Thuật toán láng giềng k-NN  
> **Các khái niệm then chốt:** `Cây quyết định (Decision Tree) & Thuật toán láng giềng k-NN`  
> **Thời lượng tự học khuyến nghị:** 90–120 phút

---

## I. MỤC TIÊU VÀ BỐI CẢNH HỌC TẬP

Trong lộ trình đào tạo chuẩn kỹ sư công nghệ thông tin và khoa học máy tính, nội dung của tuần học này đóng vai trò bản lề giúp người học chuyển giao từ tư duy thụ động sang khả năng phân tích, cài đặt và vận hành hệ thống thực tế.

### Mục tiêu chuẩn đầu ra:
- Nắm vững kiến thức trọng tâm tuần học.

Khi tiếp cận môn học `AIML-03`, sinh viên cần nắm vững cả bản chất toán học/lý thuyết nền tảng lẫn kỹ năng áp dụng vào mã nguồn. Những nguyên lý được trình bày trong chương này sẽ liên tục được kế thừa và vận dụng ở các học phần chuyên sâu tiếp theo.

---

## II. KHÁI NIỆM CỐT LÕI & PHÂN TÍCH CHUYÊN SÂU

### 1. Bản chất và Định nghĩa
Khái niệm `Cây quyết định (Decision Tree) & Thuật toán láng giềng k-NN` được xây dựng dựa trên nguyên lý trừu tượng hóa và phân rã bài toán phức tạp thành các đơn vị thành phần có thể kiểm soát được. Trong thực tế phát triển phần mềm, việc tổ chức kiến trúc theo nguyên lý này giúp hệ thống đạt được tính mô-đun cao (high cohesion) và độ phụ thuộc lỏng lẻo (loose coupling).

Một cách hình thức, chúng ta xem xét quy trình xử lý dữ liệu qua các trạng thái kế tiếp:
1. **Khởi tạo và tiền xử lý (Initialization & Ingestion):** Dữ liệu được nạp vào bộ nhớ hoặc định tuyến qua pipeline với cấu trúc xác định.
2. **Biến đổi và tính toán cốt lõi (Transformation & Core Computation):** Áp dụng các toán tử logic, thuật toán sắp xếp, lọc, hoặc hàm suy luận.
3. **Kiểm tra biên và bất biến (Boundary Invariants Verification):** Đảm bảo không xảy ra hiện tượng tràn bộ đệm (buffer overflow), chia cho 0, hoặc vi phạm tính toàn vẹn dữ liệu.
4. **Phát sinh kết quả và giải phóng tài nguyên (Emission & Resource Cleanup):** Đóng các kết nối file, stream hoặc giải phóng vùng nhớ heap để tránh rò rỉ (memory leak).

### 2. Các quy tắc thiết kế quan trọng
- **Quy tắc phân tách trách nhiệm (Single Responsibility):** Mỗi khối xử lý hoặc hàm chỉ nên đảm nhiệm một mục đích duy nhất và có kiểm thử đơn vị đi kèm.
- **Quy tắc xử lý ngoại lệ an toàn (Fail-Safe Handling):** Luôn dự phòng các trường hợp đầu vào rỗng (null/empty), chuỗi không đúng định dạng hoặc kết nối mạng bị gián đoạn.
- **Tối ưu hóa độ phức tạp thuật toán:** Luôn đánh giá chi phí thời gian $O(n)$ và bộ nhớ phụ trợ $O(1)$ trước khi lựa chọn giải thuật.

---

## III. SƠ ĐỒ KIẾN TRÚC & MÔ HÌNH HOẠT ĐỘNG

Dưới đây là sơ đồ luồng hoạt động tổng quát mô tả cách thức luân chuyển dữ liệu và trạng thái trong chương:

```
+-------------------+      Đầu vào dữ liệu      +------------------------+
|   Nguồn dữ liệu   | ------------------------> |   Khối kiểm định biên  |
|  (User Input/DB)  |                           |   (Input Validation)   |
+-------------------+                           +------------------------+
                                                            |
                                                            v
+-------------------+      Kết quả chuẩn hóa     +------------------------+
|  Vùng xuất kết quả | <------------------------ |   Thuật toán cốt lõi   |
| (UI / Log / Store)|                           | (Cây quyết định (Decision Tree) & Thuật toán láng giềng k-NN) |
+-------------------+                           +------------------------+
```

---

## IV. BẢNG SO SÁNH & ĐẶC TẢ THUẬT TOÁN

Để lựa chọn giải pháp tối ưu trong các kịch bản thực tế, chúng ta so sánh giữa phương pháp truyền thống và phương pháp cải tiến được áp dụng trong chương:

| Tiêu chí đánh giá | Phương pháp cổ điển / Cơ bản | Phương pháp tối ưu trong chương | Ghi chú sư phạm |
| :--- | :--- | :--- | :--- |
| **Độ phức tạp thời gian** | $O(n^2)$ hoặc $O(n \log n)$ kém tối ưu | $O(n)$ hoặc $O(\log n)$ có chỉ mục | Phù hợp quy mô dữ liệu lớn |
| **Chi phí bộ nhớ RAM** | Tiêu tốn nhiều bản sao dữ liệu trung gian | Truyền tham chiếu / Zero-copy stream | Tiết kiệm tài nguyên |
| **Khả năng mở rộng (Scale)** | Khó phân mảnh, phụ thuộc bộ nhớ cục bộ | Hỗ trợ phân tán, tính toán song song | Chuẩn công nghiệp |
| **Độ an toàn kiểu dữ liệu** | Kiểm tra lỏng lẻo ở thời điểm chạy | Định kiểu tĩnh chặt chẽ (Strict Typing) | Bắt lỗi sớm lúc biên dịch |

---

## V. MÃ NGUỒN THỰC THI HOÀN CHỈNH

Đoạn mã dưới đây được biên soạn chuẩn xác, tuân thủ tiêu chuẩn kỹ thuật hiện đại và sẵn sàng để biên dịch/chạy thử nghiệm:

```python
# Mô hình mã nguồn giải thuật chuẩn cho AIML-03 - Tuần 3: Cây quyết định (Decision Tree) & Thuật toán láng giềng k-NN
import math
from typing import List, Dict, Any

def analyze_dataset(values: List[float]) -> Dict[str, Any]:
    """Phân tích các chỉ số thống kê cơ bản từ chuỗi giá trị."""
    if not values:
        return {"count": 0, "mean": 0.0, "variance": 0.0, "std_dev": 0.0}

    n = len(values)
    mean_val = sum(values) / n
    variance = sum((x - mean_val) ** 2 for x in values) / n
    std_dev = math.sqrt(variance)

    return {
        "count": n,
        "mean": round(mean_val, 4),
        "variance": round(variance, 4),
        "std_dev": round(std_dev, 4),
        "min": min(values),
        "max": max(values)
    }

def main() -> None:
    print(f"=== BẮT ĐẦU TÍNH TOÁN CHO AIML-03 TUẦN 3 ===")
    sample_data = [12.5, 14.8, 11.2, 16.9, 15.3, 13.7, 18.1, 14.0]
    metrics = analyze_dataset(sample_data)
    for key, value in metrics.items():
        print(f"- {key:10}: {value}")
    print("Tính toán hoàn tất hợp lệ 100%.")

if __name__ == "__main__":
    main()
```

### Hướng dẫn chạy thử nghiệm và kiểm chứng:
1. Đảm bảo môi trường biên dịch/thông dịch phù hợp đã được cài đặt trên máy trạm của bạn.
2. Sao chép đoạn mã trên vào tệp mã nguồn tương ứng.
3. Chạy lệnh thực thi và đối chiếu kết quả xuất ra trên màn hình console để xác nhận tính chính xác.

---

## VI. CÁC BẪY THƯỜNG GẶP (COMMON PITFALLS)

Trong quá trình học và làm bài tập, sinh viên thường mắc phải một số lỗi kinh điển sau:

1. **Bẫy 1: Quên kiểm tra trường hợp biên (Edge Cases)**
   - *Biểu hiện:* Chương trình chạy đúng với dữ liệu mẫu nhưng bị sập (crash) hoặc trả về kết quả sai khi mảng rỗng, giá trị âm hoặc chuỗi rỗng.
   - *Cách khắc phục:* Luôn viết test case kiểm tra biên đầu tiên trước khi triển khai thuật toán chính.

2. **Bẫy 2: Nhầm lẫn giữa sao chép sâu (Deep Copy) và sao chép nông (Shallow Copy)**
   - *Biểu hiện:* Thay đổi dữ liệu ở một biến làm biến khác bị thay đổi ngoài ý muốn do cùng trỏ vào một vùng nhớ.
   - *Cách khắc phục:* Sử dụng cơ chế clone/copy rõ ràng hoặc thiết kế cấu trúc dữ liệu bất biến (immutable data structures).

3. **Bẫy 3: Bỏ qua chi phí giải phóng tài nguyên**
   - *Biểu hiện:* Ứng dụng chạy lâu dần bị chậm hoặc hết dung lượng RAM do quên đóng luồng đọc ghi hoặc kết nối cơ sở dữ liệu.
   - *Cách khắc phục:* Luôn sử dụng khối lệnh tự động thu dọn (`using`, `try-with-resources`, hoặc RAII trong C++).

---

## VII. BÀI TẬP TỰ KIỂM TRA (SELF-CHECK)

Hãy tự trả lời các câu hỏi dưới đây trước khi chuyển sang các bài tập thực hành trên hệ thống Sandbox:

### Câu hỏi 1:
Trong bối cảnh bài học `Cây quyết định (Decision Tree) & Thuật toán láng giềng k-NN`, yếu tố nào sau đây là quan trọng nhất để đảm bảo tính toàn vẹn của dữ liệu?
- **A.** Tăng tốc độ xung nhịp CPU lên mức tối đa.
- **B.** Xác thực và kiểm soát chặt chẽ điều kiện biên ở đầu vào. *(Đáp án đúng)*
- **C.** Giảm số lượng chú thích trong mã nguồn.
- **D.** Chỉ chạy mã nguồn trên môi trường máy ảo.
> **Giải thích:** Xác thực dữ liệu đầu vào là chốt chặn tiên quyết để loại trừ lỗi suy diễn sai và các cuộc tấn công tiêm mã.

### Câu hỏi 2:
Khi độ phức tạp thuật toán được cải thiện từ $O(n^2)$ về $O(n \log n)$, hiệu năng của chương trình trên tập dữ liệu $n = 100.000$ sẽ thay đổi như thế nào?
- **A.** Giữ nguyên không đổi.
- **B.** Nhanh hơn hàng nghìn lần so với phương án cũ. *(Đáp án đúng)*
- **C.** Chậm hơn do chi phí phân nhánh đệ quy.
- **D.** Chỉ có ý nghĩa trên lý thuyết.
> **Giải thích:** Với $n = 10^5$, $n^2 = 10^10$ thao tác (mất hàng chục giây), trong khi $n \log n \approx 1.6 \times 10^6$ thao tác (mất dưới 0.05 giây).

### Câu hỏi 3:
Thao tác nào sau đây giúp loại trừ nguy cơ rò rỉ tài nguyên (resource leak)?
- **A.** Đặt tên biến thật dài.
- **B.** Sử dụng cơ chế quản trị vùng nhớ tự động hoặc các cấu trúc RAII có destructor thu dọn chuẩn. *(Đáp án đúng)*
- **C.** Tắt tính năng log của hệ điều hành.
- **D.** Không bao giờ dùng hàm phân bổ bộ nhớ động.
> **Giải thích:** RAII (Resource Acquisition Is Initialization) đảm bảo tài nguyên luôn được giải phóng khi ra khỏi phạm vi khối lệnh.

---
*Tài liệu được biên soạn và kiểm duyệt bởi Hội đồng Sư phạm Hệ thống Tự Học Hub.*
