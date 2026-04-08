# README 与部署/快速入门一致性同步计划 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 统一 README、部署文档与快速入门的中文说明、流程图、脚本入口和链接，修复编码可读性问题，并确认交付内容一致。

**Architecture:** 以 README 为主视图，先修复多处乱码并按结构划分流程、部署、脚本、存储等章节，再同步相同内容到 docs/deployment/deployment-zh.md 与 docs/usage/quickstart-zh.md，保持 API、命令、链接一致。

**Tech Stack:** GitHub Markdown、Mermaid、PowerShell/Bash 脚本说明、文档校对。
---

### Task 1: 优化 README 中文内容与流程示意

**Files:**
- Modify: README.md

**Step 1: 统一编码与基础分段**
- 将 README 恢复为正常中文字符，移除或替换乱码内容。
- 确保标题/列表/代码块语法正确。

**Step 2: 重排章节顺序**
- 保留 Mermaid 流程图结构，但更新每个节点描述使其语义清晰。
- 明确分为“系统架构”“文档导航”“快速启动”“脚本说明”“存储模型”等段落，顺序与部署/使用文档保持一致。

**Step 3: 衔接脚本与说明**
- 在 README 中为 scripts/docker-up.* 和 scripts/dev-install.* 提供 PS/Bash 用法。
- 说明非 Docker 部署时需管理员创建本地存储路径的规则。

**Step 4: 增补验证/链接信息**
- 确保 README 提供健康检查命令、默认管理员、可访问 URL 等信息。
- 文末列出 docs/deployment/deployment-zh.md 和 docs/usage/quickstart-zh.md 链接。

### Task 2: 同步部署文档

**Files:**
- Modify: docs/deployment/deployment-zh.md

**Step 1: 调整结构与内容**
- 将文档内容与 README 的“部署流程”保持一比一主干，使用相同术语。
- 加入关于非 Docker 部署由管理员创建存储目录的说明。

**Step 2: 引入脚本说明与命令**
- 确保 PowerShell/Bash 的启动脚本指引与 README 一致（语法、路径）。
- 添加健康检查命令和访问路径说明。

**Step 3: 确认链接与列表**
- 更新文末“相关文档”链接，指向 README 和 quickstart。

### Task 3: 同步快速入门文档

**Files:**
- Modify: docs/usage/quickstart-zh.md

**Step 1: 梳理 quickstart 步骤**
- 依据 README/部署文档，按照“准备环境→启动服务→访问→基础操作”顺序说明。

**Step 2: 填充脚本说明与验证**
- 添加脚本执行说明（PowerShell/Bash）与 docker compose exec backend python ... 健康检查。
- 说明 managed_local 模式和 Office 预览状态等，与 README 表述对齐。

**Step 3: 补充“常见问题/注意事项”**
- 明确默认管理员，如何检查 worker/Redis 等必要服务。
- 强调非 Docker 情景下管理员需手动创建存储目录。

### Task 4: 自查与验证

**Files:**
- Validate without modifying files.

**Step 1: Markdown/Mermaid 校验**
- 确保 README 中 Mermaid 图无语法问题（节点完整、括号闭合），可用 mermaid-cli 或人工检查。

**Step 2: 链接与命令一致性**
- 逐条比对 README、部署、快速入门的命令/链接，确认术语和路径一致。

**Step 3: 脚本说明一致性**
- 确认 README 与 docs 两处都提及 PowerShell/Bash 脚本且说明相同。

**Step 4: 汇总说明**
- 准备最终提交时描述已修改的文件、所做工作、以及自查步骤。
