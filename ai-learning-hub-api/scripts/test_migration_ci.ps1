# scripts/test_migration_ci.ps1
# Tương đương test_migration_ci.sh cho môi trường Windows/PowerShell.
# Yêu cầu: DATABASE_URL đã đặt; alembic trong PATH hoặc .venv.
$ErrorActionPreference = 'Stop'

$alembicCmd = if (Test-Path ".venv\Scripts\alembic.exe") { ".venv\Scripts\alembic.exe" } else { "alembic" }

Write-Host "=== CI Migration Test (upgrade -> downgrade -> upgrade -> check) ===" -ForegroundColor Cyan

Write-Host "[1/4] alembic upgrade head..."
& $alembicCmd upgrade head

Write-Host "[2/4] alembic downgrade base..."
& $alembicCmd downgrade base

Write-Host "[3/4] alembic upgrade head (lan 2 - idempotent check)..."
& $alembicCmd upgrade head

Write-Host "[4/4] alembic check (schema DB === SQLAlchemy models)..."
& $alembicCmd check

Write-Host "=== OK: tat ca 4 buoc migration CI da qua ===" -ForegroundColor Green

