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
STORAGE_DIR="$PROJECT_ROOT/data/storage"

require_command docker

log '检查 Docker Compose...'
docker compose version >/dev/null

if [ ! -d "$STORAGE_DIR" ]; then
  log "创建存储目录：$STORAGE_DIR"
  mkdir -p "$STORAGE_DIR"
fi

log "项目根目录：$PROJECT_ROOT"
if [ -f "$PROJECT_ROOT/.env" ]; then
  log '检测到 .env，将优先使用当前配置。'
elif [ -f "$PROJECT_ROOT/.env.example" ]; then
  log '未检测到 .env，将按 .env.example 启动默认配置。'
fi

cd "$PROJECT_ROOT"

ARGS=(compose up --build -d)
log "执行：docker ${ARGS[*]}"
docker "${ARGS[@]}"

echo
echo 'Docker 服务已启动。'
echo '用户端：http://localhost/'
echo '管理后台：http://localhost/admin/users'
echo '默认管理员账号：请查看 INITIAL_ADMIN_USERNAME / INITIAL_ADMIN_PASSWORD'
echo '健康检查命令：'
echo 'docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen('\''http://127.0.0.1:8000/health'\'').read().decode())"'