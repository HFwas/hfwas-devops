# 事项类型下钻变更

> 日期：2026-12-27
> 版本：v0.3

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-26 | 初版：事项类型下钻变更 |
| v0.2 | 2026-12-27 | 登记 v1.26 实施与独立校验 |
| v0.3 | 2026-12-27 | 补录真实后端联调 |

---

## 导航与组件
P07 settings/issue-types → SettingsPage / DataTable，保存列表搜索。P08 settings/fields/:typeCode → FieldSettings，P09 settings/workflow/:typeCode → WorkflowPage。公共 SettingsHeading 使用 Button、Link、NavLink。AppSidebar、AppShell 与 breadcrumbs 统一父级高亮和面包屑，AppShell.test.tsx 覆盖导航。沿用原接口。

useProjectTypes.ts 共享类型查询，q 参数保留列表搜索，项目和类型来自路径。统一原型 v1.26 更新 HTML、规格、契约、README 和 P07–09 共 40 张画板。
## 计划外偏差
- 数据导致。Chrome 拦截 API 的名称和数量与静态原型不同，任务与缺陷分别取数。
- 产品决策。v1.26 实施时按用户云效参考采用左箭头，原型为左尖括号。沿用真实侧栏、表格行距、状态颜色和空字段时的添加入口，避免改变既有编辑能力。均不改变下钻路径，未改冻结画板。

## 校验结果
独立校验通过。test-cases.md 1–5 通过，AppShell.test.tsx 10/10。Chrome 1440×900 @2x 对照 40 组真实 React 与原型画板，含失败、无权、网络、校验、空、长文、密集、暗色与编辑状态。画板使用模拟 API，真实联调另见下节。npm run build 通过，npm test 75 文件通过、338 项通过、既有 PIPE-910 跳过。

## 真实联调 · 2026-12-27 10:15
Chrome 5173 → 本地 Spring Boot 18089，未拦截请求。用例 6 通过。项目 2136394215945621505 返回 5 个类型，任务和测试用例各 11 个字段、4 个状态，页面各 44 个字段开关、12 个流转开关。两入口、刷新、返回搜索和直达通过。13 次查询 HTTP 200、code 0，全部匹配 logs/local-backend.log 请求结束记录。字段请求 8f625af0-34ae-4dd6-998f-6b50ed83dfd1，工作流请求 63c15458-6cb5-4aed-bce6-612cd69a28d7。未修改项目配置。
