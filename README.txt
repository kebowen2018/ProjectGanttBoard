项目进度看板 3.8.4-service 部署包
========================================================

【首次安装（一次完成）】
1. 安装 Node.js：Windows 7 用 v12.22.12，安装时勾选 Add to PATH。
2. 把本包解压到固定目录，例如 D:\ProjectGanttBoard。
3. 右键 deploy.bat（或 一键部署.bat，两者相同）→「以管理员身份运行」。
   一次完成：停用旧实例 → 卸载旧服务 → 安装 NSSM 服务 → 设为开机自启动
            → 防火墙放行 → 启动服务 → 校验版本。
4. 检查清单、安装关键步骤、访问地址与最终结论全部直接显示在命令行窗口，
   无需再另开文件；同一份清单存档到 部署结果.txt，完整明细在 logs\install-detail.log，
   运行日志在 logs\service.log。
5. 浏览器打开 http://127.0.0.1:8080，同事用 http://本机IP:8080 访问。
   服务名 ProjectGanttBoard，可在 services.msc 查看；端口由 port.txt 配置。

【升级（重要）】
只替换 index.html、server.js、config.json、manual.pdf、deploy.bat 等程序文件，
不要覆盖 data 目录与已改过的 port.txt；新包若带 auth.json，已配过角色表的部署也不要覆盖它。
再跑一次 deploy.bat。客户端按 Ctrl+F5，页面顶部显示「版本 3.8.4-service」即为生效。
需要回退旧版本时，见「更新说明.txt」里的历史版本包与覆盖步骤。

【本版调整（3.8.4）】
1. 一键部署修复：版本检查一行的批处理引号嵌套在 Win7 cmd 下会解析失败，
   导致脚本提前中止、窗口自动关闭；改为 PowerShell 输出到临时文件再读取。
   三个结束分支统一提示「本窗口不会自动关闭」，看完结果按任意键才退出；
   窗口标题固定为「项目进度看板 · 一键部署」。
2. 默认配置更新为本包指定的 config.json 与 auth.json：
   authMode=loose；roles: admin→admin、boss→viewer；defaultRole=manager；
   defaultView.manager=member（成员默认进成员视角）；hiddenViews.viewer=[member]。
   升级时已配过角色表的部署不要覆盖 auth.json。
3. 帮助面板、PDF 手册 v3.8.4、README 同步更新。

【历史版本】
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
deploy.bat / 一键部署.bat 一键部署脚本（GBK 编码，中文注释）
install-service.bat      安装细节实现，由一键部署脚本调用；也可单独排障
stop-service.bat         精确停止旧实例；uninstall-service.bat 卸载服务
port.txt                 端口配置，默认 8080
vendor\                  SheetJS 与 NSSM（win32/win64）
data\                    数据目录：每个项目一个 p_<ID> 子目录，升级时保留

【常见问题】
页面还是旧版：Ctrl+F5；看顶部版本号与 /api/version，仍不对则重跑 deploy.bat。
端口被占用：netstat -ano 查 PID，或改 port.txt 后重跑 deploy.bat。
中文文件名乱码：请用 deploy.bat（ASCII 备用名），功能完全相同。
权限模式：config.json 的 authMode 可为 off / loose / strict，本包默认 loose；
          按昵称查 auth.json 的 roles，未列出的昵称走 defaultRole。改完重跑 deploy.bat 生效。
          本包 auth.json 为 admin→admin、boss→viewer、defaultRole→manager；
          正式使用前务必先把实际成员填进 roles，否则未列出的昵称都按 defaultRole 处理。
按钮不见了：看「偏好」里的当前权限，昵称需与 auth.json 一致；管理员改完点「管理 - 重新载入权限」。
默认成员视角没生效：确认 defaultView 写的是该昵称实际命中的角色（没写进 roles 的人用 defaultRole），
          且 hiddenViews 没把该视图入口藏起来；冲突时以 defaultView 为准。
日志时间差 8 小时：按本机时区显示；若需统一口径，改 config.json 的 timezone 后重启服务。
浏览器：Win7 用 Chrome 109 或 Firefox 115 ESR，不支持 IE。
