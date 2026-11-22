[CmdletBinding()]
param(
    [switch]$NoBrowser,
    [switch]$Yes
)

$Host.UI.RawUI.WindowTitle = "Khoi phuc du lieu goc AI Learning Hub"
Write-Host "==========================================================" -ForegroundColor Red
Write-Host "   CANH BAO: KHOI PHUC VA DAT LAI TOAN BO DU LIEU GOC" -ForegroundColor Red
Write-Host "==========================================================" -ForegroundColor Red
Write-Host ""
Write-Host "Thao tac nay se XOA TOAN BO du lieu nguoi dung, bai lam, lich su hoi thoai" -ForegroundColor Yellow
Write-Host "va nap lai kho du lieu demo ban dau (28 tai lieu, 19 bo the, 80 binh chon...)." -ForegroundColor Yellow
Write-Host ""

if (-not $Yes) {
    $confirm = Read-Host "Ban co chac chan muon xoa toan bo va dat lai du lieu? (nhap 'y' hoac 'yes' de xac nhan)"
    if ($confirm -ne 'y' -and $confirm -ne 'yes') {
        Write-Host "Da huy thao tac. Du lieu hien tai khong thay doi." -ForegroundColor Green
        exit 0
    }
}

$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
Push-Location $rootDir
try {
    Write-Host ""
    Write-Host "[1/3] Dang dung he thong va xoa cac volume du lieu cu (docker compose down -v)..." -ForegroundColor Yellow
    docker compose down -v
    
    Write-Host ""
    Write-Host "[2/3] Dang khoi chay va nap lai du lieu mau sach tu dau..." -ForegroundColor Yellow
    if ($NoBrowser) {
        & "$PSScriptRoot\chay-web.ps1" -NoBrowser
    } else {
        & "$PSScriptRoot\chay-web.ps1"
    }
} finally {
    Pop-Location
}
