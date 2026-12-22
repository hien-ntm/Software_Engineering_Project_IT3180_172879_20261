@echo off
cd /d "%~dp0"
setlocal
set "STUDY_DATA=%CD%\demo-data"
set "PORT=5175"
set "MINI_DEMO=1"
call start.bat
endlocal
