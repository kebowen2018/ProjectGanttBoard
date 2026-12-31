@echo off
rem ==========================================================================
rem FALLBACK installer: Scheduled Task instead of a real Windows service.
rem Recommended: install-service.bat (real service, NSSM).
rem Use this only if NSSM is blocked by security software.
rem Right click -> "Run as administrator".
rem ==========================================================================
setlocal
cd /d "%~dp0"
set "PORT=8080"
if exist "%~dp0port.txt" set /p PORT=<"%~dp0port.txt"

net session >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Administrator rights required. Right click -> "Run as administrator".
  pause
  exit /b 1
)
where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. On Windows 7 install Node.js v12.22.12 and tick "Add to PATH".
  pause
  exit /b 1
)
for /f "delims=" %%i in ('where node') do (
  echo %%i>"%~dp0node_path.txt"
  goto :nodefound
)
:nodefound

echo === Stop old instances first (fixes "upgrade did not take effect") ===
call "%~dp0stop-service.bat"
sc query ProjectGanttBoard >nul 2>&1
if not errorlevel 1 (
  if exist "%~dp0vendor\nssm\win64\nssm.exe" "%~dp0vendor\nssm\win64\nssm.exe" remove ProjectGanttBoard confirm >nul 2>&1
  if exist "%~dp0vendor\nssm\win32\nssm.exe" "%~dp0vendor\nssm\win32\nssm.exe" remove ProjectGanttBoard confirm >nul 2>&1
)
schtasks /Delete /TN "ProjectGanttBoard" /F >nul 2>&1

schtasks /Create /TN "ProjectGanttBoard" /TR "wscript.exe \"%~dp0start-hidden.vbs\"" /SC ONSTART /RU SYSTEM /RL HIGHEST /F
if errorlevel 1 (
  echo [ERROR] Failed to create scheduled task. Run as Administrator.
  pause
  exit /b 1
)
netsh advfirewall firewall delete rule name="ProjectGanttBoard" >nul 2>&1
netsh advfirewall firewall add rule name="ProjectGanttBoard" dir=in action=allow protocol=TCP localport=%PORT% >nul
if errorlevel 1 echo [WARN] Firewall rule failed; allow TCP %PORT% manually.

schtasks /Run /TN "ProjectGanttBoard" >nul
ping -n 3 127.0.0.1 >nul 2>&1
netstat -ano | findstr /i /c:":%PORT% " | findstr /i "LISTENING" >nul
if errorlevel 1 echo [WARN] Port %PORT% not listening; run start.bat to see the error.

echo.
echo [OK] Autostart task installed and started (fallback mode).
echo Port: %PORT%   (edit port.txt and re-run to change)
echo LAN address: http://^<this-PC-IP^>:%PORT%
echo Data: "%~dp0data\"
echo To remove completely, run uninstall-service.bat as administrator.
echo Browser on Win7: Chrome 109 or Firefox 115 ESR (IE is not supported).
pause
