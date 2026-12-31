@echo off
rem Foreground start for troubleshooting (shows log, Ctrl+C stops).
rem For production use install-service.bat (real Windows service).
setlocal
cd /d "%~dp0"
set "PORT=8080"
if exist "%~dp0port.txt" (
  set /p PORT=<"%~dp0port.txt"
)
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. On Windows 7 install Node.js v12.22.12 and add to PATH.
  pause
  exit /b 1
)
netstat -ano | findstr /i /c:":%PORT% " | findstr /i "LISTENING" >nul
if not errorlevel 1 (
  echo [WARN] Port %PORT% is already in use. Run stop-service.bat first, or change port.txt.
  echo        Otherwise the service will fail with EADDRINUSE.
  echo.
)
echo Starting Project Gantt Board on port %PORT% ...
echo Data dir: "%~dp0data\"
node "%~dp0server.js" --port %PORT%
if errorlevel 1 (
  echo [ERROR] Server stopped. Check the message above.
  pause
)
