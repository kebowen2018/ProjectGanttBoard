项目进度看板 3.8.2-service 部署包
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
再跑一次 deploy.bat。客户端按 Ctrl+F5，页面顶部显示「版本 3.8.2-service」即为生效。
需要回退旧版本时，见「更新说明.txt」里的历史版本包与覆盖步骤。

【本版调整（3.8.2）】
1. 甘特控件最终归位：不另起一行，日周月、缩放、回到今天与操作提示直接
   放在紧贴甘特图日期表头上方的数据操作行右端；「☐ 单选 / ☑ 多选」
   开关放到筛选行右端（清除筛选右侧）。
2. 图例按方案 A 精简：移除「◆ 里程碑（节点标记）」「★ 关键任务（CPM 判定）」
   两个纯说明项，释义并入筛选行「◆ 仅里程碑」「★ 仅关键任务」复选框；
   图例带只留状态色块，预计工期/周末灰底仍为不可点击的常规箭头光标。
3. 同步修正 3.8.1 曾新增与 SVG 甘特条同名的 .gantt-bar 容器类，避免样式冲突。
4. 帮助面板、5 步引导、PDF 手册 v3.8.2、README 同步更新。

【历史版本】
3.8.1  甘特专属控件收进独立操作行、纯展示图例不可点击光标、说明文件改 UTF-8 BOM。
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
启用权限：改 config.json 的 authMode 为 loose 并填好 auth.json 的 roles，再跑一次 deploy.bat；
          默认 off，不启用则人人可改、与旧版完全一致。启用前务必先把实际成员填进 roles。
按钮不见了：看「偏好」里的当前权限，昵称需与 auth.json 一致；管理员改完点「管理 - 重新载入权限」。
默认成员视角没生效：确认 defaultView 写的是该昵称实际命中的角色（没写进 roles 的人用 defaultRole），
          且 hiddenViews 没把该视图入口藏起来；冲突时以 defaultView 为准。
日志时间差 8 小时：按本机时区显示；若需统一口径，改 config.json 的 timezone 后重启服务。
浏览器：Win7 用 Chrome 109 或 Firefox 115 ESR，不支持 IE。
