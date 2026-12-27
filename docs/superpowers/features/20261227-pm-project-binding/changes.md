# 项目设置 · 项目绑定代码变更

> 日期：2026-12-27
> 版本：v0.3

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-27 | 初版，记录项目绑定代码变更 |
| v0.2 | 2026-12-27 | 登记实现与画板对照结果 |
| v0.3 | 2026-12-27 | 记录快照和工作流回归修复及独立复验 |

---

## 计划与映射
- 设计「数据与流程」对应 pm-core/global/ProjectBindingService、GlobalDefinitionService 及 server/PmProjectBindingController，复用 FieldDefinitionService、FieldLayoutService、StatusDefinitionService。类型规范与旧入口保护同步调整。
- P08 /pm/projects/:projectId/settings/fields/:typeCode → FieldSettings.tsx，P09 /pm/projects/:projectId/settings/workflow/:typeCode → WorkflowPage.tsx。共享 ProjectBindingDialog.tsx、api/global.ts 及 Button、Dialog、Input、Select、ConfirmDialog。
- 设计「边界」「验收」对应 PmProjectBindingTest、frontend/e2e/pm-binding.mjs、PM 接口 Markdown/Postman、数据库与设计文档。
## 计划外偏差
已按上述映射实施。额外修改 NumberFieldTypeHandler 校验整数。联调复现 long 引用数被序列化为字符串，改用 int 对齐既有 JSON 数字契约。无 DDL。

对照统一原型 131–156 与 frontend/test-results/pm-binding/ 的 P08、P09 各 13 张 1440×900 @2x 截图。默认、选择、空、加载、失败、权限、未选、密集、长名称、暗色、绑定成功、解除及受阻均逐对核对。

- 数据导致。真实项目侧栏、字段行数、默认矩阵和示例名称取决于项目数据，保留项目壳与布局，不回写原型。
- 环境差异。共享 Dialog、RadioGroup、Select 和 ConfirmDialog 的间距、焦点、遮罩和暗色背景采用应用主题，成功后有短暂提示，不改变主要操作，不回写原型。
- 实现漂移。受阻后原可再次点击确认，已按画板 143、156 禁用业务拦截后的确认按钮，允许取消，重开后重新校验。
## 校验结果
首轮独立校验 B1–B5 通过，发现跨类型复用时列表取最新全局名称，提交却按首份项目快照落地。B6 复现改名后名称不一致，已统一名称、描述、选项与重名判断。扩展执行 pm-core 时 B7 的模拟仍针对旧保存入口，进入未初始化的 MyBatis 查询，已让 StatusDefinitionServiceTest 模拟实际调用的 saveBindingWorkflow，保留方向断言和保存后重读测试。

复验通过。MySQL 8 Testcontainers 相关服务端 9 项通过，pm-core 69 项通过。P08/P09 各 13 个状态和画板核对通过。B5 在 localhost:5173 真实登录，用临时项目和两项临时定义验证绑定、刷新、引用数 1、解除、刷新、引用数 0 和清理。前端构建通过，Vitest 338 项通过、1 项既有跳过。PM 接口 Markdown 与 Postman 的 6 个新入口和 7 个保护入口共 72 个响应示例逐条对照通过。
