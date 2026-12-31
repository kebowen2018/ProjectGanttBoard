@echo off
title 项目进度看板 · 一键部署
rem ==========================================================================
rem  项目进度看板 · 一键部署（Windows 7 / 10 / 11）
rem  用法：右键本文件，选择「以管理员身份运行」。
rem
rem  本脚本把原先分散的「停用 → 卸载 → 安装 → 启动 → 设为自启动」合并为一次执行：
rem    前置检查 → 调用 install-service.bat 完成全部安装动作 → 输出中文结果清单
rem  安装逻辑始终以 install-service.bat 为唯一来源，避免出现两套不一致的安装脚本；
rem  该文件原样保留，可作为排障时单独使用的工具，日常部署无需再单独运行它。
rem
rem  检查结果、安装关键步骤、访问地址与最终结论全部直接显示在本窗口，无需另开文件；
rem  同样的清单会存档到「部署结果.txt」，完整安装明细见 logs\install-detail.log。
rem  升级时只需替换 index.html、server.js 及本包内的资源文件，不要覆盖 data 目录
rem  和已修改过的 port.txt；重跑本脚本即可完成新版本切换。
rem  窗口保持：本脚本由「一键部署.bat」启动时不自动关闭（GANTT_KEEP_OPEN=1）；
rem  直接双击本文件时，三个结束分支都会在结尾等待按键（call :halt），不会闪退。
rem  install-service.bat 用独立的 cmd /c 子进程调用（并置 GANTT_NO_PAUSE=1），
rem  即使子脚本异常退出或卡在等待按键，父脚本也能继续输出结果清单。
rem  注意：本文件以 GBK 编码保存，以适配 Windows 7 中文命令行默认代码页。
rem ==========================================================================
setlocal
cd /d "%~dp0"
set "APPDIR=%~dp0"
if "%APPDIR:~-1%"=="\" set "APPDIR=%APPDIR:~0,-1%"
set "PORT=8080"
if exist "%~dp0port.txt" set /p PORT=<"%~dp0port.txt"
if not exist "%~dp0logs" mkdir "%~dp0logs" >nul 2>&1
set "RESULT=%~dp0部署结果.txt"
set "DETAIL=%~dp0logs\install-detail.log"
set "SVC=ProjectGanttBoard"
set "ALL_OK=1"

echo.
echo ==========================================================
echo   项目进度看板 · 一键部署
echo   一次完成：停用旧实例 → 卸载旧服务 → 安装并设为自启动
echo             → 防火墙放行 → 启动服务 → 校验版本
echo ==========================================================
echo.

> "%RESULT%" echo 项目进度看板 · 部署结果（与命令行窗口显示内容一致，仅作存档）
>>"%RESULT%" echo 执行时间：%DATE% %TIME%
>>"%RESULT%" echo 程序目录：%APPDIR%
>>"%RESULT%" echo 服务名称：%SVC%
>>"%RESULT%" echo 服务端口：%PORT%
>>"%RESULT%" echo.

echo 【检查 1/4】管理员权限
net session >nul 2>&1
if errorlevel 1 (
  echo   【失败】缺少管理员权限，请右键本文件选择「以管理员身份运行」。
  call :log "【失败】管理员权限检查未通过"
  goto :fail
)
echo   【正常】已具备管理员权限
call :log "【正常】管理员权限"

echo 【检查 2/4】Node.js 与安装文件
where node >nul 2>&1
if errorlevel 1 (
  echo   【失败】未找到 Node.js。Windows 7 请安装 v12.22.12 并勾选 Add to PATH。
  call :log "【失败】未找到 Node.js"
  goto :fail
)
for /f "delims=" %%i in ('where node') do set "NODE_BIN=%%i"
echo   【正常】Node.js：%NODE_BIN%
call :log "【正常】Node.js 路径：%NODE_BIN%"
if not exist "%~dp0install-service.bat" (
  echo   【失败】缺少 install-service.bat，部署包不完整。
  call :log "【失败】缺少 install-service.bat"
  goto :fail
)
if not exist "%~dp0server.js" (
  echo   【失败】缺少 server.js，部署包不完整。
  call :log "【失败】缺少 server.js"
  goto :fail
)
if not exist "%~dp0index.html" (
  echo   【失败】缺少 index.html，部署包不完整。
  call :log "【失败】缺少 index.html"
  goto :fail
)
echo   【正常】安装脚本、server.js、index.html 均存在
call :log "【正常】核心文件齐全"

echo 【检查 3/4】NSSM 服务封装程序
set "NSSM=%~dp0vendor\nssm\win32\nssm.exe"
if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" set "NSSM=%~dp0vendor\nssm\win64\nssm.exe"
if defined PROCESSOR_ARCHITEW6432 set "NSSM=%~dp0vendor\nssm\win64\nssm.exe"
if not exist "%NSSM%" (
  echo   【失败】未找到 NSSM：%NSSM%
  echo          请保留部署包中的 vendor\nssm 目录。
  call :log "【失败】未找到 NSSM"
  goto :fail
)
echo   【正常】NSSM：%NSSM%
call :log "【正常】NSSM 可用"

echo 【检查 4/4】端口配置
echo   【正常】使用端口 %PORT%，如需更换请修改 port.txt 后重跑本脚本
call :log "【正常】端口：%PORT%"

echo.
echo 【安装】正在停用旧实例并重新安装为自启动服务，请稍候…
set "GANTT_NO_PAUSE=1"
cmd /c ""%~dp0install-service.bat" > "%DETAIL%" 2>&1 < nul"
set "INSTALL_RC=%ERRORLEVEL%"
set "GANTT_NO_PAUSE="
call :res "  【安装】install-service.bat 返回码：%INSTALL_RC%"
call :log "【安装】install-service.bat 已执行，完整明细见 logs\install-detail.log"

echo.
echo ------- 安装过程关键步骤（直接显示在本窗口，无需另开文件）-------
>>"%RESULT%" echo.
>>"%RESULT%" echo ------- 安装过程完整明细（与下列窗口摘要对应）-------
if exist "%DETAIL%" type "%DETAIL%" >> "%RESULT%" 2>nul
if not exist "%DETAIL%" call :res "  【警告】未生成安装明细 logs\install-detail.log"
if exist "%DETAIL%" type "%DETAIL%"

echo.
echo ==================== 安装结果一览 ====================
call :res "------- 安装结果 -------"

sc query %SVC% | findstr /i "RUNNING" >nul 2>&1
if errorlevel 1 (
  call :res "  【失败】服务未处于 RUNNING 状态"
  set "ALL_OK=0"
) else (
  call :res "  【正常】服务状态：RUNNING"
)

sc qc %SVC% | findstr /i "AUTO_START" >nul 2>&1
if errorlevel 1 (
  call :res "  【警告】未检测到开机自启动，请在 services.msc 中检查启动类型"
  set "ALL_OK=0"
) else (
  call :res "  【正常】开机自启动：已启用"
)

netstat -ano | findstr /i /c:":%PORT% " | findstr /i "LISTENING" >nul 2>&1
if errorlevel 1 (
  call :res "  【失败】端口 %PORT% 未监听，通常是被其他程序占用"
  set "ALL_OK=0"
) else (
  call :res "  【正常】端口 %PORT%：正在监听"
)

set "VERSIONJSON="
set "VFILE=%APPDIR%\logs\version.tmp"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { (New-Object Net.WebClient).DownloadString('http://127.0.0.1:%PORT%/api/version') } catch { '' }" > "%VFILE%" 2>nul
if exist "%VFILE%" (
  set /p VERSIONJSON=<"%VFILE%"
  del "%VFILE%" >nul 2>&1
)
if not defined VERSIONJSON (
  call :res "  【警告】未能读取版本信息，请查看 logs\service.log"
) else (
  echo   【正常】版本接口：%VERSIONJSON%
  >>"%RESULT%" echo   【正常】版本接口：%VERSIONJSON%
)

echo.
call :res "------- 访问与路径信息 -------"
call :res "  服务名称  ：%SVC%     可在 services.msc 查看"
call :res "  访问地址  ：http://127.0.0.1:%PORT%"
call :res "  程序目录  ：%APPDIR%"
call :res "  数据目录  ：%APPDIR%\data     升级时请勿覆盖"
call :res "  服务日志  ：%APPDIR%\logs\service.log"
call :res "  安装明细  ：%DETAIL%"
call :res "  局域网地址（同事用「本机IP:端口」访问）："
set "FOUNDIP="
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
  set "IPADDR=%%a"
  call :trimip
)
if "%FOUNDIP%"=="" (
  call :res "     未读取到 IPv4 地址，请手动执行 ipconfig 查看"
)
echo.
echo   以上结果已完整显示在本窗口，无需另开文件；同一份清单存档于 %RESULT%
echo ======================================================

if "%ALL_OK%"=="0" (
  echo.
  call :res "【部署未完全成功】请根据上面的【失败】/【警告】项排查："
  echo   端口被占用 → netstat -ano ^| findstr ":%PORT% " 找到 PID 后处理，或改 port.txt 再重跑
  echo   服务未启动 → 查看 logs\service.log 与 logs\install-detail.log
  echo   页面仍是旧版 → 客户端按 Ctrl+F5 强制刷新；顶部版本号应与版本接口一致
  echo.
  call :halt
  exit /b 1
)

echo.
call :res "【部署成功】服务已安装、启动并设为开机自启动。"
echo   浏览器打开 http://127.0.0.1:%PORT% 即可使用。
echo   客户端首次访问或升级后请按一次 Ctrl+F5 绕过浏览器缓存。
echo   Windows 7 建议使用 Chrome 109 或 Firefox 115 ESR，不支持 IE。
echo.
  call :halt
exit /b 0

:fail
echo.
call :res "【部署中止】前置检查未通过，未对现有服务做任何修改。"
echo   详细排查提示见上方【失败】项，或查看 logs\install-detail.log
echo.
  call :halt
exit /b 1

:halt
if defined GANTT_KEEP_OPEN exit /b
echo   本窗口不会自动关闭；看完结果后按任意键才退出。
pause
exit /b

:trimip
set "IPADDR=%IPADDR: =%"
if "%IPADDR%"=="" exit /b
set "FOUNDIP=1"
call :res "     http://%IPADDR%:%PORT%"
exit /b

:log
>>"%RESULT%" echo %~1
exit /b

:res
echo %~1
>>"%RESULT%" echo %~1
exit /b
