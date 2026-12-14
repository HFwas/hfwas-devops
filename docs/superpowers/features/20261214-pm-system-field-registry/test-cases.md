# 系统字段用例

> 日期：2026-12-14
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-14 | 覆盖方案、能力、计数 |

---

测试位于 pm-core/src/test/java/com/hfwas/devops/pm 下。

1. TC01 field/SystemFieldRegistryTest.java::roundTripLayout。模拟布局服务，导出含 11 个系统键的方案，追加重复和未知键再合并导入，保存的列表、搜索、新建布局保持原序且无多余键。
2. TC02 field/SystemFieldRegistryTest.java::capabilities。读取注册表，核对查询、排序、后置动作和可写集合，修改定义不污染下次读取。写入人员、空值，拒绝状态和未知键。
3. TC03 meta/ProjectIssueTypeServiceTest.java::enrichesTypeCounts 的字段数断言。两个类型分别适用一个和零个自定义字段，列表返回 12 和 11。
