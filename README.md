# CloudStorage 团队协作网盘系统

CloudStorage 是面向 50–300 人企业内网的前后端分离网盘，聚焦管理员建号、目录级权限、Office/PDF 在线预览、审计日志和回收站。项目核心能力包括：

- 系统管理员可创建成员并下发目录权限。
- 目录即权限边界，权限可继承到子目录与文件。
- 文件支持上传、下载、标签、软删除与回收站；Office 文档通过 LibreOffice + Celery 异步转 PDF。
- 用户端为类网盘界面，管理员端负责用户、权限、日志、回收站与本地存储目录管理。

---

## 1. 系统架构概览

```mermaid
flowchart LR
    Browser[浏览器 / 用户端]
    Web[Web 服务（Nginx + 静态前端）]
    Backend[FastAPI + Uvicorn 后端]
    Worker[Celery 转码 Worker]
    Redis[(Redis 7)]
    Postgres[(PostgreSQL 16)]
    Storage[(本地文件存储)]

    Browser --> Web
    Web --> Backend
    Backend --> Postgres
    Backend --> Redis
    Backend --> Storage
    Worker --> Redis
    Worker --> Storage
```

## 2. 仓库与文档结构

```
.
├── backend/
├── frontend/
├── docs/
│   ├── deployment/
│   ├── usage/
│   └── plans/
├── ops/
│   ├── docker/
│   └── nginx/
├── scripts/
├── data/
├── docker-compose.yml
├── .env.example
└── README.md
```

- `scripts/`：一键启动 Docker、初始化本地开发环境的 PowerShell / Bash 脚本。
- `docs/deployment/`：部署说明。
- `docs/usage/`：快速入门与常见操作说明。
- `docs/plans/`：本项目设计、计划与实现记录。

---

## 3. 快速启动

### 3.1 Docker Compose 模式（推荐）

1. 复制环境变量模板：
   ```bash
   cp .env.example .env
   ```
2. 按需调整 `.env` 中的 `SECRET_KEY`、`INITIAL_ADMIN_PASSWORD`、`STORAGE_ROOT` 等配置。
3. 运行一键启动脚本（脚本会自动创建 `data/storage`）：
   ```powershell
   .\scripts\docker-up.ps1
   ```
   ```bash
   bash ./scripts/docker-up.sh
   ```
4. 脚本会构建并拉起 `web`（内置 Nginx）、`backend`、`worker`、`postgres`、`redis`。
5. 启动完成后访问：
   - 用户端：`http://localhost/`
   - 管理后台：`http://localhost/admin/users`
   - API 基准：`http://localhost/api/v1/`

```mermaid
flowchart TD
    A[复制 .env] --> B[调整环境变量]
    B --> C[运行 docker-up 脚本]
    C --> D[自动创建 data/storage]
    D --> E[启动 web/backend/worker/postgres/redis]
    E --> F[访问用户端与管理后台]
```

6. 健康检查：
   ```bash
   docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health').read().decode())"
   ```
   返回 `{"data":{"status":"ok"},"meta":{}}` 表示服务正常。
7. 默认管理员账号为 `admin`，密码来自 `.env` 中的 `INITIAL_ADMIN_PASSWORD`。

### 3.2 本地开发 / 非 Docker 部署

1. 安装本地依赖：
   ```powershell
   .\scripts\dev-install.ps1
   ```
   ```bash
   bash ./scripts/dev-install.sh
   ```
2. 启动依赖服务：自行准备 PostgreSQL、Redis、LibreOffice。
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
6. **如果不是 Docker 部署，系统管理员必须先在磁盘上创建 `STORAGE_ROOT` 对应的绝对路径，并建立 `originals/`、`previews/`、`uploads/` 子目录。** 管理界面默认只展示目录名称，实际路径可在 `.env` 或“存储管理”页面调整。

---

## 4. 一键脚本说明

| 脚本 | 作用 | 用法 |
| --- | --- | --- |
| `./scripts/docker-up.ps1` | Windows 下启动 Docker Compose，并确保 `data/storage` 已创建 | `./scripts/docker-up.ps1` |
| `bash ./scripts/docker-up.sh` | Linux / macOS / Git Bash 下启动 Docker Compose | `bash ./scripts/docker-up.sh` |
| `./scripts/dev-install.ps1` | Windows 下初始化后端虚拟环境并安装前后端依赖 | `./scripts/dev-install.ps1` |
| `bash ./scripts/dev-install.sh` | Linux / macOS / Git Bash 下初始化本地开发依赖 | `bash ./scripts/dev-install.sh` |

> 提示：PowerShell 实际执行时请使用 `.\scripts\...` 前缀；表格中统一写成 `./scripts/...` 便于跨平台阅读。

---

## 5. 存储模式说明

| 模式 | 描述 | 管理员要求 |
| --- | --- | --- |
| `fixed_local`（默认） | 使用项目目录下的固定存储根目录；Docker 默认挂载 `./data/storage -> /data/storage` | 确保 `STORAGE_ROOT` 可读写 |
| `managed_local` | 管理员可在 `/admin/storage-directories` 新增多个本地存储目录，界面只展示目录名称 | 必须先在宿主机上手动创建绝对路径，再到后台登记并启用 |

**额外约束：**
- 非 Docker 部署必须由系统管理员先创建物理目录，否则上传、预览、回收站文件无法落盘。
- `managed_local` 模式下，成员端只看到目录名称，不直接暴露绝对路径。
- 新增或切换存储目录后，建议先在管理后台执行“检查路径”再开放给成员使用。

---

## 6. 关键环境变量

| 变量 | 说明 | 示例 / 默认值 |
| --- | --- | --- |
| `APP_ENV` | 运行环境 | `development` |
| `SECRET_KEY` | JWT 秘钥，生产环境必须修改 | `change-this-secret-key-at-least-32-characters` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token 过期时间（分钟） | `480` |
| `DATABASE_URL` | PostgreSQL 连接串 | `postgresql+psycopg://cloudstorage:cloudstorage@postgres:5432/cloudstorage` |
| `REDIS_URL` | Redis 连接串 | `redis://redis:6379/0` |
| `INITIAL_ADMIN_USERNAME` | 初始管理员账号 | `admin` |
| `INITIAL_ADMIN_PASSWORD` | 初始管理员密码 | `Admin123!` |
| `STORAGE_BACKEND_MODE` | 存储模式 | `fixed_local` |
| `STORAGE_ROOT` | 文件存储根目录 | `/data/storage` |
| `MAX_UPLOAD_SIZE_MB` | 最大上传体积 | `2048` |
| `PREVIEW_MAX_SIZE_MB` | 最大可预览 Office 文件大小 | `200` |
| `UPLOAD_SESSION_TTL_HOURS` | 上传会话有效期 | `24` |
| `VITE_API_BASE_URL` | 前端 API Base URL | 留空表示同域相对路径 |

---

## 7. 常用入口

- 用户端：`http://localhost/`
- 管理后台：`http://localhost/admin/users`
- 目录授权：`http://localhost/admin/permissions`
- 操作日志：`http://localhost/admin/logs`
- 回收站：`http://localhost/admin/recycle-bin`
- 存储管理：`http://localhost/admin/storage-directories`
- 健康检查：`GET /health`

---

## 8. 常见问题

1. **上传按钮不可用**：确认当前目录有 `can_upload` 权限；若使用 `managed_local`，还需确认管理员已启用当前存储目录。
2. **Office 预览一直处理中**：检查 `worker`、Redis 与 LibreOffice 是否运行正常。
3. **文件上传后无法预览**：只支持 `pdf/doc/docx/xls/xlsx/ppt/pptx`，且 Office 文件大小不能超过 `PREVIEW_MAX_SIZE_MB`。
4. **回收站恢复失败**：若原父目录已不存在，会返回 `409 PARENT_NOT_FOUND`。
5. **非 Docker 部署没有存储目录**：先由系统管理员创建物理目录，再到 `/admin/storage-directories` 中登记或切换。

---

## 9. 相关文档

- [部署说明](docs/deployment/deployment-zh.md)
- [快速入门](docs/usage/quickstart-zh.md)
- [项目总计划](plan.md)