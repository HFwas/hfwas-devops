# 项目绑定全局定义 · 原型契约

> 日期：2026-12-27
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-27 | 初版，记录原型契约 |

---

## 基线与权责
[统一原型](../../../product/06-prototype/pm/index.html#/settings/fields?type=task&overlay=bind) v1.30，A2，1440×900 @2x，待评审。项目、类型、权限和引用以服务端为准。

## 必须一致与允许差异
保留入口顺序、单选搜索、禁用原因、前后状态、来源和解除确认。允许字体、实际数据和共享控件焦点样式差异。

## 数据与映射
P08 → /pm/projects/:projectId/settings/fields/:typeCode → FieldSettings，P09 → /pm/projects/:projectId/settings/workflow/:typeCode → WorkflowPage。默认任务，包含已引用和可选项，dense 增加 80 项，长文本换行。

## 共享组件与偏差
复用 Button、Dialog、Input、Select、ConfirmDialog，原生单选交互保持键盘可用。沿用现有表格和矩阵，不新增基础组件。未进入实现，冻结后变更需重审。
