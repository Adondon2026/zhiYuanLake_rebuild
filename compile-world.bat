@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 tools\serve.py --open --compile
) else (
  python tools\serve.py --open --compile
)
if errorlevel 1 (
  echo.
  echo Launch failed. Check Python 3, required assets and port 8000.
  pause
  exit /b 1
)
