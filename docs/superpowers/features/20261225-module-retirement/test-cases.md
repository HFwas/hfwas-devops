# 下线检查

> 日期：2026-12-25
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-25 | 初版：下线检查 |

---

手工检查，从仓库根目录执行。

1. T1 在工作树中用 git grep 搜索原模块名、包名和路由，确认无残留。
2. T2 FlywayMigrationTest.java::schemaAndSeedAreComplete 应有 43 张业务表、8 条成功记录、无下线专表。对比 V1 专表和 V8 删除列表，预期恰好 16 张且全部使用 IF EXISTS。执行 bash scripts/check-flyway-migrations.sh 应通过。
3. T3 安装依赖后在 frontend 执行 npm run build 和 npm test，检查导航与构建通过。
4. T4 在 Java 21 与 Docker 环境执行 mvn -B -f backend/pom.xml test，检查无缺失依赖且测试通过。
