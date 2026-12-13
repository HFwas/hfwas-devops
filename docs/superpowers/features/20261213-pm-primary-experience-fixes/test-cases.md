# PM 主要体验问题修复测试用例

> 日期：2026-12-13
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-13 | 初版：覆盖无权限状态、详情空值降噪与回归验证 |

---

| 编号 | 场景 | 前置条件与步骤 | 预期结果 | 自动化位置 |
|------|------|----------------|----------|------------|
| PM-UX-001 | 分页接口无权限 | 分页请求返回权限错误 | 显示无权访问，不显示新建与表格 | `WorkItemListPage.test.tsx::forbiddenState` |
| PM-UX-002 | 元数据接口无权限 | 项目详情请求返回权限错误 | 显示无权访问，不显示骨架与表格 | `WorkItemListPage.test.tsx::usesProjectMetadataPermissionFailureWithoutRenderingListSkeleton` |
| PM-UX-002A | 事项类型/字段元数据无权限 | 事项类型或字段目录请求返回权限错误 | 显示无权访问，不显示骨架与表格 | `WorkItemListPage.test.tsx::元数据无权限时直接进入统一无权限态` |
| PM-UX-003 | 详情空值降噪 | 打开无迭代、修复版本、环境的事项 | 不显示对应空字段；已有字段正常显示 | `WorkItemDetailDialog.test.tsx::rendersTwoColumnPrototypeLayout` |
| PM-UX-004 | 编辑提示准确 | 打开可编辑详情 | 显示“悬停可编辑字段显示入口” | `WorkItemDetailDialog.test.tsx::rendersTwoColumnPrototypeLayout` |
| PM-UX-005 | 内联编辑回归 | 编辑优先级、负责人、截止时间、模块 | 保存请求字段和值正确 | `WorkItemDetailDialog.test.tsx` 对应内联编辑用例 |
| PM-UX-006 | 真实页面验证 | 登录本地环境，访问无权限项目，再打开可访问项目的需求详情 | 状态切换清晰；详情空值噪声减少；布局完整 | 浏览器手工验证 |
