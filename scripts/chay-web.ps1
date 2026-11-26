[CmdletBinding()]
param(
    [switch]$NoBrowser,
    [switch]$Yes
)

$Host.UI.RawUI.WindowTitle = "Khởi động AI Learning Hub"
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   AI LEARNING HUB - HE THONG TU HOC THONG MINH (EASY-RUN)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Kiem tra Docker Desktop
Write-Host "[1/5] Kiem tra Docker Desktop..." -ForegroundColor Yellow
$dockerReady = $false
try {
    $null = docker info --format '{{.ServerVersion}}' 2>$null
    if ($LASTEXITCODE -eq 0) {
        $dockerReady = $true
    }
} catch {
    $dockerReady = $false
}

if (-not $dockerReady) {
    Write-Host "Docker Desktop chua chay. Dang thu khoi dong Docker Desktop..." -ForegroundColor Yellow
    $dockerPaths = @(
        "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe",
        "C:\Program Files\Docker\Docker\Docker Desktop.exe",
        "$env:LOCALAPPDATA\Programs\Docker\Docker\Docker Desktop.exe"
    )
    $found = $false
    foreach ($p in $dockerPaths) {
        if (Test-Path $p) {
            Start-Process $p
            $found = $true
            break
        }
    }
    if (-not $found) {
        Write-Host "Khong tim thay Docker Desktop! Vui long cai dat va bat Docker Desktop truoc khi chay." -ForegroundColor Red
        if (-not $NoBrowser) { Read-Host "Bam Enter de thoat..." }
        exit 1
    }

    Write-Host "Dang cho Docker Desktop khoi dong hoan tat (co the mat 30-60 giay)..." -ForegroundColor Yellow
    $timeout = 90
    $waited = 0
    while ($waited -lt $timeout) {
        Start-Sleep -Seconds 3
        $waited += 3
        try {
            $null = docker info --format '{{.ServerVersion}}' 2>$null
            if ($LASTEXITCODE -eq 0) {
                $dockerReady = $true
                break
            }
        } catch {}
        Write-Host -NoNewline "."
    }
    Write-Host ""
    if (-not $dockerReady) {
        Write-Host "Docker Desktop mat qua nhieu thoi gian de khoi dong. Vui long kiem tra Docker Desktop roi thu lai." -ForegroundColor Red
        if (-not $NoBrowser) { Read-Host "Bam Enter de thoat..." }
        exit 1
    }
}
Write-Host "  -> Docker Desktop da san sang." -ForegroundColor Green

# 2. Kiem tra va tu sinh tep cau hinh .env neu thieu
Write-Host "[2/5] Kiem tra tep cau hinh moi truong (.env)..." -ForegroundColor Yellow
$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
$envPath = Join-Path $rootDir ".env"
if (-not (Test-Path $envPath)) {
    Write-Host "  -> Chua co tep .env, dang tu dong tao voi khoa bao mat ngau nhien..." -ForegroundColor Yellow
    $dbPass = -join ((65..90) + (97..122) + (48..57) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
    $secretKey = -join ((65..90) + (97..122) + (48..57) | Get-Random -Count 48 | ForEach-Object { [char]$_ })
    $envContent = @"
# ==========================================================
# CAU HINH HE THONG AI LEARNING HUB (TU DONG SINH)
# ==========================================================
ENVIRONMENT=development
POSTGRES_USER=alh_user
POSTGRES_PASSWORD=$dbPass
POSTGRES_DB=alh
SECRET_KEY=$secretKey
DEMO_PASSWORD=123456
WEB_PORT=3000

# Khoa API tri tue nhan tao (Tuy chon: OpenAI hoac Gemini)
OPENAI_API_KEY=
GEMINI_API_KEY=

# Khoa YouTube Data API v3 (Tuy chon: de xem thoi luong va playlist chinh xac)
YOUTUBE_API_KEY=
"@
    [System.IO.File]::WriteAllText($envPath, $envContent, [System.Text.Encoding]::UTF8)
    Write-Host "  -> Da tao .env thanh cong." -ForegroundColor Green
} else {
    Write-Host "  -> Tep .env da ton tai." -ForegroundColor Green
}

# 3. Khoi chay Docker Compose
$backendCommit = "dev"
$backendGit = Join-Path $rootDir "ai-learning-hub-api"
if (Test-Path (Join-Path $backendGit ".git")) {
    Push-Location $backendGit
    try {
        $backendCommit = (git rev-parse --short HEAD)
    } catch {}
    finally {
        Pop-Location
    }
}
$env:BUILD_COMMIT = $backendCommit
Write-Host "  -> Dang chay phien ban $backendCommit" -ForegroundColor Cyan
Write-Host "[3/5] Dang khoi chay he thong (docker compose up -d --build)..." -ForegroundColor Yellow
Push-Location $rootDir
try {
    docker compose -f docker-compose.yml up -d --build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Loi khi chay docker compose up!" -ForegroundColor Red
        if (-not $NoBrowser) { Read-Host "Bam Enter de thoat..." }
        exit $LASTEXITCODE
    }
} finally {
    Pop-Location
}

# 4. Cho moi container healthy
Write-Host "[4/5] Dang cho tat ca dich vu khoi dong va san sang (healthy)..." -ForegroundColor Yellow
$services = @("postgres_db", "redis_cache", "api", "worker", "web")
$maxWaitSec = 240
$elapsed = 0
$allHealthy = $false

while ($elapsed -lt $maxWaitSec) {
    Start-Sleep -Seconds 4
    $elapsed += 4
    Push-Location $rootDir
    $psOut = docker compose ps --format "{{.Service}}: {{.Health}}" 2>$null
    Pop-Location
    
    $healthyCount = 0
    foreach ($svc in $services) {
        if ($psOut -match "${svc}:\s+healthy") {
            $healthyCount++
        }
    }
    
    if ($healthyCount -eq $services.Count) {
        $allHealthy = $true
        break
    }
    Write-Host "  -> Da san sang $healthyCount/$($services.Count) dich vu... ($elapsed giay)" -ForegroundColor Gray
}

if (-not $allHealthy) {
    Write-Host "CANH BAO: Mot so dich vu chua dat trang thai healthy sau $maxWaitSec giay." -ForegroundColor Yellow
    Write-Host "Trang thai hien tai:"
    Push-Location $rootDir
    docker compose ps
    Pop-Location
} else {
    Write-Host "  -> Tat ca dich vu da san sang va healthy!" -ForegroundColor Green
}

# 5. Thong bao ket qua va mo trinh duyet
Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "   HE THONG DA KHOI CHAY THANH CONG!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Dia chi truy cap Web:    http://localhost:3000" -ForegroundColor Cyan
Write-Host "  Dia chi du phong:       http://127.0.0.1:3000" -ForegroundColor Cyan
Write-Host "  Tai lieu API (Swagger): http://localhost:3000/docs" -ForegroundColor Gray
Write-Host ""
Write-Host "  TAI KHOAN DUNG THU (Mat khau chung: 123456):" -ForegroundColor White
Write-Host "    - Sinh vien:       2300273   (Tran Van Long - Khoa DH12)" -ForegroundColor White
Write-Host "    - Giang vien:      GV0219    (TS. Nguyen Thi Hong Nhung - BM CNTT)" -ForegroundColor White
Write-Host "    - Quan tri vien:   AD0001    (Le Quoc Bao - Quan tri he thong)" -ForegroundColor White
Write-Host ""
Write-Host "  Cac lenh dieu khien co san tai thu muc goc:" -ForegroundColor Gray
Write-Host "    - Dung-web.bat       : Dung he thong an toan (giu du lieu)" -ForegroundColor Gray
Write-Host "    - Reset-du-lieu.bat  : Xoa va nap lai du lieu mau tu dau" -ForegroundColor Gray
Write-Host "    - Xem-log.bat        : Xem log chi tiet tung dich vu" -ForegroundColor Gray
Write-Host "    - Cap-nhat.bat       : Keo ma nguon moi nhat va build lai" -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Green
Write-Host ""

if (-not $NoBrowser) {
    Write-Host "Dang mo trinh duyet toi http://localhost:3000..." -ForegroundColor Yellow
    Start-Process "http://localhost:3000"
}
