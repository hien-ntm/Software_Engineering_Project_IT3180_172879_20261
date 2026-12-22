@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
    echo [LOI] Khong tim thay Node.js trong PATH. Vui long cai dat Node.js >= 22 va thu lai.
    goto fail
)

if not exist node_modules call npm.cmd ci
if errorlevel 1 goto fail

if not exist dist\index.html call npm.cmd run build
if errorlevel 1 goto fail

if not defined PORT set "PORT=5174"
node launch.mjs
if not errorlevel 1 exit /b 0

:fail
pause
exit /b 1
