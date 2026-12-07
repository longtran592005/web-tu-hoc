# Hướng dẫn kiểm thử (B1c.2)

> Frontend `tuhoc-opencode` + backend `ai-learning-hub-api` (repo sibling).

## 1. Kiểm thử backend (pytest lên PostgreSQL 16 + Redis thật)

```bash
cd ai-learning-hub-api
docker compose up -d postgres_db redis_cache   # DB + Redis thật (host 5433/6380)
.venv\Scripts\python -m pytest                 # 102 items hiện tại
```

Gồm:

- `tests/test_contract.py` — parity hợp đồng §0 (319 row) ↔ OpenAPI thật;
  sweep mọi endpoint không-B1 phải trả **501** `STUB_ENDPOINT`;
  từng module B1 phải 0 missing.
- `tests/integration/test_b1_contract_sweep.py` — sweep ngược: mọi endpoint
  **B1** (auth/users/admin/courses/notifications) **không được trả 501**;
  4 stub B4 trong admin phải 501 kèm `details.phase="B4"`; catch-all ngoài
  hợp đồng trả 501 cho đủ 5 phương thức.
- `tests/integration/test_b1_rbac_matrix.py` — ma trận RBAC 4 vai trò
  (anon/student/teacher/admin) cho từng endpoint chính; CSV export kiểm
  content-type; admin stub B4 → 501.
- `tests/integration/test_{auth_flow,users_and_rbac,admin_flow,courses_flow,
  notifications_flow,test_b1_flow}.py` — flow thật: lockout/rate-limit Redis,
  4 khóa DH12–DH15, phạm vi giảng viên, token reset một lần, CSV trùng lặp,
  phân trang thông báo, AI config round-trip…

Chất lượng:

```bash
ruff check app tests scripts alembic   # sạch
mypy --strict                          # sạch (53 files)
bandit -r app                          # 0 issue
pip-audit -r requirements.txt          # 0 advisory
alembic check                          # "No new upgrade operations detected"
```

## 2. Ba ca CSP chạy MOCK trong CI

Tệp: `e2e/security-csp.spec.ts` — 3 ca (YouTube iframe, Monaco + sql.js,
PDF.js) **skip khi không ở mock mode** (`NEXT_PUBLIC_USE_MOCK !== 'true'`)
vì chúng chỉ kiểm CSP/resource của lớp giao diện, không cần backend.

Chạy bằng script (bắt buộc mock + đúng project):

```bash
npm run test:csp-mock      # node scripts/e2e-csp-mock.mjs
# tương đương: NEXT_PUBLIC_USE_MOCK=true npx playwright test e2e/security-csp.spec.ts --project=chromium
```

## 3. E2E với BACKEND THẬT (real mode)

Lệnh chuẩn:

```bash
# 1) Backend thật, DB sạch (ca đăng ký 2600888 cần bản ghi chưa tồn tại)
cd ai-learning-hub-api
docker compose down -v && docker compose up -d --build
# chờ: docker compose ps → alh_api healthy; curl http://localhost:8080/ready

# 2) Frontend build + chạy bộ real-mode
cd ../tuhoc-opencode
npm run build
npm run test:real-backend      # node scripts/e2e-real-backend.mjs
```

`test:real-backend` set `NEXT_PUBLIC_USE_MOCK=false` rồi gọi Playwright với
hai project `real-backend` (auth/RBAC, đăng nhập trực tiếp) và
`real-backend-admin` (nhóm ca admin).

### Dự án Playwright B1c.2

| Project | Nhiệm vụ | storageState |
| --- | --- | --- |
| `real-backend-auth` | setup: đăng nhập admin **một lần**, lưu phiên | ghi `e2e/.auth/admin-state.json` |
| `real-backend` | ca đăng ký/logout/thu hồi phiên/403 giảng viên | không |
| `real-backend-admin` | ca CSV/khóa-vai-trò/**audit < 5s**/lớp giảng viên | dùng phiên admin |
| `chromium` | bộ E2E mock (milestones…) — **testIgnore mọi file `real-backend*`** | không |

### Vì sao ca `/admin/audit` từng mất 57.8s → giờ < 5s

Rate-limit thật: **5 lượt đăng nhập/phút/mã, cửa sổ trượt 60s**. Chuỗi ca cũ
mỗi ca đều đăng nhập lại `AD0001` → từ ca thứ 2 trở đi dính 429, phía test chờ
~45s hết cửa sổ rồi thử lại → tổng cộng 57.8s. Chỉnh sửa ở phía TEST (backend
giữ nguyên rào chắn): project `real-backend-auth` đăng nhập đúng một lần rồi
tái dùng phiên qua storageState — các ca admin không còn đăng nhập lại. Ca 6
đo thời gian và assert `< 5s`, in ra:

```text
[real-backend] ca 6: /admin/audit hiển thị trong 2.31s
```

### Ca E2E `milestone7c` ở real mode

- Ca 2 (nhập CSV) và ca 4 (tắt AI → chặn /code) chạy thật (backend B1c.2).
- Ca 3 (chạy đánh giá RAG) **skip** khi real mode: backend evaluation trả 501
  chờ B4/B6 — dòng skip ghi rõ lý do trong output.
- Ca 1 (giảng viên 403) chạy thật.

## 4. Frontend checks

```bash
npm run typecheck   # tsc --noEmit
npm run test        # vitest run
npm run lint
```
