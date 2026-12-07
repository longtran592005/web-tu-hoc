# Kiến trúc Backend — AI Learning Hub API

## Tổng quan

FastAPI + PostgreSQL 16 + pgvector + Redis. Toàn bộ code trong `app/`.

```
app/
  api/
    __init__.py          # api_router tổng hợp: thật → stub_contract → catch-all
    v1/
      auth.py            # /auth/* — B1
      users.py           # /users/* — B1
      courses.py         # /courses/* — B1
      notifications.py   # /notifications/* — B1
      admin.py           # /admin/* — B1
      stubs_contract.py  # 501 auto-gen cho endpoint hợp đồng chưa triển khai
      stubs.py           # catch-all: trả 404 cho đường dẫn ngoài hợp đồng
  core/
    config.py            # Settings (pydantic-settings)
    db.py                # AsyncSession factory
    errors.py            # error_response / response_ok / handlers
    security.py          # PBKDF2, JWT, CSRF
  models/
    ...                  # SQLAlchemy ORM models
alembic/
  versions/              # Migration files (quy tắc bên dưới)
```

---

## Quy tắc Migration (áp dụng từ B2, BẮT BUỘC)

> [!IMPORTANT]
> **Vi phạm quy tắc này sẽ khiến CI từ chối merge.**

### Được phép

- `op.create_table(...)` — tạo bảng mới
- `op.add_column(...)` — thêm cột
- `op.drop_column(...)` — xóa cột
- `op.create_index(...)` / `op.drop_index(...)` — chỉ mục
- `op.create_unique_constraint(...)` / `op.drop_constraint(...)` — ràng buộc
- `op.alter_column(...)` — sửa cột (kiểu, nullable, default)
- `op.rename_table(...)` — đổi tên bảng

### KHÔNG được phép

- `target_metadata.create_all(bind=op.get_bind())` — **bị cấm tuyệt đối**; dùng cho dev nhanh nhưng phá vỡ downgrade và CI.
- Sửa revision **0001** hoặc **0002** — đây là revision đã merge, không được chỉnh sửa.
- Xóa dữ liệu trong migration (dùng script riêng + gọi thủ công).
- Hard-code UUID hay PK cụ thể vào migration.

### Quy trình tạo migration mới

```bash
# 1. Tạo file tự động từ model (đặt tên có ý nghĩa)
alembic revision --autogenerate -m "add_documents_table"

# 2. Mở file vừa tạo, KIỂM TRA:
#    - Chỉ dùng op.create_table / op.add_column / op.create_index (xem danh sách trên)
#    - Hàm downgrade() phải đảo ngược hoàn toàn upgrade()
#    - Không có metadata.create_all

# 3. Chạy CI test migration (xem phần CI bên dưới)
```

### CI test migration

File: `scripts/test_migration_ci.sh`

```bash
#!/usr/bin/env bash
# Chạy: bash scripts/test_migration_ci.sh
# Yêu cầu: DATABASE_URL trỏ tới DB thật (PostgreSQL 16 + pgvector)
set -euo pipefail

echo "=== CI Migration Test ==="

echo "[1/4] upgrade head..."
alembic upgrade head

echo "[2/4] downgrade base..."
alembic downgrade base

echo "[3/4] upgrade head lần 2 (idempotent)..."
alembic upgrade head

echo "[4/4] alembic check (schema === models)..."
alembic check

echo "=== OK: migration CI passed ==="
```

Script PowerShell tương đương: `scripts/test_migration_ci.ps1`

---

## Catch-all Route

`app/api/v1/stubs.py` xử lý mọi đường dẫn không khớp với route thật hay stub hợp đồng:

- Đường dẫn **có trong hợp đồng** nhưng chưa triển khai → `stubs_contract.py` trả **501**.
- Đường dẫn **không có trong hợp đồng** → `stubs.py` (catch-all) trả **404**.
- Cả hai đều không lộ stack trace hay thông tin nội bộ.

---

## Endpoint `/sus`

`POST /sus` là endpoint gửi khảo sát SUS (System Usability Scale) từ phía **người dùng thường** (sinh viên/giảng viên), **không phải admin**. Hợp đồng trong `docs/API_CONTRACT.md` đã được cập nhật từ tag `admin` sang `survey`.

---

*Cập nhật lần cuối: B2.0 — 2026-11-01*

