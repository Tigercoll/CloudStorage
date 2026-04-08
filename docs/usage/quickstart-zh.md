# CloudStorage 快速入门与常见操作指南

本页补充 README 与部署说明，帮助你在完成环境准备后快速验证核心链路。

## 1. 准备环境

1. 复制环境变量模板：
   ```bash
   cp .env.example .env
   ```
2. 设置 `STORAGE_ROOT`（默认 `/data/storage`）与 `STORAGE_BACKEND_MODE`（默认 `fixed_local`）。
3. 若 `STORAGE_BACKEND_MODE=managed_local` 或未使用 Docker，系统管理员需手动创建 `STORAGE_ROOT` 所指向的绝对路径，以及 `originals/`、`previews/`、`uploads/` 子目录。
4. 成员端界面只显示目录名称；绝对路径在 `.env` 或管理后台“存储管理”页面维护。

## 2. Docker Compose 快速启动

### 2.1 运行一键脚本

```powershell
.\scripts\docker-up.ps1
```

```bash
bash ./scripts/docker-up.sh
```

脚本会自动创建 `data/storage`，并拉起 `web`、`backend`、`worker`、`postgres`、`redis`。

### 2.2 校验服务

```bash
docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health').read().decode())"
```

返回 `{"data":{"status":"ok"},"meta":{}}` 代表服务正常。

### 2.3 默认访问地址

- 用户端：`http://localhost/`
- 管理后台：`http://localhost/admin/users`
- API 基准：`http://localhost/api/v1/`
- 默认管理员账号：`admin`
- 默认管理员密码：`.env` 中的 `INITIAL_ADMIN_PASSWORD`

## 3. 非 Docker 本地开发流程

1. 运行依赖安装脚本：
   ```powershell
   .\scripts\dev-install.ps1
   ```
   ```bash
   bash ./scripts/dev-install.sh
   ```
2. 自行启动 PostgreSQL 16、Redis 7、LibreOffice。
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
6. 若为 `managed_local` 或纯本地部署，请确保管理员先在宿主机上创建物理目录，再到 `/admin/storage-directories` 中登记这些路径。

## 4. 管理后台常用入口

- 用户管理：`/admin/users`
- 目录授权：`/admin/permissions`
- 操作日志：`/admin/logs`
- 回收站：`/admin/recycle-bin`
- 存储管理：`/admin/storage-directories`

## 5. 存储模型说明

- `fixed_local`：使用固定根目录，Docker 启动脚本会自动创建 `./data/storage`。
- `managed_local`：管理员手动登记多个本地绝对路径，前端只展示目录名称，不向成员暴露实际物理路径。

**重要提示：** 任何非 Docker 部署都必须由系统管理员提前创建物理存储目录，否则上传、预览与清理流程会失败。

## 6. 快速验收建议

1. 用管理员账号登录，确认 `/admin/users`、`/admin/permissions` 可访问。
2. 在文件中心进入已授权目录，创建子目录并上传一个 PDF 或 Office 文件。
3. 访问预览页，确认 `preview_status` 能在 `pending / processing / ready / failed` 之间正确流转。
4. 删除文件后到 `/admin/recycle-bin` 检查是否可恢复。
5. 若使用 `managed_local`，到 `/admin/storage-directories` 执行“检查路径”并确认当前目录状态正常。

## 7. 常见问题

1. 登录失败或账号禁用：到 `/admin/users` 检查状态并重置密码。
2. 上传按钮灰显：确认目录授权中具有 `can_upload` 权限，并且当前存储目录已启用。
3. 预览失败：确认 Worker、Redis、LibreOffice 正常运行；必要时在预览页点击“重试预览”。
4. 文件或目录看不到：可能被软删除，可到 `/admin/recycle-bin` 查看与恢复。

## 8. 参考文档

- [README（整体概览）](../../README.md)
- [部署说明](../deployment/deployment-zh.md)