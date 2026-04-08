# quickstart-zh 文档 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 构建一套中文快速入门与验收说明，通过 README 的中文入口 + `docs/usage/quickstart-zh.md` 提供启动、登录、存储配置与验收步骤。

**Architecture:** README 作为总览，包含部署金句、链接、默认账号、操作提示；所有具体操作流程、常见问题、管理员存储配置描述都集中在 `docs/usage/quickstart-zh.md`，便于后续扩展。采用静态 Markdown 结构，保持与现有配置一致。

**Tech Stack:** Markdown，现有 `.env.example`/`docker-compose.yml`/前端路由作为参考。

---

### Task 1: README 中文快速入口

**Files:**
- Modify: `.worktrees/cloudstorage-mvp/README.md`

**Step 1:** 复查 README 当前内容与 `.env.example`，确认默认管理员账号、服务端口与存储模式描述。

**Step 2:** 添加“中文快速入口”段落，包含：
- Docker 启动命令（`docker compose up --build`）
- 访问 `http://localhost/` 与 `/api/v1/auth/login`
- 默认管理员账号与密码（`admin` / `Admin123!`）
- 简述 `fixed_local` 与 `managed_local` 的区别
- 插入到 `docs/usage/quickstart-zh.md` 的链接与章节要点
- 提示管理员在管理后台的存储目录路径 `/admin/storage-directories`

**Step 3:** 保存并用 `git diff README.md` 检查。

**Step 4:** 确认 README 改动完成后运行 `git status` 验证工作树仅包含预期变更。

**Step 5:** 如果需要提交：
```
cd .worktrees/cloudstorage-mvp
git add README.md
git commit -m "docs: add Chinese quickstart entry"
```

---

### Task 2: `docs/usage/quickstart-zh.md` 详细指南

**Files:**
- Create: `.worktrees/cloudstorage-mvp/docs/usage/quickstart-zh.md`

**Step 1:** 创建文件框架，包含以下小节：
- Docker 启动
- 系统访问与登录
- 存储模式对比
- 管理员配置本地存储目录（非 Docker 提示）
- 验收动作（登录、建目录、上传、预览、下载、回收站）
- 常见问题与注意事项

**Step 2:** 填充每节内容，与现有配置保持一致：
- 启动：`docker compose up --build` + `.env` 中 `APP_ENV`、`STORAGE_BACKEND_MODE` 默认值
- 访问：`http://localhost/`，后端 `http://localhost/api/v1/`，默认 admin 用户
- 存储模式：`fixed_local` 依赖 `STORAGE_ROOT`，`managed_local` 需要在 Admin Console 中创建目标目录并标记“当前”，前端展示目录名但绑定绝对路径，路径示例
- 管理员设置：手动说明 `/admin/storage-directories` 页面如何添加绝对路径和设为当前；强调“当前目录未设置时上传按钮禁用”且需权限
- 验收：有序列出关键动作及预期行为（预览状态、下载、回收站恢复、彻底删除等）
- FAQ：常见问题鼓励检查 `preview_status`、managed_local 未配置、`STORAGE_ROOT` 权限

**Step 3:** 使用 Markdown 表格/列表组织信息，保持术语统一，所有命令/路径为英文。

**Step 4:** 自检：用 `Get-Content` 猜读 `docs/usage/quickstart-zh.md`，确保链接、标题、命令正确；检查 README 中指向该文档的链接是否有效。

**Step 5:** 提交新文档：
```
cd .worktrees/cloudstorage-mvp
git add docs/usage/quickstart-zh.md
git commit -m "docs: add quickstart zh guide"
```

Once the plan is implemented, report back the status and choose execution path (subagent-driven or parallel).
