@echo off
rem ==========================================================================
rem Project Gantt Board - install as a REAL Windows service (NSSM, portable)
rem Right click -> "Run as administrator".
rem Service name: ProjectGanttBoard   (visible in services.msc / sc query)
rem Stops and removes ALL old instances before installing, so an upgrade always
rem takes effect even if the old hidden launcher is still running.
rem ==========================================================================
setlocal
cd /d "%~dp0"
set "APPDIR=%~dp0"
if "%APPDIR:~-1%"=="\" set "APPDIR=%APPDIR:~0,-1%"
set "PORT=8080"
if exist "%~dp0port.txt" set /p PORT=<"%~dp0port.txt"

net session >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Administrator rights required. Right click this file and choose "Run as administrator".
  if not defined GANTT_NO_PAUSE pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. On Windows 7 install Node.js v12.22.12 and tick "Add to PATH".
  if not defined GANTT_NO_PAUSE pause
  exit /b 1
)
for /f "delims=" %%i in ('where node') do (
  set "NODE_BIN=%%i"
  goto :nodefound
)
:nodefound
echo %NODE_BIN%>"%~dp0node_path.txt"

set "NSSM=%~dp0vendor\nssm\win32\nssm.exe"
if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" set "NSSM=%~dp0vendor\nssm\win64\nssm.exe"
if defined PROCESSOR_ARCHITEW6432 set "NSSM=%~dp0vendor\nssm\win64\nssm.exe"
if not exist "%NSSM%" (
  echo [ERROR] NSSM not found: "%NSSM%"
  echo Please keep the vendor\nssm folder from the deployment package.
  if not defined GANTT_NO_PAUSE pause
  exit /b 1
)
if not exist "%~dp0logs" mkdir "%~dp0logs" >nul 2>&1
if not exist "%~dp0data" mkdir "%~dp0data" >nul 2>&1

echo.
echo === Step 1/4 : stop old instances (service / task / hidden launcher / node) ===
call "%~dp0stop-service.bat"
echo.
echo === Step 2/4 : remove legacy scheduled task and register Windows service ===
schtasks /Delete /TN "ProjectGanttBoard" /F >nul 2>&1
sc query ProjectGanttBoard >nul 2>&1
if not errorlevel 1 "%NSSM%" remove ProjectGanttBoard confirm >nul 2>&1

"%NSSM%" install ProjectGanttBoard "%NODE_BIN%"
if errorlevel 1 (
  echo [ERROR] Failed to create service. See message above.
  if not defined GANTT_NO_PAUSE pause
  exit /b 1
)
rem AppDirectory is set, so AppParameters can use a plain relative path (no quotes needed)
"%NSSM%" set ProjectGanttBoard AppDirectory "%APPDIR%" >nul
"%NSSM%" set ProjectGanttBoard AppParameters "server.js --port %PORT%" >nul
"%NSSM%" set ProjectGanttBoard DisplayName "Project Gantt Board - LAN Collaboration" >nul
"%NSSM%" set ProjectGanttBoard Description "LAN multi-user project gantt board (Node.js), managed by NSSM" >nul
"%NSSM%" set ProjectGanttBoard Start SERVICE_AUTO_START >nul
"%NSSM%" set ProjectGanttBoard AppStdout "%APPDIR%\logs\service.log" >nul
"%NSSM%" set ProjectGanttBoard AppStderr "%APPDIR%\logs\service.log" >nul
"%NSSM%" set ProjectGanttBoard AppRotateFiles 1 >nul
"%NSSM%" set ProjectGanttBoard AppRotateBytes 1048576 >nul
"%NSSM%" set ProjectGanttBoard AppRestartDelay 3000 >nul
"%NSSM%" set ProjectGanttBoard AppEnvironmentExtra GANTT_SERVICE=1 >nul
sc config ProjectGanttBoard start= auto >nul
sc failure ProjectGanttBoard reset= 86400 actions= restart/3000/restart/3000/restart/3000 >nul

echo.
echo === Step 3/4 : firewall rule for TCP %PORT% ===
netsh advfirewall firewall delete rule name="ProjectGanttBoard" >nul 2>&1
netsh advfirewall firewall add rule name="ProjectGanttBoard" dir=in action=allow protocol=TCP localport=%PORT% >nul
if errorlevel 1 echo [WARN] Firewall rule failed; allow TCP %PORT% manually.

echo.
echo === Step 4/4 : start service and verify ===
net start ProjectGanttBoard >nul 2>&1
ping -n 3 127.0.0.1 >nul 2>&1
sc query ProjectGanttBoard | findstr /i "RUNNING" >nul
if errorlevel 1 (
  echo [ERROR] Service did not reach RUNNING state. Check logs\service.log
  echo         (most likely port %PORT% is used by another application).
  if not defined GANTT_NO_PAUSE pause
  exit /b 1
)
netstat -ano | findstr /i /c:":%PORT% " | findstr /i "LISTENING" >nul
if errorlevel 1 echo [WARN] Port %PORT% is not listening yet; check logs\service.log

echo.
echo [OK] Windows service installed and running.
echo   Service name : ProjectGanttBoard   (services.msc / net stop|start ProjectGanttBoard)
echo   Port         : %PORT%   (edit port.txt and re-run to change)
echo   Program dir  : %APPDIR%
echo   Log file     : %APPDIR%\logs\service.log
echo   Data         : %APPDIR%\data\   (kept on upgrade)
echo   LAN address  : http://^<this-PC-IP^>:%PORT%
echo.
echo Version check (copy into browser):
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { (New-Object Net.WebClient).DownloadString('http://127.0.0.1:%PORT%/api/version') } catch { '  unable to query; check logs\service.log' }"
echo.
echo The page shows its build number in the top bar. Press Ctrl+F5 once on clients
echo to bypass browser cache after an upgrade.
echo Browser on Win7: Chrome 109 or Firefox 115 ESR (IE is not supported).
echo.
if not defined GANTT_NO_PAUSE pause
