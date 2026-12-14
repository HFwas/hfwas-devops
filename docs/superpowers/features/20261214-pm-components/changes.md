# PM 业务组件变更与校验

版本 v0.1 · 2026-12-14

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-14 | 建立 PM 业务组件变更与校验 |

## 计划与共享组件对账

| 设计 | 原型与入口 | 实现 | 共用基础 |
|---|---|---|---|
| §1–2 | workbench，items/:typeCode | utils/columns.tsx、WorkItemListPage、WorkItemDetailDialog | DataTable、Dialog、StatusIcon、Avatar |
| §2 | 状态选择、删除确认、工作流 | TransitionDialog、BulkDeleteDialog、WorkflowPage | Select、Dialog、StatusIcon |
| §2 | 候选看板，board/:typeCode | BoardPage、components/work-item | Link、Avatar、StatusIcon |

组件重构沿用原交互，未新增页面、布局模式或私有主题，未以样式豁免替代页面改版评审。配套规范见 [PM 组件文档](../../../pm/pm-components.md)。

## 实际变更

- 设计 §1 新增 components/work-item 下 fields.tsx、links.tsx、index.ts 和 work-item.test.tsx。列表分派和六个使用入口见上表。statusTone.ts 从 PRIORITY_OPTIONS 取名称。
- 设计 §2 新增 hooks/useWorkItemPeople.ts，列表、详情与看板复用查询键。看板新增调用既有人员选项接口，无 HTTP 契约或持久化变化。列表失败时隐藏总数与分页，修正多列宽度、详情标题换行与菜单重复名称。
- WorkItemListPage.test.tsx、WorkItemDetailDialog.test.tsx 覆盖失败展示及标题。新增 frontend/e2e/pm-components.mjs、shots/、docs/pm/pm-components.md，更新 docs/pm/README.md。

## 计划外偏差

截图见 [shots](./shots/)，基于 Chromium 模拟数据。对照 [v1.13](../../../product/06-prototype/pm/shots/) 和 [候选看板](../../../product/06-prototype/pm/review-v1.14/board.png)，仅对组件范围做验收。

| 画板 → 实现样本 | 分类与结果 | 处理 |
|---|---|---|
| 02 → list、list-wide-columns | 实现漂移，初版四字类型截断，多列下标题易被挤压 | 已调整类型和标题列宽，补浏览器断言。导航、工具栏和分页布局保留现有差异。状态标签用中性底色和语义圆点，画板使用不同底色 |
| 04 → empty | 数据导致，模拟空结果无已选过滤条件。实现漂移，空态图标及操作排列有差异 | 维持现有清空入口，页面级差异待评审 |
| 05 → loading | 实现漂移，基础表格显示整行骨架，画板为逐格骨架 | 保留 DataTable 默认值，后续需全站回归后再调整 |
| 06、07 → error、permission | 实现漂移，错误提示区域样式与无权限时的表头不同，403 对应访问受拒，未覆盖只读详情 | 已消除错误计数和分页，容器层视觉仍待评审 |
| 28、40 → detail、status-menu、detail-mobile | 实现漂移，原大标题、窄屏挤压和状态重复。数据导致，描述和自定义字段不同 | 已修复标题与菜单。右栏字段密度保留现状，未确认整页 A2 |
| 候选 → board、board-dark | 数据导致，四列、无截止时间。实现漂移，未显示候选卡片的类型图标，页面切换入口与候选不同 | 不补造日期，不新增页面交互，候选不作为冻结基线 |
| workflow 及所有截图 | 环境差异，Linux 中文字体与原型存在字宽差异，工作流为补充检查 | 按内容和交互验收，不做像素级承诺 |

## 校验结果

初次标题测试断言沿用了旧 text-3xl，按 22px 和可换行契约更新。npm run build 通过，存在大分块警告。npm test 通过 376 项，跳过 1 项。Chromium 脚本 12 个状态通过。以上仅验证前端，未联调真实后端。

设计 §3 对应 frontend/e2e/support/pm-component-examples.tsx，由截图脚本在本地浏览器注入测试入口，采集组件级图例并验证键盘操作。

独立校验首轮通过 PM01–09，PM 模块 15 个文件共 99 项。已修正批量删除组件名称、403 与只读的区别、跨工作流同码候选的合并边界。看板夹具移除列表专属的截止时间、描述和报告人。补充 PM10，验证图例的两种主题和键盘导航。

复核结果为通过。PM01–10 全部通过，PM 15 个测试文件共 99 项。12 张页面样本及 2 张组件图例齐全，标题与卡片可通过 Tab 和 Enter 打开预期链接。重新执行生产构建与全量测试，结果与首轮修复后相同，跳过项是已有流水线用例 PIPE-910。规范中的 TSX 示例通过 TypeScript 类型校验。独立验收不包含服务端联调、只读详情和整页 A2 签字。
