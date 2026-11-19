@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\chay-web.ps1" %*
if errorlevel 1 (
    echo.
    echo [LỖI] Có lỗi xảy ra trong quá trình khởi động.
    pause
)
