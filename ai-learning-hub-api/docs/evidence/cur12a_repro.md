# CUR-12a (A1 & A2): Tái hiện Chạy thử bằng gõ tay thật & Nguyên nhân gốc

## Bảng A1: Trước Nộp vs Sau Nộp (Playwright `keyboard.type` từng ký tự vào Monaco)

| Slug | Pha | `mode` / Endpoint | `language` | `code` gửi lên (rút gọn) | Kết quả HTTP / Judge | `compileError` trả về |
|---|---|---|---|---|---|---|
| `kid-loop-22-print-stars-line` | `before_submit_run_1` | `/code/run` | `python` | `"def solve(n: int) -> str:\n    return '*' * n"` | `200 / accepted` | `None` |
| `kid-loop-22-print-stars-line` | `before_submit_run_2` | `/code/run` | `python` | `"def solve(n: int) -> str:\n    return '*' * n"` | `200 / accepted` | `None` |
| `kid-loop-22-print-stars-line` | `before_submit_run_3` | `/code/run` | `python` | `"def solve(n: int) -> str:\n    return '*' * n"` | `200 / accepted` | `None` |
| `kid-loop-22-print-stars-line` | `submit_1` | `/code/submit` | `python` | `"def solve(n: int) -> str:\n    return '*' * n"` | `200 / accepted` | `None` |
| `kid-loop-22-print-stars-line` | `after_submit_run_1` | `/code/run` | `python` | `"def solve(n: int) -> str:\n    return '*' * n"` | `200 / accepted` | `None` |
| `kid-loop-22-print-stars-line` | `after_submit_run_2` | `/code/run` | `python` | `"def solve(n: int) -> str:\n    return '*' * n"` | `200 / accepted` | `None` |
| `kid-io-02-candy-sum` | `before_submit_run_1` | `/code/run` | `python` | `'def solve(a:) int, b: int) -> int:\n    return a + b'` | `200 / compile_error` | `None` |
| `kid-io-02-candy-sum` | `before_submit_run_2` | `/code/run` | `python` | `'def solve(a:) int, b: int) -> int:\n    return a + b'` | `200 / compile_error` | `None` |
| `kid-io-02-candy-sum` | `before_submit_run_3` | `/code/run` | `python` | `'def solve(a:) int, b: int) -> int:\n    return a + b'` | `200 / compile_error` | `None` |
| `kid-io-02-candy-sum` | `submit_1` | `/code/submit` | `python` | `'def solve(a:) int, b: int) -> int:\n    return a + b'` | `200 / compile_error` | `None` |
| `kid-io-02-candy-sum` | `after_submit_run_1` | `/code/run` | `python` | `'def solve(a:) int, b: int) -> int:\n    return a + b'` | `200 / compile_error` | `None` |
| `kid-io-02-candy-sum` | `after_submit_run_2` | `/code/run` | `python` | `'def solve(a:) int, b: int) -> int:\n    return a + b'` | `200 / compile_error` | `None` |
| `py-two-sum` | `before_submit_run_1` | `/code/run` | `python` | `'def solve(nums: list[int], target: int) -> list[int]:\` | `200 / accepted` | `None` |
| `py-two-sum` | `before_submit_run_2` | `/code/run` | `python` | `'def solve(nums: list[int], target: int) -> list[int]:\` | `200 / accepted` | `None` |
| `py-two-sum` | `before_submit_run_3` | `/code/run` | `python` | `'def solve(nums: list[int], target: int) -> list[int]:\` | `200 / accepted` | `None` |
| `py-two-sum` | `submit_1` | `/code/submit` | `python` | `'def solve(nums: list[int], target: int) -> list[int]:\` | `200 / accepted` | `None` |
| `py-two-sum` | `after_submit_run_1` | `/code/run` | `python` | `'def solve(nums: list[int], target: int) -> list[int]:\` | `200 / accepted` | `None` |
| `py-two-sum` | `after_submit_run_2` | `/code/run` | `python` | `'def solve(nums: list[int], target: int) -> list[int]:\` | `200 / accepted` | `None` |

## A2: Nguyên nhân gốc (tệp:dòng)

1. **Backend `execute_run_code` đánh rơi `compileError` và `stderr` (`ai-learning-hub-api/app/services/code_service.py:345-399`)**:
   - Khác với `execute_submit_code` (`code_service.py:442-443` thu `first_compile_error`), `execute_run_code` không thu `compile_error` / `stderr` ở mức top-level lẫn từng `case_results` (`code_service.py:358-399`). Khi có lỗi cú pháp/biên dịch (như `kid-io-02-candy-sum` ở trên), API trả `status: compile_error` nhưng `compileError: null`, khiến UI chỉ hiện nhãn chung chung mà không có dòng/nguyên nhân lỗi.
2. **Frontend `runMutation` không xóa `submitResult` cũ (`tuhoc-opencode/src/components/features/code/code-workspace-view.tsx:181-185, 481-485`)**:
   - `runMutation.onSuccess` chỉ gọi `setRunResult(result)` mà không gọi `setSubmitResult(null)`. Vì JSX ưu tiên `submitResult ? ... : runResult ? ...` (`line 481`), sau khi người dùng đã Nộp bài một lần, mọi lần bấm Chạy thử tiếp theo đều tiếp tục hiển thị kết quả Nộp bài cũ.
3. **Frontend đọc `code` từ closure state & `useEffect` ghi đè từ bản nháp khi `problem` refetch (`tuhoc-opencode/src/components/features/code/code-workspace-view.tsx:108-129, 157-198`)**:
   - `useEffect` phụ thuộc `[problem, effectiveLanguage]` (`line 129`) thay vì `[problem?.id, effectiveLanguage]`: mỗi khi `submitMutation.onSuccess` invalidate `['code', 'problem', problemId]` (`line 207`), `problem` đổi tham chiếu và `getDraft` ghi đè lại `code` bằng bản nháp cũ.
   - `runMutation` và `submitMutation` đọc `code` từ state closure rời rạc thay vì một nguồn duy nhất (editor ref + metadata bài).
4. **Thông báo lỗi hệ thống (`tuhoc-opencode/src/components/features/code/code-workspace-view.tsx:463-466`)**:
   - Khi lỗi kết nối/sandbox (`executionError`), UI hiển thị `'Không thể chạy thử'` thay vì `'Lỗi hệ thống'` kèm nút `Thử lại`.
