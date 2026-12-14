# 工作项引擎增量实现 SPEC

版本 v1.1 · 2026-12-14 · 基于 dev / f337decb · A–F 基础范围已实施，验收结果及差异见文末

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v1.0 | 2026-12-13 | 定义保留、修改、新增清单，明确写事务、查询契约、配置发布与 MySQL 增量步骤 |
| v1.1 | 2026-12-14 | 启动 PR-A 至 PR-F，按阶段记录实施与差异 |

## 6. 代码落点与可独立交付的变更

PM 代码根为 `backend/pm-core/src/main/java/com/hfwas/devops/pm`。Controller 和 DTO 保持在 `backend/server/src/main/java/com/hfwas/devops/pm/api`。前端位于 `frontend/src/modules/pm`。每一行可独立评审，PR-B 和 PR-C 必须协同切换客户端。交付顺序优先修复数据正确性。

| 变更 | 保留 | 修改 | 新增或收缩 | 合入门槛 |
|---|---|---|---|---|
| PR-A 导出完整性 | PageRequest 的公共 200 上限、Excel 表头和元数据页 | WorkItemImportExportService、QueryEngine、WorkItemIoFieldRegistry | 在 QueryEngine 增加有界 ID 查询，复用同一 buildWrapper。无新增服务 | 查询与 ID 两种模式的边界用例全过 |
| PR-B 统一创建与字段写入 | PmWorkItem、FieldTypeRegistry、已有字段处理器、WorkItemSequenceService | PmWorkItemController、WorkItemService、WorkItemFieldUpdateService、FieldValidator、WorkItemFieldApplicator、SelectFieldTypeHandler、PmWorkItemMapper | api/dto/WorkItemSaveDto，workitem/service/WorkItemWriteService，workitem/model/WorkItemMutation，首版用内部 record 存放计算结果 | 快捷创建补必填，版本冲突不改数据，禁止改系统保护列 |
| PR-C 流转和批量 | TransitionConditionEvaluator 对旧值的判断语义、现有 transitionId 与工作流 JSON | WorkItemTransitionDto、StatusDefinitionService、TransitionConditionEvaluator、TransitionValidatorExecutor、TransitionPostFunctionExecutor、WorkItemBatchService、WorkItemImportExportService、WorkItemChangeDetector、WorkItemActivityService | workitem/service/TransitionPlanner，返回变更计划和待投递意图；删除重复 snapshot 和二次 updateById | 同一请求只解析一次图，预览与提交差异一致，批次可追溯 |
| PR-D 读取与长历史 | PmSavedView、QuerySpec、FieldResolver 和 JsonSqlDialect 的白名单、原 page 路由 | FieldDefinitionService、QueryEngine、JsonSqlDialect、FieldResolver、各字段 handler、WorkItemKeyEnricher、PmMetaController、PmWorkItemActivityController | query/model/CursorPage、workitem/model/WorkItemCardVO。游标逻辑置于 QueryEngine，按需增加专用 Mapper 方法 | 同时间戳翻页无漏项，首屏不再读取整列和全部历史 |
| PR-E 配置与关系 | PmMetaService、ProjectIssueTypeService、IssueTypeSchemeService、两个 Contributor、ProjectAccessGuard | FieldLayoutService、FeatureCatalog、BatchActionConfigService、WorkItemService、PmWorkItemLinkMapper、StatusDefinitionService、FieldDefinitionService | workitem/service/RelationService，统一父子和普通边检查。增加配置影响预检查。移走 AbstractWorkItemTypePlugin 公共逻辑后再删无差异子类 | 项目范围明确、存量可流转、关系无越权、开关服务端生效 |
| PR-F 可靠投递与审计 | 已有用户和消息 SPI、pm_work_item_activity | 通知调用方、WorkItemActivityService 和对应实体、Mapper | 只有要求持久重试时新增 PmOutbox、PmOutboxMapper、OutboxDispatcher。PM 不拥有账号、租户或角色目录 | 失败可重试、回滚不发、重复投递可去重 |

前端同步修改 api/index.ts、types 中对应模型、WorkItemListPage.tsx、WorkItemDetailDialog.tsx、TransitionDialog.tsx、BoardPage.tsx。项目类型管理复用 pmMetaApi、pmProjectIssueTypeApi，增加模板列表调用和影响预览。使用仓库 EntityId 约定传递长 ID，版本与 ID 分开。所有变更接口同步维护仓库 Markdown 与 Postman 成功、失败样例。

## 7. 写入和查询的执行契约

### 7.1 导出先修，保持普通列表契约

1. 将 QueryEngine 中范围、逻辑删除、条件组和排序提取到同一构造方法。授权发生在查询前，项目、类型来自导出请求已校验范围，禁止 querySpec 覆盖。读取有效 work_item_io 开关与可导出字段集合。
2. 查询模式只选 ID 和排序所需的列，排序末尾补 id，内部使用 `new Page<>(1, 10_001, false)`，独立于 resolvePageSize。确认插件无更低全局截断。显式 ID 模式先校验非空、去重、按项目与类型约束分组查回，空选择不能降级为全量。按事先约定的顺序输出。两者发现第 10,001 条即返回超限业务错误，不发送文件。
3. 在有时限的一致性读快照内按有序 ID 分批每 200 条加载必要列，恢复 ID 列表顺序，数据写入有大小限制的临时流，结束事务后生成响应。超时、超字节、数量不符或解析错误整次失败并清理临时文件，不返回不完整的成功文件。保留元数据 sheet，关闭 writer 和流。后续大导出按独立异步任务评估。
4. 保留应用通用 pageSize 上限。临时止损版本可在 total 大于 records.size 时明确拒绝查询导出，禁止静默截断。回滚 PR-A 时启用该保护。

### 7.2 命令输入和兼容

| 接口 | 增量输入 | 响应与规则 |
|---|---|---|
| POST /pm/work-items/save | 创建只收 projectId、typeCode、title、允许的固定字段和 customFields。编辑收 id、version 和显式提交字段 | 兼容 BaseResult<Long>。创建的 status 由配置生成。更新请求若仍携带原项目、原类型、原状态则核对相等后忽略，变化一律拒绝 |
| PATCH /pm/work-items/{id}/fields | 保留 field、value、version、transitionId | status 必须解析为唯一合法动作，存在多条同目标边时要求 transitionId，不按目标状态任意挑边 |
| POST /pm/work-items/{id}/transition | 增加 version 必填，保留 transitionId、fields | 保留旧成功返回体，客户端刷新详情。失败区分非法动作、缺字段和 WORK_ITEM_VERSION_CONFLICT |
| POST /pm/work-items/delete | id 增加 version | 条件软删，版本递增，记录 DELETE。关联边读时排除删除端，有子项时默认拒绝直到显式处理 |
| batch-update / batch-transition | 提交需 versions 覆盖全部 ID，dryRun 返回基准版本 | 逐条独立事务，保留每条错误码和当前允许返回的版本，统一 batchId。预览不分配编号、不写库、不外发 |
| io/import UPSERT | 预览结果绑定 itemKey、id、version、行号和内容摘要 | 提交沿用预览版本或导出文件携带的受校验版本，缺版本的覆盖更新要求重新预览。新增行由服务分配编号 |

导入采用逐行提交语义。移除 importExcel 整表外层事务，文件解析和格式检查在事务外完成，每个有效行通过单独代理调用写服务；事务提交后才累计成功。现有限额 5,000 行，建议超过时在写入前明确拒绝，避免预览有效行与实际处理量不同。

按两次发布切换。先发布可接收 version 的后端和采集缺失率的监测，先升级所有前端、批量与导入调用方。过渡期未升级的无版本写入口应只读或要求刷新，不能用刚读到的版本代替用户编辑时的版本。旧客户端仍可创建。所有实例统一启用严格校验，再清理旧方法。冲突返回仓库现有 BizException / ResultCode，与 HTTP 状态码映射以 server 全局处理器为准。遇冲突展示最新差异，禁止自动重放覆盖。

### 7.3 统一事务

```mermaid
flowchart TD
 A["命令与访问检查"] --> B{"创建还是变更"}
 B -->|创建| C["校验项目类型与配置初态"]
 B -->|变更| D["读旧值并检查版本"]
 C --> E["加载有效字段和工作流"]
 D --> E
 E --> F["合并字段与计算动作"]
 F --> G{"是否预览"}
 G -->|是| H["返回差异与待执行动作"]
 G -->|否| I["插入或条件更新一次"]
 I --> J{"写入成功"}
 J -->|否| K["回滚并报告冲突"]
 J -->|是| L["写活动与投递意图"]
 L --> M["提交后投递"]
```

- Controller 只做 DTO 转换。普通保存、单字段、导入、批处理和流转最终调用同一 Spring Bean 的 public 事务方法。原 WorkItemService 做委托，WriteService 只依赖 Mapper、校验器、规划器和活动设施，不回调兼容层。批量外层不包整体事务，逐项通过代理进入写服务。预览和提交共用纯计算逻辑，提交重新校验。
- 首次创建先校验类型启用、标题 trim 非空且不超过 255、项目内引用有效。选取唯一初态，拒绝外部指定任意状态。完成校验后再分配编号。新项目同步初始化序列，老项目补序列时以含软删的最大编号为下界。分号与插入一个事务；对死锁按有界整事务重试，外发不得先发生。
- 字段缺省表示保持现值，显式 null 只允许清空可空列。扩展值按 key 合并，已退役字段历史值原样保存但不可新增写入。区分缺省与 null，使用 JsonNode.has 或等效存在性标记。拒绝未知 key、保护列、不可写字段、非法枚举、错误用户引用。不要把布局隐藏等同于授权禁止。新增类型统一经过公共校验。
- TransitionPlanner 一次取得 workflow、transition、字段索引及标签。先检查来源和旧值 conditions，再合并表单、规范化、校验 REQUIRED_FIELDS；计算目标状态，按声明顺序应用 SET_FIELD，对通知在对应位置冻结载荷，最终重验不可破坏的字段约束。预览返回完整字段差异和动作摘要。规则所需的条件必填可追加受限 when，在合并值上执行。现有条件不改变求值时点。
- 同一旧值与目标值经 WorkItemChangeDetector 生成差异。无实质变化的普通编辑不递增、不记活动。明确配置了副作用的自循环动作按一次业务动作递增并记动作。关系与评论是否改变工作项版本应固定，本期独立关系和评论写自身记录，父项字段变更走主表版本。
- 下例为某次流转的 Mapper SQL 形状。只写有变化且合法的列，SET 列由服务端固定映射选择，清空列显式 SET NULL。保留审计人和时间的显式写入。创建 INSERT、变更 UPDATE 各只执行一次。

```sql
UPDATE pm_work_item
SET status = #{toStatus}, custom_fields = #{normalizedJson},
    version = version + 1, update_by = #{actorId}, update_time = UTC_TIMESTAMP()
WHERE id = #{id} AND project_id = #{projectId}
  AND version = #{expectedVersion} AND del_flag = 0;
```

命中 0 行视为冲突或已不可见，按授权决定错误，不泄漏其他项目。主表、活动和可靠投递意图同事务，任一步失败全回滚。业务通知统一从最终差异产生，对同动作同收件人去重。短期将对外操作移到提交后，承认进程崩溃时可能漏发。对可靠投递有要求时执行第 8 节的独立迁移，不能仅依赖内存异步事件。站内信若要求同事务存储，拆开本地落库与外部分发。

### 7.4 查询契约

保留原页码接口，新增 POST /pm/work-items/scroll 和 POST /pm/board/column。首期仅接受受支持的默认时间排序，返回 records、nextCursor、hasMore，可选 includeTotal。每列独立游标，默认 50、上限 100，取 limit+1。沿用活动 /activities/page 作为第一步，长历史继续采用相同游标。投影包含看板展示字段、version 和排序键，正文按详情加载，动态列表只加载展示所需值。

```sql
SELECT id,item_no,type_code,title,status,priority,assignee_id,version,create_time
FROM pm_work_item
WHERE project_id=#{projectId} AND type_code=#{typeCode} AND del_flag=0
  AND (create_time < #{lastTime}
       OR (create_time = #{lastTime} AND id < #{lastId}))
ORDER BY create_time DESC,id DESC
LIMIT #{fetchSize};
```

首页省略游标条件，下一页使用最后一条已返回记录，令牌包含排序方向、键值和查询范围摘要，服务端校验签名和权限。预先确认时间列空值为零，存量 NULL 先修复或单独分段。看板使用 update_time、id，移动时可出现重复或位置变化，前端按 ID 合并并刷新受影响列。实时滚动不保证快照，导出另走一致性读。其他自定义排序先保留受限页码，补唯一排序键、类型转换及空值次序。

### 7.5 项目配置与关系治理

- 当前全局类型用于共享模板。项目类型方案保持现有空方案继承行为，新增全局类型前显示受影响项目；对需隔离客户先显式保存允许列表。独立客户同名定义需要外部组织范围与不可变 typeId，等产品明确共享边界后单独迁移，不能直接删除全局 code 唯一约束。现阶段不在 PM 建用户或租户中心。
- 保存配置先校验可达状态、唯一初态、目标与字段引用、合法选项和动作、隐藏必填是否可填写、状态编码长度不超过主表 64。按存量状态分组，删除仍有实例的状态必须给出映射并完成迁移，或拒绝发布。禁用类型只禁止新增，存量保留读取和约定的处理动作。布局展示、IO 可用列、批量可编辑标志和授权取交集。
- 变更图与创建/流转使用同一配置并发保护。小规模可对现有项目行使用共享读锁与发布独占锁，发布在锁内复查存量，所有入口锁顺序一致；全局模板变更需冻结或显式复制到项目。高频时切到按项目与类型的版本头，避免项目级串行。禁止用普通快照读充当发布互斥。
- 父子变更统一复用同项目、自环、环及深度检查。超过深度时拒绝并提示整理，防止两个并发请求形成环，首期仅对改父节点路径按项目互斥后重新读祖先。普通边先定义有向和无向语义，无向端点排序规范化；检查两端并发可见性、重复和跨组织限制。历史重复边清洗后再建唯一键。

## 8. MySQL 增量迁移方案

**本次交付 V4–V6。** 后续版本为候选，按迁移目录分配连续版本，已执行的 V1–V3 不改。PR-A 至 PR-C 可利用现有 version 先行交付。以下后续迁移按需求拆开发布，未选择的阶段无需占号。严禁把[复核附录](evidence.md)中的造数或基准脚本作为生产迁移。

### 8.1 扩展、回填、切换、回退

| 阶段与候选脚本 | 数据库增量 | 切换、验证及回退 |
|---|---|---|
| 前置，无版本 | 在恢复副本执行 preflight.sql，检查同名索引、字段冲突、空时间、非法 JSON、失配状态、序列落后、重复边及继承项目 | SQL 只能识别库内状态，缺图者还须对照代码兜底。列出异常 ID，人工确认映射；任何破坏性修复另批。备份并完成恢复演练 |
| V4__pm_metadata_lookup.sql | 见下表，挑选实际有查询压力的字段、流程、选项、双向链接索引。配套修改字段 SQL | metadata.sql 已在隔离库建成，未量化真实元数据规模收益。逐条检查执行计划和写放大。回退代码可留索引，有负收益另发版本 DROP INDEX |
| V5__pm_work_item_read_indexes.sql | 先评估项目跨类型时间索引，再按看板需求加状态时间索引。两者可分版 | 先上线分页，再压测。观察写入延迟、锁、复制滞后和磁盘空间。保留现有索引直到有充分使用证据 |
| V6__pm_activity_revision.sql | pm_work_item_activity 增加可空 item_version BIGINT、action_code VARCHAR(64)、request_key VARCHAR(96)。batch_id 继续传既有批次 | 旧历史留 NULL，禁止按时间猜版本。新写入填业务版本，按工作项和批次分组；同版本多字段不设唯一键。仅在频繁版本回看时增加 (work_item_id,item_version,id)。旧应用照常读 |
| 选做 A，配置发布 | 新表 pm_scheme_revision 与 pm_scheme_head，列定义见后。活动中可增加 scheme_revision_id BIGINT NULL | 从已解析配置生成基线并逐项目核验，再按项目启用。回退发布创建向前的新修订并重验存量，不能直接把旧图覆盖当前实例 |
| 选做 B，可靠事件 | pm_work_item_outbox 每个接收目标一行；独立重试、租约与唯一业务键 | 先部署读取器且保持停止，切换写入方式，再开启消费。回退时停止领取、保留待发、核对在途并去重。禁止新旧路径同时发 |
| 选做 C，热点投影 | pm_work_item_option_idx 仅对已批准字段建立投影 | 先启用同事务维护，再分批回填和影子比对，切读逐项目灰度。回退查询到 JSON，保留原值和已写投影 |

| 对象 | 索引顺序 | 用途和限制 |
|---|---|---|
| pm_field_definition | (project_id,del_flag,sort_order,id) | 项目字段下推后按序取值，应用层再处理适用类型 |
| pm_field_option | (field_id,sort_order,id) | 按字段批量查选项，避免每个选项集单独往返 |
| pm_status_definition | (project_id,type_code,sort_order,id) | 项目和系统图加载，系统范围使用 IS NULL；不靠含 NULL 的唯一键保证单初态 |
| pm_work_item_link | (source_id,target_id) 和 (target_id,source_id) | 双端查找。若 OR 计划仍差，改两段授权后 UNION 并去重 |
| pm_work_item | (project_id,del_flag,create_time,id) | 不指定类型时默认排序，现有 update_time 索引不能满足 |
| pm_work_item | (project_id,type_code,del_flag,status,update_time,id) | 看板按列拉取。更新频繁，先确认写负担和限量后收益 |

对大表按 MySQL 实际版本和表条件预演 ALGORITHM=INPLACE、LOCK=NONE。仍有元数据锁窗口，限制等待，监控长事务，失败停止，禁止自动改为阻塞式重建。DDL 可能部分提交，每个失败点检查 information_schema 和 Flyway 历史再制定恢复步骤。上线走仓库脚本 scripts/check-flyway-migrations.sh、空库与 V3 副本双跑、Helm 升级 Job。回滚走应用开关与向前修复，不覆盖旧脚本。同步数据库 ER、表清单、字典和迁移记录。

### 8.2 按需建表的最小契约

| 表 | 核心字段与约束 | 执行细节 |
|---|---|---|
| pm_scheme_revision | id BIGINT 主键，project_id BIGINT，type_code VARCHAR(64)，revision_no BIGINT，payload MEDIUMTEXT，checksum CHAR(64)，create_by BIGINT，create_time DATETIME；唯一 (project_id,type_code,revision_no) | 快照保存稳定类型、字段、选项、布局、流程与规则。排除凭据、用户目录和权限决定。发布后不可原地修改，校验和按规范化 JSON 计算 |
| pm_scheme_head | 主键 (project_id,type_code)，active_revision_id BIGINT，version BIGINT | 以预期 version 条件切换。默认存量随兼容版本升级，破坏性发布要求先映射。若未来要求逐项固定版本，另加 pm_work_item.scheme_revision_id 并按项目分批迁移 |
| pm_work_item_outbox | id BIGINT 主键，project_id、work_item_id、item_version BIGINT，delivery_key CHAR(64) 唯一，event_type VARCHAR(64)，payload MEDIUMTEXT，state VARCHAR(16)，attempts INT，next_attempt_at、lease_until、create_time DATETIME，lease_owner VARCHAR(96)；索引 (state,next_attempt_at,id)、(state,lease_until,id) | delivery_key 由事件唯一标识、动作序号、通道和接收目标生成。短事务领取后提交，外发在事务外，按租约所有者确认。失败退避、超限隔离，超时租约可回收。至少一次投递，接收端用同键去重 |
| pm_work_item_option_idx | project_id、field_id、work_item_id BIGINT，option_key VARCHAR(255)；主键 (project_id,field_id,option_key,work_item_id)，反查 (work_item_id,field_id) | 仅对枚举等值和多选成员查询。比较规则与原字段统一。多值用 EXISTS 避免重复。主表仍负责授权、类型和有效性。数值范围需另测独立数值列 |

回填按主键游标每批建议 200–500 行，记录高水位和失败 ID。线上写入与回填使用相同的主表行锁顺序，在锁内重读最新值或校验 version 后更新投影，避免旧数据覆盖并发写。删除与清空同步清理，校验正反向缺失、多余值、NULL 和选项改名。影子结果集及排序不一致即停止切读。event 表只处理启用后的事件，不将历史活动伪造为待发送事件。

## 本轮执行

以第 6 节变更清单为实施计划，保持现有路由与业务分包。仅适配既有页面数据契约与校验，不新增或改版页面。复用现有 PM 原型，后端修复不制作新原型。

### A 导出完整性

独立有序 ID 查询，按 200 行写入，限制 10,000 行、32 MiB 原始字段值及 Excel 单元格长度。显式空列表拒绝，省略 ids 走筛选。限制配置列并保留导入列位置。

涉及 WorkItemExportRequest、QueryEngine、WorkItemIoFieldRegistry、WorkItemImportExportService、WorkItemExportTest。

### B 字段和版本

提取 WorkItemWriteService，统一条件更新、显式清空、标题、字段和初态校验，撤下无差异类型插件。删除需版本，含软删的最大编号用于初始化。沿用已有弹框补录自定义必填项。

涉及 WorkItemService、WorkItemWriteService、WorkItemFieldUpdateService、WorkItemSaveDto、PmWorkItemController、WorkItemListPage、删除调用方、对应测试。

### C 流转批量

预览与提交共用 runTransition，复用图和标签，单次条件更新，传递批次号。导入按文件摘要、行、ID 和版本检查，取消整文件写事务。

涉及 WorkItemService、WorkItemBatchService、Transition 执行器、WorkItemImportExportService、DTO 及 API 客户端。

### D 查询与分页

新增项目滚动和看板单列接口及签名游标，固定排序补 ID，绑定动态条件并限定规模。列表兼容页码，活动按需分页，项目信息批查。V4/V5 为候选读索引。

涉及 QueryEngine、FieldResolver、CursorCodec、WorkItemKeyEnricher、WorkItemDetailDialog、BoardPage、V4/V5。

### E 配置关系

保护在用状态和父子关系，规范关联方向及重复校验

涉及 RelationService、StatusDefinitionService、PmWorkItemLinkMapper。

### F 审计与通知

活动随业务写入，保存操作类别、版本和请求标识。提交后发送，站内信单独开启事务，投递失败记录日志。

涉及 WorkItemActivityService、AfterCommit、WorkItemNotifications、V6。

## 校验结果

2026-12-14，A–F 基础实施范围回归通过。第 6–8 节保留目标设计，以下记录实际交付差异。

| 独立复核发现 | 修正与复验 |
|---|---|
| 看板仅遍历配置状态，旧状态及计数遗漏 | 增加 /pm/board/counts，合并历史状态，恢复页头和列总数。boardStatuses.test.ts 与 MySQL 四列各 20,000 条汇总通过 |
| 配置可让在用非终态失去出口 | 持有项目锁后通过 FOR SHARE 当前读检查，MySQL 拒绝在用状态变为无出口非终态 |
| 多选 EQ、NE 可绕过 IN 数量限制 | FieldResolverTest 对四种操作符验证 0、100、101 项。非数组旧值不进入包含判断 |
| 标题规范化晚于差异计算 | 赋值时 trim，预览相同标题无变化。WorkItemFieldUpdateServiceTest 通过 |

独立复核重跑 pm-core 64 项和前端 PM 95 项通过，随后对当前读和页头合计做了只读复查。全量范围见[验证清单](test-cases.md)。未新增 Maven 模块。沿用既有项目列表、详情、看板路由，分别由 WorkItemListPage、WorkItemDetailDialog 和 BoardPage 复用现有表单、Dialog、Button、StatusIcon。未进行逐状态浏览器截图对照。

- **实际实现**　写入口复用 WorkItemWriteService 和 runTransition。游标接口为固定排序，不支持 includeTotal，看板单独聚合。既有页码接口保留。活动分页按行数限制，未提供按字节截断、删除后查询或归档读取。
- **配置与通知**　项目类型影响返回继承项目数量。未启用不可变配置快照、筛选投影、Outbox。分配消息用于创建与普通编辑，流转遵循配置动作。提交后投递失败会记录日志，进程故障可能丢消息，没有跨进程重试与去重保证。
- **上线顺序**　核对 V4–V6 索引和列，先扩表再部署应用。多副本设置一致的 PM_CURSOR_SECRET。同步切换携带版本的客户端及 UPSERT 预览。回退时同步回退客户端与服务，保留兼容索引及可空列，不删除历史。该流程尚未在生产演练。
