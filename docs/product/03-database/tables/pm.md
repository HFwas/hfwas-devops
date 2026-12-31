# 项目管理（PM）数据字典

> 日期：2026-12-28
> 版本：v0.11
> 状态：已完成（表级）
> 数据来源：`backend/db-migration/src/main/resources/db/migration/V1__initial_schema.sql`、`V2__seed_system_data.sql`、`V3__pm_backend_shared_foundation.sql`、V4–V6、V9–V10

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-10-17 | 初版：15 张 pm_* 表 + 重复 sys_user 说明 |
| v0.2 | 2026-10-21 | V3：事项补 `end_time`/`version`；类型补内置/描述/模板；字段补批量属性；活动批次号改字符串并放宽值长度；新增关注者与批量动作配置表；补索引与迭代种子 |
| v0.3 | 2026-12-14 | 新增 V4 元数据索引、V5 工作项索引和 V6 活动追踪列 |
| v0.4 | 2026-12-25 | 说明流转暂停标记，无 DDL |
| v0.5 | 2026-12-26 | 明确最后解绑后的项目字段适用范围 |
| v0.6 | 2026-12-26 | 说明字段必填覆盖映射 |
| v0.7 | 2026-12-26 | 记录布局 defaultValues 字段默认值映射 |
| v0.8 | 2026-12-27 | V9 增加租户级字段与状态定义表 pm_global_definition |
| v0.9 | 2026-12-27 | 补充项目绑定快照，复用 V9，无新增迁移 |
| v0.10 | 2026-12-27 | V10 新增自动化五表，独立四节数据字典 |
| v0.11 | 2026-12-28 | 补全项目主表字典和项目概览的状态、公告 JSON 约定，无新迁移 |

---

共 23 张 `pm_*` 表。

## pm_project

### 1. 模块概览与 ER 图

项目概览读取当前租户下的项目，关联创建人、项目授权和工作项。项目动态按项目 ID 取成功操作摘要，事项动态通过所属工作项归集。关联均为逻辑关系。

```mermaid
erDiagram
  sys_tenant ||--o{ pm_project : owns
  sys_user o|--o{ pm_project : creates
  pm_project ||--o{ pm_project_member : grants
  pm_project ||--o{ pm_work_item : contains
  pm_work_item ||--o{ pm_work_item_activity : records
  pm_project ||--o{ sys_oper_log : project_events
```

### 2. 表清单

| 序号 | 表名 | 中文名 | 表类型 | 用途 | 写入方 | 预估量级 | 租户字段 | 逻辑删除 |
|---|---|---|---|---|---|---|---|---|
| 1 | `pm_project` | 项目 | 主档表 | 项目资料、项目状态及公告 | ProjectService、ProjectOverviewService | 千级 | tenant_id | del_flag |

### 3. 数据字典

项目主表由 PM 模块维护，供项目列表、详情、概览和项目权限查询使用。按 `tenant_id` 隔离。常规读取限 `del_flag=0`，删除时标为 1，不由物理外键级联清理。保留期限未定义。租户、创建人、所属工作项、项目角色和活动关联见上图。审计用户标识和用户填写的自由文本可能包含个人信息。

| 序号 | 字段名 | 中文名 | 主/外键 | 索引 | 类型 | 长度/精度 | 空否 | 默认值 | 说明 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `id` | 项目 ID | PK | 是 | BIGINT | 64 位 | N | — | 雪花 ID，接口以字符串传输 |
| 2 | `tenant_id` | 租户 ID | 逻辑 FK | 是(UK/IDX) | BIGINT | 64 位 | N | 1 | 关联 sys_tenant.id，创建时取当前租户 |
| 3 | `code` | 项目编码 | UK(2/2) | 是(UK) | VARCHAR | 64 | N | — | 同一租户下唯一，按 utf8mb4_bin 比较，构成工作项编号前缀 |
| 4 | `name` | 项目名称 | — | 否 | VARCHAR | 128 | N | — | 去除首尾空白后不能为空 |
| 5 | `description` | 项目描述 | — | 否 | MEDIUMTEXT | <16 MiB | Y | NULL | [敏感] 概览编辑限制为 2000 个 UTF-16 代码单元 |
| 6 | `settings` | 项目设置 | — | 否 | MEDIUMTEXT | <16 MiB | Y | NULL | [敏感] JSON 对象，概览使用 overview 子对象 |
| 7 | `create_by` | 创建人 | 逻辑 FK | 否 | BIGINT | 64 位 | Y | NULL | [敏感] sys_user.id，项目保存由服务端指定 |
| 8 | `update_by` | 更新人 | 逻辑 FK | 否 | BIGINT | 64 位 | Y | NULL | [敏感] sys_user.id，最近一次修改人 |
| 9 | `create_time` | 创建时间 | — | 否 | DATETIME | 秒 | Y | CURRENT_TIMESTAMP | 项目创建时间，按 UTC 读取 |
| 10 | `update_time` | 更新时间 | — | 否 | DATETIME | 秒 | Y | CURRENT_TIMESTAMP | 最近一次项目信息修改时间 |
| 11 | `del_flag` | 删除标记 | — | 否 | TINYINT | 8 位 | Y | 0 | 0 有效，1 已删除 |

#### 索引与约束

| 索引名 | 类型 | 字段 | 用途 |
|---|---|---|---|
| PRIMARY | 主键 | id | 唯一定位项目 |
| idx_pm_project_tenant_code | 唯一 | tenant_id, code | 约束租户内编码唯一，含逻辑删除的项目 |
| idx_pm_project_tenant | 普通 | tenant_id | 按租户查询 |

#### 状态枚举

| 枚举名 | 值 | 含义 | 来源与约束 |
|---|---|---|---|
| settings.overview.status | planned | 未开始 | 读取时的缺省值 |
| settings.overview.status | active | 进行中 | 项目概览编辑 |
| settings.overview.status | completed | 已完成 | 只描述项目状态，不改变工作项状态 |

#### 设置 JSON

```json
{
  "overview": {
    "status": "active",
    "announcement": "本周五发布前请完成回归测试。"
  }
}
```

| 键 | 类型 | 必填 | 说明 |
|---|---|---|---|
| overview | object | 否 | 项目概览保留的子对象，通用项目保存接口不能指定或覆盖 |
| overview.status | string | 否 | 取上表枚举，缺省 planned |
| overview.announcement | string | 否 | 纯文本，上限 2000 个 UTF-16 代码单元，缺省或清空时显示空公告 |

项目资料使用 name 和 description。状态和公告独立更新，保留 settings 其他键。没有专用 JSON 版本、旧格式兼容或历史回填。动态、统计和本机星标不写入该对象。

#### 敏感字段

创建人、更新人 ID 和描述、公告以明文存储。概览向有权查看项目的用户提供创建人显示名与原文。描述和公告禁止填写密钥。动态仅返回操作摘要和展示所需字段，排除请求 IP、客户端信息及原始日志。

### 4. 迁移与 DDL

项目主表和索引来自 [V1__initial_schema.sql](../../../../backend/db-migration/src/main/resources/db/migration/V1__initial_schema.sql)。统一使用 MySQL 8 和 Flyway，无 embedded/external 差异。本次仅使用现有 JSON 字段，不新增迁移或更新历史行，回退应用无需回滚 DDL。

| 字段 | 说明 |
|------|------|
| `id` | 主键（雪花） |
| `tenant_id` | 所属租户 |
| `code` | 项目编码，租户内唯一 |
| `name` / `description` | 名称与描述 |
| `settings` | 项目配置 JSON |
| `create_by` / `update_by` | 操作人 |
| `create_time` / `update_time` / `del_flag` | 审计与逻辑删除 |

索引：`idx_pm_project_tenant_code`、`idx_pm_project_tenant`。

## pm_project_member

项目成员。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `project_id` / `user_id` | 项目与用户 |
| `role` | 项目内角色（取值待确认） |
| `create_time` | 加入时间 |

索引：`idx_pm_project_member`。

## pm_work_item_type

事项类型定义。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `code` | 类型编码（如 requirement/task/bug/iteration/test_case） |
| `name` / `icon` / `color` / `sort_order` | 展示属性 |
| `enabled` | 是否启用 |
| `built_in` | 是否内置（1 = 内置，不可删除；名称/图标/颜色只读） |
| `description` | 类型说明 |
| `template_code` | 创建工作流时使用的内置模板编码 |

种子：5 个内置类型 `requirement` / `task` / `bug` / `iteration` / `test_case`，均为 `built_in=1`。迭代默认工作流为 `open → in_progress → done → closed`。

## pm_project_issue_type

项目启用的类型及排序。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `project_id` / `type_code` / `sort_order` | 项目、类型、顺序 |

索引：`idx_pm_project_issue_type`。

## pm_work_item

统一事项表。

| 字段 | 说明 |
|------|------|
| `id` | 主键（雪花） |
| `project_id` | 所属项目 |
| `item_no` | 项目内递增序号 |
| `type_code` | 事项类型 |
| `title` / `description` | 标题与描述 |
| `status` | 当前状态 |
| `priority` | 优先级 |
| `assignee_id` / `reporter_id` | 处理人/报告人 |
| `parent_id` | 父事项 |
| `module_id` | 所属模块 |
| `sprint_id` | 迭代 |
| `end_time` | 截止时间（UTC naive DATETIME，系统字段） |
| `custom_fields` | 动态字段 JSON |
| `version` | 乐观锁版本号，单字段/批量更新使用 `WHERE version=?` 条件更新 |
| `create_by` / `update_by` / `create_time` / `update_time` / `del_flag` | 审计与逻辑删除 |

索引：`idx_pm_work_item_project`、`idx_pm_work_item_status`、`idx_pm_work_item_module`、`idx_pm_work_item_end_time (project_id, end_time)`。

## pm_project_sequence

事项序号分配器。

| 字段 | 说明 |
|------|------|
| `project_id` | 项目（主键） |
| `next_item_no` | 下一个序号 |

## pm_project_module

项目模块树。

| 字段 | 说明 |
|------|------|
| `id` / `project_id` / `parent_id` | 主键、项目、父模块 |
| `name` / `description` / `sort_order` / `enabled` | 名称、描述、排序、启用 |
| `create_time` / `update_time` / `del_flag` | 审计与逻辑删除 |

索引：`idx_pm_project_module`。

## pm_field_definition

动态字段定义。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `project_id` | 项目（系统字段可为空） |
| `scope` | 作用域（system/project） |
| `field_key` / `field_name` / `field_type` | 字段标识、名称、类型 |
| `config` | 字段配置 JSON |
| `applicable_types` | 事项类型编码 JSON 数组。项目字段最后解绑后为 []，保留在项目字段目录，可重新关联。 |
| `required_flag` | 是否必填 |
| `sort_order` / `system_flag` | 排序与系统字段标记 |
| `batch_editable` | 是否允许批量编辑（1 允许） |
| `batch_order` | 批量编辑字段顺序 |
| `create_time` / `update_time` / `del_flag` | 审计与逻辑删除 |

## pm_field_option

字段选项。

| 字段 | 说明 |
|------|------|
| `id` / `field_id` | 主键与字段 |
| `option_key` / `option_label` / `sort_order` | 选项值、显示名、排序 |

## pm_work_item_link

事项关联。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `source_id` / `target_id` | 源/目标事项 |
| `link_type` | 关联类型 |
| `create_time` | 创建时间 |

## pm_work_item_comment

事项评论。

| 字段 | 说明 |
|------|------|
| `id` / `work_item_id` / `parent_id` | 主键、事项、父评论 |
| `content` | 内容 |
| `author_name` / `create_by` / `create_time` / `del_flag` | 作者与审计 |

索引：`idx_pm_work_item_comment`。

## pm_work_item_activity

事项活动流水。

| 字段 | 说明 |
|------|------|
| `id` / `work_item_id` / `batch_id` | 主键、事项、批次（UUID 字符串 `VARCHAR(64)`） |
| `item_version` | 操作后的版本，关联操作取源项当前版本 |
| `action_code` | CREATE、EDIT、TRANSITION、DELETE、LINK_ADD |
| `request_key` | 请求上下文 requestId，最长 96 字符，不用于去重 |
| `event_type` | 事件类型（创建/更新/流转/评论等） |
| `actor_id` / `actor_name` | 操作人 |
| `field_key` / `field_name` / `field_type` | 变更字段 |
| `old_value` / `new_value` | 变更前后原始值（`MEDIUMTEXT`，支持长文本/JSON） |
| `old_label` / `new_label` | 展示标签（`VARCHAR(1024)`） |
| `extra_json` / `create_time` | 扩展与时间 |

索引：`idx_pm_work_item_activity`、`idx_pm_work_item_activity_batch (batch_id)`。

## pm_status_definition

状态与工作流定义。

| 字段 | 说明 |
|------|------|
| `id` / `project_id` / `type_code` | 主键、项目、类型 |
| `status_code` / `status_name` | 状态编码与名称 |
| `sort_order` | 排序 |
| `is_initial` / `is_final` | 初始/终态 |
| `layout_x` / `layout_y` | 画布坐标 |
| `transitions` | 流转配置 JSON 数组，保留 validator/post-function。每项 paused 为布尔值，默认 false，true 时不允许执行。 |

## pm_saved_view

保存视图。

| 字段 | 说明 |
|------|------|
| `id` / `project_id` / `user_id` | 主键、项目、用户 |
| `name` / `type_code` | 名称、类型 |
| `query_spec` / `columns` | 查询条件与列配置 |
| `is_default` | 是否默认视图 |
| `create_time` / `update_time` | 时间 |

## pm_type_field_layout

类型字段布局。

| 字段 | 说明 |
|------|------|
| `id` / `project_id` / `type_code` | 主键、项目、类型 |
| `layout_config` | 布局 JSON，defaultValues 按字段编码存储字符串或多选字符串数组，清空或解绑删除对应键，按项目和类型隔离，不改 DDL。requiredOverrides 为字段编码到布尔值的映射，缺省沿用定义。createFields 为新建显示编码数组，必填时强制显示。 |
| `create_time` / `update_time` | 时间 |

## pm_work_item_watcher

事项关注者。

| 字段 | 说明 |
|------|------|
| `id` | 主键（自增） |
| `work_item_id` / `user_id` | 事项与用户 |
| `create_time` | 关注时间 |

唯一键 `uk_pm_work_item_watcher_item_user (work_item_id, user_id)`；索引 `idx_pm_work_item_watcher_user (user_id)`。

## pm_batch_action_config

项目级批量动作配置；未保存的动作由服务端返回默认值。

| 字段 | 说明 |
|------|------|
| `id` | 主键（自增） |
| `project_id` | 项目 |
| `action_code` | `UPDATE_FIELDS` / `TRANSITION` / `IMPORT` / `EXPORT` / `DELETE` / `COPY` |
| `enabled` | 是否启用（删除默认关闭） |
| `max_items` | 单次上限（普通 1–1000，导入/导出 1–5000） |
| `require_confirm` | 是否需要二次确认 |
| `allowed_roles` | JSON 数组，如 `["admin","user"]`；空数组表示不限制 |
| `field_whitelist` | JSON 数组，批量编辑允许的字段 key；仅 `UPDATE_FIELDS` 使用 |
| `create_time` / `update_time` | 时间 |

唯一键 `uk_pm_batch_action_project_code (project_id, action_code)`。

JSON 结构：

```json
{
  "allowed_roles": ["admin", "user"],
  "field_whitelist": ["priority", "assignee_id", "module_id", "end_time"]
}
```

## 迁移与 DDL

| 迁移 | 内容 |
|------|------|
| `V1__initial_schema.sql` | 56 张表基线，含 15 张 `pm_*` 表 |
| `V2__seed_system_data.sql` | 系统种子：4 个事项类型、16 条状态定义 |
| `V3__pm_backend_shared_foundation.sql`、V4–V6 | 截止时间/乐观锁、类型元数据、字段批量属性、活动批次号、关注者、批量动作配置、迭代类型与索引 |

V3 新增/修改：

- `pm_work_item`：`end_time DATETIME NULL`、`version BIGINT NOT NULL DEFAULT 0`；索引 `idx_pm_work_item_end_time`。
- `pm_work_item_type`：`built_in`、`description`、`template_code`；种子 `iteration`（排序 4），`test_case` 排序改 5。
- `pm_field_definition`：`batch_editable`、`batch_order`。
- `pm_work_item_activity`：`batch_id` 改 `VARCHAR(64)`；`old_value/new_value` 改 `MEDIUMTEXT`；label 放宽到 `VARCHAR(1024)`；新增批次索引。
- 新表 `pm_work_item_watcher`、`pm_batch_action_config`。

> 本文档为表级字典（历史格式）。完整 10 列字段字典按 `database-documentation-standard.md` 在后续数据库专项中补齐；本轮变更字段、表、索引与枚举已同步。

## 重复的 sys_user（已解决）

原 SQLite 时代 PM schema 重复定义了 `sys_user`。MySQL 基线 V1 已删除该重复定义，只保留 user 模块的统一 `sys_user`。

## 写入方

| 表 | 归属 |
|----|------|
| 项目/成员/类型/模块 | `ProjectService`、`ProjectOverviewService`、`PmProjectModuleService`、`PmProjectIssueTypeService` |
| 事项/关联/评论/活动 | `PmWorkItemService`、`PmWorkItemFieldUpdateService`、`PmWorkItemBatchService`、`PmWorkItemCommentService`、`PmWorkItemActivityService` |
| 批量动作配置 | `BatchActionConfigService` |
| 字段/布局/方案 | `PmFieldDefinitionService`、`PmFieldLayoutService`、`PmIssueTypeSchemeService` |
| 状态工作流 | `PmStatusWorkflowService` |
| 保存视图 | `PmSavedViewService` |

## V4–V6 增量

V4 为字段范围、工作流范围、选项顺序以及关联正反两向增加索引。V5 在 pm_work_item 增加 ix_pm_project_created(project_id,del_flag,create_time,id) 和 ix_pm_board_updated(project_id,type_code,del_flag,status,update_time,id)。上线前核对重复索引、可用空间和长事务，DDL 仍需元数据锁。V6 不回填历史数据。

| 表 | 列 | 类型 | 长度 | 允许空 | 默认值 | 主键 | 唯一 | 索引 | 说明 |
|---|---|---|---|---|---|---|---|---|---|
| pm_work_item_activity | item_version | BIGINT | — | 是 | NULL | 否 | 否 | 无 | 工作项版本 |
| pm_work_item_activity | action_code | VARCHAR | 64 | 是 | NULL | 否 | 否 | 无 | 操作类别 |
| pm_work_item_activity | request_key | VARCHAR | 96 | 是 | NULL | 否 | 否 | 无 | 请求关联标识 |

## 全局设置（V9）

### 1. ER 图

```mermaid
erDiagram
  sys_tenant ||--o{ pm_global_definition : owns
  sys_user ||--o{ pm_global_definition : creates
```

### 2. 表清单

|表名|用途|写入方|租户隔离|逻辑删除|量级|保留策略|敏感数据|
|---|---|---|---|---|---|---|---|
|pm_global_definition|组织自定义工作项字段和状态|GlobalDefinitionService|tenant_id|否|每租户预计数百条|保留至管理员删除，无引用才允许|创建人标识、自由文本|

### 3. 数据字典

|序号|字段名|中文名|主/外键|索引|类型|长度/精度|空否|默认值|说明|
|---|---|---|---|---|---|---|---|---|---|
|1|id|主键|PK|PRIMARY|BIGINT|64 位|否|无|雪花 ID，接口按字符串传输|
|2|tenant_id|租户|逻辑 FK|UK1.1|BIGINT|64 位|否|无|当前有效租户|
|3|kind|分类|—|UK1.2|VARCHAR|16|否|无|字段或状态|
|4|name|名称|—|UK1.3|VARCHAR|40|否|无|去首尾空格后同租户同分类唯一|
|5|value_type|类型或阶段|—|—|VARCHAR|24|否|无|创建后锁定|
|6|options_json|选项|—|—|MEDIUMTEXT|16 MiB 内|否|无|按展示顺序持久化|
|7|description|描述|—|—|VARCHAR|200|否|空串|管理员录入的用途|
|8|create_by|创建人|逻辑 FK|—|BIGINT|64 位|否|无|关联 sys_user.id|
|9|create_time|创建时间|—|—|DATETIME|秒|否|无|数据库 UTC 时间|

#### 枚举

fields 的 value_type 为 TEXT 单行、TEXTAREA 多行、SELECT 单选、MULTI_SELECT 多选、INTEGER 整数、DECIMAL 小数、DATE 日期、USER 单用户、MULTI_USER 多用户。statuses 为 TODO 待处理、IN_PROGRESS 进行中、DONE 已完成。

#### JSON

options_json 为字符串数组，例如 `["核心服务","外围服务"]`。列表至少一项，去首尾空格后非空且不重复，其余类型写 `[]`。

#### 敏感字段

create_by 仅用于关联展示，描述、名称和选项仅授权管理员可读写，不应录入凭据。

### 4. 迁移与 DDL

`backend/db-migration/src/main/resources/db/migration/V9__pm_global_definition.sql`。UK1 为 uk_pm_global_name(tenant_id,kind,name)。统一 MySQL 8 + Flyway，无双模式、无历史数据转换。系统项不写入本表。自定义项由项目 field_key 或 status_code 的 `global_<id>` 关联，按租户统计。

## 项目绑定快照

ProjectBindingService 在当前租户、项目和类型内写入。pm_field_definition.field_key 和 pm_status_definition.status_code 采用 global_<定义 ID>。字段 applicable_types 为类型编码数组，最后一次解除后逻辑删除副本。字段 config 示例为 `{"globalType":"SELECT","description":"结果","options":[{"label":"内部","value":"内部"}]}`。INTEGER 和 DECIMAL 存为 NUMBER，整数另校验。MULTI_USER 用 MULTI_SELECT 快照本租户有效成员，value 为用户 ID，label 为显示名，按成员个人信息管理。其他列表的 label 与 value 均为原选项文本。

流转 JSON 中新增入口 id 为 global_<定义 ID>:in，出口 id 为 global_<定义 ID>:out:<阶段>。阶段取 TODO、IN_PROGRESS 或 DONE。解除会移除这两个方向，全局定义保留。

## 独立自动化规则（V10）

五张表、索引、ER、枚举和 JSON 结构详见 [pm-automation.md](pm-automation.md)。
