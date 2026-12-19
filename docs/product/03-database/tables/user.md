# 用户 / 租户数据字典

> 日期：2026-12-15
> 版本：v0.2
> 状态：已完成（表级）
> 数据来源：backend/db-migration 下 V1、V7

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-10-17 | 初版：8 张 sys_* 表字段与索引 |
| v0.2 | 2026-12-15 | V7 会话、身份来源和登录审计 |

---

## 1. ER 图

~~~mermaid
erDiagram
  sys_user ||--o{ sys_auth_session : owns
  sys_user ||--o{ sys_tenant_member : joins
  sys_tenant ||--o{ sys_tenant_member : contains
  sys_user o|--o{ sys_login_log : generates
~~~

## 2. 表清单

sys_user、sys_tenant、sys_tenant_member、sys_login_log、sys_oper_log、sys_identity_connector、sys_user_message、sys_notify_channel、sys_auth_session。

## 3. 数据字典

### sys_auth_session

LocalSessions 按用户维护全平台会话，逐请求校验租户访问。量级为最近一小时登录数，注销物理删除，过期拒绝访问并在下次签发时清理。会话标识敏感，不记录令牌。无枚举和 JSON。

|序号|字段名|中文名|主/外键|索引|类型|长度/精度|空否|默认值|说明|
|---|---|---|---|---|---|---|---|---|---|
|1|id|会话号|主键|PRIMARY|VARCHAR|36|否|无|JWT jti，随机 UUID|
|2|user_id|用户编号|逻辑外键|idx_session_user|BIGINT|64 位|否|无|关联 sys_user.id|
|3|expires_at|失效时间|无|idx_session_expiry|DATETIME|秒|否|无|UTC，签发后一小时|

### sys_tenant

租户主表。

| 字段 | 说明 |
|------|------|
| `id` | 主键，自增 |
| `code` | 租户编码，唯一，小写字母开头 |
| `name` | 租户名称 |
| `contact_name` / `contact_phone` | 联系人/电话 |
| `status` | 状态（启用/停用） |
| `remark` | 备注 |
| `create_time` / `update_time` / `del_flag` | 审计与逻辑删除 |

索引：`idx_sys_tenant_code`、`idx_sys_tenant_status`。

### sys_user

平台用户。

| 字段 | 说明 |
|------|------|
| `id` | 主键，自增 |
| `username` | 用户名，唯一 |
| `password` | 本地密码（BCrypt 哈希） |
| `display_name` | 显示名 |
| `email` / `phone` | 联系方式 |
| `role` | 平台角色：`admin` / `user` |
| `enabled` | 是否启用 |
| `auth_source` | 认证来源（默认 local，另有 LDAP 等连接器） |
| `external_id` | 外部身份 ID（连接器映射） |
| `connector_id` | 身份连接器 ID |
| `create_time` / `update_time` / `del_flag` | 审计与逻辑删除 |

索引：`idx_sys_user_external_id`；`pm-schema.sql` 中另有 `idx_sys_user_username`（重复表定义，见总览）。

### sys_tenant_member

租户成员关系。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `tenant_id` | 租户 |
| `user_id` | 用户 |
| `tenant_role` | `tenant_admin` / `member` |
| `status` | 成员状态（活跃/禁用） |
| `join_time` | 加入时间 |
| `del_flag` | 逻辑删除 |

索引：`idx_sys_tenant_member`、`idx_sys_tenant_member_user`。

### sys_login_log

登录日志，由 本地登录与注销写入。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `user_id` / `username` / `display_name` | 用户标识 |
| `action` | 登录/登出等 |
| `login_ip` / `user_agent` / `client_info` | 来源信息 |
| `fail_reason` | 失败原因 |
| `create_time` | 时间 |

索引：`idx_sys_login_log_time`、`idx_sys_login_log_user`、`idx_sys_login_log_action`。

### sys_oper_log

操作日志，由 `@OperLog` 切面写入。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `user_id` / `username` / `display_name` | 操作人 |
| `module` / `action` | 模块与动作 |
| `biz_type` / `biz_id` | 业务对象 |
| `summary` | 摘要 |
| `status` / `fail_reason` | 结果 |
| `request_ip` / `user_agent` / `client_info` | 来源 |
| `extra_json` | 扩展信息 |
| `create_time` | 时间 |

索引：`idx_sys_oper_log_time`、`idx_sys_oper_log_module`、`idx_sys_oper_log_user`、`idx_sys_oper_log_action`。

### sys_identity_connector

外部身份连接器（LDAP 等）。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `name` / `type` | 名称与类型 |
| `config_json` | 连接配置 |
| `enabled` | 是否启用 |
| `default_tenant_id` | 新用户默认租户 |
| `auto_create_member` | 是否自动建立成员关系 |
| `last_sync_time` / `last_sync_status` / `last_sync_message` / `last_sync_count` | 最近同步状态 |
| `create_time` / `update_time` / `del_flag` | 审计与逻辑删除 |

索引：`idx_sys_identity_connector_type`。

### sys_user_message

站内信。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `user_id` / `tenant_id` | 接收人与租户 |
| `category` | 消息分类 |
| `title` / `content` | 标题与正文 |
| `read_flag` / `read_time` | 已读状态 |
| `sender_id` / `sender_name` | 发送人 |
| `biz_type` / `biz_id` / `link_url` | 业务关联与跳转 |
| `create_time` / `del_flag` | 审计与逻辑删除 |

索引：`idx_sys_user_message_user`、`idx_sys_user_message_time`。

### sys_notify_channel

通知渠道配置。

| 字段 | 说明 |
|------|------|
| `id` | 主键 |
| `channel` | 渠道类型（邮件/Webhook 等） |
| `enabled` | 是否启用 |
| `config_json` | 渠道配置 |
| `remark` | 备注 |
| `create_time` / `update_time` / `del_flag` | 审计与逻辑删除 |

### 写入方

| 表 | 主要归属 |
|----|----------|
| `sys_tenant` / `sys_tenant_member` | `TenantService`、`TenantMemberService` |
| `sys_user` | `AuthService`、`IdentityConnectorSyncService` |
| `sys_login_log` | `LoginLogService`（本地事件） |
| `sys_oper_log` | `OperLogService` / `@OperLog` 切面 |
| `sys_identity_connector` | `IdentityConnectorService` |
| `sys_user_message` | `SiteMessageService` |
| `sys_notify_channel` | `NotifyChannelService` |

## 4. 迁移与 DDL

MySQL 8 统一执行 Flyway V1__initial_schema.sql 至 V7__local_login.sql。V7 修改 auth_source 默认值，删除 kc_event_id、kc_user_id 和事件唯一索引，创建会话表。external_id 与 connector_id 为身份连接器保留。无旧模式迁移。
