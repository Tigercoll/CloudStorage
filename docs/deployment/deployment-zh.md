# CloudStorage 部署说明

本文件与 README 保持一致，面向部署人员提供更细的环境要求、命令顺序与检查项。

## 1. 部署方式选择

| 方式 | 适用场景 | 说明 |
| --- | --- | --- |
| Docker Compose | 推荐，适合内网快速上线与演示 | 通过 `scripts/docker-up.*` 一键拉起 `web`、`backend`、`worker`、`postgres`、`redis`，并自动创建 `data/storage` |
| 非 Docker 本地部署 | 适合开发调试或接入已有基础设施 | 需要管理员自行安装 PostgreSQL、Redis、LibreOffice，并运行 `scripts/dev-install.*` 准备依赖 |

> 无论采用哪种方式，只要不是 Docker 自动创建目录的场景，系统管理员都必须确保 `STORAGE_ROOT` 所指向的绝对路径已经存在，并包含 `originals/`、`previews/`、`uploads/` 子目录。

## 2. Docker Compose 部署流程

1. 复制环境变量模板：
   ```bash
   cp .env.example .env
   ```
2. 修改 `.env`：至少确认 `SECRET_KEY`、`INITIAL_ADMIN_PASSWORD`、`STORAGE_BACKEND_MODE`、`STORAGE_ROOT`。
3. 执行启动脚本：
   - Windows PowerShell：
     ```powershell
     .\scripts\docker-up.ps1
     ```
   - Linux / macOS / Git Bash：
     ```bash
     bash ./scripts/docker-up.sh
     ```
4. 脚本会自动创建 `data/storage`，然后执行 `docker compose up --build -d`。
5. 启动完成后访问：
   - 用户端：`http://localhost/`
   - 管理后台：`http://localhost/admin/users`
   - API：`http://localhost/api/v1/`
6. 健康检查：
   ```bash
   docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health').read().decode())"
   ```
   输出 `{"data":{"status":"ok"},"meta":{}}` 说明服务正常。

### 2.1 Docker 运行依赖

- Docker Engine 24+
- Docker Compose v2
- 至少 4GB 可用内存
- 至少 20GB 可用磁盘

### 2.2 Compose 服务说明

| 服务 | 作用 |
| --- | --- |
| `web` | 提供 React 静态资源与 Nginx 反向代理入口 |
| `backend` | FastAPI API 服务，负责鉴权、目录、文件、日志与管理接口 |
| `worker` | Celery Worker，负责 Office → PDF 转换 |
| `postgres` | PostgreSQL 16，存储业务数据 |
| `redis` | Redis 7，作为 Celery broker / result backend |

## 3. 非 Docker 本地部署

1. 复制 `.env.example` 为 `.env`，按实际环境修改数据库、Redis、密钥与存储配置。
2. 安装依赖：
   - Windows PowerShell：
     ```powershell
     .\scripts\dev-install.ps1
     ```
   - Linux / macOS / Git Bash：
     ```bash
     bash ./scripts/dev-install.sh
     ```
3. 启动后端：
   ```powershell
   cd backend
   .venv\Scripts\activate
   alembic upgrade head
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
4. 启动 Worker：
   ```powershell
   celery -A app.tasks.celery_app worker --loglevel=info --concurrency=2
   ```
5. 启动前端：
   ```bash
   cd frontend
   npm run dev
   ```
6. 若未使用 Docker，发布前务必由系统管理员在磁盘上创建 `STORAGE_ROOT` 对应的绝对路径，并确保 `originals/`、`previews/`、`uploads/` 已存在。
7. 若 `STORAGE_BACKEND_MODE=managed_local`，管理员还需在 `/admin/storage-directories` 页面登记这些绝对路径，并启用当前目录后再开放上传。

## 4. 一键脚本说明

| 脚本 | 作用 |
| --- | --- |
| `scripts/docker-up.ps1` / `scripts/docker-up.sh` | 一键创建 `data/storage` 并启动 Docker Compose |
| `scripts/dev-install.ps1` / `scripts/dev-install.sh` | 安装 Python / Node 依赖，准备本地开发环境 |

## 5. 存储模型说明

- `fixed_local`（默认）：使用 `STORAGE_ROOT` 指定的固定根目录，Docker 模式下一般为 `/data/storage`。
- `managed_local`：管理员在后台新增多个目录；界面只显示目录名称，实际绝对路径由管理员配置与维护。

> **注意：** `managed_local` 和所有非 Docker 部署场景下，都要求管理员先创建物理目录，再在后台登记；否则上传、预览与删除后的文件清理都会失败。

## 6. 常用验证命令

```bash
docker compose ps
docker compose logs -f backend
docker compose logs -f worker
docker compose logs -f web
docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health').read().decode())"
```

## 7. 文档入口

- [README](../../README.md)
- [快速入门](../usage/quickstart-zh.md)