# CUR-9 SUMMARY: Luyện Code LeetCode & Quản Lý Lộ Trình Học Tập

**Commit:** `8b8774f` | **/health:** `{"status":"ok","environment":"production","commit":"8b8774f"}`

| Pha | Mục tiêu | Kết quả | Bằng chứng |
|-----|----------|---------|------------|
| cur-9a | Sửa gốc lỗi luyện code | Đạt 100%, sandbox 25/25 test an toàn | docs/evidence/cur9_a1_root_cause.md |
| cur-9b | 16 bài LeetCode (Py, C, SQL) | Đạt 100% test (128/128), anti-dup 5s | docs/evidence/cur9_b5_validation.txt |
| cur-9c | Database & RBAC lộ trình | Đạt 100%, phân quyền Admin/GV, audit log | docs/evidence/cur9_c_rbac_evidence.txt |
| cur-9d | UI Admin/GV & sync SV | Đạt 100%, 2 khối Học/Thực hành, Vitest 1.112 | docs/evidence/cur9_d_ui_validation.txt |
| cur-9e | Production & 5 luồng E2E | Đạt 100%, 5 ảnh E2E, Pytest 463, Vitest 1.112 | docs/evidence/cur9_e2e_evidence.txt |

## Kho 16 Bài Tập LeetCode Chuẩn Hóa
| STT | Slug bài tập | Ngôn ngữ | Độ khó | Test Cases | Lời giải tham khảo |
|-----|--------------|----------|--------|------------|-------------------|
| 1-6 | py-two-sum, py-palindrome-str, py-valid-parentheses, py-merge-sorted-lists, py-fibonacci-dp, py-coin-change | Python 3 | Easy/Med | 8 ca (3 mẫu, 5 ẩn) | Accepted (100%) |
| 7-11 | c-sum-of-integers, c-prime-check, c-reverse-array, c-binary-search, c-max-subarray-sum | C (GCC) | Easy/Med | 8 ca (3 mẫu, 5 ẩn) | Accepted (100%) |
| 12-16 | sql-select-all-students, sql-count-courses-per-dept, sql-inner-join-enrollment, sql-subquery-top-scorers, sql-group-by-having | SQL | Easy/Med | 8 ca (3 mẫu, 5 ẩn) | Accepted (100%) |

## Ma Trận Phân Quyền Quản Lý Lộ Trình (RBAC)
| Vai trò | Xem lộ trình | Soạn thảo & Gán mục | Xuất bản phiên bản | Khôi phục (Rollback) |
|---------|--------------|---------------------|-------------------|---------------------|
| Quản trị viên (Admin) | Toàn bộ học phần | Toàn quyền (Khối Học & Thực hành) | Toàn quyền kèm changelog | Toàn quyền |
| Giảng viên phân công | Học phần phụ trách (FND-01) | Cho phép trên học phần phân công | Cho phép trên học phần phân công | Cho phép |
| Giảng viên khác | Học phần khác | Bị chặn (HTTP 403 Forbidden) | Bị chặn (HTTP 403) | Bị chặn |
| Sinh viên | Theo tuần học | Bị chặn (HTTP 403 Forbidden) | Bị chặn (HTTP 403) | Bị chặn |

## Kết Quả Kiểm Thử & Sản Phẩm Sống
- Backend Pytest: 463 passed, 1 skipped, 0 failed (nền >= 463).
- Frontend Vitest: 1.112 passed across 109 test files (nền >= 1.106).
- 5 Luồng E2E Playwright: Đạt 100% qua giao diện production (docs/evidence/cur9_e2e/).
- Trạng thái hệ thống: Docker production, BUILD_COMMIT = 8b8774f, Git log = 8b8774f.
