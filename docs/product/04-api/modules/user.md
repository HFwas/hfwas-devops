# 用户 / 租户接口骨架

> 日期：2026-12-16
> 版本：v0.3
> 状态：登录、注销、切租户、保存账号附完整示例，其余接口为路径索引
> 数据来源：`backend/server/src/main/java/com/hfwas/devops/user/api/controller/`、`SecurityConfig.java`

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-10-17 | 初版：10 个 Controller 的方法、路径与鉴权 |
| v0.2 | 2026-12-15 | 新增 login、logout，切换租户重签令牌，删除外部事件回调 |
| v0.3 | 2026-12-16 | 按集成响应修正 success 和 msg，补充保存本地用户契约 |

---

基础路径 /user。浏览器请求带 /api 前缀，Nginx 移除前缀后转发。

## 认证与当前用户

| 方法 | 路径 | 用途 | 鉴权 |
|------|------|------|------|
| POST | /user/auth/login | 账号密码登录 | 匿名 |
| POST | /user/auth/logout | 撤销会话 | 已认证 |
| GET | `/user/auth/me` | 当前用户信息与角色 | 已认证 |
| GET | `/user/auth/my-tenants` | 我可访问的租户 | 已认证 |
| POST | `/user/auth/switch-tenant` | 切换默认租户 | 已认证 |

## 用户管理

| 方法 | 路径 | 用途 | 鉴权 |
|------|------|------|------|
| GET | `/user/users/options` | 用户下拉选项 | 已认证 |
| POST | `/user/users/page` | 用户分页 | `admin` |
| POST | `/user/users/save` | 创建/更新用户 | `admin` |
| POST | `/user/users/delete` | 删除用户 | `admin` |

## 租户与成员

| 方法 | 路径 | 用途 | 鉴权 |
|------|------|------|------|
| POST | `/user/tenants/page` | 租户分页 | `admin` |
| GET | `/user/tenants/options` | 租户选项 | `admin` |
| GET | `/user/tenants/{id}` | 租户详情 | `admin` |
| POST | `/user/tenants/save` | 创建/更新租户 | `admin` |
| POST | `/user/tenants/delete` | 删除租户 | `admin` |
| POST | `/user/tenants/{tenantId}/members/page` | 成员分页 | `admin` |
| GET | `/user/tenants/{tenantId}/members/available` | 可加入用户 | `admin` |
| POST | `/user/tenants/{tenantId}/members/add` | 添加成员 | `admin` |
| POST | `/user/tenants/{tenantId}/members/save` | 修改成员角色 | `admin` |
| POST | `/user/tenants/{tenantId}/members/remove` | 移除成员 | `admin` |

## 日志

| 方法 | 路径 | 用途 | 鉴权 |
|------|------|------|------|
| POST | `/user/login-logs/page` | 登录日志分页 | `admin` |
| POST | `/user/oper-logs/page` | 操作日志分页 | `admin` |

## 站内信

| 方法 | 路径 | 用途 | 鉴权 |
|------|------|------|------|
| GET | `/user/messages/unread-count` | 未读数 | 已认证 |
| GET | `/user/messages/recent` | 最近消息 | 已认证 |
| POST | `/user/messages/page` | 我的消息分页 | 已认证 |
| GET | `/user/messages/{id}` | 消息详情 | 已认证 |
| POST | `/user/messages/mark-read` | 标记单条已读 | 已认证 |
| POST | `/user/messages/mark-read-batch` | 批量标记已读 | 已认证 |
| POST | `/user/messages/mark-all-read` | 全部标记已读 | 已认证 |
| POST | `/user/messages/delete` | 删除消息 | 已认证 |
| POST | `/user/messages/admin/page` | 管理端消息分页 | `admin` |
| POST | `/user/messages/admin/send` | 管理员发送消息 | `admin` |

## 通知渠道

| 方法 | 路径 | 用途 | 鉴权 |
|------|------|------|------|
| GET | `/user/message-notify/channels` | 渠道列表 | `admin` |
| POST | `/user/message-notify/save` | 保存渠道配置 | `admin` |
| POST | `/user/message-notify/test` | 测试渠道 | `admin` |

## 身份连接器

| 方法 | 路径 | 用途 | 鉴权 |
|------|------|------|------|
| GET | `/user/integrations/types` | 支持的连接器类型 | `admin` |
| POST | `/user/integrations/page` | 连接器分页 | `admin` |
| GET | `/user/integrations/{id}` | 连接器详情 | `admin` |
| POST | `/user/integrations/save` | 保存连接器 | `admin` |
| POST | `/user/integrations/delete` | 删除连接器 | `admin` |
| POST | `/user/integrations/test-connection` | 测试连接 | `admin` |
| POST | `/user/integrations/sync` | 同步用户 | `admin` |

## 本地登录与账号管理

下列请求均为 POST，无路径或查询参数。baseUrl 指向后端或同源 /api，Content-Type 为 application/json，X-Request-Id 可选。除登录外提供 Authorization: Bearer {{token}}，保存用户仅限平台管理员。登录后 GET /user/auth/me 获取资料。令牌有效期一小时，切换租户替换令牌。注销无请求体，无字段校验。外部事件回调已移除。下方按输入、响应顺序展示，令牌为占位值。登录失败统一 401，不区分禁用和密码错误。

### POST /user/auth/login

username 必填字符串，非空且不超过 100 字符。password 必填非空字符串。

成功，HTTP 200

~~~json
{"username": "admin", "password": "{{password}}"}
~~~

~~~json
{"code": 0, "msg": null, "data": {"token": "example.jwt.token"}, "requestId": "demo-1", "success": true}
~~~

缺失必填字段，HTTP 400

~~~json
{}
~~~

~~~json
{"code": 10002, "msg": "请填写账号和密码", "data": null, "requestId": "demo-1", "success": false}
~~~

密码错误或账号停用，HTTP 401

~~~json
{"username": "admin", "password": "wrong"}
~~~

~~~json
{"code": 11001, "msg": "账号或密码错误，请重试", "data": null, "requestId": "demo-1", "success": false}
~~~

### POST /user/auth/logout

撤销当前会话，重复请求返回 401。

成功，HTTP 200

~~~json
{"code": 0, "msg": null, "data": null, "requestId": "demo-1", "success": true}
~~~

省略 Authorization，HTTP 401

~~~json
{"code": 11001, "msg": "未登录或登录已过期", "data": null, "requestId": "demo-1", "success": false}
~~~

### POST /user/auth/switch-tenant

tenantId 必填，Long 租户编号。

成功，HTTP 200

~~~json
{"tenantId": 1}
~~~

~~~json
{"code": 0, "msg": null, "data": {"token": "rotated.jwt.token", "profile": {"id": "1", "username": "admin", "displayName": "管理员", "email": null, "phone": null, "role": "admin", "enabled": 1, "tenantId": "1", "tenantCode": "default", "tenantName": "默认租户", "tenantNames": null, "authSource": "local", "connectorName": null}}, "requestId": "demo-1", "success": true}
~~~

缺失租户，HTTP 200

~~~json
{}
~~~

~~~json
{"code": 11007, "msg": "租户 ID 不能为空", "data": null, "requestId": "demo-1", "success": false}
~~~

非管理员未加入目标租户，HTTP 200

~~~json
{"tenantId": 2}
~~~

~~~json
{"code": 11008, "msg": "您尚未加入该租户", "data": null, "requestId": "demo-1", "success": false}
~~~

省略 Authorization，HTTP 401

~~~json
{"tenantId": 1}
~~~

~~~json
{"code": 11001, "msg": "未登录或登录已过期", "data": null, "requestId": "demo-1", "success": false}
~~~

### POST /user/users/save

id 可选 Long，缺省创建。username、displayName 为非空字符串。password 新建必填，更新本地账号时非空才重设。role 可选 admin 或 user，默认 user。enabled 可选整数 1/0，默认 1。email、phone 可选字符串，tenantId 为可选 Long，成员关系单独维护。返回用户 ID。

成功，HTTP 200

~~~json
{"username": "demo-user", "displayName": "演示用户", "password": "{{newPassword}}", "role": "user", "enabled": 1}
~~~

~~~json
{"code": 0, "msg": null, "data": "2", "requestId": "demo-1", "success": true}
~~~

请输入密码，HTTP 200

~~~json
{"username": "demo-user", "displayName": "演示用户"}
~~~

~~~json
{"code": 10002, "msg": "请输入密码", "data": null, "requestId": "demo-1", "success": false}
~~~

用户名已存在，HTTP 200

~~~json
{"username": "admin", "displayName": "演示用户", "password": "{{newPassword}}", "role": "user", "enabled": 1}
~~~

~~~json
{"code": 12005, "msg": "用户名已存在", "data": null, "requestId": "demo-1", "success": false}
~~~

省略 Authorization，HTTP 401

~~~json
{"username": "demo-user", "displayName": "演示用户", "password": "{{newPassword}}", "role": "user", "enabled": 1}
~~~

~~~json
{"code": 11001, "msg": "未登录或登录已过期", "data": null, "requestId": "demo-1", "success": false}
~~~

普通成员访问，HTTP 403

~~~json
{"username": "demo-user", "displayName": "演示用户", "password": "{{newPassword}}", "role": "user", "enabled": 1}
~~~

~~~json
{"code": 11002, "msg": "无权访问", "data": null, "requestId": "demo-1", "success": false}
~~~
