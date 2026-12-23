@echo off
cd /d "%~dp0"
call npm ci && call npm test && call npm exec -- electron-builder --win nsis --x64 --publish never
if errorlevel 1 (pause & exit /b 1)
explorer dist
