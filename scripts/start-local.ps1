# ==============================================================================
# Script khởi chạy toàn bộ hệ thống TuHoc cục bộ trong một lệnh (B-FAST.2)
# ==============================================================================
# Yêu cầu môi trường:
# - Docker Desktop đang chạy
# - Node.js 20+ và npm/npx
# - Python 3.11+
# ==============================================================================
param(
    [switch]$SkipFrontendServer,
    [switch]$Dev
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$WorkspaceRoot = Split-Path -Parent $ScriptDir
$BackendDir = Join-Path $WorkspaceRoot "ai-learning-hub-api"
$FrontendDir = Join-Path $WorkspaceRoot "tuhoc-opencode"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " [1/4] KHOI DONG BACKEND DOCKER COMPOSE" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Push-Location $BackendDir
try {
    docker compose up -d
} finally {
    Pop-Location
}

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host " [2/4] CHO BACKEND SAN SANG (HEALTH CHECK)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
$BackendUrl = "http://localhost:8080/health"
$MaxAttempts = 30
$Attempt = 0
$BackendHealthy = $false

while ($Attempt -lt $MaxAttempts) {
    $Attempt++
    try {
        $response = Invoke-RestMethod -Uri $BackendUrl -Method Get -TimeoutSec 3 -ErrorAction SilentlyContinue
        if ($response -and $response.status -eq "ok") {
            $BackendHealthy = $true
            Write-Host "-> Backend da san sang! (HTTP 200 OK)" -ForegroundColor Green
            break
        }
    } catch {
        # cho backend khoi dong
    }
    Write-Host "   Dang cho backend alh_api khoi dong... ($Attempt/$MaxAttempts)" -ForegroundColor Yellow
    Start-Sleep -Seconds 2
}

if (-not $BackendHealthy) {
    Write-Host "[CANH BAO] Khong the ket noi toi $BackendUrl sau $MaxAttempts lan thu." -ForegroundColor Yellow
    Write-Host "Vui long kiem tra bang: docker compose ps" -ForegroundColor Yellow
}

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host " [3/4] SEED DU LIEU DEMO MAU (CNTT / TBU)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Push-Location $BackendDir
try {
    # Dong bo ma nguon moi nhat tu host vao container truoc khi seed
    try {
        docker cp "$BackendDir/app" "alh_api:/app/"
        docker cp "$BackendDir/scripts" "alh_api:/app/"
        docker cp "$BackendDir/app" "alh_worker:/app/"
        docker cp "$BackendDir/scripts" "alh_worker:/app/"
        docker restart alh_api alh_worker | Out-Null
        Start-Sleep -Seconds 3
    } catch { }

    $seeded = $false
    try {
        docker compose exec -T api python scripts/seed.py
        docker compose exec -T api python scripts/seed_sample_bfast.py
        $seeded = $true
        Write-Host "-> Da seed du lieu mau thanh cong qua container alh_api!" -ForegroundColor Green
    } catch {
        # Fallback sang python tren may host neu co
        $PythonExe = "python"
        if (Test-Path ".\.venv\Scripts\python.exe") {
            $PythonExe = ".\.venv\Scripts\python.exe"
        }
        & $PythonExe scripts/seed.py
        & $PythonExe scripts/seed_sample_bfast.py
        Write-Host "-> Da seed du lieu mau thanh cong qua host python!" -ForegroundColor Green
    }
} catch {
    Write-Host "   Seed du lieu gap loi: $_" -ForegroundColor Yellow
} finally {
    Pop-Location
}

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host " [4/4] KHOI DONG FRONTEND (CHE DO REAL BACKEND)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   NEXT_PUBLIC_USE_MOCK=false" -ForegroundColor White
Write-Host "   NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1" -ForegroundColor White
Write-Host "`n----------------------------------------------------------" -ForegroundColor Green
Write-Host " HE THONG TUHOC SAN SANG TRAI NGHIEM:" -ForegroundColor Green
Write-Host " - Frontend: http://localhost:3000" -ForegroundColor Green
Write-Host " - Backend API: http://localhost:8080/api/v1" -ForegroundColor Green
Write-Host " - API Docs: http://localhost:8080/docs" -ForegroundColor Green
Write-Host "----------------------------------------------------------" -ForegroundColor Green
Write-Host "`nBANG TAI KHOAN DEMO (Mau khao sat TBU):" -ForegroundColor White
Write-Host " --------------------------------------------------------------------------------" -ForegroundColor White
Write-Host " | Vai tro       | Ma tai khoan | Mat khau demo | Ho ten / Don vi" -ForegroundColor White
Write-Host " --------------------------------------------------------------------------------" -ForegroundColor White
Write-Host " | Sinh vien     | 2300273      | 123456        | Tran Van Long (DH12-CNTT - K12)" -ForegroundColor White
Write-Host " | Giang vien    | GV0219       | 123456        | TS. Nguyen Thi Hong Nhung (Bo mon KHMT)" -ForegroundColor White
Write-Host " | Giang vien    | GV0345       | 123456        | ThS. Dang Van Kien (Bo mon KTMT)" -ForegroundColor White
Write-Host " | Quan tri vien | AD0001       | 123456        | Le Quoc Bao (Quan tri he thong)" -ForegroundColor White
Write-Host " --------------------------------------------------------------------------------" -ForegroundColor White
Write-Host " * Luu y: Mat khau demo (123456) chi su dung cho moi truong phat trien (dev/test).`n" -ForegroundColor Yellow

if (-not $SkipFrontendServer) {
    Push-Location $FrontendDir
    try {
        $env:NEXT_PUBLIC_USE_MOCK = "false"
        $env:NEXT_PUBLIC_API_URL = "http://localhost:8080/api/v1"
        if ($Dev) {
            Write-Host "   Khoi chay o che do DEV (Hot Module Replacement)..." -ForegroundColor Yellow
            npm run dev
        } else {
            Write-Host "   Khoi chay o che do PRODUCTION (serve:prod - toi uu hieu nang)..." -ForegroundColor Green
            npm run serve:prod
        }
    } finally {
        Pop-Location
    }
} else {
    Write-Host "   [-SkipFrontendServer] Bo qua khoi chay frontend server dev.`n" -ForegroundColor Cyan
}

