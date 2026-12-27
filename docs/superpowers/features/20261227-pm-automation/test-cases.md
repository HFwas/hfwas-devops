# PM 自动化规则 · 原型与后续验收

> 日期：2026-12-27
> 版本：v0.3
> 状态：v1.31 已冻结，业务实现及增量验收通过

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-27 | 初版 |
| v0.2 | 2026-12-27 | 用户确认原型，开启业务实现 |
| v0.3 | 2026-12-27 | 业务实现、独立审查及回归结果 |

---

| ID | 测试 | 原型预期 | 状态 |
|---|---|---|---|
| P-01 | 列表、搜索、分页、筛选 | 数据和空态正确 | 脚本验证搜索与状态画板 |
| P-02 | 开关确认、取消、启用/停用 | 仅确认后变更，关闭期间不补跑为设计要求 | 原型正向、失败画板 |
| P-03 | 新建未填名称、补合法名称 | 报错及恢复 | 脚本验证 |
| P-04 | 添加条件、动作；调整触发类型、顺序 | 四区动态渲染 | 脚本验证添加；其余可评审 |
| P-05 | 保存草稿、编辑、发布 | 草稿与在线版本分离 | 脚本验证 |
| P-06 | 试运行 | 展示样例条件匹配、不触发真实动作 | 脚本验证 |
| P-07 | 执行日志、时间筛选、运行详情 | 固定版本与步骤记录 | 脚本验证 |
| P-08 | 部分成功后重试 | 仅模拟重试状态，成功步骤保留 | 脚本验证 |
| P-09 | 无权限及只读 | 禁用修改、重试 | 脚本验证只读、画板无权限 |
| P-10 | 既有页面路由与导航 | 旧原型可进入，JS 无异常 | 脚本验证 |
| P-11 | 全部状态 1440×900 @2x | 36 张画板 | 截图生成 |

生产功能上线前另做真实后端/Testcontainers、Playwright 的权限、非法输入、持久化、条件契约、发布并发、暂停语义、幂等、事务、租户隔离、故障恢复、审计等验证。这里不标记生产能力已通过。

执行：仓库根目录运行 `node docs/superpowers/features/20261227-pm-automation/verify-prototype.mjs`；`PM_CAPTURE=0` 可仅验证。不调用真实业务接口。

## 生产测试

- A01 新建草稿、发布、独立草稿、启停、归档、复制；A02 规则名边界/控制符、非法操作符和动作；A03 项目访问与跨项目 ID；A04 真实创建/字段/状态事件、条件不匹配；A05 项目字段/流转验证，过期版本拒绝；A06 启停 generation、事件事务与防递归；A07 执行日志、已成功步骤不重复、失败重试；A08 浏览器页面、表单校验、持久化和权限。对应测试实现后补链接和实际执行结果。

## 生产测试执行映射

| 测试 ID | 自动化位置 | 输入 / 前置条件 / 预期 | 实际 |
|---|---|---|---|
| A01 | PmAutomationTest::lifecycleSnapshotDisableAndNoReplay | 草稿触发无效；发布后修改优先级/流转；未发布名称不覆盖；复制、关闭、归档 | PASS |
| A02 | AutomationConfigTest::unicodeBoundariesAndLiteralStrings；PmAutomationTest::conditionsNoChainingTrialAndInvalidConfig | 80/81 Unicode、500/501、控制符、SQL/XSS 字符串字面量、非法字段 | PASS |
| A03 | PmAutomationTest::readonlyUserAndCrossProjectRuleId | 真实普通成员只读；另项目 rule ID 修改拒绝 | PASS |
| A04 | PmAutomationTest::fieldAndStatusTriggersAndStaleVersion | 真实创建/字段/状态事件及版本校验 | PASS |
| A05 | PmAutomationTest::conditionsNoChainingTrialAndInvalidConfig；fieldAndStatusTriggersAndStaleVersion | AND/OR、条件跳过、试运行不写库、旧版本不覆盖 | PASS |
| A06 | PmAutomationTest::lifecycleSnapshotDisableAndNoReplay；conditionsNoChainingTrialAndInvalidConfig；actualEffectRollbackAndLeaseRecovery | 关闭前排队、重新启用不补跑、禁止链式触发、真实 SQL CHECK 异常事务回滚、租约回收与旧令牌拒绝 | PASS |
| A07 | PmAutomationTest::partialFailureAndRetryDoesNotRepeatCommittedStep；explicitSiteNotificationOnlyAndRecovery | 部分成功后失败步骤重试，站内信关闭/恢复，隐式指派通知不外发 | PASS |
| A08 | frontend/e2e/pm-automation.mjs；pm-project-menu.mjs；router.pm.test.ts；AppShell.test.tsx | 实际 Vite 页面隔离 API：搜索、筛选、启停、草稿、发布、试运行、复制、归档、日志、无权限、表单/暗色/分页 | PASS（两轮主流程 + 状态补充一轮，菜单34/34） |
| A09 | FlywayMigrationTest::schemaAndSeedAreComplete；scripts/check-flyway-migrations.sh | MySQL 空库成功执行 V1–V10、49业务表、5张自动化表，检查 V10 文件排序及禁止语法 | PASS |

说明：测试使用独立 MySQL 容器和浏览器隔离 API，不污染用户业务数据库。尚未执行真实浏览器与新后端服务联调、全仓后端 CI、高并发长时间负载与跨租户多节点压力；上述未标为通过。

重复执行（仓库根目录）：

```bash
cd backend
DOCKER_HOST="unix://$HOME/.colima/default/docker.sock" TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock \
  mvn -B -pl server -am test -Dtest=AutomationConfigTest,PmAutomationTest,FlywayMigrationTest -Dsurefire.failIfNoSpecifiedTests=false
mvn -B -pl pm-core,user-core -am test
cd ../frontend
npm run build && npm test
PM_REPEAT=2 node e2e/pm-automation.mjs
node e2e/pm-project-menu.mjs
```

Docker 默认 socket 环境无需 Colima 两项变量。网页测试需要本地 Vite 5173，可用 PM_BASE_URL 覆盖。
