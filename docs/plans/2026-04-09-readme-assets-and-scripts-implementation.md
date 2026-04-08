# README 配图 / 流程图与一键脚本 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 为项目补齐 README Mermaid 流程图，以及可直接使用的 PowerShell / Bash 一键安装与启动脚本，并把说明接入 README 与部署文档。

**Architecture:** 采用“文档 + 脚本”双落地方式。README 负责展示流程图和入口，`scripts/` 目录负责执行辅助命令，部署文档负责补充适用范围、限制与使用示例。

**Tech Stack:** Markdown、Mermaid、PowerShell、Bash、Docker Compose、npm、pip。

---

### Task 1: 补设计与实施文档

**Files:**
- Create: `docs/plans/2026-04-09-readme-assets-and-scripts-design.md`
- Create: `docs/plans/2026-04-09-readme-assets-and-scripts-implementation.md`

**Step 1: 写设计文档**
- 记录 Mermaid 图、脚本范围和文档接入策略。

**Step 2: 写实施计划**
- 列出脚本文件、README 更新点和验证命令。

### Task 2: 新增一键脚本

**Files:**
- Create: `scripts/docker-up.ps1`
- Create: `scripts/docker-up.sh`
- Create: `scripts/dev-install.ps1`
- Create: `scripts/dev-install.sh`

**Step 1: 编写 Docker 启动脚本**
- 自动创建 `data/storage`
- 调用 `docker compose up --build -d`
- 输出访问地址

**Step 2: 编写本地开发安装脚本**
- 检查 Python / Node
- 安装后端与前端依赖
- 输出下一步启动命令

**Step 3: 保持脚本尽量无破坏性**
- 不覆盖 `.env`
- 不删除数据目录

### Task 3: 更新 README 与部署文档

**Files:**
- Modify: `README.md`
- Modify: `docs/deployment/deployment-zh.md`

**Step 1: README 接入 Mermaid**
- 增加系统架构图
- 增加 Docker 启动流程图
- 增加 `managed_local` 配置流程图

**Step 2: README 接入脚本说明**
- 增加脚本列表
- 增加运行示例
- 增加适用范围说明

**Step 3: 部署文档补脚本章节**
- 补充脚本入口
- 说明 Docker 与非 Docker 的使用方式

### Task 4: 验证

**Files:**
- Verify only

**Step 1: 校验脚本存在**
- Run: `Get-ChildItem scripts`

**Step 2: 校验 PowerShell 语法**
- Run: `Get-Command powershell; [void][System.Management.Automation.PSParser]::Tokenize((Get-Content scripts/docker-up.ps1 -Raw), [ref]$null)`

**Step 3: 校验 Bash 语法**
- Run: `bash -n scripts/docker-up.sh`
- Run: `bash -n scripts/dev-install.sh`

**Step 4: 校验文档接入**
- Run: `rg -n "mermaid|docker-up|dev-install" README.md docs/deployment/deployment-zh.md`
