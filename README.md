# CloudStorage

CloudStorage is a collaborative document cloud for internal teams. This repository contains a React frontend, a FastAPI backend, and Docker Compose deployment for PostgreSQL, Redis, Celery, and Nginx.

## 中文快速入口

### 1. 启动命令
- 运行 `docker compose up --build` 来启动 frontend、backend、worker、postgres 与 redis；backend 会在启动前执行 `alembic upgrade head`。
- 默认环境变量参考 `.env.example`：`APP_ENV=production`、`STORAGE_BACKEND_MODE=fixed_local`、`SECRET_KEY` 需自定义，`ACCESS_TOKEN_EXPIRE_MINUTES=480`、`STORAGE_ROOT`（默认 `./data/storage`）。
- Docker Compose 中会挂载 `./data/storage`，确保宿主机目录存在且权限正确。

### 2. 访问与登录
- 打开浏览器访问 `http://localhost/` 进入文件中心；管理员可通过 `/admin/` 进入管理后台。
- API 基础路径 `http://localhost/api/v1/`，未登录的请求会返回 `401`。
- 默认管理员凭据见 `.env.example`：用户名 `admin`、密码 `Admin123!`（建议首次登录后马上修改密码）。
- 登录接口：`POST /api/v1/auth/login`，请求体示例 `{ "username": "admin", "password": "Admin123!" }`；成功后返回 `access_token`，前端存入 `localStorage`。

### 3. 存储模式对比
- `fixed_local`（默认）：由 `STORAGE_ROOT` 指定一个目录（Docker 中为 `./data/storage`），所有文件读写都在这个目录完成；服务账号必须具备读写权限。
- `managed_local`：管理员在管理后台 `/admin/storage-directories` 里手动注册多个本地目录，页面只显示“目录名称”，但实际内部关联的是绝对路径；还要为其中一个目录设置“当前”状态，普通成员才可上传。
- 若设置了 `STORAGE_BACKEND_MODE=managed_local`，但还没有配置“当前”目录，文件中心会提示“请先在管理后台配置本地存储目录”，上传按钮保持禁用。
- 详尽操作步骤与管理员界面说明请参考：[docs/usage/quickstart-zh.md](docs/usage/quickstart-zh.md)。

### 4. 管理后台提示
- 系统管理员拥有 `system_admin` 角色，可在 Admin Console 完成用户建号、目录授权、操作日志和回收站恢复。
- 在“存储目录”页面新增项时，填写目录名称、可读写的绝对路径、所属机器（可选）与描述，确保服务进程对路径拥有权限。
- 新增目录后点击“设为当前”才能被上传使用；非当前目录不会对普通成员可见。
- 如果某个物理路径失效，先在配置页将其禁用或删除，再配置新的路径。

### 5. 快速验收链路
- 登录管理员，进入文件中心，确认可以看到目录树及文件列表。
- 创建目录或选中已有目录，点击上传按钮，选择文档并完成上传；后台会异步生成 PDF 预览。
- 点击某个 Office/PDF 文件，访问 `GET /api/v1/files/{file_id}/preview` 查看状态；成功后通过 `GET /preview/content` 返回 PDF 流。
- 点击下载按钮（`GET /api/v1/files/{file_id}/download`）确认文件可顺利传输。
- 删除文件后它会进入回收站，管理员可在 `GET /admin/recycle-bin` 页面恢复或彻底删除（彻底删除会同时清理原件和预览 PDF）。
- 其他操作（重命名、移动、标签、权限配置）可参考管理后台页面。详细验收步骤请查看：[docs/usage/quickstart-zh.md](docs/usage/quickstart-zh.md)。

## Stack
- Frontend: React, TypeScript, Vite, Ant Design, TanStack Query
- Backend: FastAPI, SQLAlchemy, JWT auth, Celery workers
- Infra: PostgreSQL 16, Redis 7, Docker Compose, Nginx

## Local development

### Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -e .[dev]
alembic upgrade head
pytest tests -q
uvicorn app.main:app --reload
```

### Frontend
```bash
cd frontend
npm install
npm test
npm run dev
```

## Docker
```bash
docker compose up --build
```

The backend container runs `alembic upgrade head` before starting Uvicorn.
Docker Compose defaults to `fixed_local` storage mode and mounts `./data/storage` into containers.

## Storage modes
- `fixed_local` (default): backend reads/writes files under `STORAGE_ROOT`.
- `managed_local`: storage roots are managed by system admin in Admin Console (`/admin/storage-directories`).

### Non-Docker deployment with managed local storage
1. Set `STORAGE_BACKEND_MODE=managed_local`.
2. Start backend/worker services.
3. Login as system admin and open Admin Console > Storage Management.
4. Create a local storage directory with an absolute path and set it as current.
5. After at least one current directory exists, upload in File Center becomes available for admins.

Notes:
- The service account must have read/write permission on configured absolute paths.
- In `managed_local` mode, `STORAGE_ROOT` is not used for runtime writes.

Default admin credentials come from `.env.example`:
- username: `admin`
- password: `Admin123!`

## Implemented backend endpoints
- `/api/v1/auth/*`
- `/api/v1/admin/users`
- `/api/v1/admin/roles`
- `/api/v1/admin/logs`
- `/api/v1/admin/recycle-bin`
- `/api/v1/directories/*`
- `/api/v1/upload-sessions/*`
- `/api/v1/files/*`
- `/api/v1/search`

## Frontend capabilities (MVP)
- File center: folder create, upload, search, preview, download, rename, move, delete
- Preview page: state-aware preview, polling for conversion status, retry action for failed jobs
- Admin console: user management, directory grants, log filtering, recycle restore/purge
