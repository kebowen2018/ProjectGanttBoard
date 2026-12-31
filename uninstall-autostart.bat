@echo off
rem Compatibility entry: full uninstall is now handled by uninstall-service.bat
rem (the old version only deleted the scheduled task and left node.exe running).
call "%~dp0uninstall-service.bat"
