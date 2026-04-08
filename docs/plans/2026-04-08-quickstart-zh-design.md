# quickstart-zh 文档设计

## 目标
- 让终端用户只需参考 README 中的中文入口和 `docs/usage/quickstart-zh.md`，就能完成 Docker 启动、访问、登录、存储模式理解与基础验收流程。

## 架构概览
- README 保留中英文概要，但重点用中文呈现“如何上手”的导航、统一说明：启动、访问地址、默认管理员、存储模式概念、文档链接。
- 详细步骤写在 `docs/usage/quickstart-zh.md`。
- 文档章节划分：环境准备 → 启动与访问 → 登录与权限 → 存储模式对比与配置 → 验收步骤 → 常见问题与注意事项。

## 目标受众与体验
- 主要对象是部署维护人员（系统管理员）和普通成员。
- 文本全部中文，命令/路径保持英文以便复制。
- 按流程带入：先启动，再访问、登录，了解存储模式和手动配置，再跟着验收步骤操作。

## 锚点与链接
- README 加入“中文快速入门”部分，列出主要步骤的摘要和超链接，指向 docs 中的小节。
- docs 中每个小节用标题，方便锚点跳转。
- 在常见问题中强调 managed_local 不配置时上传按钮禁用、fixed_local 依赖 STORAGE_ROOT。

## 里程碑
1. README 新增中文“快速入口”，并公告文档位置及关键运行命令。篇幅 ~6 小节。
2. `docs/usage/quickstart-zh.md` 完整蒙古：启动、访问、登录/认证、存储模式、非 Docker 管理员操作、验收步骤、常见问题。
3. 自检：确认命令与当前 `.env.example`、docker-compose、前端路由一致；验证文档中列出的 URL/端点可在现有配置中访问。

## 需要的材料
- `.env.example` 中的默认管理员/端口/存储配置（已知）。
- 现状：Docker Compose 80 -> web, 8000 -> backend; admin login route.
- Managed storage 模式的 UI 路径 `/admin/storage-directories`。
