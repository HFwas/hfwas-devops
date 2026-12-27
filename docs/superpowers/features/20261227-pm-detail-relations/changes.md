# 工作项详情关联信息 · 代码变更

> 日期：2026-12-27
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-27 | 初版，记录代码变更 |
| v0.2 | 2026-12-27 | 登记开发结果、截图对照、自动化与真实联调 |

---

## 实际实现与映射
P06 v1.29 → /pm/projects/:projectId/items/:typeCode?detail=:id → WorkItemDetailDialog.tsx 接入父项编辑、摘要和计划；新增 WorkItemRelations.tsx，复用 Popover、Table、工作项标识与 React Router 实现双向跳转和分页。WorkItemListPage.tsx 清理详情分页参数。frontend/e2e/pm-relations.mjs 验收 R01–04。对应设计正式实现。

父项、迭代使用字符串 ID 查询并核对项目归属。子项按 parent_id EQ 和每页 6 条查询，不受外层列表类型约束。状态按工作项类型查询；换页使用 childPage，与外层 page 独立。父项选择支持标题搜索与清空，行内即时提交，完整编辑随表单提交。关联变更后刷新本项目工作项查询。未改 HTTP、数据库或全局设置。

## 原型对照与偏差
原型 shots/P06-rel-{状态}.png 对应 frontend/test-results/pm-relations/{状态}.png；本地真实数据截图在 frontend/test-results/pm-relations-live/。
- parent、child、dense、long、dark：主区域、左右栏、父项链接、迭代名和翻页路径一致。沿用正式类型图标与文字、头像、行高和工作流标识；样例人员、标题和状态有差异。
- empty、loading、error、permission、missing：按局部区块提示，失败可重试；空列表用同一需求模拟。未分配迭代沿用隐藏空字段规则，关联失效才显示不可用。
- readonly：正式页既有只读标识代替原型横幅；只读且无父事项时隐藏空字段。
- edit、invalid、delete：父项编辑复用独立铅笔与可搜索弹层；标题校验保留，未新增原型示意的故事点校验。既有删除确认使用事项标题。

## 校验结果
- 通过。前端 npm run build 成功，npm test 338 项通过，既有 PipelineFlow PIPE-910 跳过。首次 PM 测试有两条要求隐藏不可编辑空属性，按既有规则修正后 PM 102 项全部通过。
- 独立校验 R01–R04 通过，逐一比对 14 组画板，未发现阻断差异。1280×600 另验父项弹层与完整编辑延迟提交通过。
- 真实接口只读验证 KOKO-4 的三个直接子项，依次打开 KOKO-5、6、7，均显示父事项编号和标题、两处迭代名称 ddd，点击父项返回成功。没有向本地服务提交字段修改。
- 独立复测补充中文类型和改选另一父项后的 Chrome 脚本通过，14 组画板复核通过。模拟接口验证 PATCH parent_id 清空、恢复及由 5 改为 1，新父项 DEVOPS-2417 编号与标题回显正确。
