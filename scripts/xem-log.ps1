[CmdletBinding()]
param(
    [string]$Service = ""
)

$Host.UI.RawUI.WindowTitle = "Theo doi nhat ky he thong (Logs)"
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   THEO DOI NHAT KY HE THONG AI LEARNING HUB (LOGS)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$rootDir = (Get-Item $PSScriptRoot).Parent.FullName

if (-not $Service) {
    Write-Host "Chon dich vu ban muon theo doi log:" -ForegroundColor White
    Write-Host "  [1] Tat ca dich vu (toan bo he thong)" -ForegroundColor White
    Write-Host "  [2] Giao dien nguoi dung Web (web - Next.js)" -ForegroundColor White
    Write-Host "  [3] May chu API Backend (api - FastAPI)" -ForegroundColor White
    Write-Host "  [4] Tac vu nen & Hang doi (worker - Celery/Async)" -ForegroundColor White
    Write-Host "  [5] Co so du lieu (postgres_db - PostgreSQL 16 pgvector)" -ForegroundColor White
    Write-Host "  [6] Bo nho dem (redis_cache - Redis 7)" -ForegroundColor White
    Write-Host ""
    $choice = Read-Host "Nhap so lua chon [1-6] (mac dinh 1)"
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
        Write-Host "Dang truyen phat truc tiep log cua dich vu: $Service (Bam Ctrl+C de dung)..." -ForegroundColor Yellow
        docker compose logs -f --tail=100 $Service
    } else {
        Write-Host "Dang truyen phat truc tiep log cua tat ca dich vu (Bam Ctrl+C de dung)..." -ForegroundColor Yellow
        docker compose logs -f --tail=100
    }
} finally {
    Pop-Location
}
