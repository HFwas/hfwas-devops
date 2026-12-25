# 产品切换变更

> 日期：2026-12-25
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-25 | 初版：产品切换变更 |

---

## 实际变更与映射
基于冻结 v0.3，P01 全局壳 /pipeline/pipelines 等 → frontend/src/components/console/ProductSwitcher.tsx 保留触发器，O01 → 同目录 ProductCatalog.tsx，组合 Dialog、Input、Button。对应设计数据与流程、目录交互。AppShell.test.tsx 覆盖边界与验收。无接口变动。
## 计划外偏差
数据导致：真实壳保留现有顶栏及路由背景；密集夹具用唯一键，仅原产品有当前标记。环境差异：共享控件行高和系统字形有细微差异。产品决策：加载、网络和业务失败仅在原型验证。均不修改冻结画板。
## 校验结果
独立复核通过。初审发现规格冻结状态与搜索范围描述遗漏，已修正并复核。T1–T6 均通过，AppShell 9/9，冻结哈希及 16 态核对通过。Chrome 使用模拟接口验证真实前端。verification/hover.png 为实测图，comparison.png 按画板序号每组左原型右实现，略过仅演示的 05–07。npm run build 成功，npm test 331 通过，既有 PIPE-910 跳过。
