# 项目概览 · 测试用例

> 日期：2026-12-28
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-28 | P15 AC-98–113 与服务端边界 |

---

## 1. 前置

在仓库根目录执行 `PM_CAPTURE=0 node docs/superpowers/features/20261228-pm-project-overview/verify-prototype.mjs`。前端安装依赖、本机 Chrome 可运行。以下 UI 测试从 frontend 目录运行，Playwright 启动隔离 Vite 或使用 PM_BASE_URL，拦截 API，禁止修改真实用户。后端用 Java 21、独立 MySQL 8 Testcontainers，执行 `mvn -B -f backend/pom.xml -pl server -am -Dtest=PmProjectOverviewTest -Dsurefire.failIfNoSpecifiedTests=false test`。测试路径简写为 backend/server/src/test/java/com/hfwas/devops/ 和 frontend/e2e/。

## 2. 界面与导航

| ID | 前置和输入 | 步骤及预期 | 自动化位置 |
|---|---|---|---|
| UI1 | 已登录，项目 1，AC-98 | 项目名称和“进入”落到概览，菜单高亮，面包屑显示项目名和概览。点全部工作项回旧列表。 | pm-projects.mjs::09-navigation、pm-project-menu.mjs::00-menu-inventory、src/router.pm.test.ts::resolves project pages to the real pages |
| UI2 | 固定 16 组数据，AC-98–113 | 跑每态，空数据无伪动态，加载明确，网络和业务错误可重试，无权限不露数据，只读隐藏写入。核对长文本、五位数、深色、1280 宽。逐张对比 193–208 结构、间距与文字，记录差异。 | pm-project-overview.mjs::boards + 手工并排核对 |
| UI3 | 管理员，AC-108–112 | 收藏并刷新，快捷改状态，编辑名称为空被拒。有效资料保存可见，失败保留内容。发布含尖括号的公告，取消清空再确认。搜索一位成员，确认加入仅提交所选账号和普通角色。 | pm-project-overview.mjs::editAndInvite |
| UI4 | 多成员及项目、工作项事件，AC-105、113 | 点击加载更多，筛选成员与范围，空结果重置。验证工作项详情、全部和三种类型、成员链接。 | pm-project-overview.mjs::activities |
| UI5 | 统一原型，AC-98–113 | 执行前置命令，所有状态与交互通过，画板尺寸 2880×1800。 | verify-prototype.mjs::open、checkWidth 及脚本主流程 |

## 3. 接口与数据

| ID | 前置和输入 | 步骤及预期 | 自动化位置 |
|---|---|---|---|
| B1 | 本租户管理员，新项目 | GET 默认 planned、空公告。POST 资料、状态、公告、清空后分别查询，其他配置不丢。旧保存不能覆盖概览或创建人。 | PmProjectOverviewTest.java::persistsOverview |
| B2 | 本项目、其他项目，初始、在办、完成、终态、过期及逻辑删除的事项 | GET 并核对三类总数和逾期数，动态仅含本项目有效记录、最近 100 条倒序，且没有原始日志或 IP。 | PmProjectOverviewTest.java::aggregatesProjectData |
| B3 | 未登录、跨租户、普通成员与有管理资格的用户 | 访问读写、旧项目保存。未登录 401，跨租户拒绝，普通成员可读不可改，有资格者可写。 | PmProjectOverviewTest.java::enforcesAccess |
| B4 | 有写权限，空白名、超长、非法状态、混合提交 | 逐次 POST 并重新查询，错误明确且数据不变，长度边界通过。 | PmProjectOverviewTest.java::validatesUpdates |
| D1 | API Markdown、Postman 集合 | 解析 JSON，逐一比对 GET、POST 概览和保存项目的路径、请求、成功及失败示例。 | 手工检查 docs/pm/pm-api.*，核实示例可解析 |

## 4. 回归

运行前端 npm run build、npm test 与后端 pm-core 测试。记录已有跳过和失败。
