# 项目进度看板 · 版本更新说明（CHANGELOG）

本文件是**版本回退的唯一索引**：每次发布都会在这里写一条更新说明、在 Git 里打一个 tag、并保留一份历史发布包。**从 v3.8.0 起才有可 checkout 的代码快照**；更早的条目是按迭代记录补写的变更摘要，用于查"某功能是哪一版加的"，没有对应的代码快照。

## 版本管理约定（以后每次发布都照此执行）

1. 改完程序 → 更新 `server.js` 里的 `BUILD`、本文件新增一节更新说明、必要时同步 `README.txt`、`更新说明.txt`、`manual.pdf` 与页面帮助。
2. `git add -A && git commit -m "release: <版本> <一句话>"`，再 `git tag -a v<版本> -m "<版本> <一句话>"`。
3. 生成 `/workspace/ProjectGanttBoard.zip`（当前版）与 `/workspace/releases/ProjectGanttBoard-v<版本>.zip`（历史留存，不覆盖旧文件）。
4. 交付资料库**按版本号另存新文件**（如 `ProjectGanttBoard-v3.8.3.zip`，不覆盖旧版），便于一眼分辨与随时回退；上传时本地文件即用带版本号的名字，上传后再用资料库改名接口把节点文件名固定为同值（平台会给新上传文件追加 `_数字` 后缀，改名后下载名才干净）。GitHub 同时打 tag、建 Release 并附同版本 zip。
5. 回退时：从 `releases/` 取对应版本包，或 `git checkout v<版本>`；把包里的 `index.html`、`server.js`、各 `.bat`、帮助资源等**程序文件**覆盖到部署目录，重跑 `deploy.bat`，客户端 Ctrl+F5。**不要覆盖 `data\`、`port.txt`、已配好的 `auth.json`**（这些是部署机上的数据与个性化配置，不进 Git）。
6. 编码规范：`index.html`、`server.js`、`*.json`、`*.md` 与 `README.txt` / `更新说明.txt` 一律 UTF-8（两个纯文本说明带 BOM + CRLF，兼顾 Win7 记事本与在线预览）；**各 `.bat` 必须保持 GBK/CRLF**，因为中文系统 cmd 按 ANSI 解析，转 UTF-8 会让中文注释与提示变乱码甚至首行报错。

## v3.8.6（3.8.6-service）· 2026-12-31（当前）

Git tag `v3.8.6`，服务端构建版本 `3.8.6-service`。修复部署执行到「正在停用旧实例并重新安装」后脚本提前结束、结果清单不再输出的问题。

| 项 | 变更 |
|---|---|
| 安装步骤隔离 | `deploy.bat` 调用 `install-service.bat` 由 `call` 改为独立的 `cmd /c` 子进程，并把返回码显示到窗口与 `部署结果.txt`；子脚本即便异常退出或停在等待按键，父脚本也会继续完成结果校验与清单输出 |
| 子脚本等待按键 | `install-service.bat` 的 6 处 `pause` 改为 `if not defined GANTT_NO_PAUSE pause`；`deploy.bat` 调用前置 `GANTT_NO_PAUSE=1`，调用后清除，单独运行 `install-service.bat` 仍会按任意键退出 |
| 安装明细可视化 | `deploy.bat` 不再只筛选关键行，直接把 `logs\install-detail.log` 全文显示在窗口（同时写入 `部署结果.txt`），明细缺失时给出明确警告；定位问题时无需再另开文件 |

**兼容性**：仅部署脚本与版本号调整，`index.html`、`server.js` 逻辑与数据格式未改，升级零感知。

**验证**：`deploy.bat`、`一键部署.bat`、`install-service.bat` 均为 GBK/CRLF；`deploy.bat` 以 `cmd /c` 调用安装脚本并打印返回码；`install-service.bat` 6 处 `pause` 均带 `GANTT_NO_PAUSE` 判断；服务端 `BUILD=3.8.6-service`，`/api/version` 正常。（Windows 实机部署由部署机确认）

## v3.8.5（3.8.5-service）· 2026-12-31

Git tag `v3.8.5`，服务端构建版本 `3.8.5-service`。把 `一键部署.bat` 改成「永不自动关闭」入口，彻底解决部署执行完窗口仍会消失、看不到结果的问题。

| 项 | 变更 |
|---|---|
| 一键部署入口 | `一键部署.bat` 改为外层包装：设置 `GANTT_KEEP_OPEN=1` 后用 `cmd /k` 运行 `deploy.bat`，并在结束后追加提示。无论部署成功、未完全成功、前置检查失败，还是脚本中途异常退出，窗口都停在结果上，只有手动关闭窗口或输入 `exit` 才退出 |
| deploy.bat | 三个结束分支的提示与 `pause` 统一收口到 `:halt` 子过程：由 `一键部署.bat` 启动时（`GANTT_KEEP_OPEN` 已定义）直接返回，窗口由 `cmd /k` 保持；单独运行 `deploy.bat` 时仍会提示并按任意键才退出 |
| 用法 | 新安装与升级都运行 `一键部署.bat`（推荐，最稳妥）；`deploy.bat` 是真正的部署脚本，也可单独运行，效果相同，保留为 ASCII 备用名与排障入口 |
| 文档 | 页面帮助「⑤ 部署与升级」、PDF 手册 v3.8.5、`README.txt`、`README.md`、随包 `更新说明.txt` 同步说明两者关系与「窗口不会自动关闭」 |

**兼容性**：仅部署脚本与文档调整，`index.html`、`server.js` 除版本号外无逻辑改动，数据格式不变，升级零感知。

**验证**：`deploy.bat`、`一键部署.bat` 均为 GBK/CRLF；`deploy.bat` 三处结束分支均调用 `:halt`，`:halt` 在 `GANTT_KEEP_OPEN` 已定义时立即返回、未定义时输出提示并 `pause`；`一键部署.bat` 以 `cmd /k` 运行 `deploy.bat` 并追加结束提示；服务端 `BUILD=3.8.5-service`，`/api/version` 与页面显示正常。（批处理逻辑为静态核对，Windows 实机双击由部署机确认）

## v3.8.4（3.8.4-service）· 2026-12-31

Git tag `v3.8.4`，服务端构建版本 `3.8.4-service`。修复一键部署窗口提前关闭，并按指定内容更新随包默认配置。

| 项 | 变更 |
|---|---|
| 一键部署 | 版本检查一行原来的 `for /f ... in ('powershell ... DownloadString('http://...') ...')` 存在单引号嵌套与括号，Win7 cmd 解析失败会中断脚本、窗口直接关闭，导致看不到结果；改为 PowerShell 直接输出到 `logs\version.tmp` 再 `set /p` 读取（用后即删）。成功、未完全成功、前置检查失败三个结束分支统一提示「本窗口不会自动关闭；看完结果后按任意键才退出」，窗口标题固定为「项目进度看板 · 一键部署」 |
| 默认配置 | 按用户指定的两份文件替换：`config.json` 的 `authMode` 改为 `loose`；`auth.json` 为 `admin→admin`、`boss→viewer`、`defaultRole: manager`、`defaultView.manager: member`、`hiddenViews.viewer: [member]`。升级时已配过角色表的部署不要覆盖 `auth.json` |
| 文档 | 页面帮助「权限模式」、PDF 手册 v3.8.4（增补窗口保持打开与默认配置说明）、`README.txt`、`README.md`、随包 `更新说明.txt` 同步；`CHANGELOG.md` 记录本版 |

**兼容性**：程序逻辑除版本检查写法外无改动；配置默认为 `loose`，与之前 `off` 的默认不同，未写进 `roles` 的昵称按 `defaultRole: manager` 处理，建议正式使用前把实际成员填进 `roles`。

**验证**：`config.json` / `auth.json` 均为合法 JSON；以本包配置启动服务，`/api/config` 对 `admin` 返回 admin、`boss` 返回 viewer、其他昵称返回 manager 且 `defaultView.manager=member`；off/loose 回归与页面加载正常，控制台无异常；`deploy.bat` 与 `一键部署.bat` 字节一致、GBK/CRLF、三处 pause 前均有提示。

## v3.8.3（3.8.3-service）· 2026-12-31

Git tag `v3.8.3`，服务端构建版本 `3.8.3-service`。按试用反馈微调图例禁止光标与选择模式按钮文案。

| 项 | 变更 |
|---|---|
| 图例光标 | `.legend-chip` 默认由 `cursor: default` 改为 **`cursor: not-allowed`**（禁止点击光标），仅 `.clickable` 为 `pointer`；纯展示 2 项（预计工期、周末灰底）显示禁止光标，与 5 个可点击状态色块明显区分 |
| 按钮文案 | `#btnSelectMode` 与 `renderSelectModeBtn()` 统一改为「选择模式：单选」/「选择模式：多选」（原「☐ 单选」/「☑ 多选」），位置仍为筛选行右端；帮助面板、5 步引导、PDF 手册与 README 文案同步 |

**兼容性**：仅光标与按钮文案调整，权限、协同、审计、导出与数据格式均未改动，`authMode` 默认 `off`，升级零感知。

**验证**：off 模式回归通过（纯展示图例 2 项 `cursor: not-allowed`、可点击 5 项 `pointer`；按钮文案在单选/多选间正确切换；工具条底 219 / 日期表头顶 219 无额外行；成员视角整块替换与隐藏、抓手拖轴、回到今天、导出 PNG 无竖线、帮助/PDF、审计 CSV、控制台无异常）。

## v3.8.2（3.8.2-service）· 2026-12-31

Git tag `v3.8.2`，服务端构建版本 `3.8.2-service`。按 3.8.1 试用反馈做最终控件归位与图例精简，不新增页面行。

| 项 | 变更 |
|---|---|
| 控件归位 | 撤销 3.8.1 的 `.gantt-bar` 独立行；「时间粒度（日/周/月）」「缩放」「回到今天」与操作提示放回 `.toolbar` 右端，紧贴甘特日期表头上方（工具条底与 `.head-row` 顶重合，无额外行）；「☐ 单选 / ☑ 多选」按箭头指定位置放到 `.filter-bar` 右端「清除筛选」右侧 |
| 图例方案 A | 从 `renderLegend()` 移除「◆ 里程碑（节点标记）」「★ 关键任务（CPM 判定）」两个纯说明 chip；释义并入筛选行「◆ 仅里程碑」「★ 仅关键任务」复选框标签与 `title`；图例带保留 7 项（预计工期、5 个状态色块、周末灰底），纯展示 2 项 `cursor: default`、可点击 5 项 `cursor: pointer` |
| 样式冲突消除 | 3.8.1 新增的 `.gantt-bar` 容器类与 SVG 甘特条同名，本版移除容器类，避免后续样式互相影响 |
| 文档 | 页面帮助、5 步引导、PDF 手册 v3.8.2、`README.txt` 界面分区描述同步 |

**兼容性**：仅界面位置与图例展示调整，权限、协同、审计、导出与数据格式均未改动，`authMode` 默认 `off`，升级零感知。

**验证**：off 模式回归通过（工具条底 219 / 日期表头顶 219，无额外行；单选在筛选行右端；纯展示图例 2 项 `default`、可点击 5 项 `pointer`；◆/★ 释义并入复选框；选择模式切换、成员视角整块替换与隐藏、抓手拖轴、回到今天、导出 PNG 无 x=0 竖线、帮助/PDF、审计 CSV、控制台无异常）。

## v3.8.1（3.8.1-service）· 2026-12-30

Git tag `v3.8.1`，服务端构建版本 `3.8.1-service`。按 3.8.0 实际使用反馈做控件归位、图例光标与文档编码修正，程序逻辑与数据格式不变。

| 项 | 变更 |
|---|---|
| 控件归位 | 新增紧贴甘特图上方、带 `data-gantt-only` 的 `.gantt-bar`：集中「时间粒度（日/周/月）」「缩放」「回到今天」「单选 / 多选」与操作提示；`.view-bar` 只留一级视图 Tab 与「⚙ 偏好」，`.toolbar` 只留新增/导入导出/撤销重做/导出图片/变更日志/管理下拉。成员视角下整条自动隐藏，全部 id 与事件绑定保持不变 |
| 图例光标 | `.legend-chip` 默认 `cursor: default`，仅 `.clickable` 为 `pointer`；纯展示项（预计工期、周末灰底、里程碑节点、CPM 关键任务）补 `title` 说明「仅图例，不可点击」，并提示筛选请用下方复选框；状态色块仍可点击筛选 |
| 编码修复 | `更新说明.txt` / `README.txt` 由 GBK 改为 **UTF-8 带 BOM + CRLF**，修复在线预览按 UTF-8 解码时显示黑菱形乱码；各 `.bat` 仍保持 GBK/CRLF（cmd 按 ANSI 解析） |
| 文档 | 页面帮助、5 步引导、PDF 手册 v3.8.1、`README.txt` 界面分区描述同步更新；版本管理约定新增第 6 条编码规范 |

**兼容性**：仅界面位置与图例交互调整，权限矩阵、协同、审计、历史、导出与数据格式均未改动，`authMode` 默认 `off`，升级零感知。

**验证**：off 模式回归通过（甘特专属控件均在 `.gantt-bar`；视图层与工具条按钮精简；纯展示图例 4 项 `cursor: default` 且无 `data-filter`、可点击图例 5 项 `cursor: pointer`；选择模式切换、成员视角整块替换与隐藏、抓手拖轴、回到今天、导出 PNG 无 x=0 竖线、帮助/PDF、审计 CSV、控制台无异常）。

## v3.8.0（3.8.0-service）· 2026-12-30

Git tag `v3.8.0`，服务端构建版本 `3.8.0-service`（`-service` 是构建标签，tag 用主版本号）。围绕顶栏精简、开关归位、默认视图修复与成员视角全屏化的 6 点调整。

| 项 | 变更 |
|---|---|
| 部署反馈 | `deploy.bat` / `一键部署.bat` 把安装明细关键步骤、检查结果、结果清单、访问地址与最终结论全部直接回放到命令行窗口，无需另开文件；`部署结果.txt` 只作存档，结果与文件由 `:res` 子过程同步输出 |
| 顶栏精简 | 移除常驻「身份」胶囊与「我是谁？」下拉；当前权限改在「⚙ 偏好」里显示（角色中文名 + 英文名，hover 有诊断说明），负责人绑定也移入「⚙ 偏好」；昵称输入框保留，仍是权限解析依据 |
| 选择开关 | 「选择模式」从偏好下拉移到甘特区域上方工具条，显示「☐ 单选 / ☑ 多选」，点击即切；离线模式也会正确初始化文案 |
| 默认视图 | 修复 `auth.json` 的 `defaultView` 未生效：`defaultView` 优先于冲突的 `hiddenViews`（服务端 `authConfig` 与前端 `normalizedHiddenViews` 双重归一）；改昵称换角色、或点「重新载入权限」改了本角色默认视图，都会自动重套一次；未配置 `defaultView` 的角色按甘特视图处理 |
| 成员视角 | 由右侧 760px 抽屉 + 遮罩改为**一级视图**：`member-mode` 下整块替换甘特内容区并铺满，无遮罩、无变灰；左 260px 成员列表 + 右侧四组任务明细；`data-gantt-only` 控制甘特专属控件自动隐藏，导出 Excel / 变更日志 / 管理 / 视图 Tab 保留；点任务切回甘特并打开编辑 |
| 文档 | 页面帮助、5 步引导、PDF 手册 v3.8、`README.txt`、`config.json` / `auth.json` 说明、随包 `更新说明.txt` 同步 |
| 编码修复 | 发布后发现 `更新说明.txt` / `README.txt` 用 GBK 保存，在按 UTF-8 解码的在线预览里显示为黑菱形乱码；两文件改为 **UTF-8 带 BOM + CRLF**，Win7 记事本与在线预览均可正常打开。`.bat` 仍保持 GBK/CRLF 不变。此修复在同一 `v3.8.0` 标签内，程序文件无改动 |

**兼容性**：`config.json` 默认仍是 `authMode: off`，老部署升级零感知；`defaultView` / `hiddenViews` 只是 `auth.json` 的可选字段，不填行为不变。权限能力矩阵、写接口校验、SSE/审计/历史/备份逻辑均未改动。

**验证**：off 模式回归（抓手、回到今天、导出 PNG 无竖线、帮助/PDF、审计 CSV、列宽联动、控制台无异常）、loose 模式（viewer 直连写接口 403、导出与审计可用、按钮按能力隐藏）、默认视图自动打开与角色切换/热加载重套，全部通过。

## 3.7.0-service · 2026-12-30

- **可选权限体系**：`config.json` 的 `authMode` = `off` / `loose` / `strict`；`auth.json` 独立于 `data\`、按 mtime 热加载，`roles` 按昵称精确匹配 4 级角色（viewer / editor / manager / admin），`defaultRole` 兜底，`defaultView` / `hiddenViews` 控制视图。
- **能力矩阵**：viewer 只读但可导出 Excel/PNG/审计 CSV；editor 加 `task:write`；manager 加 `config:write` / `history:restore` / `project:write`；admin 加 `admin:reset` / `admin:manage`。服务端 `/api/state`、`/api/projects`、`/api/restore` 等写接口逐个校验，拒绝写 `data/deny.jsonl`，审计记录操作角色。
- **界面分层**：顶栏 / 视图层（甘特视图、成员视角一级 Tab）/ 查看与筛选层 / 数据操作层；低频高危功能收进「管理 ▾」（字典、字段、基线、历史、重置、重新载入权限），「变更日志」放在数据操作行保证 viewer 可见；三个下拉互斥。
- **修复**：抽屉遮罩挡住一级 Tab、下拉互相遮挡、服务端归一化默认 settings 被误判为配置变更导致 editor 403、README 编码截断等。

## 3.6.1 · 2026-12-30

- 审计/历史时间比实际早 8 小时：原因是 UTC ISO 字符串被前端直接截断显示。统一 `fmtStamp()` 按 `timezone: auto / 数字 / IANA` 格式化，变更日志、CSV 导出、历史版本、版本接口启动时间同口径；每日备份目录日期改用服务器本地日期（原按 UTC 日期偏移）。

## 3.6.0 · 2026-12-30

- **7 点需求一次交付**：默认单选 + 选择模式开关（状态图例、项目、筛选共用一个模式，个人覆盖存 localStorage）；甘特空白区抓手拖动时间轴、Shift+滚轮横移、「回到今天」；`一键部署.bat` 一次完成停用→安装→自启动→防火墙→校验并输出中文结果一览；帮助三件套（图文帮助面板、PDF 手册、首次 5 步引导）；变更日志补齐新增/删除任务的字段级明细、筛选与 CSV 导出；导出 PNG 去掉多余竖线并裁剪页脚；字段自定义 L1+L2 全量（自定义字段增删改、列显隐/改名/顺序/宽度、值进入任务 `ext` 与 Excel/审计）。
- 修复：列宽持久化按列 key、列名同步；「所有项目」在单选模式改为 radio；分组、成员抽屉、审计 CSV 等联动。

## 3.5.0 · 2026-12-29

- 修复多项目查看维护时插入任务位置错乱：`applyInsertContext` / `refreshModalProjectScoped` 按任务所在项目反推插入上下文，保证聚合视图里插入到正确项目的正确位置。

## 早期迭代（Excel 表 → 局域网协同 Web 版，2026-12-27 ~ 12-29）

- Excel 阶段：`项目进度表.xlsx` 的明细 + 日期甘特同表、唯一图例、条件格式与批注；因旧日期任务无法自动生成甘特，转向前端应用。
- Web 协同阶段：原生 JS + SVG 甘特、SheetJS、localStorage → Node 12 零依赖 HTTP 服务、JSON 文件持久化、任务级并发合并、SSE 实时推送、审计/历史/每日备份、乐观锁与冲突处理；NSSM Windows 服务化、`port.txt` 端口配置、Win7 兼容与一键部署。
- P0/P1/P2 功能：插入自动重排 + 任务码、多项目与项目计数、插入关联设计值、Chrome 87 日期清空（× / Delete）、状态列加宽拖动、关键任务 CPM 三态、里程碑菱形说明、跨项目聚合/多选筛选（`_pid|code` 任务码解析）、成员视角与「我的任务」。
