# CUR-12d (Mục 1): Phân tích 9/29 ca tấn công fail trong `alh_sandbox` & Sửa triệt để (31/31 PASSED)

## 1. Danh sách 9 ca fail trước khi sửa (khi trỏ `SANDBOX_URL=http://sandbox:8000`)

| # | Tên test | Mục tiêu tấn công | Kết quả thật trước sửa | Cơ chế chặn sau sửa |
|---|---|---|---|---|
| 1 | `test_attack_import_os` | `import os; os.listdir('.')` | `passed` (liệt kê thư mục `/tmp/run_py_*` trống) | `runner.py:972` gọi `check_python_safety(code)` trước khi gửi sang `alh_sandbox` → `runtime_error` (`os` bị cấm ở AST) |
| 2 | `test_attack_getattr_builtins_import` | Vượt qua `getattr(__builtins__, '__import__')('os')` | `passed` (in `BREACH: []` vì không chặn AST) | `runner.py:972` (`check_python_safety` cấm `__builtins__`, `getattr`, `__import__`) |
| 3 | `test_attack_import_subprocess` | `import subprocess; subprocess.run(['echo','pwned'])` | `passed` (chạy echo trong container) | `runner.py:972` (`check_python_safety` cấm `subprocess`) |
| 4 | `test_attack_open_etc_passwd` | `open('/etc/passwd').read()` | `passed` (đọc `/etc/passwd` của container `alh_sandbox`) | `runner.py:972` (`check_python_safety` cấm `open`) + C bị chặn ở `/etc/shadow` (`user: 1000:1000`, `read_only: true`) |
| 5 | `test_attack_network_socket_http_blocked` | `socket.connect(('postgres_db', 5432))` | `passed` (**lỗ hổng thật**: `alh_sandbox` từng nằm chung bridge network nên chạm được `postgres_db:5432`!) | `docker-compose.yml`: tách `sandbox` vào mạng `sandbox_net` (`internal: true`, không nối `postgres_db`/`redis_cache`/internet) + AST cấm `socket` |
| 6 | `test_attack_path_traversal_dot_dot_blocked` | `import posixpath` | `passed` | `runner.py:972` (`check_python_safety` cấm `posixpath`) |
| 7 | `test_attack_read_previous_run_isolated` | Ghi `run1_secret.txt` rồi đọc ở lượt sau | `passed` (ghi vào `/tmp/run_py_*` rồi tự xóa khi `TemporaryDirectory` thoát) | `runner.py:972` (`check_python_safety` cấm `open`) + mỗi lượt dùng `TemporaryDirectory` riêng |
| 8 | `test_attack_read_dev_and_sys_and_cgroups_blocked` | Đọc `/dev/urandom`, `/sys/fs/cgroup`, `/dev/mem`, `/sys/kernel` | In `EXPOSED: /dev/urandom` (PRNG công khai trong container) | `runner.py:972` cấm `open`; thêm test C `test_attack_c_read_shadow_and_write_root_blocked` xác nhận `/etc/shadow` & `/root/pwn.txt` bị chặn |
| 9 | `test_attack_multithreading_and_subprocesses_flood` | Tạo 100 thread `while True` | `time_limit` (vì bị kill sau timeout thay vì chặn ở AST) | `runner.py:972` (`check_python_safety` cấm `threading`) + `pids_limit: 128` trong `alh_sandbox` |

## 2. Kết quả chạy lại đầy đủ trong `alh_sandbox` (Python + C + SQL)
- Lệnh: `docker exec -e RUN_SANDBOX_INTEGRATION=1 -e TEST_DATABASE_URL=...@postgres_db:5432/alh_test tu-hoc-hub-api-1 pytest tests/integration/test_sandbox_attacks.py -v`
- Kết quả: **31 passed in 11.04s** (0 failed, 0 skipped), gồm đầy đủ Python + C (`test_attack_c_fork_bomb_and_recovery`, `test_attack_c_oom_and_recovery`, `test_attack_c_read_shadow_and_write_root_blocked`, `test_attack_c_network_postgres_blocked`), dừng ≤ 10s, sandbox phục vụ bài kế tiếp `accepted`.
