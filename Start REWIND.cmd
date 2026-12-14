@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>&1
if errorlevel 1 (
  py -3 -B server.py --open --port 0
) else (
  python -B server.py --open --port 0
)
if errorlevel 1 (
  echo REWIND needs Python 3.10 or newer. See README.md for setup.
  pause
)
