# CloudStorage Managed Local Storage Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 为 CloudStorage 增加“非 Docker 部署由管理员创建和切换本地存储目录”的能力，同时保证历史文件在路径变更后仍可访问。

**Architecture:** 采用双模式存储架构：`fixed_local` 继续使用环境变量指定的单一存储根目录，`managed_local` 通过数据库维护多个本地存储目录记录，并以“当前生效目录 + 文件绑定目录”的方式实现安全切换。上传、下载、预览、回收站和后台管理接口统一通过存储解析服务获取对应的本地 provider。

**Tech Stack:** FastAPI、SQLAlchemy、Alembic、Pydantic、Pytest、React、TypeScript、Ant Design、TanStack Query、Vitest

---

### Task 1: 为管理式本地存储写后端失败测试

**Files:**
- Create: `backend/tests/test_storage_directories_api.py`
- Modify: `backend/tests/conftest.py`
- Modify: `backend/tests/test_upload_api.py`

**Step 1: Write the failing test**

在 `backend/tests/test_storage_directories_api.py` 中新增这些测试：

```python
def test_admin_can_create_storage_directory(client, auth_headers, tmp_path):
    response = client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "本地盘A", "absolute_path": str(tmp_path / "disk-a")},
        headers=auth_headers,
    )
    assert response.status_code == 201
    payload = response.json()["data"]
    assert payload["name"] == "本地盘A"
    assert payload["is_current"] is True
```

```python
def test_relative_path_is_rejected(client, auth_headers):
    response = client.post(
        "/api/v1/admin/storage-directories",
        json={"name": "bad", "absolute_path": "relative/path"},
        headers=auth_headers,
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_ABSOLUTE_PATH"
```

```python
def test_used_storage_directory_patch_creates_replacement_record(...):
    ...
    assert response.json()["data"]["switched"] is True
```

在 `backend/tests/test_upload_api.py` 中新增：

```python
def test_upload_session_requires_current_storage_directory_in_managed_mode(...):
    response = client.post("/api/v1/upload-sessions", json=payload, headers=auth_headers)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "STORAGE_DIRECTORY_NOT_CONFIGURED"
```

在 `backend/tests/conftest.py` 中预留：

- `managed_settings` fixture
- 创建目录、上传文件时可切换 `storage_backend_mode`

**Step 2: Run test to verify it fails**

Run:

```bash
cd backend
pytest tests/test_storage_directories_api.py tests/test_upload_api.py -q
```

Expected:

- FAIL，因为接口、模型和配置尚不存在

**Step 3: Write minimal implementation**

- 暂不实现生产代码
- 只确保测试文件、fixture 和断言完整表达目标行为

**Step 4: Run test to verify it passes**

Run:

```bash
cd backend
pytest tests/test_storage_directories_api.py tests/test_upload_api.py -q
```

Expected:

- 仍然 FAIL，这是预期结果，作为后续开发基线

**Step 5: Commit**

```bash
git add backend/tests/conftest.py backend/tests/test_storage_directories_api.py backend/tests/test_upload_api.py
git commit -m "test: cover managed local storage backend scenarios"
```

### Task 2: 增加配置、模型和数据库迁移

**Files:**
- Modify: `backend/app/core/config.py`
- Modify: `backend/app/models/__init__.py`
- Create: `backend/alembic/versions/20260408_0002_managed_local_storage.py`
- Modify: `backend/alembic/env.py`
- Modify: `backend/tests/conftest.py`

**Step 1: Write the failing test**

复用 Task 1 中的失败测试，不新增测试文件。

**Step 2: Run test to verify it fails**

Run:

```bash
cd backend
pytest tests/test_storage_directories_api.py::test_admin_can_create_storage_directory -q
```

Expected:

- FAIL，缺少 `StorageDirectory` 模型或字段

**Step 3: Write minimal implementation**

在 `backend/app/core/config.py` 中增加：

- `storage_backend_mode: str = "fixed_local"`

在 `backend/app/models/__init__.py` 中增加：

- `StorageDirectory` 模型
- `File.storage_directory_id`
- `UploadSession.storage_directory_id`

在 Alembic 迁移中：

- 创建 `storage_directories`
- 为 `files`、`upload_sessions` 增加 `storage_directory_id`
- 若需要，为固定模式数据预留空值兼容

**Step 4: Run test to verify it passes**

Run:

```bash
cd backend
pytest tests/test_storage_directories_api.py::test_admin_can_create_storage_directory -q
```

Expected:

- 仍然 FAIL，但错误推进到服务/API 层，说明模型和表结构已接通

**Step 5: Commit**

```bash
git add backend/app/core/config.py backend/app/models/__init__.py backend/alembic/env.py backend/alembic/versions/20260408_0002_managed_local_storage.py backend/tests/conftest.py
git commit -m "feat: add managed local storage schema"
```

### Task 3: 实现后端存储目录服务与运行时解析

**Files:**
- Create: `backend/app/services/storage_directories.py`
- Modify: `backend/app/storage/local.py`
- Modify: `backend/app/main.py`
- Modify: `backend/app/services/files.py`
- Modify: `backend/tests/test_storage_directories_api.py`
- Modify: `backend/tests/test_startup_runtime.py`

**Step 1: Write the failing test**

在 `backend/tests/test_startup_runtime.py` 中新增：

```python
def test_fixed_local_mode_still_initializes_storage(tmp_path):
    ...
    assert app.state.storage_mode == "fixed_local"
```

```python
def test_managed_local_mode_does_not_require_fixed_storage_root(tmp_path):
    ...
    assert app.state.storage_mode == "managed_local"
```

在 `backend/tests/test_storage_directories_api.py` 中增加目录检测、可写状态和自动创建子目录断言。

**Step 2: Run test to verify it fails**

Run:

```bash
cd backend
pytest tests/test_startup_runtime.py tests/test_storage_directories_api.py -q
```

Expected:

- FAIL，启动逻辑和目录检查逻辑未实现

**Step 3: Write minimal implementation**

在 `backend/app/services/storage_directories.py` 中实现：

- `validate_absolute_path()`
- `ensure_storage_subdirs()`
- `check_storage_directory()`
- `get_current_storage_directory()`
- `get_storage_provider_for_directory()`
- `storage_directory_has_persisted_files()`

在 `backend/app/storage/local.py` 中支持：

- 按任意根目录初始化 provider
- 明确暴露 `ensure_dirs()`

在 `backend/app/main.py` 中：

- 根据 `storage_backend_mode` 决定是否初始化固定 provider
- 在 `app.state` 上保存运行模式

在 `backend/app/services/files.py` 中让 `finalize_upload()` 接收目录 provider，而不再依赖全局固定根目录。

**Step 4: Run test to verify it passes**

Run:

```bash
cd backend
pytest tests/test_startup_runtime.py tests/test_storage_directories_api.py -q
```

Expected:

- PASS，启动模式和本地目录检测逻辑正确

**Step 5: Commit**

```bash
git add backend/app/services/storage_directories.py backend/app/storage/local.py backend/app/main.py backend/app/services/files.py backend/tests/test_storage_directories_api.py backend/tests/test_startup_runtime.py
git commit -m "feat: add managed storage runtime services"
```

### Task 4: 实现后台存储目录 API

**Files:**
- Modify: `backend/app/schemas/dto.py`
- Modify: `backend/app/api/v1/admin.py`
- Modify: `backend/app/api/v1/router.py`
- Modify: `backend/app/services/audit.py`
- Modify: `backend/tests/test_storage_directories_api.py`

**Step 1: Write the failing test**

在 `backend/tests/test_storage_directories_api.py` 中补齐：

- 列表接口
- 激活接口
- 检测接口
- 禁用接口
- 已使用目录改路径触发安全切换

例如：

```python
def test_admin_can_activate_storage_directory(...):
    response = client.post(f"/api/v1/admin/storage-directories/{directory_id}/activate", headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["data"]["is_current"] is True
```

**Step 2: Run test to verify it fails**

Run:

```bash
cd backend
pytest tests/test_storage_directories_api.py -q
```

Expected:

- FAIL，API 尚未实现

**Step 3: Write minimal implementation**

在 `backend/app/schemas/dto.py` 中增加：

- `CreateStorageDirectoryRequest`
- `UpdateStorageDirectoryRequest`

在 `backend/app/api/v1/admin.py` 中增加：

- `GET /admin/storage-directories`
- `POST /admin/storage-directories`
- `PATCH /admin/storage-directories/{id}`
- `POST /admin/storage-directories/{id}/activate`
- `POST /admin/storage-directories/{id}/check`
- `POST /admin/storage-directories/{id}/disable`

实现：

- 绝对路径校验
- 自动创建 `originals/previews/uploads`
- 首条记录自动设为当前目录
- 已使用目录改路径时新建记录并切换
- 写入 `audit_logs`

**Step 4: Run test to verify it passes**

Run:

```bash
cd backend
pytest tests/test_storage_directories_api.py -q
```

Expected:

- PASS

**Step 5: Commit**

```bash
git add backend/app/schemas/dto.py backend/app/api/v1/admin.py backend/app/api/v1/router.py backend/app/services/audit.py backend/tests/test_storage_directories_api.py
git commit -m "feat: add admin storage directories api"
```

### Task 5: 让上传、下载、预览、回收站链路按目录路由存储

**Files:**
- Modify: `backend/app/api/v1/files.py`
- Modify: `backend/app/api/v1/admin.py`
- Modify: `backend/app/tasks/preview.py`
- Modify: `backend/app/tasks/celery_app.py`
- Modify: `backend/app/services/files.py`
- Modify: `backend/tests/test_upload_api.py`
- Modify: `backend/tests/test_admin_search_recycle_api.py`

**Step 1: Write the failing test**

在 `backend/tests/test_upload_api.py` 中新增：

```python
def test_file_download_reads_from_bound_storage_directory(...):
    ...
    assert download_response.status_code == 200
```

```python
def test_preview_content_reads_from_bound_storage_directory(...):
    ...
    assert preview_response.status_code == 200
```

在 `backend/tests/test_admin_search_recycle_api.py` 中新增：

```python
def test_purge_deleted_file_removes_objects_from_bound_storage_directory(...):
    ...
```

**Step 2: Run test to verify it fails**

Run:

```bash
cd backend
pytest tests/test_upload_api.py tests/test_admin_search_recycle_api.py -q
```

Expected:

- FAIL，现有代码仍依赖单一 `request.app.state.storage`

**Step 3: Write minimal implementation**

在 `backend/app/api/v1/files.py` 中：

- 创建上传会话时绑定当前目录 `storage_directory_id`
- 分片写入、合并、下载、预览、重试预览都按 `storage_directory_id` 获取 provider
- `managed_local` 且无当前目录时返回 `409 STORAGE_DIRECTORY_NOT_CONFIGURED`

在 `backend/app/tasks/preview.py` 中：

- 任务执行时按文件所属目录获取 provider

在 `backend/app/api/v1/admin.py` 的回收站彻底删除逻辑中：

- 使用文件所属目录 provider 删除原件和预览件

**Step 4: Run test to verify it passes**

Run:

```bash
cd backend
pytest tests/test_upload_api.py tests/test_admin_search_recycle_api.py -q
```

Expected:

- PASS

**Step 5: Commit**

```bash
git add backend/app/api/v1/files.py backend/app/api/v1/admin.py backend/app/tasks/preview.py backend/app/tasks/celery_app.py backend/app/services/files.py backend/tests/test_upload_api.py backend/tests/test_admin_search_recycle_api.py
git commit -m "feat: bind file operations to managed storage directories"
```

### Task 6: 为前端存储管理页面写失败测试

**Files:**
- Modify: `frontend/src/app/App.test.tsx`
- Create: `frontend/src/features/admin/StorageManagement.test.tsx`

**Step 1: Write the failing test**

在 `frontend/src/app/App.test.tsx` 中新增：

```tsx
it('shows 存储管理 menu for system admin in managed local mode', async () => {
  ...
  expect(await screen.findByText('存储管理')).toBeInTheDocument();
});
```

在 `frontend/src/features/admin/StorageManagement.test.tsx` 中新增：

```tsx
it('shows warning when no current storage directory is configured', async () => {
  ...
  expect(await screen.findByText('尚未配置当前生效目录')).toBeInTheDocument();
});
```

```tsx
it('shows safe switch message when editing a used directory', async () => {
  ...
  expect(screen.getByText('保存后将创建新的存储目录并切换为当前目录')).toBeInTheDocument();
});
```

**Step 2: Run test to verify it fails**

Run:

```bash
cd frontend
npm test -- src/app/App.test.tsx src/features/admin/StorageManagement.test.tsx
```

Expected:

- FAIL，因为前端页面和菜单尚不存在

**Step 3: Write minimal implementation**

- 暂不实现页面，仅确保测试准确描述目标交互

**Step 4: Run test to verify it passes**

Run:

```bash
cd frontend
npm test -- src/app/App.test.tsx src/features/admin/StorageManagement.test.tsx
```

Expected:

- 仍然 FAIL，作为前端开发基线

**Step 5: Commit**

```bash
git add frontend/src/app/App.test.tsx frontend/src/features/admin/StorageManagement.test.tsx
git commit -m "test: cover storage management admin ui"
```

### Task 7: 实现前端存储管理页面与菜单

**Files:**
- Modify: `frontend/src/app/App.tsx`
- Modify: `frontend/src/features/admin/AdminPages.tsx`
- Create: `frontend/src/features/admin/StorageManagementPage.tsx`
- Modify: `frontend/src/shared/api/client.ts`
- Modify: `frontend/src/features/admin/StorageManagement.test.tsx`

**Step 1: Write the failing test**

复用 Task 6 中失败测试。

**Step 2: Run test to verify it fails**

Run:

```bash
cd frontend
npm test -- src/app/App.test.tsx src/features/admin/StorageManagement.test.tsx
```

Expected:

- FAIL

**Step 3: Write minimal implementation**

在 `frontend/src/features/admin/StorageManagementPage.tsx` 中实现：

- 概览卡
- 目录列表
- 新增目录弹窗
- 编辑目录弹窗
- 设为当前、检测、禁用按钮
- “未配置当前目录”告警

在 `frontend/src/app/App.tsx` 中：

- 增加 `/admin/storage-directories` 路由

在 `frontend/src/features/admin/AdminPages.tsx` 或其 shell 中：

- 新增“存储管理”菜单项
- 仅当后端返回 `managed_local` 模式时显示

**Step 4: Run test to verify it passes**

Run:

```bash
cd frontend
npm test -- src/app/App.test.tsx src/features/admin/StorageManagement.test.tsx
```

Expected:

- PASS

**Step 5: Commit**

```bash
git add frontend/src/app/App.tsx frontend/src/features/admin/AdminPages.tsx frontend/src/features/admin/StorageManagementPage.tsx frontend/src/shared/api/client.ts frontend/src/features/admin/StorageManagement.test.tsx
git commit -m "feat: add storage management admin page"
```

### Task 8: 连接上传禁用提示、文档与全量验证

**Files:**
- Modify: `frontend/src/features/files/FileCenterPage.tsx`
- Modify: `frontend/src/app/App.test.tsx`
- Modify: `README.md`
- Modify: `.env.example`
- Modify: `docker-compose.yml`

**Step 1: Write the failing test**

在 `frontend/src/app/App.test.tsx` 中新增：

```tsx
it('shows upload disabled message when managed local mode has no storage directory', async () => {
  ...
  expect(await screen.findByText('请先在管理后台配置本地存储目录')).toBeInTheDocument();
});
```

**Step 2: Run test to verify it fails**

Run:

```bash
cd frontend
npm test -- src/app/App.test.tsx
```

Expected:

- FAIL，文件中心尚未消费新状态

**Step 3: Write minimal implementation**

在 `frontend/src/features/files/FileCenterPage.tsx` 中：

- 读取后端返回的运行模式 / 存储配置状态
- 未配置目录时禁用上传按钮并显示中文提示

在 `README.md` 和 `.env.example` 中补充：

- `fixed_local` 与 `managed_local` 的使用方式
- 非 Docker 部署下如何由管理员创建目录

在 `docker-compose.yml` 中明确：

- Docker 默认使用 `fixed_local`

**Step 4: Run test/build to verify it passes**

Run:

```bash
cd backend && pytest tests -q
cd ../frontend && npm test && npm run build
```

Expected:

- backend tests PASS
- frontend tests PASS
- frontend build PASS

**Step 5: Commit**

```bash
git add frontend/src/features/files/FileCenterPage.tsx frontend/src/app/App.test.tsx README.md .env.example docker-compose.yml
git commit -m "chore: document managed local storage deployment"
```
