[CmdletBinding()]
param()

$Host.UI.RawUI.WindowTitle = "Dung AI Learning Hub"
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   DUNG HE THONG AI LEARNING HUB (GIU NGUYEN DU LIEU)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
Push-Location $rootDir
try {
    Write-Host "Dang dung an toan tat ca container..." -ForegroundColor Yellow
    docker compose stop
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "[THANH CONG] Tat ca dich vu da duoc dung an toan. Du lieu hoc tap va tai lieu duoc bao toan nguyen ven." -ForegroundColor Green
        Write-Host "Ban co the chay lai bat cu luc nao bang tep Chay-web.bat" -ForegroundColor Cyan
    } else {
        Write-Host "[CANH BAO] Co loi khi dung dich vu." -ForegroundColor Red
    }
} finally {
    Pop-Location
}
Write-Host ""
