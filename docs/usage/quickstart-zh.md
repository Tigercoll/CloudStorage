# 快速入门与验收指南（中文版）

本指南聚焦「Docker 或非 Docker 部署后如何启动、访问、登录、配置存储与完成基础验收」，配合 README 中的中文快速入口一起使用。

## 1. Docker 启动
1. 克隆仓库后进入 `./worktrees/cloudstorage-mvp` 目录，确保 `docker compose` 版本 >= 1.29。
2. 复制 `.env.example` 为 `.env`，设置 `SECRET_KEY` 与生产所需的 `APP_ENV`、`ACCESS_TOKEN_EXPIRE_MINUTES` 等变量；默认 `STORAGE_BACKEND_MODE=fixed_local`。
3. 运行 `docker compose up --build`，启动 `web`（Nginx 前端+反向代理）、`backend`、`worker`、`postgres`、`redis`。
4. 第一次启动时 `backend` 会自动执行 `alembic upgrade head`；等待日志显示 `Uvicorn running on http://0.0.0.0:8000`。
5. 文件、预览与上传分片默认写入 `./data/storage`，请确保宿主机目录存在并赋予服务用户读写权限。

## 2. 系统访问与登录
- 访问：浏览器打开 `http://localhost/` 进入用户端；管理员可切换到 `http://localhost/admin/` 的后台。
- 后端 API 基础地址 `http://localhost/api/v1/`，未携带 Token 的请求将返回 `401 Unauthorized`。
- 默认管理员账号见 `.env.example`：用户名 `admin`、密码 `Admin123!`；首次登录后建议在“用户管理”界面修改密码。
- 登录接口：`POST /api/v1/auth/login`，请求体示例：
  ```json
  { "username": "admin", "password": "Admin123!" }
  ```
- 登录成功会返回 `{ access_token, token_type, expires_in, user }`，前端保存 `access_token` 并在 `Authorization: Bearer <token>` 中使用。

## 3. 存储模式与权限区别
| 名称 | 描述 | 关键配置 |
| --- | --- | --- |
| `fixed_local`（默认） | 所有文件统一写入 `STORAGE_ROOT`（Docker 默认映射 `./data/storage`） | `STORAGE_BACKEND_MODE=fixed_local`，`STORAGE_ROOT` 必须存在且可写 |
| `managed_local` | 管理员在后台 `/admin/storage-directories` 里手动注册多个本地目录，普通成员只看到目录名称，实际对应绝对路径；需设置“当前目录”才可上传 | `STORAGE_BACKEND_MODE=managed_local`，后台添加路径并设为“当前” |

- `managed_local` 模式下，必须在管理后台点击“设为当前”的目录才会对普通成员打开上传按钮，否则文件中心会提示“请先在管理后台配置本地存储目录”，上传、创建目录等写操作会禁用。
- 如果部署环境不是 Docker，需确保服务进程对指定的绝对路径拥有读写权限；界面仅展示“目录名称”，但下面显示的“存储路径”即绝对路径。
- 详细界面步骤与字段说明请参考 README 中的「中文快速入口」段落与本指南后续章节。

## 4. 管理员配置本地存储目录（非 Docker / managed_local 模式）
1. 设置环境变量 `STORAGE_BACKEND_MODE=managed_local` 并重启 `backend`/`worker`。
2. 登录管理员账号，进入 Admin Console → 存储目录（`/admin/storage-directories`）。
3. 点击“新增目录”：填写“目录名称”（如“部门A归档”）、“物理路径”（绝对路径，例如 `D:\storage\departmentA`）、可选的描述。
4. 创建完成后，选中目录并点击“设为当前”，界面会提示当前目录已更新；仅当前目录才可用于普通成员上传与新建子目录。
5. 如果后端所在主机有多个路径，重复上述步骤即可添加多个存储目录。
6. 后续可在该页面禁用某个目录，或更换当前目录；目录更改不会影响已经上传的文件（它们仍指向原有绝对路径）。

## 5. 基础验收步骤
1. **登录**：使用管理员账号登录，打开文件中心，确认左侧目录树与列表可正常加载。
2. **建目录**：在文件中心创建一个子目录或使用已有的顶级目录。
3. **上传**：点击上传按钮，选择一个 PDF 或 Office 文档，可顺利完成上传并显示文件列表；上传过程中若启用 managed_local 模式，确认当前目录已设置为“当前”。
4. **预览**：在文件列表点击预览，观察 `/api/v1/files/{file_id}/preview` 返回的 `preview_status`（`none`, `pending`, `processing`, `ready`, `failed`）并借助 `/preview/content` 获取 PDF 流；`failed` 状态可点击“重试预览”。
5. **下载**：点击下载按钮（`GET /files/{file_id}/download`），浏览器应带上原始文件名完成下载。
6. **删除与回收站**：删除文件后确认其在回收站列表可见；管理员可在 `/admin/recycle-bin` 恢复或彻底删除，彻底删除时会同步清理原件与预览 PDF。
7. **日志核查**：在管理后台的操作日志中筛选 `action=upload_complete` / `delete` 等，确认对应 `result=success`，便于后续审计。

## 6. 常见问题与注意事项
- **上传按钮不可用**：确认是否在 `managed_local` 模式下未设置“当前目录”，或当前目录无写权限；可在存储目录列表查看“状态”与“当前”标记。
- **`preview_status` 一直 `pending`**：检查 Celery worker 是否正常运行；若 worker 重启会重新入队任务；`preview_jobs` 表中 `error_message` 可帮助排查。
- **文件列表看不到某个目录**：因为权限按目录分配，普通成员只会看到被授权目录，可在管理端 `目录授权` 页面补充授权。
- **非 Docker 部署要指定绝对路径**：在 `managed_local` 模式下，界面只显示目录名，但保存的路径必须是服务端可访问的绝对路径；建议使用 `D:\cloudstorage\deptA` 或 `/opt/cloudstorage/deptB`。
- **`fixed_local` 模式需保证 `STORAGE_ROOT` 可写**：Docker Compose 默认挂载 `./data/storage`，手动部署时需创建并 `chown` 给运行用户。
- **默认管理员账号**：如 `.env` 被修改，请更新文档中的登录信息，或在管理端创建新系统管理员。
- **Token 失效**：默认 `ACCESS_TOKEN_EXPIRE_MINUTES=480`，即 8 小时；前端登录后刷新网页会自动重新获取。

如需更多拓展内容（例如 API 细节、前端路由、审核日志范例），请继续阅读 README 与后续文档。
