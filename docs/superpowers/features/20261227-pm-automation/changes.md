# PM 自动化规则 · 原型变更

> 日期：2026-12-27
> 版本：v0.3
> 状态：v1.31 已冻结，业务实现及增量验收通过

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-27 | 初版 |
| v0.2 | 2026-12-27 | 用户确认原型，开启业务实现 |
| v0.3 | 2026-12-27 | 业务实现、独立审查及回归结果 |

---

| 路径 | 变更 |
|---|---|
| docs/product/06-prototype/pm/index.html | 总原型 v1.31，新增配置菜单、P13/P14、O13–O15，局部 CSS/JS 模拟 |
| docs/product/06-prototype/pm/README.md / prototype-spec.md / prototype-spec.json / prototype-contract.md | 同步规格、状态清单与待冻结记录 |
| docs/product/06-prototype/pm/shots/157–192 | 新增评审画板，不覆盖旧状态图 |
| docs/superpowers/features/20261227-pm-automation/verify-prototype.mjs | 可重复的静态原型验证与截图脚本 |

以上为原型阶段记录。用户确认后已进入生产实现，本轮不 commit/push。

## 实施文件计划

- V10 Flyway、数据字典：规则、版本、事件、运行、步骤。
- pm-core automation 包：校验、权限、配置及异步执行；活动服务接入；user-api/user-core 提供受控执行身份。
- server PmAutomationController、真实 MySQL 测试；pm-api Markdown/Postman。
- frontend PM 自动化页、路由、侧栏、API、组件、Playwright 验证。

## 实际变更及映射

| 原型/设计 | 路径 | 实际实现 |
|---|---|---|
| P13/P14、O13–O15 | frontend/src/modules/pm/pages/AutomationRulePage.tsx、components/automation/RuleEditorDialog.tsx、AutomationControls.tsx | 真实 React 页面，ListPageShell/DataTable/Pagination/Tabs/Dialog/ConfirmDialog/Sheet/Switch/StatusIcon |
| 入口 | frontend/src/router.tsx、components/console/AppSidebar.tsx、breadcrumbs.ts | /pm/projects/:projectId/settings/automation；项目内配置菜单 |
| 真实数据 | frontend/src/modules/pm/api/automation.ts、server PmAutomationController.java | 12 个 POST API，TanStack Query |
| 配置/状态/版本、权限 | pm-core/automation/AutomationRuleService.java、AutomationConfig.java、AutomationAccess.java、AutomationJson.java | 发布验证、草稿分离、项目权限、启停世代、试运行和分页 |
| 事务 outbox 与执行 | AutomationEventCapture.java、AutomationExecution.java、AutomationWorker.java、WorkItemActivityService.java | 创建/字段/状态事件，同事务入队，行锁/租约/失败重试 |
| 工作流与站内消息 | WorkItemService.java、WorkItemWriteService.java、user-api BackgroundActor/SiteMessagePublisher、user-core SecurityBackgroundActor/SiteMessageService | 使用现有写入/流转约束；重新检查发布人权限；抑制规则引发的隐式外发，站内信与日志同事务 |
| 数据库 | V10__pm_automation.sql、FlywayMigrationTest.java、scripts/check-flyway-migrations.sh | 5 表、队列与唯一键、V10 首次暴露的文件字典序问题修正为自然版本排序 |
| 文档 | docs/pm/pm-api.md 与 Postman、docs/product/03-database/tables/pm-automation.md、总数据字典 | 接口、ER、字段、索引、枚举、JSON、迁移 |
| 测试 | AutomationConfigTest、PmAutomationTest、router.pm.test.ts、AppShell.test.tsx、frontend/e2e/pm-automation.mjs、pm-project-menu.mjs | 真实 MySQL、路由/菜单、表单及浏览器回归 |

## 视觉对齐（A2）

参考原型 157–192，真应用截取 1440×900 @2x，截图目录 `frontend/test-results/pm-automation/2026-12-27T14-01-56-859Z/`。对比四个主画面（规则、编辑、日志、详情）后，将页签改为下划线样式、编辑器宽 960 / 高 94vh、四区紧凑、详情抽屉宽 700，并补筛选查询、菜单位置和运行触发/条件步骤。18 张真实应用画板（隔离 API fixture），覆盖默认、无权限/只读、失败、加载、空态、超长/80 条、暗色、编辑验证及日志成功/失败/部分/运行/跳过。A2 允许实际共享壳、字体、状态图标不同；实际数据和试运行真实事项选择代替静态样例。不是生产连接数据库的浏览器验收，前后端契约由独立真实 HTTP/MySQL 测试验证。未逐状态实现像素级 A3 比对。

## 校验结果

- 独立 agent 首审发现 5 项：隐式外发、草稿列表污染、合法 null 导致编辑崩溃、no-op 并发版本竞争、ne 空值语义。全部修复；复审无新增阻断问题。
- 后端：PM/user 模块 77 个单元测试全通过（包含 AutomationConfigTest 3）；隔离 MySQL Testcontainers 7 个自动化集成测试 + 5 个 Flyway 测试全通过，V1–V10 空库迁移、CHECK 故障回滚、租约、关闭站内信/恢复及真实权限已验证。迁移 lint 10 个文件通过。
- 前端：npm run build 成功；npm test 75 文件，338 项通过、1 项原先跳过；真实 Vite 页面隔离 API Playwright 主流程两轮通过，补充状态一轮通过；项目菜单 34/34。
- 原型静态验证 36 张画板历史结果通过；独立审查静态 Diff、JS/JSON 通过。完整后端所有模块 CI 未执行；既有输入校验未解决项不在本功能范围。未对现有开发/生产库执行 V10，未重启用户服务，未 commit/push。
