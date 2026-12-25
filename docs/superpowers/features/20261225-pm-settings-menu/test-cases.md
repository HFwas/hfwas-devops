# 项目配置验收

> 日期：2026-12-25
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-25 | 初版：项目配置验收 |
| v0.2 | 2026-12-25 | 明确正式实施范围与 MySQL 验收 |

---

1. AppShell.test.tsx 项目内进入任务，检查四个入口及无看板。
2. 手工在项目下打开四页，切换类型、搜索、清空，检查空结果、权限失败不泄露数据、加载异常与深色、长文本和大列表。
3. StatusDefinitionServiceTest::toggleDirection 具备可替代路径时暂停、启用同向动作，验证 ID 保留、暂停不可执行；尝试自环和最后出口应拒绝。
4. 手工点击矩阵开关，成功后刷新检查持久化，失败保持原值，无保存栏。

5. PmWorkflowToggleTest::persistsDirection 使用 MySQL 8 新项目，暂停、重读、检查 allowed，恢复原动作并确认无权限与非法方向被拒。StatusDefinitionServiceTest::reloadSavedDirection 覆盖新增方向与不可达校验。
