# 项目进度看板（ProjectGanttBoard）

局域网多人协同的**项目进度表 + 甘特图**系统：零第三方后端依赖（Node.js 原生 HTTP），数据落在本地 `data/` 目录，Windows 7/10/11 可一键部署为开机自启服务。

- 多项目并列 / 跨项目查看，任务明细与甘特图同屏联动
- 预计 / 实际起止对比，自动判定按期、提前、延期、进行中、未开始
- 关键路径（CPM）自动判定、里程碑、依赖线、计划基线
- 多人协同（SSE 实时同步、乐观锁、任务级合并）、变更审计、历史版本与每日自动备份
- 可选四级角色权限（只读 / 编辑 / 项目管理 / 系统管理），权限真值在服务端
- 导出 Excel / PNG 甘特图 / 审计 CSV，导入 Excel，打印友好

当前版本：**3.8.6-service**（服务端构建号见页面顶栏「版本 3.8.6-service」）

## 目录结构

```
index.html            前端单页（原生 JS + SVG 甘特图，无构建步骤）
server.js             后端服务（Node.js 12+，原生 http，零依赖）
config.json           全局只读配置：selectMode / tourEnabled / timezone / authMode
auth.json             角色表（仅 authMode=loose/strict 生效，可热加载）
一键部署.bat           推荐部署入口：用 cmd /k 运行 deploy.bat，窗口永不自动关闭
deploy.bat            实际部署脚本（ASCII 备用名，可单独运行，结束按任意键退出）
install-service.bat   安装 NSSM 服务；uninstall-service.bat 卸载
stop-service.bat      精确停止旧实例
install-autostart.bat 计划任务开机自启（备选方案）
manual.pdf            离线中文使用手册
README.txt            随包部署说明（Win7 记事本可读，UTF-8 带 BOM）
更新说明.txt           版本更新说明与回退步骤（UTF-8 带 BOM）
CHANGELOG.md          完整版本历史与版本管理约定
templates/data/       示例数据模板（打包时映射为 data/，仓库不跟踪运行数据）
vendor/               SheetJS（导出 Excel）与 NSSM（win32 / win64）
data/                 运行数据（不进 Git）：projects.json 与各 p_<ID>/board.json
logs/                 运行日志（不进 Git）
```

## 快速开始（Windows 局域网）

1. 安装 Node.js：Windows 7 用 v12.22.12，安装时勾选 `Add to PATH`。
2. 把发布包解压到固定目录，例如 `D:\ProjectGanttBoard`。
3. 右键 `一键部署.bat`（推荐；或 `deploy.bat`，执行同一套部署）→「以管理员身份运行」。一次完成：停旧实例 → 卸旧服务 → 装 NSSM 服务 → 开机自启 → 防火墙放行 → 启动 → 校验版本。`一键部署.bat` 用 `cmd /k` 托底，部署结束或中途出错窗口都不会自动关闭。
4. 本机打开 `http://127.0.0.1:8080`，同事访问 `http://本机IP:8080`；端口在 `port.txt` 配置，改完重跑部署脚本。

从仓库源码直接运行（调试用）：

```bash
cd ProjectGanttBoard
node server.js --port 8080
```

首次运行会自动把 `templates/data/` 复制成 `data/`。也可直接 `git clone` 后用 `deploy.bat` 安装服务。

## 权限模式（可选）

`config.json` 的 `authMode` 可为 `off` / `loose` / `strict`。**本包默认 `loose`**（按昵称查 `auth.json` 角色表，未列出的昵称走 `defaultRole`）；`off` 为不校验，`strict` 预留给账号登录。角色四级：

| 角色 | 能力 |
|---|---|
| viewer 只读 | 查看、筛选、成员视角、导出 Excel/PNG/审计 CSV |
| editor 编辑 | 以上 + 任务增删改、撤销重做、导入 |
| manager 项目管理 | 以上 + 字典/字段、基线、历史恢复、项目增删 |
| admin 系统管理 | 以上 + 重置示例数据、重新载入权限 |

改完 `auth.json` 点「管理 → 重新载入权限」即可热加载，无需重启。

本包 `auth.json` 当前配置：`admin → admin`、`boss → viewer`、`defaultRole: manager`；`defaultView.manager: member`（成员默认进成员视角），`hiddenViews.viewer: [member]`（只读不显示成员视角）。`defaultRole` 为 `manager` 时，未写进 `roles` 的昵称都拥有项目管理权限，正式使用前请把实际成员填进 `roles`。

## 版本管理与回退

- 每个发布版本都有 **Git tag**（`v3.8.0` ~ `v3.8.5`）与一条 `CHANGELOG.md` 更新说明。
- 部署机上回退：取对应 tag 的代码或历史发布包，只覆盖程序文件（`index.html`、`server.js`、各 `.bat`、`manual.pdf` 等），重跑 `deploy.bat`，客户端 Ctrl+F5；**不要覆盖 `data/`、`port.txt`、已配好的 `auth.json`**。
- 查看 / 导出历史版本：`git checkout v3.8.2` 或 `git archive v3.8.2`。
- 每次发布的固定流程见 [`CHANGELOG.md`](CHANGELOG.md)「版本管理约定」。

版本历史摘要：

| 版本 | 主要内容 |
|---|---|
| v3.8.6 | 部署调用安装脚本改为独立 `cmd /c` 子进程并显示返回码与完整安装明细；修复安装阶段后脚本提前结束 |
| v3.8.5 | `一键部署.bat` 改为 `cmd /k` 永不自动关闭入口；`deploy.bat` 结束分支统一 `call :halt` |
| v3.8.4 | 一键部署修复版本检查中断/窗口提前关闭并保持窗口；默认配置更新为 loose 与指定角色表 |
| v3.8.3 | 纯展示图例禁止点击光标；选择模式按钮改名「选择模式：单选 / 多选」 |
| v3.8.2 | 甘特控件紧贴日期表头上方不另起行；单选归筛选行右端；图例按方案 A 精简 |
| v3.8.1 | 甘特控件独立行（后被 3.8.2 替代）；说明文件改 UTF-8 BOM 修乱码 |
| v3.8.0 | 一键部署窗口展示结果、顶栏精简、默认成员视角修复、成员视角全屏化、建立 Git 版本留痕 |
| 3.7.0 | 权限体系（authMode / 4 级角色 / 热加载 / deny 日志）、界面分层与管理下拉 |
| 3.6.1 | 审计/历史时间统一本地时区显示 |
| 3.6.0 | 默认单选 + 模式开关、抓手拖轴、一键部署、帮助三件套、字段自定义、导出 PNG 修复 |
| 3.5.0 | 多项目视图下插入任务顺序修复 |
| 更早 | Excel 进度表 → 局域网协同 Web 版、NSSM 服务化、多项目、CPM 关键任务等 |

> 3.8.0 之前的条目是按迭代记录补写的变更摘要，没有可 checkout 的代码快照。

## 注意

- 本项目面向**内部局域网**，默认无公网暴露；仓库 `data/` 被 `.gitignore` 排除，不会把部署机的任务数据带进 Git。
- `*.bat` 保持 GBK/CRLF（中文系统 cmd 按 ANSI 解析），仓库通过 `.gitattributes` 禁止换行/编码转换；`README.txt`、`更新说明.txt` 为 UTF-8 带 BOM。
- `config.json`、`auth.json` 中的角色示例为模板值，正式使用前请按实际成员填写（见 `manual.pdf` 与 `README.txt`）。
