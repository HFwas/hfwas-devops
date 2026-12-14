# HFwas DevOps 工作项引擎架构评估

版本 v1.1 · 2026-12-14 · [dev / f337decb](https://github.com/HFwas/hfwas-devops/tree/f337decb4936befaeb981eb7d1ddb361c1bcb4b8) · 历史基线 MySQL V1–V3，实施后增至 V6，当前结果见 [校验结果](changes.md#校验结果)

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v1.0 | 2026-12-13 | 对照原 SPEC 十二项，跟踪实际执行路径，加入 Java 与 MySQL 验证及演进决策 |
| v1.1 | 2026-12-14 | 明确执行范围、验证顺序和现有页面兼容策略 |

[增量实现 SPEC](changes.md) · [验证清单](test-cases.md) · [复核附录](evidence.md) · [进度](progress.md)

## 1. 结论与决策顺序

**保留现有 backend/pm-core。优先让不同写入口遵守同一份规则，再扩展客户配置。** 现有类型表、项目绑定、字段处理器、布局、工作流、方案导入导出已支撑一个可运行的通用模型。沿用 server 宿主、pm-core 业务代码和 db-migration 迁移。十二项是评审维度，不要求十二个服务、接口、表组或 Maven 模块。实施顺序与 PM-R1～R6 的对应关系见[演进路线](../../../pm/pm-evolution-roadmap.md)，本评估中的改动均为候选方案。

| 顺序 | 实际问题与证据 | 影响 | 首个可验收结果 |
|---|---|---|---|
| P0-1 | 查询导出命中 80,000，Excel 只有 200 行。Probe 实测 | 文件看似成功，业务漏数 | 201 条导出 201，10,000 正常，10,001 明确拒绝 |
| P0-2 | 版本 0 的旧对象在版本 1 后保存成功，字段倒退，版本变成 2。Probe 实测 | 详情、导入、批量与流转可能互相覆盖 | 全部修改入口提交预期版本，同版本竞争最多一个成功 |
| P0-3 | 同一未知字段创建时被丢弃，流转时入库。自定义类型可写空白标题和 closed 初态。Probe 实测 | 配置规则可因入口不同而失效 | 通用约束、字段白名单和初态规则一致 |
| P1-1 | 同一流转重复加载流程，活动详情与看板无界读取 | 项目越多、单项历史越长，延迟和堆占用越高 | 同次命令只解析一次工作流，列表和活动按需分段 |
| P1-2 | 类型全局共享，项目未绑定时继承全部启用类型。流程覆盖无历史版本 | 一个客户的配置可能影响其他项目，旧项可能失去出口 | 显式作用域、变更影响预检、存量状态保护 |
| P1-3 | 通知在写事务期间发起，缺少可靠投递记录 | 回滚后仍可能发通知，重试可能重复 | 首先保证回滚不发，要求可恢复时加入事务发件箱 |

**证据边界**　Controller 和前端依靠源码跟踪。Java 探针实际调用编译后的 PM Service、MyBatis-Plus Mapper、分页插件、Excel 写出与 POI 回读，替代用户上下文、外部依赖、ProjectService、ProjectAccessGuard 和远端选项，注册 TEXT 处理器及现有四种类型插件。使用同一外层回滚事务和 STATEMENT 本地缓存。未启动完整 server，未验证 HTTP 绑定、生产审计填充、真实权限、通知投递或多事务竞争。57 个 pm-core 既有测试通过，不能覆盖下文的新增验收场景。原始证据见[复核附录](evidence.md)。

## 2. 十二个组成逐项对照

按 Identity 到 Event 的顺序评审。主判定依据是该能力的业务闭环，表中另列已具备的机制和缺口。需要重构表示已有可运行路径且存在语义冲突，缺失表示关键目标没有持久化或执行闭环。

| # 与组成 | 主判定 | 代码与当前权威数据 | 实际边界与下一步 |
|---|---|---|---|
| 01 Identity 身份 | 已实现 | WorkItemSequenceService、WorkItemKeyEnricher，pm_project_sequence、pm_work_item、pm_project | AUTO 内部 ID，项目内 item_no 唯一，显示 PMX-100001。锁项目序列行。新项目预建序列，修复时计入已删除编号，监控热点锁等待 |
| 02 Type 类型 | 部分实现 | PmMetaService、ProjectIssueTypeService，pm_work_item_type、pm_project_issue_type | 支持内置模板和项目启用顺序。定义全局唯一，项目空方案自动继承，尚无客户独立发布版本 |
| 03 Attributes 属性 | 需要重构 | FieldDefinitionService、FieldValidator、WorkItemFieldApplicator，pm_field_definition、pm_field_option、pm_type_field_layout、pm_work_item.custom_fields | 固定列与扩展值已有。字段读取跨项目扫描，缺省、显式清空、未知字段及选项值在多入口语义不一 |
| 04 Lifecycle 生命周期 | 需要重构 | StatusDefinitionService，pm_status_definition、pm_work_item.status / del_flag | 项目优先、系统次之、代码默认兜底。内置插件抢先设置 open，保存流程覆盖旧图。完成、归档、删除和状态时长需分别定义 |
| 05 Action 动作 | 需要重构 | WorkItemService、WorkItemFieldUpdateService、WorkItemBatchService，transitions、version、pm_batch_action_config | 已支持 transitionId、局部更新及批量预览。直接流转可无版本，后置字段变化未完整进入预览，更新多次 |
| 06 Capability 能力 | 部分实现 | FeatureCatalog、FieldLayoutService、DetailTabCatalog，pm_type_field_layout.layout_config | 有 work_item_io、详情标签和列配置。IO 的 validateScope 只验项目和参数，接口需执行开关、可用列与操作规则 |
| 07 Relation 关系 | 部分实现 | WorkItemService.addLink、WorkItemFieldUpdateService.assertParentValid，parent_id、pm_work_item_link | PATCH 有同项目、环检查，查到 100 层后停止。其他入口需共享。普通边需去重、防自环、两端可见性和方向语义 |
| 08 Participant 参与者 | 部分实现 | PmWorkItem.reporterId / assigneeId，pm_work_item_watcher、pm_project_member | 可报告及指派。V3 有关注表，未见对应 PM 订阅写读闭环。项目成员、关注者和 TESTER 等事项职责不能互相替代 |
| 09 Rule 规则 | 部分实现 | TransitionConditionEvaluator、TransitionValidatorExecutor、TransitionPostFunctionExecutor，transitions 文本 | 旧状态匹配条件、合并后 REQUIRED_FIELDS、SET_FIELD 与通知。缺少统一的条件必填、生命周期验证及发布引用检查 |
| 10 Permission 权限 | 部分实现 | ProjectAccessGuard、ProjectService、TenantAccessValidator，pm_project.tenant_id | 具备项目所属租户校验。项目成员和动作策略需按外部授权契约补足，链接另一端和聚合需一致。PM 只消费身份、授权与可见范围 |
| 11 History 历史 | 部分实现 | WorkItemActivityService、WorkItemChangeDetector，pm_work_item_activity，评论另表 | 每变更字段一行，共用 batch_id。缺少可靠的实例版本关联、状态持续时间和删除审计；批量流转 ID 未透传 |
| 12 Event 事件 | 缺失 | 有站内信和 Webhook 调用。V1–V3 无 PM 业务事件持久投递表 | 缺少工作项事务与外发意图同提交、失败重投和消费去重。按可靠性要求分两步演进 |

合计 1 项已实现、7 项部分实现、3 项需要重构、1 项缺失。查询、视图、导入导出属于上述能力的消费入口，另行审查。

## 3. 业务实际如何运行

接口为 Controller 的相对路由，统一网关前缀未写入。源码定位见末尾固定提交索引。Mapper 的 selectById、selectPage、insert、updateById 多来自 BaseMapper，SQL 由注解、Wrapper、分页插件及逻辑删除共同生成。

### 3.1 新增类型、配置、创建与读取

| 顺序 | 入口和调用栈 | Mapper 与数据库作用 |
|---|---|---|
| 1 | POST /pm/meta/types/save → PmMetaController → PmMetaService.saveType → StatusDefinitionService.cloneSystemWorkflow | PmWorkItemTypeMapper 按 code 查重、验证启用的内置模板、插入 pm_work_item_type。PmStatusDefinitionMapper 复制系统工作流至新 code，项目为空 |
| 2 | POST /pm/projects/issue-types/save → PmProjectIssueTypeController → ProjectIssueTypeService.saveScheme | 校验启用类型，PmProjectIssueTypeMapper 按项目删除后依次插入，整个列表替换。读取为空时默认全部启用 |
| 3 | POST /pm/fields/definitions/save → PmFieldDefinitionController → FieldDefinitionService.save | FieldDefinitionMapper 保存项目字段、applicable_types 和 required_flag。选项用 FieldOptionMapper。请求时 PmTypeFieldLayoutMapper 读项目与类型布局 |
| 4 | POST /pm/status/workflow/save → PmStatusWorkflowController → StatusDefinitionService.saveWorkflow | 校验流程定义，按 project_id、type_code 删除重插 pm_status_definition。每一行代表状态，边与条件在 transitions。保存前应校验存量引用 |
| 5 | POST /pm/work-items/save → PmWorkItemController.save → WorkItemService.save，id 为空 | 校验项目，读字段并规范 customFields，查类型与项目方案，执行可选插件。仅当 status 仍为空时调用 initialStatus |
| 6 | WorkItemSequenceService.nextItemNo → PmProjectSequenceMapper.selectForUpdate | 锁定项目序列。无记录时查最大有效 item_no，尝试插入并处理重复，推进 next_item_no。PmWorkItemMapper.insert 写 version=0、编号与实体 |
| 7 | notifyAssigneeIfChanged → WorkItemActivityService.recordCreate → WorkItemKeyEnricher | 有负责人时发起通知，PmWorkItemActivityMapper.insert 创建活动，PmProjectMapper 取项目 code 拼显示键。返回 BaseResult<Long>，不是完整详情 |
| 8 | GET /pm/work-items/{id} → WorkItemService.getById | PmWorkItemMapper.selectById 排除逻辑删除，检查项目访问，补显示键。JacksonTypeHandler 反序列化 custom_fields |

前端 WorkItemListPage.tsx 的快捷创建只提交 projectId、typeCode、title。客户配置必填 cost_note 后，当前快捷创建没有相应输入。应由同一份有效字段定义生成补录表单。项目方案搬运已有 IssueTypeSchemeService、FieldSchemeContributor、StatusWorkflowSchemeContributor，能预览和导入。复用它们做配置迁移，单独新建类型只克隆系统流程。

### 3.2 修改、流转、批量与导入导出

| 入口 | 实际执行链 | 写入和风险 |
|---|---|---|
| POST /pm/work-items/save 带 id | WorkItemService.save → selectById → 覆盖为数据库版本 + 1 → FieldValidator → 可选插件 → updateById | 阻止直接改状态和迁项目，但 SQL 条件没有旧 version。按请求重建扩展值，缺省字段可能丢失。接收持久化实体也扩大可写范围 |
| PATCH /pm/work-items/{id}/fields | WorkItemFieldUpdateService.updateField → applyPatch → prepare → WorkItemFieldApplicator → PmWorkItemMapper.update | 要求 version，按 id、version、del_flag 条件更新并记录差异。status 单独解析流转，进入 transitionWithVersion。此路径是统一写入的起点 |
| POST /pm/work-items/{id}/transition | WorkItemTransitionDto → WorkItemService.transition → transitionWithVersion，expectedVersion 为 null | 省略条件更新，前后两次 updateById。即使走带版本入口也有一次版本递增和两次实体更新 |
| POST /pm/work-items/batch-update 与 batch-transition | PmWorkItemBatchController → WorkItemBatchService → 逐项 preview 或 applyPatch / transitionWithVersion | versions 映射可缺。字段批量传 batchId，流转没传，recordChanges 默认生成新 UUID。部分异常被归为 BAD_REQUEST，难区分版本冲突 |
| POST /pm/work-items/io/import | PmWorkItemImportExportController → WorkItemImportExportService → 行映射、UPSERT → WorkItemService.save | 复用旧实体保存，预览和提交间存在更新窗口。外层事务逐行捕获异常，内层 save 参与同事务并抛运行时异常时可能标记整个事务回滚，需代理集成测试确认 |
| POST /pm/work-items/io/export | 同 Controller → exportExcel → loadExportItems → QueryEngine.execute 或 PmWorkItemMapper.selectList → EasyExcel 两个 sheet | 查询分支设置 10,000 后被通用分页裁到 200，只取第一页 records。ID 分支走 IN，原判断 >= 10,000 还会拒绝整 10,000。两条路径需统一边界 |
| POST /pm/work-items/delete | WorkItemService.delete → selectById → 项目校验 → deleteById | @TableLogic 软删除，缺版本条件和删除活动。删除后的历史须单独授权读取 |
| POST /pm/work-items/links/save，GET /pm/work-items/{id}/links | WorkItemService.addLink / listLinks → PmWorkItemLinkMapper.insert / selectList → pm_work_item_link | 写时查两端，读时只检查当前项，SQL 为 source_id 或 target_id。需按另一端实际可见性过滤再分页 |

**一次实际流转的拆解**　探针从 tech_debt 的 open 状态读取动作 ID。以下仅统计 probe.log 第 61–85 行。排除了探针事先找动作和事后回查。

| 阶段 | 执行内容 | 本次 SQL |
|---|---|---|
| 加载 | loadForWrite 校验 version=0，复制 before | 主表读 1 |
| 判断 | validateTransition、findTransition、前置条件、加载字段布局、合并 fields、resolveValidators | 状态定义读 8，字段与布局各 1 |
| 持久化 | 设置目标状态，版本条件递增、updateById、执行后置动作、再次 updateById | 主表写 3，状态定义读 4 |
| 活动 | 补显示键、计算差异和解析状态标签，写 cost_note 与 status 两条记录 | 项目读 1，状态定义读 4，活动写 2 |

合计 25 条，其中 16 条查询状态定义。项目没有覆盖时，每次取工作流先查项目，再查系统。实际 Spring 会话缓存、项目覆盖情况与权限依赖会改变次数。这里能确定重复解析和写入存在，生产往返次数仍需采样。三次更新处在事务内，不能据此认定其他事务可见中间状态。

### 3.3 列表、看板与活动

- POST /pm/work-items/page → WorkItemService.page → QueryEngine.execute → FieldDefinitionService.listByProjectAndType → FieldResolver → 字段处理器与 JsonSqlDialect → PmWorkItemMapper.selectPage。指定项目时由上游断言访问，跨项目时用 pm_project 的租户子查询。基础范围外层 AND 包住动态条件组。默认只按 create_time 降序。插件产生 COUNT 与数据查询，返回包含长文本的实体，再补 itemKey。
- POST /pm/board → PmMetaController.board → 逐状态调用 listByStatusForBoard → PmWorkItemMapper.selectList。类型、项目和状态等值过滤，update_time 降序，每列没有 LIMIT。状态多时往返次数增加，返回量取决于项目全部命中项。
- GET /pm/work-items/{id}/activities → PmWorkItemActivityController → WorkItemActivityService.listByWorkItem → PmWorkItemActivityMapper.selectList，按 create_time、id 倒序。已有 /activities/page，单页上限 100。WorkItemDetailDialog.tsx 第 141 行仍调用全量 listActivities，先改这个调用即可减少长历史传输。

## 4. 配置化实证与代码架构审查

### 4.1 增加“技术债”需要改 Java 吗

**使用现有字段、工作流和动作种类，无需新增 Java 类型插件。** Probe.java 是独立测试程序，仓库业务类未改。实验在项目 71001 创建 tech_debt，模板 task，显式方案为 task 与 tech_debt，建立 TEXT 字段 cost_note，注册表对 tech_debt 返回 Optional.empty。下表区分默认行为与特意构造的反例。

| 实验 | 实际结果 | 判断 |
|---|---|---|
| 保存类型、字段并创建第一条 | PMX-100001，open，version=0，cost_note=half_day | 基本路径可配置 |
| 读取克隆工作流的首个可用动作并带版本执行 | in_progress，version=1，cost_note=one_day，累计 3 条活动 | 主表与活动真实落库，动作 ID 动态生成 |
| 同时提交未定义的 undefined_key | 创建忽略，流转保存为 transition | 扩展值可绕过字段定义，变更检测也依赖定义 |
| 将上述旧对象的 status 对齐当前状态，保留 version=0，改标题并保存 | 保存成功，version=2，cost_note 从 one_day 回到 half_day | 旧写覆盖可稳定复现，未模拟并发线程 |
| 在回滚事务内用 SQL 将 task 和 tech_debt 系统初态均改为 in_progress | initialStatus 均返回 in_progress，实际 task 写 open，tech_debt 写 in_progress | AbstractWorkItemTypePlugin 的 open 覆盖了配置，直接改库仅用作对照 |
| 新建 tech_debt 显式传 closed，另建一条标题为空格 | 两次均被 Service 接受 | 服务端通用校验缺口 |

下面是按 Controller 形状整理的联调输入，逐段发送。探针经过 Service 调用验证，HTTP 层尚待联调。示例方案只适用于隔离项目，真实项目先读取完整方案并合并，空方案需要明确是否停止继承。

```json
[
  {"post":"/pm/meta/types/save","body":{"code":"tech_debt","name":"技术债","templateCode":"task","enabled":1}},
  {"post":"/pm/projects/issue-types/save","body":{"projectId":71001,"typeCodes":["task","tech_debt"]}},
  {"post":"/pm/fields/definitions/save","body":{"definition":{"projectId":71001,"fieldKey":"cost_note","fieldName":"评估","fieldType":"TEXT","applicableTypes":["tech_debt"]},"options":[]}},
  {"post":"/pm/work-items/save","body":{"projectId":71001,"typeCode":"tech_debt","title":"替换旧适配器","customFields":{"cost_note":"half_day"}}}
]
```

新增类型接口需管理员。编码转小写并匹配 `^[a-z][a-z0-9_]{1,31}$`。从 /pm/status/workflow/get 读取实际 transitionId，不复制示例 UUID。字段定义、布局、项目流程独立配置。客户只换名称、字段组合、状态图或动作组合时无需改 Java。新增字段数据类型（现有 FieldType 共 13 种）、新的跨项聚合规则、全新外部动作，需要平台实现处理器、编辑控件、校验、导入导出和查询语义。禁止按客户名写分支。租户独立管理全局类型、可回滚配置发布和自定义必填表单尚未闭环。

### 4.2 职责混杂与重复实现

| 证据 | 问题 | 处理 |
|---|---|---|
| PmWorkItemController.save 直接接 PmWorkItem，WorkItemService 同时包办读写、编号、流转、关系、看板、通知 | Web 输入与落库实体耦合，入口决定校验强度 | 保留旧路径，换命令 DTO。查询与关系按独立用例收口，原服务先做兼容委托 |
| WorkItemService 与 WorkItemFieldUpdateService 各自复制 snapshot，FieldValidator 与 Applicator 处理未知键不同 | 新增固定字段时容易少复制、少审计或意外覆盖 | 一次深复制，统一字段读取、写入、规范化与差异计算。JSON 嵌套集合也要复制 |
| FieldResolver、QueryEngine、TransitionConditionEvaluator、TransitionValidatorExecutor、IO 编解码分别维护字段名单或 switch | 同一字段在筛选、排序、条件和导出中的类型可能不一致 | 为固定字段维护单一描述，含合法列、值类型、读写能力。保留各用例的行为限制 |
| validateTransition、findTransition、resolveValidators、resolvePostFunctions、statusLabelMap 反复查图 | 解析次数与规则数量耦合，校验和预览逻辑分叉 | 单次命令传递已解析的 TransitionVO 与标签 Map，先做请求内复用 |
| 四个 TypePlugin 子类只返回 code，基类承担标题和 open | 空插件注册成本高，iteration 和自定义类型享受不同约束 | 先移出公共逻辑，再检查外部注册点。无差异实现可删四个壳类，保留真实扩展才需要的 SPI |
| FieldTypeRegistry 与 IssueTypeSchemeContributorRegistry | 前者有多种字段行为，后者已有字段和工作流两个贡献者 | 保留。无须再建立通用插件平台、脚本引擎、BPM 引擎或每类型独立表 |
| ProjectAccessGuard.resolve 按项目确定租户，notifyAssigneeIfChanged 使用当前租户 | 深链接所属项目和选中租户可能不同，属于待复核风险 | 一次解析可信项目上下文传到底。授权决定仍由外部服务提供，PM 只负责执行范围 |

## 5. 数据库与容量评估

### 5.1 实测条件

独立 MySQL 8.4.13，InnoDB 缓冲池 128 MiB，顺序执行 V1、V2、V3 得 17 张 PM 表。项目 71001 有 100,000 条工作项，80,000 bug，20,000 task，时间戳每 4 行重复，描述 160 字符。100 个工作项各 1,000 条活动，共 100,000 条。severity=critical 命中 990 条，限定 bug 后 792 条。数据分布和正文长度均为合成假设。

用与实际 Wrapper 对应的 SQL 和候选 SQL 运行 EXPLAIN ANALYZE，每项 6 次，去首轮，取后 5 次根节点 actual time 右值中位数，单位毫秒。完整 SQL、计划和汇总脚本见[复核附录](evidence.md)。测量包含执行计划采集成本，不含网络返回、大对象反序列化和浏览器渲染；未测并发、冷启动或线上 P95。仓库已有 SQLite 容量报告仅作背景。

| 查询与证据名 | 中位 ms | 结果与解释 |
|---|---:|---|
| page，项目 + 类型首页全列 | 0.101 | 50 行，命中 idx_pm_work_item_type_time |
| count，同筛选精确总数 | 130 | 计划走项目编号唯一索引，底层读取 100,000 行。此分布下首页主要成本来自 COUNT |
| stable，精简列与稳定排序 | 0.135 | 50 行。此例不能断言少选列使 SQL 更快，价值在减少传输和堆分配 |
| deep，OFFSET 60000 | 109 | 索引取 60,050 行，交付 50 行 |
| seek，同页时间和 ID 游标 | 0.129 | 索引取 50 行，check.log 验证两组 ID 交集为 50 |
| custom，按 JSON severity 计数 | 202 | 下层扫描 100,000 行，JSON 计算叠加原计划成本 |
| projected，同条件等值投影试验 | 2.56 | 从 990 条候选回查主表，过滤后 792 条。只验证稀疏等值条件，未测维护成本 |
| json_sort，按 JSON points 排序 | 262 | 文本表达式排序，取 50 仍需评估大批候选，且数字存在字典序问题 |
| board，open 单列原 SQL | 93.9 | 先读 25,000 个 open，返回 20,000 个 bug。应用仍需接收全部 |
| board50 → after_board50 | 0.422 → 0.109 | 限 50、轻量投影、稳定排序后，再加看板复合索引。两次候选计划读取约 249 → 50 行 |
| no_type → after_no_type | 185 → 0.157 | 项目内不限类型按创建时间和 ID 取 50。新增项目时间索引后下层 100,000 → 50 |
| activity / act_count | 0.0815 / 0.148 | 单项 1,000 条中取 50 / 精确计数。现有索引可逆扫，优先使用分页路径 |

索引对照阶段同时新增两条索引并执行 ANALYZE TABLE，计划确实选择各自候选索引。不同基数、统计信息和缓存可能改变选择。不能将读耗时比值当作整体接口提升倍数。

### 5.2 优化顺序与数据增长

1. **先限制工作量。** FieldDefinitionService.listRawByProjectAndType 当前先取所有非空项目的未删字段，在 Java 中按项目和 applicableTypes 过滤。改成 project_id 等值过滤。跨项目只取系统定义。无自定义筛选和排序时不必为构造 SQL 加载布局。按项目批量补 code。工作项看板、活动、导出均需要明确上限。
2. **分页先保证稳定。** 默认 create_time DESC, id DESC，索引 idx_pm_work_item_type_time 末尾由 InnoDB 带主键，本样本无需重复建同构索引。页码模式用于浅页和跳页。连续滚动用游标和 limit+1，按需精确计数。筛选变化需重新开始。跨项目查询单独压测，不能套用单项目数据。
3. **动态查询有预算。** 固定列白名单、字段 key 正则和字段存在性检查继续保留。值改预编译参数，LIKE 明确通配符语义，IN 绑定逐个值。建议初始最多 20 个条件、3 层、100 个 IN 值、2 个用户排序键，依据真实视图审计再启用。超限返回清晰错误，不能静默删条件。数字按 DECIMAL、日期按 DATE/DATETIME 比较与排序。为缺失、JSON null、空串、非法旧值分别制订测试。
4. **JSON 保持单一事实来源。** 保留 MEDIUMTEXT，先缩小项目、类型和有效行范围。只有高频且选择性好的字段才做可重建的类型化投影。不要每个客户字段加生成列，也不要把全部工作项改成 EAV。稀疏等值试验不能推导多选、范围、全文和排序收益。含前导通配符的模糊查询另行基准。
5. **历史按写放大估算。** 若每天修改 2 万次、每次平均 3 个字段，一年仅字段活动约 2,190 万行。假设每行含索引平均 0.8 KiB，约 16.7 GiB/年，未含副本、备份、创建、评论及大段正文。按月实测表与索引增量、单项历史 P99 和长文本分位。保留原始字段审计和稳定时间游标。按 batch_id 展示时需同时按 work_item_id 分组，并处理跨页续组。
6. **归档和拆库设触发条件。** 先测备份恢复时间、热索引驻留、锁等待、IO 和归档读取频次。超出业务恢复目标再按已批准的保留期批量复制、校验条数与摘要、演练恢复、切换冷热联合读取，最后经批准清理。禁止仅按年份自动删除。先解决计划和读写放大，单库在峰值复测仍不达标时再按项目路由，提前处理跨项目边、全局 ID 和聚合。现阶段无充分依据引入分片或独立搜索集群。

## 附录　固定提交源码定位

下表链接固定在评估提交，行号为相关方法入口或邻近位置。访问受限仓库时需使用已有 GitHub 权限。

| 审查点 | 源码 |
|---|---|
| API | [PmWorkItemController.java · L21](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/pm/api/controller/PmWorkItemController.java#L21) |
| 流转请求 | [WorkItemTransitionDto.java · L1](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/pm/api/dto/WorkItemTransitionDto.java#L1) |
| 类型与看板 | [PmMetaController.java · L40](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/pm/api/controller/PmMetaController.java#L40) |
| 项目类型 | [PmProjectIssueTypeController.java · L24](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/pm/api/controller/PmProjectIssueTypeController.java#L24) |
| Excel | [PmWorkItemImportExportController.java · L54](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/pm/api/controller/PmWorkItemImportExportController.java#L54) |
| 批量入口 | [PmWorkItemBatchController.java · L23](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/pm/api/controller/PmWorkItemBatchController.java#L23) |
| 流程入口 | [PmStatusWorkflowController.java · L29](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/pm/api/controller/PmStatusWorkflowController.java#L29) |
| 字段入口 | [PmFieldDefinitionController.java · L57](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/pm/api/controller/PmFieldDefinitionController.java#L57) |
| 模板和类型 | [PmMetaService.java · L68](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/meta/PmMetaService.java#L68) |
| 项目方案 | [ProjectIssueTypeService.java · L32](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/meta/ProjectIssueTypeService.java#L32) |
| 方案搬运 | [IssueTypeSchemeService.java · L30](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/scheme/service/IssueTypeSchemeService.java#L30) |
| 内置初态与标题 | [AbstractWorkItemTypePlugin.java · L6](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/spi/plugin/AbstractWorkItemTypePlugin.java#L6) |
| 项目字段过滤 | [FieldDefinitionService.java · L45](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/field/service/FieldDefinitionService.java#L45) |
| 保存校验 | [FieldValidator.java · L18](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/field/engine/FieldValidator.java#L18) |
| 流转字段 | [WorkItemFieldApplicator.java · L18](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemFieldApplicator.java#L18) |
| 工作流读取 | [StatusDefinitionService.java · L64](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/StatusDefinitionService.java#L64) |
| 流程保存 | [StatusDefinitionService.java · L202](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/StatusDefinitionService.java#L202) |
| 项目编号 | [WorkItemSequenceService.java · L19](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemSequenceService.java#L19) |
| 保存 | [WorkItemService.java · L79](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemService.java#L79) |
| 流转 | [WorkItemService.java · L130](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemService.java#L130) |
| 删除关系与看板 | [WorkItemService.java · L234](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemService.java#L234) |
| PATCH | [WorkItemFieldUpdateService.java · L71](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemFieldUpdateService.java#L71) |
| 父子检查 | [WorkItemFieldUpdateService.java · L297](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemFieldUpdateService.java#L297) |
| 批量流转 | [WorkItemBatchService.java · L87](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemBatchService.java#L87) |
| 校验器 | [TransitionValidatorExecutor.java · L23](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/TransitionValidatorExecutor.java#L23) |
| 后置动作 | [TransitionPostFunctionExecutor.java · L30](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/TransitionPostFunctionExecutor.java#L30) |
| 活动 | [WorkItemActivityService.java · L42](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/service/WorkItemActivityService.java#L42) |
| 导入 | [WorkItemImportExportService.java · L135](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/io/WorkItemImportExportService.java#L135) |
| 导出 | [WorkItemImportExportService.java · L245](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/io/WorkItemImportExportService.java#L245) |
| 共享分页上限 | [PageRequest.java · L22](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/user-api/src/main/java/com/hfwas/devops/common/page/PageRequest.java#L22) |
| 分页插件 | [MybatisPlusConfig.java · L13](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/server/src/main/java/com/hfwas/devops/config/MybatisPlusConfig.java#L13) |
| 列表 | [QueryEngine.java · L36](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/query/engine/QueryEngine.java#L36) |
| JSON | [JsonSqlDialect.java · L28](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/query/engine/JsonSqlDialect.java#L28) |
| 实体 | [PmWorkItem.java · L12](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/entity/PmWorkItem.java#L12) |
| Mapper | [PmWorkItemMapper.java · L12](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/workitem/mapper/PmWorkItemMapper.java#L12) |
| 项目范围 | [ProjectAccessGuard.java · L32](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/pm-core/src/main/java/com/hfwas/devops/pm/project/service/ProjectAccessGuard.java#L32) |
| 站内信 | [SiteMessageService.java · L69](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/user-core/src/main/java/com/hfwas/devops/user/service/SiteMessageService.java#L69) |
| 异步分发 | [MessageNotifyDispatcher.java · L19](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/user-core/src/main/java/com/hfwas/devops/user/notify/MessageNotifyDispatcher.java#L19) |
| 活动调用 | [WorkItemDetailDialog.tsx · L141](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/frontend/src/modules/pm/components/WorkItemDetailDialog.tsx#L141) |
| 快捷创建 | [WorkItemListPage.tsx · L406](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/frontend/src/modules/pm/pages/WorkItemListPage.tsx#L406) |
| 看板 | [BoardPage.tsx · L31](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/frontend/src/modules/pm/pages/BoardPage.tsx#L31) |
| 前端请求 | [index.ts · L27](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/frontend/src/modules/pm/api/index.ts#L27) |
| 核心表 | [V1__initial_schema.sql · L145](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/db-migration/src/main/resources/db/migration/V1__initial_schema.sql#L145) |
| 索引 | [V1__initial_schema.sql · L1007](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/db-migration/src/main/resources/db/migration/V1__initial_schema.sql#L1007) |
| 增量字段 | [V3__pm_backend_shared_foundation.sql · L5](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/backend/db-migration/src/main/resources/db/migration/V3__pm_backend_shared_foundation.sql#L5) |
| 路线 | [pm-evolution-roadmap.md · L1](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/docs/pm/pm-evolution-roadmap.md#L1) |
| 历史容量报告 | [pm-capacity-assessment.md · L1](https://github.com/HFwas/hfwas-devops/blob/f337decb4936befaeb981eb7d1ddb361c1bcb4b8/docs/pm/pm-capacity-assessment.md#L1) |

## 本轮实施边界

以本报告为基线，按 A 导出、B 字段写入、C 流转批量、D 查询、E 配置关系、F 审计通知顺序执行。保持单个 pm-core，复用现有界面，仅适配现有请求、数据加载与必填项。保留现有页面布局与冻结交互基线。配置历史快照、持久消息重试与筛选投影属于按需迁移，本轮优先建立兼容性保护、同事务审计与提交后发送。无生产保留期决策前不清理历史。
