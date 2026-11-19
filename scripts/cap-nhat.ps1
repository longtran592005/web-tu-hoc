[CmdletBinding()]
param(
    [switch]$NoBrowser
)

$Host.UI.RawUI.WindowTitle = "Cập nhật mã nguồn AI Learning Hub"
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   CẬP NHẬT MÃ NGUỒN VÀ TÁI XÂY DỰNG HỆ THỐNG" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
$backendDir = Join-Path $rootDir "ai-learning-hub-api"
$frontendDir = Join-Path $rootDir "tuhoc-opencode"

# 1. Git pull kho backend
Write-Host "[1/3] Đang kéo mã nguồn mới nhất cho Backend (ai-learning-hub-api)..." -ForegroundColor Yellow
if (Test-Path (Join-Path $backendDir ".git")) {
    Push-Location $backendDir
    try {
        git pull origin main
    } finally {
        Pop-Location
    }
} else {
    Write-Host "  -> Không tìm thấy thư mục .git trong backend, bỏ qua." -ForegroundColor Gray
}

# 2. Git pull kho frontend
Write-Host ""
Write-Host "[2/3] Đang kéo mã nguồn mới nhất cho Frontend (tuhoc-opencode)..." -ForegroundColor Yellow
if (Test-Path (Join-Path $frontendDir ".git")) {
    Push-Location $frontendDir
    try {
        git pull origin main
    } finally {
        Pop-Location
    }
} else {
    Write-Host "  -> Không tìm thấy thư mục .git trong frontend, bỏ qua." -ForegroundColor Gray
}

# 3. Tái xây dựng và khởi chạy
Write-Host ""
Write-Host "[3/3] Tái xây dựng image và khởi chạy lại dịch vụ..." -ForegroundColor Yellow
$chayArgs = @()
if ($NoBrowser) { $chayArgs += "-NoBrowser" }
& "$PSScriptRoot\chay-web.ps1" @chayArgs
