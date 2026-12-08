# AI Learning Hub — Backend (B1)

## Phiên bản Python: 3.12.x (khớp Dockerfile python:3.12-slim)
Yêu cầu Python 3.12.x cho môi trường runtime và CI test.

> **Một môi trường duy nhất (DATA-1):** kho chỉ dùng `./.venv` (Python 3.12). Các
> venv cũ `.venv-py312`/`.venv312` đã bị xoá để tránh chạy pytest/mypy trên
> interpreter lệch phiên bản. Nếu tạo lại: `python3.12 -m venv .venv` rồi cài
> `requirements.txt`. `pytest` bắt buộc `TEST_DATABASE_URL` trỏ DB tên chứa
> `test` (mặc định `alh_test`) và sẽ `pytest.exit` nếu trùng DB dev — nhờ đó
> chạy test không bao giờ xoá dữ liệu dev.

Backend tách riêng khỏi frontend (repo/tu mục riêng). Stack: **FastAPI + Pydantic v2 +
SQLAlchemy 2 async (asyncpg) + Alembic + PostgreSQL 16 (pgvector) + Redis 7 (redis-py asyncio)
+ PyJWT + PBKDF2 (stdlib)** — không dùng python-jose, không dùng bcrypt.

## Chạy thử trong 5 phút (Khởi chạy 1 lệnh)

Tại thư mục gốc của workspace, chạy script tự động:

```powershell
.\scripts\start-local.ps1
```

Script sẽ:
1. Tự động `docker compose up -d` backend (`alh_api`, `alh_pg`, `alh_redis`, `alh_worker`)
2. Chờ healthcheck sẵn sàng tại `http://localhost:8080/health`
3. Nạp dữ liệu seed chuẩn CNTT: sinh viên `2300273` (Trần Văn Long), giảng viên `GV0219`, quản trị `AD0001`
4. Khởi chạy frontend ở chế độ backend thật (`NEXT_PUBLIC_USE_MOCK=false`)

### Bảng tài khoản demo (chỉ dùng cho môi trường phát triển / kiểm thử)
> [!NOTE]
> Mật khẩu demo (`123456`) được nạp từ `seed_data/` phục vụ phát triển và kiểm thử nội bộ. Không sử dụng mật khẩu này cho môi trường production.

| Vai trò | Mã đăng nhập | Mật khẩu demo | Họ và tên | Lớp / Bộ môn |
| --- | --- | --- | --- | --- |
| **Sinh viên** | `2300273` | `123456` | Trần Văn Long | Lớp DH12-CNTT (Khóa 12, TBU) |
| **Giảng viên** | `GV0219` | `123456` | TS. Nguyễn Thị Hồng Nhung | Bộ môn Khoa học Máy tính |
| **Giảng viên** | `GV0345` | `123456` | ThS. Đặng Văn Kiên | Bộ môn Kỹ thuật Máy tính |
| **Quản trị viên** | `AD0001` | `123456` | Lê Quốc Bảo | Quản trị hệ thống |

- Tài liệu API (Swagger UI): `http://localhost:8080/docs`
- OpenAPI JSON: `http://localhost:8080/openapi.json`

## Chạy bằng Docker (khuyến nghị)

```bash
docker compose up -d --build      # postgres:5433 (host) + redis:6380 (host) + api:8080 (host)
docker compose ps
curl http://localhost:8080/health
curl http://localhost:8080/ready  # kiểm cả DB và Redis
```

Container `api` tự chạy `alembic upgrade head && python scripts/seed.py` trước khi mở cổng.
Seed đọc các file `seed_data/*.json` (xuất từ frontend, tên/tài khoản khớp
`src/services/mock/data/users.ts`) — không đọc chéo thư mục frontend.
Mật khẩu chung của tài khoản demo: `123456` (đổi qua biến `SEED_PASSWORD`).

### Cơ cấu tổ chức & Dữ liệu trường Đại học Thái Bình (TBU)
- **3 Khoa & 10 Ngành**:
  - *Khoa Công nghệ và Kỹ thuật*: CNTT (`maj_cntt`), Cơ khí (`maj_ck`), Điện - Điện tử (`maj_ddt`).
  - *Khoa Kinh tế, Luật và Quan hệ quốc tế*: Kinh tế (`maj_qlkt`), Quản trị kinh doanh (`maj_qtkd`), Tài chính - Ngân hàng (`maj_tcnh`), Kế toán (`maj_kt`), Luật (`maj_luat`), Chính trị học (`maj_cct`), Quan hệ quốc tế (`maj_qhqt`).
  - *Khoa Sư phạm và Giáo dục*.
- **Phạm vi hệ thống**: Toàn bộ 3 khoa và 10 ngành đã được migrate vào DB (bảng `faculties` và `majors`). Hệ thống hiện tại chỉ kích hoạt duy nhất ngành **Công nghệ thông tin** (`DH12-CNTT` đến `DH15-CNTT`); các ngành khác để `enabled: false` sẵn sàng mở rộng.
- **Quy tắc mã sinh viên**: Định dạng `^(23|24|25|26)\d{5}$` (7 chữ số, hai số đầu là năm tuyển sinh/khóa K12–K15, không chứa mã ngành).
- **An toàn thông tin**: Tài khoản seed quản trị, giảng viên luôn dùng định danh độc lập, không dùng thông tin cá nhân của cán bộ nhà trường. Danh sách và tên cán bộ các khoa cần được từng khoa rà soát, xác nhận trước khi công bố chính thức.

Migration pgvector: file `alembic/versions/0001_initial.py` **tạo extension `vector`
trực tiếp (không bọc try/except)** rồi `metadata.create_all` — chạy sạch trên
PostgreSQL 16 (image `pgvector/pgvector:pg16`).

## Redis bắt buộc ở production

- `ENVIRONMENT=production`: `lifespan` **fail-fast (RuntimeError)** nếu Redis không ping được;
  `/ready` trả 503 khi DB hoặc Redis lỗi. Không có in-memory fallback nào ở production.
- `ENVIRONMENT=development`: Redis chết vẫn chạy, nhưng rơi về `MemoryRateLimiter /
  MemoryLockoutManager` và ghi log WARNING: "REDIS không khả dụng — dùng in-memory fallback đã
  CHỈ trong DEVELOPMENT".

## Chạy backend cục bộ (không Docker)

```bash
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
docker compose up -d postgres_db redis_cache   # chỉ DB + Redis thật
.venv\Scripts\python -m alembic upgrade head   # env.py đọc DATABASE_URL_SYNC
python scripts/seed.py
.venv\Scripts\python -m uvicorn app.main:app --port 8080
```

`.env` mẫu xem `.env.example`; port host: Postgres 5433, Redis 6380.

## Lưu trữ tệp tải lên

- Dùng `LocalStorageBackend` với `STORAGE_DIR` ngoài production/Vercel.
- `ENVIRONMENT=production` hoặc triển khai trên Vercel sẽ dùng S3-compatible
  object storage; cấu hình `STORAGE_S3_BUCKET`, `STORAGE_S3_REGION`,
  `STORAGE_S3_ACCESS_KEY_ID` và `STORAGE_S3_SECRET_ACCESS_KEY`. Có thể đặt
  `STORAGE_S3_ENDPOINT_URL` cho nhà cung cấp không phải AWS S3.
- Bucket phải private. Thiếu cấu hình bucket/region/credentials sẽ làm ứng dụng
  dừng khởi động, không chuyển ngầm sang filesystem tạm.
- Tệp essay được tải qua route API có xác thực; URL trả về không chứa bucket hay
  object key công khai.

## Worker khôi phục snapshot Admin

- Restore bị khóa mặc định (`RESTORE_ENABLED=false`). Chỉ bật sau khi đã hoàn tất
  kiểm thử trên Neon branch cô lập và có phê duyệt riêng cho môi trường đích.
- API và worker phải dùng `RESTORE_CONTROL_DATABASE_URL` riêng với
  `RESTORE_TARGET_DATABASE_URL`; snapshot nằm trong bucket private
  `SNAPSHOT_BUCKET`. Cấu hình `RESTORE_EXPECTED_ALEMBIC_REVISION` khớp bản
  triển khai.
- Compose cung cấp worker tùy chọn qua profile `restore`; worker production phải
  chạy trên host bền vững ngoài Vercel, với quyền tối thiểu cần thiết tới target
  database, control database, snapshot bucket và upload bucket.
- Không bật restore trên môi trường production như một phần của triển khai phần
  mềm. Mỗi lần chạy cần chọn snapshot và phê duyệt riêng.

## CSRF (không phụ thuộc Origin)

Mọi phương thức **POST/PUT/PATCH/DELETE** đều yêu cầu header
`X-Requested-With: XMLHttpRequest` (middleware `app/core/csrf.py`).
Frontend `src/services/http-client.ts` đã gửi header này trên mọi request —
path "cookie + CSRF" không cần tới header `Origin` nào. Ngoại lệ: nếu client
gửi `Authorization: Bearer ...` (mobile/token) thì bỏ CSRF theo chuẩn OAuth.

## Phiên & token

- Cookie httpOnly: `alh_session` (JWT access 15 phút), `alh_refresh` (JWT refresh 7 ngày),
  SameSite=lax, Secure=false ở dev.
- `/auth/refresh` **xoay vòng** refresh token; dùng lại token cũ → thu hồi toàn bộ phiên
  (phát hiện token bị tái sử dụng) + audit `session.reuse.detected`.
- Login sai: rate-limit 5 lần/phút (429) và khóa tài khoản sau 5 lần sai liên tiếp 15 phút (423).

## Endpoint hiện có (B1c.2)

Phạm vi **B1 THẬT** (60 row hợp đồng §0, trừ 4 stub B4 nghiêm định dưới):

- **auth (10)**: `POST /auth/register` (công khai, mã 7 số khối 23-26), `login`,
  `refresh` (xoay + phát hiện tái sử dụng), `logout`, `GET /auth/me`,
  `POST /auth/change-password`, `POST /auth/forgot-password` (token
  `ALH-XXXXXXXX` một lần, TTL 30 phút, KHÔNG trả HTTP, phản hồi đồng nhất
  chống dò email), `POST /auth/reset-password` (thu hồi phiên + xóa lockout
  + audit), `GET /auth/devices` + `DELETE /auth/devices/{id}`.
- **users (7 + 2 extra UI)**: `PATCH /users/me`; `GET/POST /users`,
  `GET /users/export.csv`, `POST /users/bulk-status`,
  `GET/PATCH/DELETE /users/{id}`; extra phục vụ UI: `GET /users` (danh sách),
  `GET /teachers/{id}/profile` (TeacherProfile đầy đủ).
- **admin-users (16 thật)**: `GET /admin/users{,/{id}}`, `import-csv`,
  `toggle-status`, `role`, `assign`, `reset-password`, `GET /admin/audit` +
  `export.csv`, `GET /admin/logs/export.csv`, `GET /admin/search/students`
  (GV chỉ thấy lớp được phân công), `GET /admin/courses`,
  `POST /admin/courses/{id}/concepts` (reorder), `DELETE /admin/courses/{id}`
  (409 khi còn enrollment/phân công), `GET/PUT /admin/ai/config` +
  `restore-defaults` (lưu bảng `app_settings` thật).
- **admin-stub (4, chờ B4)**: `POST /admin/ai/config/impact`,
  `POST /admin/evaluation/run`, `GET /admin/evaluation/runs`,
  `GET /admin/evaluation/runs/{id}/export` → **501 `STUB_ENDPOINT`**,
  `details.phase: "B4"`.
- **courses (9)**: `GET /courses` (lọc semesterId/majorId/search; id lạ → 404),
  `GET /courses/enrolled/me`, `GET /courses/progress/me`,
  `GET /courses/{id}/progress`, `GET /courses/{id}/chapters` (Theo
  `concept.order_index`), `GET /courses/{id}`, `GET /majors`,
  `GET /semesters`, `GET /semesters/current`. Số liệu học tập B2+ (chapterCount,
  selfRatedDifficulty, trend) trả 0/False — không suy đoán.
- **notifications (6)**: `GET /notifications/summary` (`{unread, byType, latest}`),
  `GET /notifications` (phân trang/`unreadOnly`/`types`),
  `PATCH /notifications/{id}/read`, `POST /notifications/read-all`
  (`{updated}`), `DELETE /notifications/{id}` (void),
  `GET/PATCH /notifications/preferences` (kênh/rule/quietHours/digest).

**Mọi endpoint còn lại của hợp đồng (documents/flashcards/quiz/code/essays/
study/roadmap/career/gamification/placement/teacher-analytics/forum/ai…) đều là
STUB 501 `STUB_ENDPOINT`** sinh tự động từ hợp đồng §0
(`scripts/gen_stubs.py` → `app/api/v1/stubs_contract.py`) — không mock dữ liệu giả.
Xem bảng THẬT/STUB theo module: `python scripts/contract_report.py`.

Kiểm duyệt hợp đồng có sẵn trong pytest: `tests/test_contract.py` (parity 319
row §0 ↔ OpenAPI, sweep stub → 501) và
`tests/integration/test_b1_contract_sweep.py` (sweep B1 → không 501).

Lưu ý token: **ngày 1 B1c.2 token không nằm trong body** — `login/refresh` chỉ
đặt cookie httpOnly; `state.session` của frontend không còn `accessToken`/
`refreshToken` (§2 hợp đồng giữ nguyên, không đổi hợp đồng).

Seed: guard `ENVIRONMENT=production` → **từ chối chạy** (SystemExit 2); mật khẩu
mặc định `123456` chỉ demo, nằm trong script (`SEED_PASSWORD`). Ngân hàng 168 câu hỏi,
thẻ flashcard, tài liệu và diễn đàn mẫu là DỮ LIỆU MẪU soạn cho demo, chưa được giảng viên duyệt.

## Kiểm thử & kiểm soát chất lượng

### Quy tắc Gamification và Trần XP
Hệ thống áp dụng trần cứng chống cày điểm (anti-abuse hard caps):
- **Trần tổng học tập hàng ngày**: Tối đa **100 XP / ngày** từ hoạt động học tập (tài liệu, video, flashcards, trắc nghiệm).
- **Trần tổng cứng tài khoản**: Không quá **1.000 XP / ngày** đối với mọi nguồn gộp lại (bao gồm thành tích nhiệm vụ đặc biệt và sự kiện).
- **Luyện code**: Chỉ nhận XP khi đạt tất cả test cases lần đầu tiên (`accepted`); nếu người học đã xem lời giải mẫu (`solutionCode` / `solutionApproach`), bài tập bị khóa nhận thưởng XP vĩnh viễn nhằm đảm bảo tính trung thực.
- **Thời gian học hiệu quả**: Chỉ tính phiên học đạt tối thiểu 5 phút liên tục, tự động dừng đếm khi ẩn tab hoặc dừng video.

```bash
docker compose up -d postgres_db redis_cache
python -m pytest            # integration (Redis/Postgres thật) + unit
ruff check . ; ruff format --check .
mypy --strict .
bandit -r app -q
pip-audit -r requirements.txt
```

### DB test cô lập (`alh_test`) — pytest KHÔNG đụng DB dev

Từ nhánh `b2a-2`, toàn bộ integration test chạy trên DB riêng `alh_test`
(trong cùng container `postgres_db`, port 5433):

- `.env` khai báo `TEST_DATABASE_URL=postgresql+asyncpg://...:5433/alh_test`
  (hoặc đặt biến môi trường cùng tên — env var đè .env).
- Cấu hình nằm tại `.env.example`: tên DB **phải** chứa chữ `test`.
- `tests/integration/conftest.py` **từ chối chạy pytest** (pytest.UsageError) khi:
  thiếu `TEST_DATABASE_URL`, tên DB không chứa `test`, hoặc **trùng DB dev**
  (`DATABASE_URL`). Trước khi import app, conftest gán
  `os.environ["DATABASE_URL"] = TEST_DATABASE_URL` nên engine/SessionLocal/worker
  của app đều bắn vào DB test; container mới được tạo tự động (kết nối tới DB
  `postgres` ruột, `CREATE DATABASE "alh_test"`).
- Lưu lượng test (TRUNCATE/Create_all) diễn ra toàn bộ trên `alh_test`; DB dev
  `alh` chỉ bị pytest đọc đếm ở công cụ kiểm chứng, không bao giờ TRUNCATE.
- Redis vẫn dùng chung: conftest chỉ quét key `alh:*`; key heartbeat worker nằm
  ở prefix riêng `alhworker:` nên bị worker duy trì, test không phá.

Ghi chú bảo mật: `.env` thuộc `.gitignore`; đổi `POSTGRES_PASSWORD` / `SECRET_KEY`
trước khi lên staging/production.
Seed hiện có 19 user trong DB dev: 18 tài khoản seed ban đầu và 1 tài khoản
phát sinh từ kiểm thử trước đó; pytest không xóa tài khoản này vì luôn chạy trên
`alh_test`.

### B2a worker và dữ liệu mẫu

- Worker ghi heartbeat Redis `alhworker:heartbeat` với TTL 15 giây; healthcheck
  `python -m app.worker.healthcheck` khiến `docker compose ps` hiển thị `healthy`.
- Chuỗi job được kiểm thử `queued → extracting → embedding → ready`. Bước
  `embedding` hiện là **giữ chỗ chờ B4**, chưa gọi mô hình embedding.
- Các tệp trong `public/sample` của frontend chỉ là dữ liệu mẫu E2E (video 10 giây,
  PDF và phụ đề). Khi cần seed kho học liệu, dùng script seed mẫu riêng; không
  chạy script này trong production. Script từ chối khi `ENVIRONMENT=production`.
- E2E real-backend phải dùng tài khoản tạm có tiền tố `E2E_` (hoặc mã được cấp
  riêng), và xóa tài khoản cùng toàn bộ document/job/file có cùng tiền tố sau khi
  chạy; không dùng lại mã sinh viên thật `2600888` cho các lần chạy mới.
- Bảng 32 endpoint documents và phân loại B2a/B2c/B4 xem
  [docs/B2A_DOCUMENTS_ENDPOINTS.md](docs/B2A_DOCUMENTS_ENDPOINTS.md).

## Snapshot Export & Cloud Restore (PG 16 → Neon PG 18.7)

- **Lệnh xuất snapshot local**:
  `python -m scripts.export_snapshot --output-dir data/snapshots`
  Tạo bản dump PostgreSQL (`pg_dump --format=custom --no-owner --no-acl`), kiểm kê và tính SHA-256 toàn bộ tài sản hợp lệ, rồi tải lên kho S3-compatible riêng tư (tuyệt đối không đưa file dump/secret vào Git).
- **Biến môi trường yêu cầu (chỉ khai báo tên, không lưu giá trị trong Git)**:
  - Storage riêng tư: `STORAGE_BACKEND=s3`, `S3_BUCKET`, `S3_ENDPOINT_URL`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
  - Điều khiển khôi phục: `RESTORE_ENABLED` (`false` mặc định, chỉ bật sau khi staging trên nhánh Neon riêng đạt), `RESTORE_EXPECTED_ALEMBIC_REVISION`, `RESTORE_CONTROL_DATABASE_URL` (DB điều khiển tách biệt với DB ứng dụng bị ghi đè), `RESTORE_TARGET_DATABASE_URL`, `RESTORE_BACKUP_PREFIX`.
- **Tương thích phiên bản**: Hỗ trợ nguồn PostgreSQL 16 (local) → đích Neon PostgreSQL 18.7 với `pgvector` cùng major/minor và patch đích ≥ patch nguồn (hiện `0.8.7`). Worker dùng image có PostgreSQL 18 client (`pg_dump` / `pg_restore`).
- **Vận hành Worker & An toàn**:
  - Worker khôi phục chạy độc lập ngoài Vercel (`python -m app.worker.restore_worker` hoặc profile Docker worker), luôn tạo và kiểm chứng bản sao lưu Neon DB + asset trước khi chạy `pg_restore --clean --if-exists --single-transaction --exit-on-error`.
  - Mọi tệp đính kèm tự luận cũ (`legacy`) chỉ có bản ghi `/uploads/essays/...` mà không còn tệp thật sẽ bị bước preflight từ chối chứ không tạo tệp giả.
