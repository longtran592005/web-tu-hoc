[CmdletBinding()]
param(
    [switch]$NoBrowser
)

$Host.UI.RawUI.WindowTitle = "Cap nhat ma nguon AI Learning Hub"
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   CAP NHAT MA NGUON VA TAI XAY DUNG HE THONG" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
$backendDir = Join-Path $rootDir "ai-learning-hub-api"
$frontendDir = Join-Path $rootDir "tuhoc-opencode"

# 1. Git pull kho backend
Write-Host "[1/3] Dang keo ma nguon moi nhat cho Backend (ai-learning-hub-api)..." -ForegroundColor Yellow
if (Test-Path (Join-Path $backendDir ".git")) {
    Push-Location $backendDir
    try {
        git pull origin main
    } finally {
        Pop-Location
    }
} else {
    Write-Host "  -> Khong tim thay thu muc .git trong backend, bo qua." -ForegroundColor Gray
}

# 2. Git pull kho frontend
Write-Host ""
Write-Host "[2/3] Dang keo ma nguon moi nhat cho Frontend (tuhoc-opencode)..." -ForegroundColor Yellow
if (Test-Path (Join-Path $frontendDir ".git")) {
    Push-Location $frontendDir
    try {
        git pull origin main
    } finally {
        Pop-Location
    }
} else {
    Write-Host "  -> Khong tim thay thu muc .git trong frontend, bo qua." -ForegroundColor Gray
}

# 3. Tai xay dung va khoi chay
Write-Host ""
Write-Host "[3/3] Tai xay dung image va khoi chay lai dich vu..." -ForegroundColor Yellow
$backendCommit = "dev"
if (Test-Path (Join-Path $backendDir ".git")) {
    Push-Location $backendDir
    try {
        $backendCommit = (git rev-parse --short HEAD)
    } catch {}
    finally {
        Pop-Location
    }
}
Write-Host "  -> Dang chay phien ban: $backendCommit" -ForegroundColor Cyan
$env:BUILD_COMMIT = $backendCommit
if ($NoBrowser) {
    & "$PSScriptRoot\chay-web.ps1" -NoBrowser
} else {
    & "$PSScriptRoot\chay-web.ps1"
}
