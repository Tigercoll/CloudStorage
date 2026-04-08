# 管理后台中文 UI 升级 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将管理后台升级为统一的中文企业后台界面，修复乱码并提升导航、筛选、表格、弹窗与危险操作区的可用性。

**Architecture:** 继续基于现有 React + Ant Design 页面结构实现，不改后端接口。通过重写 `AdminShell`、优化 `AdminPages` 页面结构、统一 `StorageManagementPage` 中文文案和状态表达，并补齐前端回归测试完成落地。

**Tech Stack:** React 18、TypeScript、Vite、Ant Design、TanStack Query、Vitest、Testing Library。

---

### Task 1: 固化设计与基线

**Files:**
- Create: `docs/plans/2026-04-09-admin-chinese-ui-design.md`
- Create: `docs/plans/2026-04-09-admin-chinese-ui-implementation.md`

**Step 1: 写入设计文档**
- 保存本轮管理后台视觉与交互设计说明。

**Step 2: 写入实施计划**
- 记录本次前端改造任务、文件路径与验证命令。

**Step 3: 自查路径与日期**
- 确认文档保存在 `docs/plans/` 下，日期为 `2026-04-09`。

### Task 2: 先写失败测试，锁定中文后台基线

**Files:**
- Modify: `frontend/src/app/App.test.tsx`
- Modify: `frontend/src/features/admin/StorageManagement.test.tsx`
- Create: `frontend/src/features/admin/AdminPages.test.tsx`

**Step 1: 更新 App.test.tsx 中文断言**
- 将后台导航、登录页、存储管理相关断言改为目标中文文案。

**Step 2: 更新 StorageManagement.test.tsx 中文断言**
- 将存储告警、编辑说明等断言改为自然中文。

**Step 3: 新增 AdminPages.test.tsx**
- 为日志详情“查看详情”交互增加测试。

**Step 4: 运行前端测试，确认先失败**
- Run: `npm test -- --runInBand`
- Expected: 至少后台相关断言失败，证明测试覆盖到本轮变更。

### Task 3: 重做后台外壳 AdminShell

**Files:**
- Modify: `frontend/src/features/admin/AdminShell.tsx`

**Step 1: 修复全部乱码中文**
- 重写菜单、标题、副标题、按钮文案为 UTF-8 中文。

**Step 2: 优化左侧品牌卡与菜单层级**
- 强化后台品牌卡、说明文字、当前选中菜单表现。

**Step 3: 优化顶栏信息结构**
- 左侧展示管理员身份，右侧展示“返回文件中心 / 退出登录”。

**Step 4: 运行相关测试**
- Run: `npm test -- App.test.tsx`
- Expected: 通过。

### Task 4: 升级 AdminPages 页面结构与中文文案

**Files:**
- Modify: `frontend/src/features/admin/AdminPages.tsx`

**Step 1: 用户管理页统一中文与信息层级**
- 优化页头、副标题、指标卡、筛选条、表格与弹窗文案。

**Step 2: 目录授权页升级为工作台布局**
- 统一说明文案、当前目录指标、授权标签与空状态。

**Step 3: 操作日志页改为审计查询台**
- 将 JSON 详情改为“查看详情”按钮 + 弹窗/抽屉。

**Step 4: 回收站页强化危险操作提示**
- 优化提示区、标签、按钮主次与确认文案。

**Step 5: 运行新增 AdminPages 测试**
- Run: `npm test -- AdminPages.test.tsx`
- Expected: 通过。

### Task 5: 升级存储管理页 StorageManagementPage

**Files:**
- Modify: `frontend/src/features/admin/StorageManagementPage.tsx`

**Step 1: 修复全部乱码中文**
- 将页头、指标卡、告警、表格列、弹窗内容改为自然中文。

**Step 2: 强化 fixed_local / managed_local 提示**
- 明确说明当前模式与管理员操作路径。

**Step 3: 优化表格与弹窗层级**
- 界面主显示目录名，路径仅在弹窗中维护，动作优先级清晰。

**Step 4: 运行存储管理相关测试**
- Run: `npm test -- StorageManagement.test.tsx`
- Expected: 通过。

### Task 6: 全量验证与构建

**Files:**
- Modify if needed: `frontend/src/app/App.tsx`
- Modify if needed: `frontend/src/shared/components/EnterprisePage.tsx`

**Step 1: 跑前端测试**
- Run: `npm test`
- Expected: 全部通过。

**Step 2: 跑前端构建**
- Run: `npm run build`
- Expected: 构建成功。

**Step 3: 人工快速检查后台页面**
- Run: `docker compose up -d`（如需）并访问后台页面。
- Expected: 中文无乱码，导航/页头/筛选/表格结构统一。

**Step 4: 整理变更说明**
- 总结已完成页面、测试结果与剩余可选优化项。
