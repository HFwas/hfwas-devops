# PM 自动化规则数据字典

> 日期：2026-12-27
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-27 | V10 自动化业务表 |
| v0.2 | 2026-12-27 | 记录条件评估状态，执行通知仅使用事务性站内通道 |

---

## 1. ER 图

```mermaid
erDiagram
    pm_project ||--o{ pm_automation_rule : owns
    pm_automation_rule ||--o{ pm_automation_rule_revision : publishes
    pm_project ||--o{ pm_automation_event : receives
    pm_work_item ||--o{ pm_automation_event : emits
    pm_automation_rule ||--o{ pm_automation_run : executes
    pm_automation_rule_revision ||--o{ pm_automation_run : pins
    pm_automation_event ||--o{ pm_automation_run : dispatches
    pm_automation_run ||--o{ pm_automation_run_step : records
```

## 2. 表清单

|表名|用途|写入方|租户隔离|逻辑删除|量级|保留策略|敏感字段|
|---|---|---|---|---|---|---|---|
|pm_automation_rule|独立规则及状态|AutomationRuleService|tenant_id/project_id|归档|项目数十至数百|归档保留|配置、负责人|
|pm_automation_rule_revision|不可变版本|AutomationRuleService|通过 rule_id|否|每次发布一条|保留以解释日志|配置、发布人|
|pm_automation_event|事务性源事件|AutomationEventCapture|project_id|否|匹配事件一条|当前不自动清理；上线需制定保留|条件字段快照、触发人|
|pm_automation_run|持久执行队列及结果|AutomationEventCapture / AutomationExecution|project_id|否|事件×匹配规则|当前不自动清理；上线需制定保留|关联 ID、脱敏结果|
|pm_automation_run_step|步骤尝试明细|AutomationExecution|run_id 间接隔离|否|每运行最多 5 步，每步最多 3 次有效尝试|随运行保留|脱敏结果|

## 3. 数据字典

### pm_automation_rule

|序号|字段名|中文名|主/外键|索引|类型|长度/精度|空否|默认值|说明|
|---|---|---|---|---|---|---|---|---|---|
|1|id|主键|PK|PRIMARY|BIGINT|64 位|否|无|雪花 ID，接口按字符串传输|
|2|tenant_id|租户|逻辑 FK sys_tenant|—|BIGINT|64 位|否|无|租户，按业务记录|
|3|project_id|项目|逻辑 FK pm_project|idx_pm_auto_rule_project.1|BIGINT|64 位|否|无|项目，按业务记录|
|4|name|规则名称|—|—|VARCHAR|80|否|无|规则名称，按业务记录|
|5|status|状态|—|idx_pm_auto_rule_project.2|VARCHAR|16|否|无|状态，按业务记录|
|6|draft_json|草稿配置|—|—|MEDIUMTEXT|16 MiB 内|否|无|当前草稿，可不同于在线版本|
|7|published_revision|发布版本ID|逻辑 FK pm_automation_rule_revision|—|BIGINT|64 位|是|NULL|关联不可变版本 ID，未发布为空|
|8|generation|启停世代|—|—|BIGINT|64 位|否|0|启停/归档递增，阻止旧运行复活|
|9|version|乐观锁|—|—|BIGINT|64 位|否|0|更新时校验版本并递增|
|10|owner_id|负责人|逻辑 FK sys_user|—|BIGINT|64 位|否|无|负责人，按业务记录|
|11|update_by|更新人|逻辑 FK sys_user|—|BIGINT|64 位|否|无|更新人，按业务记录|
|12|create_time|创建时间|—|—|DATETIME|秒|否|CURRENT_TIMESTAMP|创建时间，按业务记录|
|13|update_time|更新时间|—|—|DATETIME|秒|否|CURRENT_TIMESTAMP|更新时间，按业务记录|

### pm_automation_rule_revision

|序号|字段名|中文名|主/外键|索引|类型|长度/精度|空否|默认值|说明|
|---|---|---|---|---|---|---|---|---|---|
|1|id|主键|PK|PRIMARY|BIGINT|64 位|否|无|雪花 ID，接口按字符串传输|
|2|rule_id|规则|逻辑 FK pm_automation_rule|uk_pm_auto_revision.1|BIGINT|64 位|否|无|规则，按业务记录|
|3|revision|发布序号|—|uk_pm_auto_revision.2|INT|32 位|否|无|发布序号，按业务记录|
|4|config_json|发布配置|—|—|MEDIUMTEXT|16 MiB 内|否|无|发布的 ECA 配置，不修改|
|5|publisher_id|发布人|逻辑 FK sys_user|—|BIGINT|64 位|否|无|执行时重新检查发布人的有效身份|
|6|create_time|创建时间|—|—|DATETIME|秒|否|CURRENT_TIMESTAMP|创建时间，按业务记录|

### pm_automation_event

|序号|字段名|中文名|主/外键|索引|类型|长度/精度|空否|默认值|说明|
|---|---|---|---|---|---|---|---|---|---|
|1|id|主键|PK|PRIMARY|BIGINT|64 位|否|无|雪花 ID，接口按字符串传输|
|2|project_id|项目|逻辑 FK pm_project|—|BIGINT|64 位|否|无|项目，按业务记录|
|3|item_id|工作项|逻辑 FK pm_work_item|uk_pm_auto_event.1|BIGINT|64 位|否|无|工作项，按业务记录|
|4|item_version|工作项版本|—|uk_pm_auto_event.2|BIGINT|64 位|否|无|源事件或最后一个提交动作产生的版本，严禁覆盖并发写入|
|5|event_type|触发事件|—|uk_pm_auto_event.3|VARCHAR|16|否|无|触发事件，按业务记录|
|6|type_code|事项类型|—|—|VARCHAR|64|否|无|事项类型，按业务记录|
|7|snapshot_json|条件字段快照|—|—|MEDIUMTEXT|16 MiB 内|否|无|仅匹配规则引用的条件字段值；不记录无关值|
|8|changed_json|变更字段|—|—|MEDIUMTEXT|16 MiB 内|否|无|字段编码数组，不含旧值|
|9|actor_id|触发人|逻辑 FK sys_user|—|BIGINT|64 位|是|NULL|触发人，按业务记录|
|10|create_time|创建时间|—|—|DATETIME|秒|否|CURRENT_TIMESTAMP|创建时间，按业务记录|

### pm_automation_run

|序号|字段名|中文名|主/外键|索引|类型|长度/精度|空否|默认值|说明|
|---|---|---|---|---|---|---|---|---|---|
|1|id|主键|PK|PRIMARY|BIGINT|64 位|否|无|雪花 ID，接口按字符串传输|
|2|project_id|项目|逻辑 FK pm_project|idx_pm_auto_run_project.1|BIGINT|64 位|否|无|项目，按业务记录|
|3|rule_id|规则|逻辑 FK pm_automation_rule|uk_pm_auto_run.2<br>idx_pm_auto_run_rule.1|BIGINT|64 位|否|无|规则，按业务记录|
|4|revision_id|版本|逻辑 FK pm_automation_rule_revision|—|BIGINT|64 位|否|无|版本，按业务记录|
|5|event_id|事件|逻辑 FK pm_automation_event|uk_pm_auto_run.1|BIGINT|64 位|否|无|事件，按业务记录|
|6|generation|启停世代|—|—|BIGINT|64 位|否|无|启停/归档递增，阻止旧运行复活|
|7|status|状态|—|idx_pm_auto_queue.1|VARCHAR|16|否|无|状态，按业务记录|
|8|condition_status|条件评估状态|—|—|VARCHAR|16|否|pending|pending/matched/not_matched，区分未评估与条件不匹配|
|9|next_step|下一动作序号|—|—|INT|32 位|否|0|0 起，成功后递增|
|10|item_version|工作项版本|—|—|BIGINT|64 位|否|无|源事件或最后一个提交动作产生的版本，严禁覆盖并发写入|
|11|attempts|尝试总数|—|—|INT|32 位|否|0|尝试总数，按业务记录|
|12|claim_token|租约令牌|—|—|VARCHAR|36|是|NULL|仅后台调度使用，UUID|
|13|lease_until|租约截止|—|idx_pm_auto_queue.2|DATETIME|秒|是|NULL|60 秒租约，超时可重新认领|
|14|retryable|是否可重试|—|—|TINYINT|8 位|否|0|仅暂时性失败且未超次数限制|
|15|result|脱敏结果|—|—|VARCHAR|500|是|NULL|不含原始输入、异常栈或凭据|
|16|create_time|创建时间|—|idx_pm_auto_run_project.2|DATETIME|秒|否|CURRENT_TIMESTAMP|创建时间，按业务记录|
|17|update_time|更新时间|—|—|DATETIME|秒|否|CURRENT_TIMESTAMP|更新时间，按业务记录|


### pm_automation_run_step

|序号|字段名|中文名|主/外键|索引|类型|长度/精度|空否|默认值|说明|
|---|---|---|---|---|---|---|---|---|---|
|1|id|主键|PK|PRIMARY|BIGINT|64 位|否|无|雪花 ID，接口按字符串传输|
|2|run_id|运行|逻辑 FK pm_automation_run|uk_pm_auto_step_attempt.1|BIGINT|64 位|否|无|运行，按业务记录|
|3|step_no|动作序号|—|uk_pm_auto_step_attempt.2|INT|32 位|否|无|0 起，对应发布动作顺序|
|4|attempt|尝试序号|—|uk_pm_auto_step_attempt.3|INT|32 位|否|无|同一步骤从 1 起递增|
|5|action_type|动作类型|—|—|VARCHAR|16|否|无|动作类型，按业务记录|
|6|status|状态|—|—|VARCHAR|16|否|无|状态，按业务记录|
|7|result|脱敏结果|—|—|VARCHAR|500|是|NULL|不含原始输入、异常栈或凭据|
|8|duration_ms|耗时毫秒|—|—|BIGINT|64 位|否|0|动作实际耗时，失败回滚记录为 0|
|9|create_time|创建时间|—|—|DATETIME|秒|否|CURRENT_TIMESTAMP|创建时间，按业务记录|

### 枚举与 JSON

- 规则 status：draft / enabled / disabled / archived；触发 event_type：created / field / status。
- 运行 status：queued / running / success / skipped / failed / partial；步骤 status：success / failed；action_type：assign / field / transition / notify。
- draft_json、config_json：同 API config 对象（name、description、types、trigger、triggerField、from、to、logic、conditions、actions）。snapshot_json：字段编码到条件输入值的映射；changed_json：字段编码数组。禁止录入凭据；运行接口不返回原始快照。
- 日志只返回通用失败原因/步骤、版本、时间、身份和工作项 ID；配置审计复用 sys_oper_log，避免写入额外原始业务值。

## 4. 迁移与 DDL

以 `backend/db-migration/src/main/resources/db/migration/V10__pm_automation.sql` 为准。MySQL 8 + Flyway 单轨。关联为逻辑 FK，便于归档和运行记录保留。唯一键 event(item_id,item_version,event_type)、run(event_id,rule_id)、step(run_id,step_no,attempt) 防重复。队列索引(status,lease_until,id)，项目时间索引(project_id,create_time,id)，规则运行索引(rule_id,id)。规则/运行查询按 project_id 条件。启停和执行锁定规则行，动作写入与运行推进同事务，版本不一致拒绝覆盖。禁止直接清除正在运行的数据。
