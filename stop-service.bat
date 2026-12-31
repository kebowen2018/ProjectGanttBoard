@echo off
rem ==========================================================================
rem Stop EVERY running instance of this application (service / scheduled task /
rem hidden VBS launcher / node.exe). Data files are NEVER touched.
rem Called by install-service.bat, install-autostart.bat, uninstall-service.bat.
rem ==========================================================================
setlocal
cd /d "%~dp0"
set "APPDIR=%~dp0"
if "%APPDIR:~-1%"=="\" set "APPDIR=%APPDIR:~0,-1%"
set "PORT=8080"
if exist "%~dp0port.txt" set /p PORT=<"%~dp0port.txt"

echo [1/5] Stopping Windows service ...
sc query ProjectGanttBoard >nul 2>&1
if not errorlevel 1 (
  net stop ProjectGanttBoard >nul 2>&1
  if exist "%~dp0vendor\nssm\win64\nssm.exe" "%~dp0vendor\nssm\win64\nssm.exe" stop ProjectGanttBoard confirm >nul 2>&1
  if exist "%~dp0vendor\nssm\win32\nssm.exe" "%~dp0vendor\nssm\win32\nssm.exe" stop ProjectGanttBoard confirm >nul 2>&1
)

echo [2/5] Stopping scheduled task ...
schtasks /End /TN "ProjectGanttBoard" >nul 2>&1

echo [3/5] Creating stop flag for the hidden VBS launcher ...
echo stop>"%~dp0stop.flag"

echo [4/5] Killing leftover wscript.exe / node.exe of THIS folder ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d='%APPDIR%'; Get-WmiObject Win32_Process | Where-Object { $_.CommandLine -and ( ($_.Name -eq 'wscript.exe' -and $_.CommandLine -like '*start-hidden.vbs*') -or ($_.Name -eq 'node.exe' -and $_.CommandLine -like ('*'+$d+'*') -and $_.CommandLine -like '*server.js*') ) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; Write-Host ('  stopped PID ' + $_.ProcessId) }"

ping -n 2 127.0.0.1 >nul 2>&1
if exist "%~dp0stop.flag" del "%~dp0stop.flag" >nul 2>&1
if exist "%~dp0data\server.pid" del "%~dp0data\server.pid" >nul 2>&1

echo [5/5] Checking port %PORT% ...
netstat -ano | findstr /i /c:":%PORT% " | findstr /i "LISTENING" >nul
if errorlevel 1 (
  echo       OK - port %PORT% is free.
) else (
  echo       WARN - port %PORT% still occupied by another application.
  echo       Edit port.txt to use a different port, then run install-service.bat again.
)
exit /b 0
