# 新建工作项 · 代码变更

> 日期：2026-12-27
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-27 | 初版，记录双栏弹窗代码变更 |
| v0.2 | 2026-12-27 | 登记实际改动、视觉差异与独立验证结果 |

---

## 实际实现与映射
P01 v1.27 → /pm/projects/:projectId/items/:typeCode → WorkItemListPage.tsx 负责保存与连续创建，新增 WorkItemCreateDialog.tsx 负责双栏、父项、确认与动态 FieldInput，复用 Dialog、Checkbox、Select、ConfirmDialog。新增 CreateDescription.tsx 负责编辑，utils/markdown.ts 补齐格式显示。对应设计正式实现。新增 frontend/e2e/pm-create.mjs 验收 C01–05。
## 校验结果
独立复核通过。冻结文件摘要一致，Chrome 跑完 C01–C05，退出码 0，无失败。默认、空态、加载、失败、权限、校验、长文、密集、放弃和深色十组画板逐项对照通过。额外验证 390×740 操作栏可见。另用临时需求和缺陷双类型样例验证全部类型切换后标题与描述保留、按缺陷提交成功。未对真实后端写入。
前端构建成功，npm test 共 338 通过，既有 PipelineFlow PIPE-910 跳过。git diff --check 通过。

## 差异登记
- 数据差异：自动化主样例为任务，原型为需求，初态和默认值跟随工作流、项目配置。
- 共享组件差异：深色文本区沿用 Textarea 背景，ConfirmDialog 较宽且放弃操作为红色，字段保留选择箭头。
- 交互差异：为兼容详情 Markdown，工具栏插入标记并增加预览；父项支持按标题检索。无接口、数据库或原型 HTML 变更。
