# README 配图 / 流程图与一键脚本设计

## 背景

当前项目已经有较完整的 README、快速入门与部署说明，但还缺少两类“交付友好型”内容：

1. **适合 GitHub 首页展示的流程图**
2. **适合演示和新环境初始化的一键脚本**

这会导致新接手的人虽然能看懂文档，但仍需要自己整理启动步骤。

---

## 目标

本轮补齐以下内容：

1. 在 `README.md` 中加入可直接渲染的 Mermaid 流程图
2. 新增 `scripts/` 目录
3. 提供 Windows PowerShell 与 Bash 两套脚本
4. 在 README / 部署文档中补上“一键安装 / 一键启动”说明

---

## 设计方案

### 方案 A（采用）

- README 中使用 **Mermaid** 流程图
- 新增：
  - `scripts/docker-up.ps1`
  - `scripts/docker-up.sh`
  - `scripts/dev-install.ps1`
  - `scripts/dev-install.sh`
- 文档中分别说明：
  - Docker 一键启动
  - 本地开发一键安装
  - 脚本适用范围与前置条件

优点：
- GitHub 可直接渲染
- 不依赖额外图片资源
- 脚本实际可执行，不只是文档描述
- Windows / Linux / macOS 都有覆盖

缺点：
- 后续如果部署方式变化，需要同步更新脚本

### 方案 B

- 只加 Mermaid 流程图，不提供脚本

优点：维护简单  
缺点：落地感不够，用户仍需手工执行一堆命令

### 方案 C

- 只提供脚本，不做 README 可视化

优点：执行层面直接  
缺点：GitHub 首页表达力不足

---

## 采用内容

### README 流程图

计划加入 3 张 Mermaid 图：

1. **系统架构图**
   - 浏览器
   - Nginx
   - Frontend
   - Backend
   - Worker
   - PostgreSQL
   - Redis
   - Local Storage

2. **Docker 启动流程图**
   - 修改环境变量
   - 创建存储目录
   - 执行 `docker compose up`
   - 访问系统
   - 登录管理员

3. **`managed_local` 配置流程图**
   - 管理员登录
   - 打开存储管理
   - 新增目录
   - 设置当前目录
   - 开放上传

### 一键脚本

#### 1. Docker 一键启动脚本

用途：
- 检查关键文件
- 自动创建 `data/storage`
- 执行 `docker compose up --build -d`
- 输出访问地址与登录信息提示

#### 2. 本地开发一键安装脚本

用途：
- 检查 Python / Node 是否存在
- 安装后端依赖
- 安装前端依赖
- 输出后续启动命令

---

## 约束

1. 脚本不做高风险系统修改
2. 不自动重写用户已有 `.env` 文件
3. 文档中明确说明：
   - 脚本是“辅助启动”
   - 生产环境仍建议人工检查配置

---

## 验证方式

1. 检查脚本文件是否存在
2. PowerShell 脚本执行语法检查
3. Bash 脚本执行语法检查
4. README 中确认 Mermaid 与脚本说明已接入
