#!/usr/bin/env bash
# scripts/test_migration_ci.sh
# Chạy: bash scripts/test_migration_ci.sh
# Yêu cầu: DATABASE_URL trỏ tới PostgreSQL 16 + pgvector đang chạy.
# CI phải chạy script này trước khi merge bất kỳ PR nào có migration mới.
set -euo pipefail

echo "=== CI Migration Test (upgrade → downgrade → upgrade → check) ==="

echo "[1/4] alembic upgrade head..."
alembic upgrade head

echo "[2/4] alembic downgrade base..."
alembic downgrade base

echo "[3/4] alembic upgrade head (lần 2 — idempotent check)..."
alembic upgrade head

echo "[4/4] alembic check (schema DB === SQLAlchemy models)..."
alembic check

echo "=== OK: tất cả 4 bước migration CI đã qua ==="

