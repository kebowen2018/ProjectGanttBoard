@echo off
rem ==========================================================================
rem Project Gantt Board - FULL uninstall (right click -> Run as administrator)
rem Removes Windows service, scheduled task, hidden launcher, node process and
rem firewall rule. The data folder is KEPT.
rem After this script the web page will NO LONGER be reachable.
rem ==========================================================================
setlocal
cd /d "%~dp0"

net session >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Administrator rights required. Right click -> "Run as administrator".
  pause
  exit /b 1
)

set "NSSM=%~dp0vendor\nssm\win32\nssm.exe"
if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" set "NSSM=%~dp0vendor\nssm\win64\nssm.exe"
if defined PROCESSOR_ARCHITEW6432 set "NSSM=%~dp0vendor\nssm\win64\nssm.exe"

echo === Stop all running instances ===
call "%~dp0stop-service.bat"

echo.
echo === Remove service / task / firewall rule ===
sc query ProjectGanttBoard >nul 2>&1
if not errorlevel 1 (
  if exist "%NSSM%" "%NSSM%" remove ProjectGanttBoard confirm >nul 2>&1
  if errorlevel 1 sc delete ProjectGanttBoard >nul 2>&1
)
schtasks /Delete /TN "ProjectGanttBoard" /F >nul 2>&1
netsh advfirewall firewall delete rule name="ProjectGanttBoard" >nul 2>&1
if exist "%~dp0node_path.txt" del "%~dp0node_path.txt" >nul 2>&1
if exist "%~dp0stop.flag" del "%~dp0stop.flag" >nul 2>&1

echo.
sc query ProjectGanttBoard >nul 2>&1
if errorlevel 1 ( echo [OK] Service removed. ) else ( echo [WARN] Service still listed; reboot may be needed. )
echo [OK] Scheduled task, hidden launcher, node process and firewall rule removed.
echo [OK] Web page is no longer reachable. Data kept in "%~dp0data\".
echo.
echo To reinstall: run install-service.bat as administrator.
pause
