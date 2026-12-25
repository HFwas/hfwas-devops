# 项目配置变更

> 日期：2026-12-25
> 版本：v0.4

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-25 | 初版：项目配置变更 |
| v0.2 | 2026-12-25 | 明确正式实施范围与 MySQL 验收 |
| v0.3 | 2026-12-25 | 登记逐态比对和权限边界 |
| v0.4 | 2026-12-25 | 详情状态菜单只列出允许的目标 |

---

P07–P10 → /pm/projects/:projectId/settings/{issue-types,fields/:typeCode,workflow/:typeCode,members} → SettingsPage、WorkflowPage。复用 DataTable、Switch、侧栏，更新 router、nav、breadcrumbs、AppShell 测试。服务端 PmStatusWorkflowController、StatusDefinitionService、TransitionVO、接口文档及客户端 API/类型对应设计实施基线。
## 校验结果
独立复核通过。首轮发现返回、网络错误、面包屑及校验提示差异，已修复并复验。Chrome 在模拟接口下逐态核对 [42 张截图](verification/)，HTTP 403 写入失败保持原值并禁用开关。前端构建通过，334 通过、1 既有跳过。PM 核心 68 通过，MySQL 8.0.40 Testcontainers + MockMvc 集成 1 通过。无失败用例。

新增 server 测试 PmWorkflowToggleTest 验证 MySQL 8 和 HTTP，补充空态返回、中文错误提示与面包屑。

## 计划外偏差
- P07–P10，环境差异：沿用真实控制台顶栏与项目菜单，使用 Select 和 DataTable 默认密度，实际字体及内边距略有不同。保留原型表头顺序与交互，不回写外壳。
- P07、P08、P10，产品决策：超长搜索在输入框下方提示，禁止继续查询。成员按服务端分页。P09 校验失败提示在矩阵下方。
- P09，数据导致：服务端未提供独立只读权限位。读取被拒时不渲染数据，读成功但写入被拒则保留原值并禁用开关；原型只模拟后者。按真实权限处理，不回写原型。应用持久化，原型仅内存。演示数据不替代生产状态定义。

## 详情状态菜单小修
按用户最新要求，以 allowed 的目标过滤状态定义，排除自身。仅 WorkItemDetailDialog.tsx 一处候选项修正，沿用现有菜单与提交逻辑，按单文件小修豁免新增原型。KOKO-1 实测与 PM 前端 99 项通过。
