[CmdletBinding()]
param(
    [switch]$NoBrowser,
    [switch]$Yes
)

$Host.UI.RawUI.WindowTitle = "Khôi phục dữ liệu gốc AI Learning Hub"
Write-Host "==========================================================" -ForegroundColor Red
Write-Host "   CẢNH BÁO: KHÔI PHỤC VÀ ĐẶT LẠI TOÀN BỘ DỮ LIỆU GỐC" -ForegroundColor Red
Write-Host "==========================================================" -ForegroundColor Red
Write-Host ""
Write-Host "Thao tác này sẽ XÓA TOÀN BỘ dữ liệu người dùng, bài làm, lịch sử hội thoại" -ForegroundColor Yellow
Write-Host "và nạp lại kho dữ liệu demo ban đầu (28 tài liệu, 19 bộ thẻ, 80 bình chọn...)." -ForegroundColor Yellow
Write-Host ""

if (-not $Yes) {
    $confirm = Read-Host "Bạn có chắc chắn muốn xóa toàn bộ và đặt lại dữ liệu? (nhập 'y' hoặc 'yes' để xác nhận)"
    if ($confirm -ne 'y' -and $confirm -ne 'yes') {
        Write-Host "Đã hủy thao tác. Dữ liệu hiện tại không thay đổi." -ForegroundColor Green
        exit 0
    }
}

$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
Push-Location $rootDir
try {
    Write-Host ""
    Write-Host "[1/3] Đang dừng hệ thống và xóa các volume dữ liệu cũ (docker compose down -v)..." -ForegroundColor Yellow
    docker compose down -v
    
    Write-Host ""
    Write-Host "[2/3] Đang khởi chạy và nạp lại dữ liệu mẫu sạch từ đầu..." -ForegroundColor Yellow
    $chayArgs = @()
    if ($NoBrowser) { $chayArgs += "-NoBrowser" }
    & "$PSScriptRoot\chay-web.ps1" @chayArgs
} finally {
    Pop-Location
}
