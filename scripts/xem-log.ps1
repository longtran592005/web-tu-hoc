[CmdletBinding()]
param(
    [string]$Service = ""
)

$Host.UI.RawUI.WindowTitle = "Theo dõi nhật ký hệ thống (Logs)"
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   THEO DÕI NHẬT KÝ HỆ THỐNG AI LEARNING HUB (LOGS)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$rootDir = (Get-Item $PSScriptRoot).Parent.FullName

if (-not $Service) {
    Write-Host "Chọn dịch vụ bạn muốn theo dõi log:" -ForegroundColor White
    Write-Host "  [1] Tất cả dịch vụ (toàn bộ hệ thống)" -ForegroundColor White
    Write-Host "  [2] Giao diện người dùng Web (web - Next.js)" -ForegroundColor White
    Write-Host "  [3] Máy chủ API Backend (api - FastAPI)" -ForegroundColor White
    Write-Host "  [4] Tác vụ nền & Hàng đợi (worker - Celery/Async)" -ForegroundColor White
    Write-Host "  [5] Cơ sở dữ liệu (postgres_db - PostgreSQL 16 pgvector)" -ForegroundColor White
    Write-Host "  [6] Bộ nhớ đệm (redis_cache - Redis 7)" -ForegroundColor White
    Write-Host ""
    $choice = Read-Host "Nhập số lựa chọn [1-6] (mặc định 1)"
    switch ($choice) {
        "2" { $Service = "web" }
        "3" { $Service = "api" }
        "4" { $Service = "worker" }
        "5" { $Service = "postgres_db" }
        "6" { $Service = "redis_cache" }
        default { $Service = "" }
    }
}

Push-Location $rootDir
try {
    Write-Host ""
    if ($Service) {
        Write-Host "Đang truyền phát trực tiếp log của dịch vụ: $Service (Bấm Ctrl+C để dừng)..." -ForegroundColor Yellow
        docker compose logs -f --tail=100 $Service
    } else {
        Write-Host "Đang truyền phát trực tiếp log của tất cả dịch vụ (Bấm Ctrl+C để dừng)..." -ForegroundColor Yellow
        docker compose logs -f --tail=100
    }
} finally {
    Pop-Location
}
