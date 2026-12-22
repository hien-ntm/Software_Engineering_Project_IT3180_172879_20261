@echo off
setlocal
cd /d "%~dp0"
if exist "E:\nodejs\node-v22.24.0-win-x64\node.exe" set "PATH=E:\nodejs\node-v22.24.0-win-x64;%PATH%"
if not exist node_modules call npm.cmd ci
if errorlevel 1 goto fail
if not exist dist\index.html call npm.cmd run build
if errorlevel 1 goto fail
if not defined PORT set "PORT=5174"
node launch.mjs
if not errorlevel 1 exit /b 0
:fail
pause
