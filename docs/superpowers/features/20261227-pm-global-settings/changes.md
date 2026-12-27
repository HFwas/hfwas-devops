# 全局设置 · 代码变更

> 日期：2026-12-27
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-27 | 初版，记录代码变更 |
| v0.2 | 2026-12-27 | 记录正式实现、A2 画板差异、独立校验和直连结果 |

---

## 计划与映射
- 设计「目标与范围」对应统一原型 README 冻结、frontend/src/router.tsx、components/console/AppSidebar.tsx 与 breadcrumbs.ts。
- 设计「数据与流程」对应 P11 /pm/global/fields、P12 /pm/global/statuses → modules/pm/pages/GlobalSettingsPage.tsx、api/global.ts → PageHeader、DataTable、Dialog、ConfirmDialog、Select、Input、Textarea。
- 设计「异常与边界」「兼容与验收」对应 pm-core GlobalDefinitionService、server PmGlobalDefinitionController、V9__pm_global_definition.sql、PmGlobalDefinitionTest、FlywayMigrationTest、frontend/e2e/pm-global.mjs。
- 同步 docs/pm/pm-api.md 与 Postman、pm-design.md、产品数据字典总览与 tables/pm.md。

## 计划外偏差
按计划实施。角色核对发现仅判断平台 admin 会拦截 tenant_admin，G6 复现后已补有效成员校验。全局路由不绑定项目，沿用项目列表壳。

### A2 画板核对

真实 React 页面使用模拟 API，frontend/test-results/pm-global 下 P11、P12 各 13 张。默认、空态、加载、错误、权限、长名、密集、暗色及五种弹窗逐一对照。数据导致的差异为全局路由没有当前项目类型菜单，系统选项按服务端能力展示。共享组件差异为 ConfirmDialog 宽度和遮罩、Dialog 关闭按钮、阶段使用 StatusIcon 圆点、表头和空态高度。保留共享组件默认行为，列序和关键操作一致，无原型回写。

## 校验结果
独立 agent 已核对上述文件及基线差异，G1–G6 通过。未发现漏项、多做或阻断偏差，无失败用例。Flyway 检查通过，MySQL 8.0.40 测试 8 项通过。Chrome 使用模拟 API 跑通两页 26 个状态，逐一比对画板。

主执行者另跑 npm run build 通过，npm test 338 通过、1 跳过。临时启动 Spring Boot、Vite 和独立 MySQL，Chrome 登录后从侧栏进入两页，分别新建、刷新回读、编辑、刷新确认、删除、刷新确认消失，多选选项按顺序保留。未部署至常驻环境。原型 README 回写时保留并行的 v1.44 侧栏修复记录，冻结记录追加为文档 v1.45。
