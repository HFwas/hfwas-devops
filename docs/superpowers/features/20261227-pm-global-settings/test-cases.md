# 全局设置 · 测试用例

> 日期：2026-12-27
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-27 | 初版，记录测试用例 |
| v0.2 | 2026-12-27 | 增加租户管理员与普通成员权限验证 |

---

## 服务端
前置为 Docker 可用、MySQL 8.0.40 空库。执行 mvn -B -f backend/pom.xml -pl server -am -Dtest=PmGlobalDefinitionTest,FlywayMigrationTest -Dsurefire.failIfNoSpecifiedTests=false test。

|编号|操作及输入|预期|自动化|
|---|---|---|---|
|G1|空库迁移|44 张表，9 条成功记录|FlywayMigrationTest.java::schemaAndSeedAreComplete|
|G2|管理员分别新增字段和状态，回读、改名、删除|持久化、类型不可改、引用时拒删、解除后可删|PmGlobalDefinitionTest.java::lifecycle|
|G3|输入空名、40/41 字、重复选项、重名、系统 ID、异租户 ID 及匿名请求|边界 40 可保存，其余拦截|PmGlobalDefinitionTest.java::guards|
|G6|普通成员、有效租户管理员分别访问，传入无效租户头|成员 403，租户管理员可读写，错误头 400|PmGlobalDefinitionTest.java::tenantRoles|

## 页面
前置为 frontend 已安装依赖且有 Chrome。运行 node e2e/pm-global.mjs，使用模拟 API 驱动真实页面。

|编号|操作及输入|预期|自动化|
|---|---|---|---|
|G4|分别访问两页，搜索、翻页、查看、新建、编辑、确认删除|展示正确记录，保存及删除后刷新|pm-global.mjs::exercise|
|G5|两页分别构造空、慢、失败、无权限、长名、密集、暗色和空名提交|状态与对应画板一致，错误可重试，无权限无写入口，空名不提交|pm-global.mjs::exercise|

手工复核 26 张截图，对照统一原型 shots/105–130 的结构、操作与截断。
