#!/usr/bin/env bash
# 项目进度看板 · Linux 开机自启服务安装脚本
# 用法：sudo bash install-service.sh [--port 8080] [--status] [--uninstall]
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
SERVICE_NAME="project-gantt-board"
UNIT="/etc/systemd/system/${SERVICE_NAME}.service"
TPL="${APP_DIR}/项目进度看板.service"
PORT="${PORT:-8080}"

usage() {
  cat <<'EOF'
用法：sudo bash install-service.sh [选项]
  --port N     服务监听端口（默认 8080，也可用 PORT 环境变量）
  --status     查看服务状态与访问地址
  --uninstall  停止、禁用并移除自启动服务（数据文件保留）
  --help       显示本帮助
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --port) PORT="${2:-}"; shift 2 ;;
    --status) ACTION="status"; shift ;;
    --uninstall) ACTION="uninstall"; shift ;;
    --help|-h) usage; exit 0 ;;
    *) echo "未知参数：$1"; usage; exit 1 ;;
  esac
done
ACTION="${ACTION:-install}"

if [ "$(cat /proc/1/comm 2>/dev/null || true)" != "systemd" ]; then
  echo "当前环境的 init 进程不是 systemd，无法注册系统级开机自启。"
  echo "如需常驻运行，可执行："
  echo "  PORT=${PORT} nohup node \"${APP_DIR}/server.js\" > \"${APP_DIR}/data/service.log\" 2>&1 &"
  echo "在已安装 systemd 的局域网 Linux 机器上执行本脚本即可实现开机自启。"
  exit 1
fi

case "$ACTION" in
  status)
    systemctl status "$SERVICE_NAME" --no-pager || true
    echo "局域网访问地址："
    for ip in $(hostname -I 2>/dev/null || true); do echo "  http://${ip}:${PORT}"; done
    ;;
  uninstall)
    systemctl stop "$SERVICE_NAME" 2>/dev/null || true
    systemctl disable "$SERVICE_NAME" 2>/dev/null || true
    rm -f "$UNIT"
    systemctl daemon-reload
    echo "已卸载自启动服务（数据文件仍保存在 ${APP_DIR}/data/）"
    ;;
  install)
    if ! [[ "$PORT" =~ ^[0-9]+$ ]] || [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
      echo "端口无效：${PORT}（应为 1–65535 的整数）"; exit 1
    fi
    NODE_BIN="$(command -v node || true)"
    [ -n "$NODE_BIN" ] || { echo "未找到 node，请先安装 Node.js ≥ 16"; exit 1; }
    [ -f "$TPL" ] || { echo "缺少服务模板：${TPL}"; exit 1; }

    content="$(cat "$TPL")"
    content="${content//__APP_DIR__/$APP_DIR}"
    content="${content//__PORT__/$PORT}"
    content="${content//__NODE_BIN__/$NODE_BIN}"
    content="${content//__SERVICE_USER__/$(id -un)}"
    printf '%s\n' "$content" > "$UNIT"

    systemctl daemon-reload
    systemctl enable "$SERVICE_NAME" >/dev/null
    systemctl restart "$SERVICE_NAME"
    echo "自启动服务已安装并启动：${SERVICE_NAME}（端口 ${PORT}）"
    echo "配置文件：${UNIT}"
    echo "数据文件：${APP_DIR}/data/board.json"
    echo "局域网访问地址："
    for ip in $(hostname -I 2>/dev/null || true); do echo "  http://${ip}:${PORT}"; done
    echo "常用命令：systemctl status ${SERVICE_NAME} | journalctl -u ${SERVICE_NAME} -f"
    ;;
esac
