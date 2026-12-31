项目进度看板 3.8.6-service 部署包
========================================================

【首次安装（一次完成）】
1. 安装 Node.js：Windows 7 用 v12.22.12，安装时勾选 Add to PATH。
2. 把本包解压到固定目录，例如 D:\ProjectGanttBoard。
3. 右键 一键部署.bat（推荐；或 deploy.bat，两者执行同一套部署）→「以管理员身份运行」。
   一次完成：停用旧实例 → 卸载旧服务 → 安装 NSSM 服务 → 设为开机自启动
            → 防火墙放行 → 启动服务 → 校验版本。
   一键部署.bat 用 cmd /k 托底，部署结束或中途出错窗口都不会自动关闭。
4. 检查清单、安装关键步骤、访问地址与最终结论全部直接显示在命令行窗口，
   无需再另开文件；同一份清单存档到 部署结果.txt，完整明细在 logs\install-detail.log，
   运行日志在 logs\service.log。
5. 浏览器打开 http://127.0.0.1:8080，同事用 http://本机IP:8080 访问。
   服务名 ProjectGanttBoard，可在 services.msc 查看；端口由 port.txt 配置。

【升级（重要）】
只替换 index.html、server.js、config.json、manual.pdf、deploy.bat 等程序文件，
不要覆盖 data 目录与已改过的 port.txt；新包若带 auth.json，已配过角色表的部署也不要覆盖它。
再跑一次 一键部署.bat。客户端按 Ctrl+F5，页面顶部显示「版本 3.8.6-service」即为生效。
需要回退旧版本时，见「更新说明.txt」里的历史版本包与覆盖步骤。

【本版调整（3.8.6）】
1. 修复部署到「正在停用旧实例并重新安装」之后脚本提前结束的问题：
   deploy.bat 改用独立的 cmd /c 子进程调用 install-service.bat，
   并显示返回码；子脚本异常退出也会继续输出安装结果与校验清单。
2. install-service.bat 的 pause 增加 GANTT_NO_PAUSE 判断，由 deploy.bat
   调用时不再等待按键；单独运行 install-service.bat 仍按任意键退出。
3. 安装明细 logs\install-detail.log 全文直接显示在窗口，便于定位
   安装到哪一步，不必另开文件。
4. 页面帮助、PDF 手册 v3.8.6、README 同步更新。

【3.8.5 变更回顾】
1. 一键部署.bat 改为「永不自动关闭」入口：用 cmd /k 运行 deploy.bat，
   部署成功、未完全成功、前置检查失败或中途异常退出，窗口都停在结果上，
   只有手动关闭窗口或输入 exit 才退出。
2. deploy.bat 仍是真正的部署脚本，可单独运行（结束时按任意键退出）；
   三个结束分支统一收口到 :halt，提示文案不变。
3. 新安装与升级都建议直接运行 一键部署.bat（deploy.bat 为 ASCII 备用名）。
4. 帮助面板、PDF 手册 v3.8.5、README 同步更新。

【历史版本】
3.8.5  一键部署.bat 改为 cmd /k 永不自动关闭入口；deploy.bat 结束分支
       统一 call :halt。
3.8.4  默认配置更新为 authMode=loose 与指定 auth.json 角色表；一键部署
       版本检查改为临时文件读取，修复 Win7 下脚本中断。
3.8.3  纯展示图例禁止点击光标、选择模式按钮改名「选择模式：单选 / 多选」。
3.8.2  甘特控件紧贴日期表头上方不另起行、单选开关归筛选行右端、
       图例按方案 A 精简（◆/★ 释义并入筛选复选框）。
3.8.1  甘特控件独立操作行、纯展示图例光标、说明文件改 UTF-8 BOM。
3.8.0  一键部署结果窗口展示、顶栏精简、偏好收纳、默认成员视角修复、
       成员视角全屏化、建立 Git 版本留痕。
更早   3.7 权限体系 / 3.6 抓手与帮助三件套 / 3.5 插入顺序修复等，
       详见 CHANGELOG.md 与 更新说明.txt。

【文件说明】
index.html / server.js   前后端主程序（零第三方后端依赖）
config.json              全局只读配置（selectMode、tourEnabled、timezone、authMode），改后重启生效
auth.json                角色表（仅 authMode=loose/strict 时生效），改后可热加载，不参与同步
                         可用 defaultView 指定角色默认视图（gantt/member），hiddenViews 隐藏入口
manual.pdf               离线中文使用手册（帮助面板里也可下载）
更新说明.txt             版本变更记录与回退步骤（UTF-8 带 BOM，记事本/预览均可看）
一键部署.bat             推荐入口：cmd /k 运行 deploy.bat，窗口永不自动关闭
deploy.bat               实际部署脚本（ASCII 备用名，可单独运行，结束按任意键退出）
install-service.bat      安装细节实现，由一键部署脚本调用；也可单独排障
stop-service.bat         精确停止旧实例；uninstall-service.bat 卸载服务
port.txt                 端口配置，默认 8080
vendor\                  SheetJS 与 NSSM（win32/win64）
data\                    数据目录：每个项目一个 p_<ID> 子目录，升级时保留

【常见问题】
页面还是旧版：Ctrl+F5；看顶部版本号与 /api/version，仍不对则重跑 一键部署.bat。
端口被占用：netstat -ano 查 PID，或改 port.txt 后重跑 一键部署.bat。
中文文件名乱码：请用 deploy.bat（ASCII 备用名），部署动作完全相同。
权限模式：config.json 的 authMode 可为 off / loose / strict，本包默认 loose；
          按昵称查 auth.json 的 roles，未列出的昵称走 defaultRole。改完重跑 deploy.bat 生效。
          本包 auth.json 为 admin→admin、boss→viewer、defaultRole→manager；
          正式使用前务必先把实际成员填进 roles，否则未列出的昵称都按 defaultRole 处理。
按钮不见了：看「偏好」里的当前权限，昵称需与 auth.json 一致；管理员改完点「管理 - 重新载入权限」。
默认成员视角没生效：确认 defaultView 写的是该昵称实际命中的角色（没写进 roles 的人用 defaultRole），
          且 hiddenViews 没把该视图入口藏起来；冲突时以 defaultView 为准。
日志时间差 8 小时：按本机时区显示；若需统一口径，改 config.json 的 timezone 后重启服务。
浏览器：Win7 用 Chrome 109 或 Firefox 115 ESR，不支持 IE。
