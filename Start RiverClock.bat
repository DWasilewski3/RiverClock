@echo off
cd /d "%~dp0"
where py >nul 2>&1 && (
  py -3 setup\server.py
  goto :eof
)
where python >nul 2>&1 && (
  python setup\server.py
  goto :eof
)
echo Python 3 is required. Install it from https://www.python.org/downloads/
pause
