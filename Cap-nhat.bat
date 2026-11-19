@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\cap-nhat.ps1" %*
if %ERRORLEVEL% NEQ 0 pause
