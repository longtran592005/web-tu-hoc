# 5. Sandbox và Bảo mật (trích xuất 2026-12-15 16:16:51 +07:00)

## 5.1 Cơ chế cách ly Sandbox (`docker-compose.yml:203-233`, `docker/sandbox/runner_server.py:28-62`)
- **Mạng**: `sandbox_net` với `internal: true` (cô lập hoàn toàn khỏi Internet).
- **Người dùng & Quyền Linux**: `user: "1000:1000"`, `read_only: true`, `tmpfs: /tmp:rw,exec,nosuid,size=64m`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`.
- **Giới hạn Container**: `mem_limit: 256m`, `pids_limit: 128`, `cpus: 1.0`, `MAX_CONCURRENT_RUNS=8`.
- **Giới hạn Process (`rlimit`, `runner_server.py:36-46`)**: `RLIMIT_CPU = timeout_sec + 1`, `RLIMIT_AS = 128 MB`, `RLIMIT_FSIZE = 10 MB`, `RLIMIT_CORE = 0`.
- **Giới hạn Input/Output**: `MAX_CODE_SIZE = 65536` (64 KB), `MAX_OUTPUT_CHARS = 4000`, `CLEAN_ENV` tối giản (`PATH`, `LANG`, `LC_ALL`, `HOME`, `TMPDIR`).
- **Thu dọn tiến trình**: `os.killpg(pgid, SIGKILL)` + `os.waitpid(-1, WNOHANG)` (`runner_server.py:49-61`).

## 5.2 Ca tấn công đã kiểm (`tests/integration/test_sandbox_attacks.py`)
Chạy `pytest -v tests/integration/test_sandbox_attacks.py` lúc `2026-12-15 16:16:51 +07:00`:
- **Kết quả**: `26 passed, 4 skipped, 1 error` (1 error tại `test_api_and_db_alive_after_attacks` do local Docker Postgres `:5433` đang tắt nên fixture `client` không kết nối được `localhost:5433`; 26 ca tấn công sandbox trực tiếp qua `run_sandboxed` đều **PASS**).

## 5.3 Xác thực, Phiên, Rate limit (`app/core/config.py:30-87`)
- **JWT + httpOnly Cookie**: `alh_session` (`ACCESS_TOKEN_EXPIRE_MINUTES=15`), `alh_refresh` (`REFRESH_TOKEN_EXPIRE_DAYS=7`), `SameSite=lax`, `Cookie Secure` tự bật khi `VERCEL=1`.
- **CSRF**: Bắt buộc header `X-Requested-With: XMLHttpRequest` trên các request thay đổi trạng thái.
- **Rate limit / Lockout**: Login `5` lần / `60s`, khóa `900s` (15 phút); General `300/60s`; Code submit `15/60s`; AI message `30/60s`.

## 5.4–5.6 RBAC, Chống lỗi phổ biến, AuditLog
- Phân quyền theo role (`student | teacher | admin`) tại `app/api/deps.py` & frontend `src/lib/permissions.ts:162-166`.
- Lọc HTML bằng `nh3` (`pyproject.toml:19`) phía backend và `dompurify` phía frontend; SQLAlchemy ORM parameterized queries chống SQL injection.
- Nhật ký `audit_logs` ghi các thao tác quản trị, reset dữ liệu cá nhân (`personalization.reset`), cập nhật điểm/lộ trình.
