# 工作项列表 changes

> 日期：2026-12-26
> 版本：v0.4

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-26 | 冻结 v1.25 后首版 |
| v0.2 | 2026-12-26 | 记录实现、测试与截图差异 |
| v0.3 | 2026-12-26 | 补充独立复验与构建结果 |
| v0.4 | 2026-12-26 | 增加真实后端联调与隔离分页验证 |

---

## 计划与映射

统一 P01 v1.25 → /pm/projects/:projectId/items/:typeCode。以下路径相对 frontend/src。

| 设计 | 文件 | 组件 |
|---|---|---|
| 目标与验收 | modules/pm/pages/WorkItemListPage.tsx、components/console/{AppShell,DataTable,Pagination}.tsx、components/ui/table.tsx | ListPageShell、DataTable、Pagination |
| 列表搜索 | modules/pm/components/ListSearch.tsx、modules/pm/utils/listUrlState.ts、querySpec.ts | DropdownMenu、Input、Button |
| 过滤条件 | modules/pm/components/FilterBuilder.tsx、FilterValuePicker.tsx、components/ui/calendar.tsx 及依赖 | Popover、Calendar、Select |
| 验收 | WorkItemListPage.test.tsx、frontend/e2e/pm-list-toolbar.mjs | Vitest、Playwright |

## 实施

按上表落地。AppShell 仅在工作项列表容器内收缩。DataTable 提供 fillHeight、tableClassName 与 headerAction，Table 支持容器类名，Pagination 可选单页显示按钮。筛选草稿局部保存，提交后写入 f，表头快速筛选以 column-字段名保留独立来源。by 限定本次搜索。搜索与预估共用查询范围，成员支持部分名称，超出安全整数的用户 ID 保留字符串。shadcn CLI 新增 Calendar，调整 cn 为仓库别名，frontend/package.json 与 package-lock.json 引入 date-fns 与 react-day-picker。

## 计划外偏差

- modules/pm/hooks/usePmListUrlState.ts 额外在视图切换时重置 by，避免沿用上一视图的搜索范围。
- URL 复用实际 FilterTree.conditions 存放快捷条件，代替原型的 c_*。删除保存视图入口及 save-view 弹层挂载，已有视图数据与设置抽屉保持原有逻辑。
- A2 对照路径为 docs/product/06-prototype/pm/shots/list-*.png ↔ frontend/test-results/pm-list-toolbar/list-*.png，执行 node e2e/pm-list-toolbar.mjs 生成真实 React 路由截图，API 响应来自固定夹具，查询校验检查请求载荷。
- 共享组件规范：保留应用外壳、状态与人员样式、分页选择器、实际项目字段和权限。列表查询错误使用内嵌 ErrorState 保留表头，加载时按列展示骨架。权限不足按现有安全边界隐藏数据与操作，保留 NoPermissionState。
- 数据导致：夹具为单一任务类型，日期按系统当日；原型为多类型、模拟日期。危险操作沿用现有删除确认流程。

导入导出按契约暂不接入，无后端改动。

## 逐态对照

| 画板 | A2 对照结论 | 分类 |
|---|---|---|
| default、large、long | 单一表体滚动、标题省略、底部分页。保留共享行高与应用壳间距 | 共享组件 |
| search、column | 字段下拉与列漏斗分开，搜索回车提交。选项随元数据 | 数据导致 |
| filter、values、calendar、invalid | 双列、整行触发、日期与多选确认。候选数据和已输入条件不同，校验增加具体字段名 | 数据导致、交互说明 |
| dark、empty | 跟随应用主题，空结果保留页码和清空入口 | 共享组件 |
| error、loading、permission | 失败保留重试，加载 8 行，403 按现有策略隐藏表格 | 权限与共享组件 |
| delete | 选中两条弹出已有批量确认，保留实际删除说明 | 共享组件 |

## 校验结果

初验发现失败态误抓骨架、删除截图使用单行、进度编号重复。已改成等待列表错误区域、批量确认，并订正本轮编号。新增 modules/pm/utils/querySpec.test.ts 保护长 ID。

独立复验通过，T1–T10 全部通过，失败用例 0。逐态核对 15 对画板，失败态、双项删除确认、加载骨架和暗色状态已修正，其余差异见上表。npm test 覆盖 75 个文件，337 项通过，1 项既有 PIPE-910 跳过。Chrome E2E 和 git diff --check 通过。主开发执行 npm run build 通过，存在 Vite 分块大小及第三方注释警告。初验使用固定响应，真实联调结果见下节。

## 真实后端联调

Chrome 1440×900 @2x 通过 Vite 代理真实登录，未拦截请求。T11 在本机 kokoko 只读验证通过，编号命中 KOKO-1（fb870bfc-50a6-44ff-91f1-dce6554c2201），高优先级为空，组合查询 2 条（51aa77d4-7773-49ea-b582-0ad5ea652035）。T12 通过隔离后端接口创建项目与 26 条任务，第二页从 PMQA-16 开始（d17619e3-8ff1-4c5b-af7a-d9c1a80edf50）。表头 y=166，分页 y=852，首行 y 从 210 到 -240。高优先级叠加截止日期区间预览和结果均 5 条（237457fe-cc85-4244-a058-7b67a3c48f2a）。隔离浏览器报告 WebSocket 建连前关闭，列表 HTTP 查询均成功，未验证实时推送。本轮仅补充验证记录。

独立复验 T11、T12 均通过，差异及失败用例为 0。
