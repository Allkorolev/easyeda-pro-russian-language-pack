@echo off
setlocal
where py >nul 2>nul
if errorlevel 1 (
  python "%~dp0installer.py" install %*
) else (
  py -3 "%~dp0installer.py" install %*
)
if errorlevel 1 echo Operation failed. See the error above.
pause
