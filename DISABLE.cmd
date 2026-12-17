@echo off
setlocal
where py >nul 2>nul
if errorlevel 1 (
  python "%~dp0installer.py" disable %*
) else (
  py -3 "%~dp0installer.py" disable %*
)
if errorlevel 1 echo Operation failed. See the error above.
pause
