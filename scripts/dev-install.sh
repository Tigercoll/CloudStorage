#!/usr/bin/env bash
set -euo pipefail

log() {
  printf '[CloudStorage] %s\n' "$1"
}

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "未找到必需命令：$1" >&2
    exit 1
  fi
}

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$PROJECT_ROOT/backend"
FRONTEND_DIR="$PROJECT_ROOT/frontend"
VENV_PYTHON="$BACKEND_DIR/.venv/bin/python"

require_command python3
require_command npm

log "项目根目录：$PROJECT_ROOT"

if [ ! -x "$VENV_PYTHON" ]; then
  log '创建后端虚拟环境...'
  (
    cd "$BACKEND_DIR"
    python3 -m venv .venv
  )
fi

log '安装后端依赖...'
(
  cd "$BACKEND_DIR"
  "$VENV_PYTHON" -m pip install --upgrade pip
  "$VENV_PYTHON" -m pip install -e '.[dev]'
)

log '安装前端依赖...'
(
  cd "$FRONTEND_DIR"
  npm install
)

echo
echo '本地开发依赖安装完成。'
echo '后端启动命令：'
echo 'cd backend'
echo 'source .venv/bin/activate'
echo 'alembic upgrade head'
echo 'uvicorn app.main:app --reload'
echo
echo '前端启动命令：'
echo 'cd frontend'
echo 'npm run dev'