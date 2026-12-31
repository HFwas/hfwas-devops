# 项目概览 · 代码变更

> 日期：2026-12-31
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-28 | 建立设计、原型、实现与验证映射 |
| v0.2 | 2026-12-31 | 记录实际实现、16 态比对及回归结果 |

---

## 1. 实施结果与映射

依据[设计](design.md)与[统一原型 v1.32](../../../product/06-prototype/pm/index.html#/project-overview)。冻结信息及共享组件对账见[原型契约](prototype-contract.md)。

| 设计 | 画面 / 路由 | 实现文件（按模块相对路径） | 依赖 |
|---|---|---|---|
| §1、3 | P15 /pm/projects/:projectId/overview | frontend/src/router.tsx、modules/pm/nav.ts、pages/ProjectListPage.tsx、components/console/AppShell.tsx、AppSidebar.tsx、breadcrumbs.ts | SidebarMenuButton、Link |
| §1–4 | P15 资料、动态、统计与成员 | modules/pm/pages/ProjectOverviewPage.tsx、api/overview.ts、components/console/ResourceOverview.tsx | PageHeader、Card、Avatar、StatusIcon、OverviewMetricCards、Select、TanStack Query |
| §2–4 | O16–19 叠加 P15 | modules/pm/pages/ProjectOverviewDialogs.tsx | Dialog、ConfirmDialog、Label、Input、Textarea、RadioGroup、Zod |
| §2 | 项目概览 GET / POST、旧保存保护 | backend/pm-core 的 ProjectOverviewService、ProjectService、ProjectAccessGuard、PmProjectMapper、ProjectOverview，server 的 PmProjectController | 既有项目、工作项、操作日志与用户权限 |
| §2 | 契约 | docs/pm/pm-api.md、pm-api.postman_collection.json、pm-design.md、docs/product/03-database/data-dictionary.md 及 tables/pm.md | 复用 settings，无数据库迁移 |
| §5 | 核验 | PmProjectOverviewTest、router.pm.test.ts、AppShell.test.tsx、frontend/e2e/pm-{project-overview,projects,project-menu}.mjs、verify-prototype.mjs | MySQL、Vitest、Playwright |

## 2. 计划外偏差

实现范围与上表一致。概览与顶栏共用查询，由 AppShell 向侧栏传名称，避免拒绝访问时另取项目名。ResourceOverview 为紧凑统计增加可选分栏，其他调用保留卡片模式。概览编辑与原有项目保存共用写权限检查，防止绕过公告保护。无新迁移。

真实应用截图位于 frontend/test-results/pm-project-overview/，与 shots/193–208 逐张核对，见[契约 §6](prototype-contract.md)。实现漂移包括初始封面偏黄和动态连线过深，修正后复拍。数据、环境和产品差异不回写冻结原型。

## 3. 校验结果

- UI1–UI5。Chrome 交互、16 态、1280 宽、菜单 34 项、项目列表 11 项通过。临时 Vite 第一次未同步热更新端口，WebSocket 连接报错。将 LOCAL_VITE_PORT 与 --port 设为同一值后回归通过。
- B1–B4。MySQL 8 Testcontainers 概览 4 项通过，pm-core 72 项通过。D1，解析 Postman 的三组 24 个响应，编号 pm-p15-01 至 24 均见接口文档。
- npm run build 通过，有包体积提示。npm test 75 个文件通过，338 项通过、1 项既有跳过。前端浏览器验证用隔离的 API 数据，后端用独立 MySQL 验证，没有操作现有租户或发布服务。
- 独立 agent 复验通过。UI1–UI5、B1–B4、D1 全部通过，含 16 对画板逐态对照、三接口 24 组请求和响应、前端构建、Vitest 和 pm-core。未发现阻断差异。首次沙箱内 Mockito 无法附加 JVM，按授权在沙箱外重跑，72 项全部通过。
