[CmdletBinding()]
param()

$Host.UI.RawUI.WindowTitle = "Dừng AI Learning Hub"
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   DỪNG HỆ THỐNG AI LEARNING HUB (GIỮ NGUYÊN DỮ LIỆU)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
Push-Location $rootDir
try {
    Write-Host "Đang dừng an toàn tất cả container..." -ForegroundColor Yellow
    docker compose stop
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "[THÀNH CÔNG] Tất cả dịch vụ đã được dừng an toàn. Dữ liệu học tập và tài liệu được bảo toàn nguyên vẹn." -ForegroundColor Green
        Write-Host "Bạn có thể chạy lại bất cứ lúc nào bằng tệp Chay-web.bat" -ForegroundColor Cyan
    } else {
        Write-Host "[CẢNH BÁO] Có lỗi khi dừng dịch vụ." -ForegroundColor Red
    }
} finally {
    Pop-Location
}
Write-Host ""
