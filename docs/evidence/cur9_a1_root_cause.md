# Báo cáo nguyên nhân gốc và kiểm chứng sửa lỗi Luyện Code (CUR-9 Pha A)

## 1. Bằng chứng tái hiện qua giao diện Playwright (A1)
- **Tài khoản sinh viên mới**: Mã SV `2599779`, duyệt trạng thái `active`.
- **Thao tác**:
  1. Mở bài luyện code `py-two-sum` (`/vi/code/py-two-sum`).
  2. Bấm **Chạy thử** và **Nộp bài** với mã khởi tạo mặc định (code sai / `pass`):
     - Giao diện trước đây: Không hiển thị khung kết quả trong khi đang chạy, không chuyển panel mã/kết quả trên màn hình nhỏ.
     - Kết quả trả về `wrong_answer` do mã không in gì ra `stdout`.
  3. Cập nhật mã giải đúng Two Sum, bấm **Chạy thử** và **Nộp bài**:
     - Giao diện trước đây: Ném ngoại lệ `TypeError: Cannot read properties of undefined (reading 'icon')` tại `test-result-table.tsx` làm crash toàn bộ giao diện (văng sang ErrorBoundary, không hiển thị bất kỳ nút hay kết quả nào).
  4. Sau khi sửa:
     - Chạy thử code sai -> Khung kết quả hiện rõ trạng thái Đang chạy -> Bảng kết quả hiện "Sai kết quả" kèm so sánh test case.
     - Chạy thử code đúng -> Khung kết quả hiện "Đạt toàn bộ test case" (3/3 test mẫu đạt).
     - Nộp bài code đúng -> Khung kết quả hiện "Đã đạt! Điểm 100/100" (5/5 test đạt).
- **Ảnh chụp màn hình thực tế**:
  - `docs/screenshots/curriculum/cur9_a_run_wrong.png`
  - `docs/screenshots/curriculum/cur9_a_submit_wrong.png`
  - `docs/screenshots/curriculum/cur9_a_run_correct.png`
  - `docs/screenshots/curriculum/cur9_a_submit_correct.png`

---

## 2. Kết luận nguyên nhân gốc (file:line)

Nguyên nhân người dùng phản ánh "sinh viên chạy thử và nộp bài hiện không hiện gì (lỗi)" xuất phát từ 3 lỗi gốc kết hợp:

### (1) Giao diện không render kết quả & Crash ErrorBoundary (Giao diện không đọc kết quả / Crash unhandled)
- **Vị trí**:
  - `tuhoc-opencode/src/components/features/code/test-result-table.tsx:11-37`
  - `tuhoc-opencode/src/components/features/code/code-workspace-view.tsx:146-176, 353-379`
- **Chi tiết**:
  - `test-result-table.tsx:11` định nghĩa bảng `STATUS_META` chỉ có `passed`, không có khóa `accepted`. Khi backend trả về từng test case có `status: "accepted"`, biểu thức `STATUS_META[status].icon` bị `undefined`, gây ra lỗi trình duyệt:
    `TypeError: Cannot read properties of undefined (reading 'icon') at TestCaseStatusBadge`
    Lỗi này làm bung React ErrorBoundary, làm biến mất toàn bộ các nút thao tác và vùng kết quả.
  - Trong `code-workspace-view.tsx`, vùng kết quả chỉ được render theo điều kiện `{runResult ? ... : null}`. Trong lúc `runMutation.isPending` hoặc `submitMutation.isPending`, vùng này không hiển thị bất kỳ loader nào. Khi gặp lỗi mạng/lỗi máy chủ, component chỉ bắn toast rồi im lặng hoàn toàn, không có panel lỗi và nút "Thử lại".
  - Khi nộp bài (`submitMutation.onSuccess`), component không gọi `setMobilePanel('code')`, khiến người dùng trên giao diện tab/màn hình nhỏ tiếp tục kẹt ở tab đề bài.

### (2) Backend không wrap hàm Python LeetCode-style (Runner không gọi `solve`)
- **Vị trí**:
  - `ai-learning-hub-api/app/services/judge/runner.py:190-208`
  - `ai-learning-hub-api/docker/sandbox/runner_server.py:73-88`
- **Chi tiết**:
  - Bài toán `py-two-sum` có mã khởi tạo dạng hàm `def solve(nums, target):`.
  - Khác với JavaScript đã có đoạn mã wrapper gọi `solve(input)`, runner Python ghi trực tiếp code của sinh viên vào `solution.py` rồi chạy lệnh `python solution.py`. Vì không có đoạn mã nào gọi hàm `solve` và đọc từ `sys.stdin`, chương trình kết thúc ngay lập tức với `stdout = ""` (rỗng), dẫn đến mọi bài nộp dạng hàm đều bị chấm `wrong_answer` dù thuật toán đúng 100%.

### (3) Tách biệt sandbox & Worker
- **Vị trí**: `docker-compose.yml:68` & `ai-learning-hub-api/app/api/v1/code.py:470-530`
- **Chi tiết**:
  - API xử lý chấm bài đồng bộ in-process bằng cách gọi `execute_test_case`, sau đó gửi request HTTP sang container `alh_sandbox` (hoặc chạy fallback). `tu-hoc-hub-worker-1` không có tác vụ nào vì chưa dùng hàng đợi Celery/Redis cho các endpoint code run/submit.

---

## 3. Giải pháp sửa gốc đã triển khai (A2)
1. **Frontend**:
   - Thêm `accepted` và fallback an toàn trong `STATUS_META` tại `test-result-table.tsx`.
   - Chuẩn hóa trạng thái test case tại `code.service.ts` (`normalizeJudgeResult`).
   - Cung cấp trạng thái đang chạy rõ ràng (`runningText`), thông báo lỗi tiếng Việt bền vững (`executionError`) kèm nút **Thử lại** (`RotateCcw`) khi gặp sự cố mạng hoặc sandbox không sẵn sàng.
   - Tự động chuyển tab `setMobilePanel('code')` cả khi Chạy thử và Nộp bài.
2. **Backend & Sandbox**:
   - Bổ sung hàm `wrap_python_code` tại `runner.py` và `runner_server.py` trong `alh_sandbox`. Tự động nhận diện hàm `def solve(...)`, đọc dữ liệu đầu vào từ `sys.stdin`, parse tham số theo chữ ký hàm, thực thi và in kết quả ra `stdout`.
   - Rebuild lại image sandbox `alh-backend-sandbox:latest` và web `tu-hoc-hub-web:latest`.

---

## 4. Kiểm chứng an ninh Sandbox (A3)
- Đã chạy toàn bộ bộ test tấn công gồm **25 test cases** trong `test_sandbox_attacks.py`:
  - Thử nghiệm import trái phép (`os`, `subprocess`, `shutil`, `socket`).
  - Thử nghiệm vượt tường lửa bằng dynamic import (`getattr`, `__builtins__`).
  - Thử đọc tệp nhạy cảm (`/etc/passwd`, file ngoài thư mục tạm).
  - Thử nghiệm rò rỉ biến môi trường / thông tin bí mật (`SECRET_KEY`, chuỗi kết nối DB).
  - Thử nghiệm kết nối mạng ra ngoài (socket TCP/HTTP).
  - Thử nghiệm ghi đè tệp ngoài tmpfs.
  - Thử nghiệm vòng lặp vô tận (time limit exceeded & process tree kill).
  - Thử nghiệm memory bomb (memory limit exceeded).
  - Thử nghiệm fork bomb.
- **Kết quả**: **25/25 tests PASSED**.
