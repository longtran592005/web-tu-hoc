# 7. Kiểm thử & Hiệu năng (chạy thật lúc 2026-12-15 16:16:51 +07:00)

## 7.1 Kết quả chạy lệnh kiểm thử mới nhất
- **Frontend TypeScript (`npx tsc --noEmit`)**: `TSC_EXIT:0` (0 lỗi).
- **Frontend Lint (`npm run lint`)**: `LINT_EXIT:0` (0 lỗi, 4 cảnh báo `react-hooks/exhaustive-deps` có sẵn).
- **Frontend Vitest (`npx vitest run`)**: `115 passed | 2 failed (117 files)`, `1133 passed | 2 failed (1135 tests)`:
  - 2 file fail có sẵn do chưa cập nhật doc/mock mới: `api-contract-paths.test.ts` (endpoint mới của `admin.service.ts` & `personalization.service.ts` chưa thêm vào `docs/API_CONTRACT.md`) và `admin-privacy-recursive.test.ts` (3 method restore mới của `adminService`).
- **Backend Unit + Personalization + Contract (`pytest -q tests/unit tests/test_personalization_*.py tests/test_contract.py`)**:
  - `test_personalization_core.py`, `test_personalization_wave2.py`, `test_personalization_wave3.py`, `test_personalization_waves4_6.py`: **18/18 PASS**.
  - Các fail ở `tests/unit`: `test_health.py::test_readiness_check` (503 do không chạy Docker Postgres cục bộ), `test_tier_a_mapping_integrity.py` (WinError 1225 không kết nối DB cục bộ), `test_system_textbooks.py` (thiếu `sh` trên Windows), `test_snapshot_storage_reference_audit.py` (2 tests chưa khai báo bảng mới `0033-0036` vào inventory của snapshot exporter), `test_contract.py` (endpoint `/api/v1/ai/config` đã thành endpoint thật trả 401 thay vì 501).
- **Sandbox Security (`pytest -v tests/integration/test_sandbox_attacks.py`)**: `26 passed, 4 skipped, 1 error` (1 error setup DB cục bộ).
- **Ruff (`ruff check app tests --statistics`)**: 229 lỗi style/lint tồn đọng (0 lỗi `F821` trên các file personalization).
- **Mypy (`mypy app`)**: 39 lỗi type tồn đọng trên 12/126 file.
- **Self-audit (`python scripts/self_audit.py`)**: 7/9 PASS, 2 FAIL do chưa trỏ `DATABASE_URL` vào DB cục bộ khi chạy script.

## 7.3 Đo hiệu năng thật (TestClient → Neon DB US-East từ máy Windows)
- **Cấu hình máy đo**: `12th Gen Intel(R) Core(TM) i5-12450HX` (8 cores / 12 threads), RAM `23.71 GB`, Windows, Python `3.12.10`.
| Endpoint | HTTP | Số lần đo | p50 | p95 |
|---|---|---|---|---|
| `/health` | 200 | 2 | 46.9 ms | 79.4 ms |
| `/api/v1/me/header-stats` | 500 | 2 | 127.7 ms | 236.6 ms |
| `/api/v1/dashboard/summary` | 200 | 2 | 10017.8 ms | 10828.3 ms |
| `/api/v1/code/problems` | 200 | 2 | 132740.3 ms | 134894.0 ms |
| `/api/v1/search?q=python` | 200 | 2 | 7864.3 ms | 7990.2 ms |
| `/api/v1/curriculum/me/progress` | 200 | 2 | 4827.4 ms | 5206.1 ms |
| `/api/v1/curriculum/enrollments/me` | 200 | 2 | 5517.2 ms | 5538.9 ms |
| `/api/v1/personalization/profile` | 200 | 2 | 4502.8 ms | 4615.3 ms |
| `/api/v1/personalization/next-actions` | 200 | 2 | 6207.5 ms | 6276.8 ms |
| `/api/v1/personalization/zpd-questions` | 200 | 2 | 4115.9 ms | 4324.4 ms |

*(Ghi chú: `/api/v1/me/header-stats` trả 500 trên Windows thuần vì `ZoneInfo("Asia/Ho_Chi_Minh")` cần gói `tzdata` — chạy bình thường trên Linux/Vercel; `/api/v1/code/problems` thực hiện 499 queries nên p50 đạt 132.7s qua mạng xuyên lục địa tới Neon US-East.)*
