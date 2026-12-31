# PM 模块接口文档

> 版本：1.16
> 更新日期：2026-12-28
> 适用范围：hfwas-devops 项目管理（PM）REST API

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| 1.3 | 2026-08-28 | 初版 |
| 1.4 | 2026-10-18 | P0 隔离：全部按 id/projectId 入口校验项目归属；update 禁止改 project_id；board 前置校验；补 403/404 示例与 Postman |
| 1.5 | 2026-10-21 | 新增单字段 PATCH、批量更新、批量流转、活动分页、批量动作配置、类型模板；类型列表补 builtIn/description/templateCode/workItemCount/fieldCount；补 21033–21039 错误码 |
| 1.6 | 2026-10-22 | QuerySpec 新增 `NOT_LIKE`（文本不包含）；补事项 `endTime`/`version` 字段与 NOT_LIKE 正常/失败示例 |
| 1.7 | 2026-12-14 | 工作项写版本、导入预览、游标列表、看板聚合、配置影响和活动追踪 |
| 1.8 | 2026-12-25 | 新增工作流方向启停，流转对象增加 paused |
| 1.9 | 2026-12-26 | 字段新增同步布局，解绑保留字段定义，补充绑定校验 |
| 1.10 | 2026-12-26 | 按类型切换字段必填与新建显示，工作项新建校验必填项 |
| 1.11 | 2026-12-26 | 扩展列表与搜索开关 |
| 1.12 | 2026-12-26 | 增加字段默认值写入、字段列表 defaultValue 和布局 defaultValues |
| 1.13 | 2026-12-27 | 全局工作项字段与状态查询、保存、删除共六个接口 |
| 1.14 | 2026-12-27 | 新增项目字段和状态绑定六个接口，保护旧入口，明确 refs 为 JSON 数字 |
| 1.15 | 2026-12-27 | 增加 PM 独立自动化规则、元数据、试运行和执行日志接口 |
| 1.16 | 2026-12-28 | 新增项目概览读取和局部更新，收紧项目更新权限，保护创建人和 settings.overview，补齐三接口请求与响应示例 |

---

## 1. 通用说明

### 1.1 服务地址

| 环境 | 后端直连 | 前端开发代理 |
|------|----------|--------------|
| 本地 | `http://localhost:8089` | `http://localhost:5173/api` → 转发至 `8089` |

前端请求统一加前缀 `/api`，Vite 代理会去掉该前缀后转发到后端。

### 1.2 认证与租户

除登录、健康检查等白名单接口外，所有 PM 接口需要登录。

| Header | 必填 | 说明 |
|--------|------|------|
| `Authorization` | 是 | `Bearer {JWT}` |
| `X-Tenant-Id` | 推荐 | 当前操作租户 ID（雪花 ID 字符串）。前端切换租户后持久化并随请求携带；后端优先于 JWT 中的租户解析上下文 |

未登录返回 HTTP `401`，body 示例：

```json
{ "code": 11001, "msg": "未登录或登录已过期", "data": null }
```

无权访问返回 HTTP `403`，body 示例：

```json
{ "code": 11002, "msg": "无权访问", "data": null }
```

### 1.2.1 P0 项目归属校验（2026-10-18）

- 所有按 `id`/`projectId` 的读写入口（事项、评论、活动、导入导出、看板、字段、布局、工作流、模块、事项类型方案、保存视图）都会校验当前用户是否属于项目所在租户。
- 跨租户访问事项或项目统一返回 HTTP `403` + `code=20002`（项目不存在与无权访问同码，避免存在性枚举）；租户上下文缺失返回 `401` + `code=11010`。`20001/404` 仅用于内部/管理员路径。
- `update` 请求不得改变 `project_id`；请求中的新值与旧值不同即 `403`，数据不变。
- `project_id IS NULL` 的全局字段禁止新建；既有全局字段只读，写/删仅平台管理员。
- 看板 `POST /pm/board` 会先校验 `projectId` 再读取状态选项与事项。
- Postman collection：`docs/pm/pm-api.postman_collection.json`。

失败示例：

```json
{ "code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "a1b2c3d4" }
```

```json
{ "code": 11010, "msg": "未登录或租户上下文缺失", "data": null, "requestId": "a1b2c3d4" }
```

### 1.3 统一响应格式

业务接口返回 `BaseResult<T>`：

```json
{
  "code": 0,
  "msg": null,
  "data": {},
  "requestId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| code | integer | `0` 成功；非 `0` 为业务错误码（见 [error-code-design.md](./error-code-design.md)） |
| msg | string | 错误或提示信息，成功时通常为 `null` |
| data | T | 业务数据 |
| requestId | string | 请求追踪 ID，由 `RequestIdResponseAdvice` 自动注入；出错时用于检索完整链路日志 |

### 1.4 分页结构

分页接口的 `data` 为 MyBatis-Plus `IPage` 结构（前端映射为 `PageResult`）：

```json
{
  "records": [],
  "total": "100",
  "size": "20",
  "current": "1",
  "pages": "5"
}
```

通用分页请求字段（继承 `PmPageRequest` / `PageRequest`）：

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| pageNo | integer | 1 | 页码 |
| pageSize | integer | 20 | 每页条数 |

### 1.5 ID 序列化说明

Long 类型 ID 在 JSON 中序列化为 **字符串**（避免 JavaScript 精度丢失），例如 `"id": "2073615378310627330"`。

事项另有 Jira 式展示字段 `itemKey`（如 `DEMO-1`），由 `项目 code + item_no` 组成，响应时组装，非库字段。

### 1.6 接口风格约定

| 约定 | 说明 |
|------|------|
| 前缀 | 业务接口均以 `/pm/` 开头 |
| 创建/更新 | 多数资源使用 `POST .../save`（按 body 中是否有 id 区分） |
| 删除 | `POST .../delete?id={id}`（query 参数） |
| 列表/查询 | 多数使用 `POST` + JSON body |
| 单条查询 | 使用 `GET /{id}` 或 `GET` + query |
| Excel 下载 | 返回 `ResponseEntity<byte[]>`，非 `BaseResult` 包装 |

---

## 2. 健康检查

### GET `/health/check`

检查服务是否存活（无需登录）。

**响应：** 纯文本

```
UP
```

> 该接口不包装 `BaseResult`，直接返回字符串。

---

## 3. 项目管理

Base path: `/pm/projects`

数据按 **当前租户** 隔离（`tenantId` 由登录上下文 / `X-Tenant-Id` 决定）。

§3.2、§3.7 和 §3.8 共用下列请求头。示例使用租户 1、项目 9001。响应中的 `requestId` 对应请求头 `X-Request-Id`，`success` 为 `code == 0` 的布尔结果。HTTP 200 仍可能表示业务校验失败。

| 请求头 | 必填 | 示例与含义 |
|---|---|---|
| `Authorization` | 是 | `Bearer {{token}}`，当前登录令牌 |
| `X-Tenant-Id` | 否 | `{{tenantId}}`，十进制租户 ID。省略时沿用登录或默认租户，读写已有项目时须与项目匹配 |
| `X-Request-Id` | 否 | `pm-p15-01`，请求跟踪字符串，省略时服务端生成 |
| `Content-Type` | POST 必填 | `application/json` |

### 3.1 项目分页

**POST** `/pm/projects/page`

**请求体：**

```json
{
  "pageNo": 1,
  "pageSize": 20,
  "keyword": "demo"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| pageNo | integer | 否 | 页码 |
| pageSize | integer | 否 | 每页条数 |
| keyword | string | 否 | 按名称/编码模糊搜索 |

**响应 data：** `IPage<PmProject>`

**PmProject 主要字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 项目 ID（雪花） |
| tenantId | string | 所属租户 ID |
| code | string | 项目编码（用于 itemKey，如 `demo` → `DEMO-1`） |
| name | string | 项目名称 |
| description | string | 描述 |
| settings | object | 扩展配置 JSON |
| createTime | string | 创建时间 |
| updateTime | string | 更新时间 |

---

### 3.2 创建/更新项目

**POST** `/pm/projects/save`

已登录用户在当前租户创建项目。更新限平台管理员、项目创建人、项目 owner/admin 或有效租户管理员。请求头见 §3，无路径或查询参数，请求体为 JSON 对象。

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| id | string | 更新时 | 项目 ID，省略或 null 时创建 |
| code | string | 是 | 去首尾空白，同租户唯一，数据库列宽 64 |
| name | string | 是 | 去首尾空白，不能为空，数据库列宽 128 |
| description | string | 否 | 项目描述，空串可清除 |
| settings | object | 否 | 按顶层键合并，忽略保留键 overview。修改状态和公告请用 §3.8 |

服务端设置所属租户及审计列，忽略客户端的 tenantId、createBy、updateBy、createTime、updateTime 和 delFlag。成功返回项目 ID 字符串。20003 表示必填值为空，20004 表示编码重复，11006 表示租户头无效。鉴权错误见 §3.7。以下输入中的 `{{projectId}}` 取 9001。

| 场景 | 请求输入 | HTTP | 完整响应体 |
|---|---|---|---|
| 创建项目 | `{"code":"DEVOPS","name":"云原生交付平台","description":"统一管理应用构建、环境部署与发布审批。"}` | 200 | `{"code":0,"msg":null,"data":"9001","requestId":"pm-p15-01","success":true}` |
| 更新项目 | `{"id":"{{projectId}}","code":"DEVOPS","name":"云原生交付平台","description":"统一管理应用构建、环境部署与发布审批。","settings":{"calendar":"workdays"}}` | 200 | `{"code":0,"msg":null,"data":"9001","requestId":"pm-p15-02","success":true}` |
| 租户 ID 无效 | 请求头 X-Tenant-Id=abc，`{"code":"DEVOPS","name":"云原生交付平台","description":"统一管理应用构建、环境部署与发布审批。"}` | 400 | `{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-p15-03","success":false}` |
| 缺少名称 | `{"code":"DEVOPS","name":""}` | 200 | `{"code":20003,"msg":"项目编码和名称不能为空","data":null,"requestId":"pm-p15-04","success":false}` |
| 同租户编码冲突 | 已存在 DEVOPS 编码，`{"code":"DEVOPS","name":"云原生交付平台","description":"统一管理应用构建、环境部署与发布审批。"}` | 200 | `{"code":20004,"msg":"当前租户下项目编码已存在","data":null,"requestId":"pm-p15-05","success":false}` |
| 未登录 | 移除 Authorization，`{"code":"DEVOPS","name":"云原生交付平台","description":"统一管理应用构建、环境部署与发布审批。"}` | 401 | `{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-p15-06","success":false}` |
| 仅有读取权限 | 使用只有读取权限的成员令牌，`{"id":"{{projectId}}","code":"DEVOPS","name":"云原生交付平台","description":"统一管理应用构建、环境部署与发布审批。","settings":{"calendar":"workdays"}}` | 403 | `{"code":11002,"msg":"无权编辑项目","data":null,"requestId":"pm-p15-07","success":false}` |
| 项目不存在 | 当前租户无该项目，`{"code":"DEVOPS","name":"云原生交付平台","description":"统一管理应用构建、环境部署与发布审批。","id":"999999999999999999"}` | 403 | `{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-p15-08","success":false}` |

---

### 3.3 项目详情

**GET** `/pm/projects/{id}`

**路径参数：** `id` — 项目 ID

**响应 data：** `PmProject`

**常见错误码：** `20002` 项目不存在或无权访问（租户不匹配）

---

### 3.4 项目访问上下文（深链 / 租户对齐）

**GET** `/pm/projects/{id}/access-context`

解析项目所属租户，**不要求**当前租户上下文与项目租户一致；校验当前用户对该租户的成员资格（或平台管理员）。

**响应 data：** `ProjectAccessContextVO`

| 字段 | 类型 | 说明 |
|------|------|------|
| projectId | string | 项目 ID |
| projectName | string | 项目名称 |
| tenantId | string | 项目所属租户 ID |

**用途：** 登录后通过项目 URL 深链进入时，前端据此自动切换租户。

---

### 3.5 删除项目

**POST** `/pm/projects/delete?id={id}`

**响应 data：** `null`

---

### 3.6 功能模块

Base path: `/pm/project-modules`

项目级功能模块（类似 Jira Component），支持树形层级。事项通过 `moduleId` 归属单一模块。

#### 3.6.1 模块树

**GET** `/pm/project-modules/tree?projectId={projectId}`

**响应 data：** `PmProjectModule[]`（根节点列表，含 `children`）

#### 3.6.2 模块扁平列表（下拉选项）

**GET** `/pm/project-modules/flat?projectId={projectId}`

**响应 data：** `PmProjectModule[]`，每项含 `pathLabel`（如 `订单 / 支付`）

#### 3.6.3 创建/更新模块

**POST** `/pm/project-modules/save`

**请求体：**

```json
{
  "id": null,
  "projectId": "2073615378310627330",
  "parentId": null,
  "name": "用户中心",
  "description": "账号、权限相关"
}
```

**响应 data：** `string` — 模块 ID

#### 3.6.4 删除模块

**POST** `/pm/project-modules/delete?id={id}`

存在子模块或关联事项时拒绝删除。

---

### 3.7 读取项目概览

**GET** `/pm/projects/{id}/overview`

读取项目资料、公告、全项目统计和最近 100 条动态，要求当前租户与项目匹配且具有项目访问权。请求头见 §3，无查询参数或请求体。路径 `id` 必填，取 Long 范围内的正整数，使用十进制字符串，不能含符号或前导零。

示例请求 `GET /pm/projects/9001/overview`，租户 1，`X-Request-Id: pm-p15-09`。成功返回 HTTP 200。

```json
{
  "code": 0,
  "msg": null,
  "data": {
    "id": "9001",
    "tenantId": "1",
    "code": "DEVOPS",
    "name": "云原生交付平台",
    "description": "统一管理应用构建、环境部署与发布审批。",
    "createTime": "2026-10-19T00:40:00Z",
    "creatorName": "陈思远",
    "status": "active",
    "announcement": "本周五发布前请完成回归测试。",
    "writable": true,
    "metrics": {
      "requirement": {
        "count": 8,
        "overdue": 1
      },
      "bug": {
        "count": 3,
        "overdue": 0
      },
      "task": {
        "count": 16,
        "overdue": 2
      }
    },
    "activities": [
      {
        "id": "project-42",
        "actorId": "1",
        "actorName": "陈思远",
        "createTime": "2026-12-28T08:42:00Z",
        "summary": "更新了项目概览",
        "itemId": null,
        "itemKey": null,
        "itemTitle": null
      },
      {
        "id": "item-45",
        "actorId": "2",
        "actorName": "林小满",
        "createTime": "2026-12-28T07:18:00Z",
        "summary": "创建了工作项",
        "itemId": "9101",
        "itemKey": "DEVOPS-2416",
        "itemTitle": "支持 Helm values 多环境差异化覆盖与预览 diff"
      }
    ]
  },
  "requestId": "pm-p15-09",
  "success": true
}
```

| 字段 | 类型 | 说明 |
|---|---|---|
| id、tenantId、code、name | string | 项目 ID、租户 ID、项目编码和名称 |
| description、creatorName、createTime | string 或 null | 描述、创建人显示名、UTC 创建时间 |
| status、announcement | string | 项目状态和纯文本公告，缺省分别为 planned 和空串 |
| writable | boolean | 当前用户是否有权按 §3.8 编辑项目。查看和邀请租户成员另需平台管理员资格 |
| metrics | object | requirement、bug、task 对应进行中需求、活动缺陷和未完成任务。每组有非负整数 count 和 overdue，无匹配时均为 0 |
| activities | array | 项目成功操作摘要与未删除工作项活动，按时间、来源记录 ID 倒序取最多 100 条 |
| activities[].id | string | 活动标识，项目来源前缀 project-，事项来源前缀 item- |
| activities[].actorId、actorName、createTime、summary | string | 操作者 ID（可空）、显示名、UTC 发生时间（可空）、操作摘要。省略请求信息与原始字段值 |
| activities[].itemId、itemKey、itemTitle | string 或 null | 工作项 ID、展示编号与标题。项目来源的记录三项均为 null |

计数覆盖本项目全部未删除事项，排除 `done`、`closed` 和工作流终态。需求还要排除工作流初始态。若某类型配置了项目工作流，使用该工作流，否则使用系统工作流。逾期数仅含上述范围内有截止时间且 `end_time < UTC_TIMESTAMP()` 的事项。

**失败示例**

以下沿用项目 9001 和正常请求头，仅列变化项。20005 表示路径 ID 不符合约束。项目缺失、已删除或当前租户不匹配时，服务器统一返回 HTTP 403 和 20002。11001 表示未登录或令牌过期，11002 表示有项目读取权但无编辑权。错误码见[错误码设计](../backend/error-code-design.md)。

| 场景 | 请求输入 | HTTP | 完整响应体 |
|---|---|---|---|
| 项目 ID 无效 | 路径 id=0 | 400 | `{"code":20005,"msg":"projectId 必须为正整数","data":null,"requestId":"pm-p15-10","success":false}` |
| 项目不存在 | 路径 id=999999999999999999，当前租户无该项目 | 403 | `{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-p15-11","success":false}` |
| 未登录 | 移除 Authorization | 401 | `{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-p15-12","success":false}` |
| 租户不匹配 | 用户可访问租户 2，项目属于租户 1，请求头 X-Tenant-Id=2 | 403 | `{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-p15-13","success":false}` |

---

### 3.8 更新项目概览

**POST** `/pm/projects/{id}/overview`

请求头见 §3，必填路径参数 `id` 与 §3.7 相同，无查询参数。更新限平台管理员、项目创建人、项目 owner/admin 或有效租户管理员。无权限时返回 HTTP 403。成功返回 `data=null`，并记录项目操作摘要。

请求体每次仅接受一组字段。所有传入字段都必须是字符串，不能传 null、额外字段、空对象或混合组。以下长度按 UTF-16 代码单元计。

| 修改组 | 必填字段 | 约束 |
|---|---|---|
| 编辑资料 | name、description、status | name 去首尾空白后 1–128，description 最多 2000，空串清除。status 取值同下行 |
| 快捷改状态 | status | planned 未开始、active 进行中、completed 已完成 |
| 发布或清空公告 | announcement | 纯文本，最多 2000，空串清除 |

在事务内锁定项目后局部更新，保留其他配置。示例均请求项目 9001，除非输入另有说明。业务字段校验失败返回 HTTP 200 和 10002。超限时 msg 为“项目描述不能超过 2000 个字符”或“公告不能超过 2000 个字符”。其他错误码见 §3.7。

| 场景 | 请求输入 | HTTP | 完整响应体 |
|---|---|---|---|
| 编辑资料 | `{"name":"云原生交付平台","description":"统一管理应用构建、环境部署与发布审批。","status":"active"}` | 200 | `{"code":0,"msg":null,"data":null,"requestId":"pm-p15-14","success":true}` |
| 快捷改状态 | `{"status":"completed"}` | 200 | `{"code":0,"msg":null,"data":null,"requestId":"pm-p15-15","success":true}` |
| 编辑公告 | `{"announcement":"本周五发布前请完成回归测试。"}` | 200 | `{"code":0,"msg":null,"data":null,"requestId":"pm-p15-16","success":true}` |
| 清空公告 | `{"announcement":""}` | 200 | `{"code":0,"msg":null,"data":null,"requestId":"pm-p15-17","success":true}` |
| 项目 ID 无效 | 路径 id=0，`{"status":"active"}` | 400 | `{"code":20005,"msg":"projectId 必须为正整数","data":null,"requestId":"pm-p15-18","success":false}` |
| 无效状态 | `{"status":"unknown"}` | 200 | `{"code":10002,"msg":"项目状态无效","data":null,"requestId":"pm-p15-19","success":false}` |
| 名称为空 | `{"name":" ","description":"","status":"active"}` | 200 | `{"code":10002,"msg":"项目名称须为 1–128 个字符","data":null,"requestId":"pm-p15-20","success":false}` |
| 混合提交 | `{"status":"active","announcement":"发布通知"}` | 200 | `{"code":10002,"msg":"请单独提交项目资料、状态或公告","data":null,"requestId":"pm-p15-21","success":false}` |
| 未登录 | 移除 Authorization，`{"status":"active"}` | 401 | `{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-p15-22","success":false}` |
| 仅有读取权限 | 使用只有读取权限的成员令牌，`{"status":"active"}` | 403 | `{"code":11002,"msg":"无权编辑项目","data":null,"requestId":"pm-p15-23","success":false}` |
| 项目不存在 | 路径 id=999999999999999999，当前租户无该项目，`{"status":"active"}` | 403 | `{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-p15-24","success":false}` |

---

## 4. 事项（Work Item）

Base path: `/pm/work-items`

### 4.1 事项分页/组合查询

**POST** `/pm/work-items/page`

**请求体：** `QuerySpec`

```json
{
  "projectId": "2073615378310627330",
  "typeCode": "bug",
  "logic": "AND",
  "conditions": [
    { "field": "status", "operator": "EQ", "value": "open" },
    { "field": "title", "operator": "LIKE", "value": "登录" }
  ],
  "groups": [],
  "sort": [{ "field": "update_time", "order": "DESC" }],
  "pageNo": 1,
  "pageSize": 20
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| projectId | string/long | 项目 ID |
| typeCode | string | 事项类型：`requirement` / `task` / `bug` / `test_case` |
| logic | string | 顶层条件逻辑：`AND` / `OR` |
| conditions | array | 查询条件列表 |
| groups | array | 嵌套条件组（可选） |
| sort | array | 排序，`order` 为 `ASC` / `DESC` |

**QueryCondition：**

| 字段 | 类型 | 说明 |
|------|------|------|
| field | string | 系统字段如 `title`、`status`；自定义字段用 `custom.{fieldKey}` |
| operator | string | 见下方运算符 |
| value | any | 条件值 |

**支持运算符：** `EQ` `NE` `GT` `GTE` `LT` `LTE` `LIKE` `NOT_LIKE` `IN` `NOT_IN` `BETWEEN` `IS_NULL` `IS_NOT_NULL`

`NOT_LIKE` 用于文本“不包含”，系统字段与自定义文本字段均支持；自定义字段仍受字段类型限制（数值/日期支持比较与区间）。

NOT_LIKE 正常响应与普通分页一致（`data` 为 `IPage<PmWorkItem>`）。失败响应示例（跨租户/无权访问）：

```json
{ "code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "a1b2c3d4" }
```

**响应 data：** `IPage<PmWorkItem>`

**PmWorkItem 主要字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 内部主键 |
| projectId | string | 项目 ID |
| itemNo | integer | 项目内序号 |
| itemKey | string | 展示键，如 `DEMO-1` |
| typeCode | string | 事项类型 |
| title | string | 标题 |
| description | string | 描述（Markdown） |
| status | string | 状态编码 |
| priority | string | 优先级 |
| assigneeId | string | 负责人 ID |
| reporterId | string | 报告人 ID |
| parentId | string | 父事项 ID |
| moduleId | string | 功能模块 ID（可选） |
| endTime | string | 截止时间（UTC naive，`end_time`） |
| version | string（序列化） | 乐观锁版本号；后端 Long 统一序列化为字符串，批量请求 `versions` 值为数字 |
| customFields | object | 自定义字段 JSON |
| createTime | string | 创建时间 |
| updateTime | string | 更新时间 |

---

### 4.2 创建/更新事项

**POST** `/pm/work-items/save`

创建传 projectId、typeCode、title 和所需字段，初态来自工作流。修改传 id、version 与变化字段，使用驼峰键，如 assigneeId、endTime。customFields 按键合并。省略保留，显式 null 清空可空值。请勿回传审计列、编号等只读字段。流转、PATCH、删除和更新都需要 version，冲突后刷新。批量预览可省略 versions，实际提交按项检查。

**响应 data：** `string` — 事项 ID

---

### 4.3 事项详情

**GET** `/pm/work-items/{id}`

**响应 data：** `PmWorkItem`（含 `itemKey`）

---

### 4.4 删除事项

**POST** `/pm/work-items/delete?id={id}&version={version}`

**响应 data：** `null`

---

### 4.5 状态流转

**POST** `/pm/work-items/{id}/transition`

**路径参数：** `id` — 事项 ID

**请求体：**

```json
{
  "version": 7,
  "transitionId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "fields": {
    "priority": "high"
  }
}
```

按项目 + 类型的工作流配置，以 `transitionId` 定位流转边；若配置了 `REQUIRED_FIELDS` 校验器，则先校验（可附带 `fields` 一并写入）再更新状态、执行后置函数并记录活动日志。

**响应 data：** `null`

**常见错误码：** `21012` 流转不允许；`21013` 状态不存在；业务异常文案如「流转前必须填写「优先级」」

---

### 4.6 添加事项关联

**POST** `/pm/work-items/links/save`

**请求体：**

```json
{
  "sourceId": "1",
  "targetId": "2",
  "linkType": "relates_to"
}
```

| linkType | 说明 |
|----------|------|
| relates_to | 关联 |
| blocks | 阻塞 |
| duplicates | 重复 |

**响应 data：** `string` — 关联记录 ID

---

### 4.7 查询事项关联

**GET** `/pm/work-items/{id}/links`

**响应 data：** `PmWorkItemLink[]`

---

### 4.8 事项活动日志

**GET** `/pm/work-items/{id}/activities`

**响应 data：** `WorkItemActivityVo[]`

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 活动 ID |
| workItemId | string | 事项 ID |
| batchId | string | 批次 ID（同一次保存的多字段变更） |
| eventType | string | `CREATE` / `FIELD_CHANGE` / `LINK_ADD` |
| actorId | string | 操作人 ID |
| actorName | string | 操作人显示名 |
| fieldKey | string | 变更字段（FIELD_CHANGE） |
| fieldName | string | 字段名称 |
| oldValue / newValue | string | 原始值 / 新值 |
| oldLabel / newLabel | string | 展示用标签（选项、用户等） |
| createTime | string | 时间 |

---

### 4.9 事项活动日志（分页）

**GET** `/pm/work-items/{id}/activities/page?pageNo=1&pageSize=10`

- `pageNo` 默认 1，`pageSize` 默认 10，最大 100；按 `createTime DESC, id DESC` 排序。
- 旧接口 `GET /pm/work-items/{id}/activities` 保留，返回全量列表，供尚未迁移的调用方使用。

**正常响应：**

```json
{
  "code": 0,
  "msg": null,
  "data": {
    "records": [
      {
        "id": "7001",
        "workItemId": "9101",
        "batchId": "5f0c2b7e-4a1d-4f0a-9c11-0d2e3a4b5c6d",
        "eventType": "FIELD_CHANGE",
        "actorId": "2",
        "actorName": "张三",
        "fieldKey": "priority",
        "fieldName": "优先级",
        "oldValue": "medium",
        "newValue": "high",
        "oldLabel": "中",
        "newLabel": "高",
        "createTime": "2026-10-21T10:00:00"
      }
    ],
    "total": 42,
    "size": 10,
    "current": 1,
    "pages": 5
  },
  "requestId": "a1b2c3d4"
}
```

**失败响应（无权限）：**

```json
{ "code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "a1b2c3d4" }
```

---

### 4.10 单字段更新

**PATCH** `/pm/work-items/{id}/fields`

请求体：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| field | string | 是 | 系统字段或自定义字段 key；`status` 走工作流流转 |
| value | any | 是 | 新值；传 `null` 表示清空（标题不可为空） |
| version | integer | 是 | 当前版本号，用于乐观锁 |
| transitionId | string | 否 | `field=status` 且存在多个可达流转时必填 |

可更新系统字段：`title`、`description`、`priority`、`assignee_id`、`reporter_id`、`parent_id`、`module_id`、`sprint_id`、`end_time`。自定义字段必须已定义在当前项目/类型下。

**正常响应：**

```json
{
  "code": 0,
  "msg": null,
  "data": {
    "item": {
      "id": "9101",
      "projectId": "9001",
      "typeCode": "task",
      "itemKey": "DEMO-23",
      "title": "修复登录超时",
      "status": "in_progress",
      "priority": "high",
      "endTime": "2026-11-01T18:00:00",
      "version": 8
    },
    "fieldKey": "priority",
    "oldValue": "medium",
    "newValue": "high",
    "oldLabel": "中",
    "newLabel": "高"
  },
  "requestId": "a1b2c3d4"
}
```

**失败响应（版本冲突）：**

```json
{
  "code": 21033,
  "msg": "数据已被修改，请刷新后重试",
  "data": null,
  "requestId": "a1b2c3d4"
}
```

**失败响应（状态流转非法）：**

```json
{
  "code": 21012,
  "msg": "存在多个可达流转，请指定 transitionId: task-open-closed, task-open-cancel",
  "data": null,
  "requestId": "a1b2c3d4"
}
```

**失败响应（未知字段）：**

```json
{ "code": 22018, "msg": "未知字段: risk", "data": null, "requestId": "a1b2c3d4" }
```

---

### 4.11 批量更新

**POST** `/pm/work-items/batch-update`

请求体：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| ids | string[] | 是 | 事项 ID，不能跨项目 |
| patch | object | 是 | 字段 key → 新值；不允许包含 `status` |
| versions | object | 提交必填 | `{ "<id>": version }`，用于乐观锁 |
| dryRun | boolean | 否 | 仅校验，不写库、不记活动、不发通知 |

- 逐条独立事务：单条失败不回滚已成功项。
- 字段必须在该项目批量动作配置的 `fieldWhitelist` 中。
- `SKIPPED`：字段不在白名单；`FAILED`：版本冲突、字段值非法、必填校验失败。

**正常响应（部分失败）：**

```json
{
  "code": 0,
  "msg": null,
  "data": {
    "batchId": "5f0c2b7e-4a1d-4f0a-9c11-0d2e3a4b5c6d",
    "dryRun": false,
    "total": 3,
    "success": 1,
    "skipped": 1,
    "failed": 1,
    "items": [
      {
        "id": "9101",
        "outcome": "SUCCESS",
        "version": 8,
        "changes": [{ "fieldKey": "priority", "oldValue": "medium", "newValue": "high" }]
      },
      { "id": "9102", "outcome": "SKIPPED", "code": 21036, "message": "字段不允许批量编辑: risk" },
      { "id": "9103", "outcome": "FAILED", "code": 21033, "message": "数据已被修改，请刷新后重试" }
    ]
  },
  "requestId": "a1b2c3d4"
}
```

**失败响应（跨项目 / 动作禁用）：**

```json
{ "code": 21037, "msg": "批量操作不能跨项目", "data": null, "requestId": "a1b2c3d4" }
```

```json
{ "code": 21035, "msg": "批量操作未启用", "data": null, "requestId": "a1b2c3d4" }
```

---

### 4.12 批量流转

**POST** `/pm/work-items/batch-transition`

请求体：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| ids | string[] | 是 | 事项 ID，不能跨项目 |
| toStatus | string | 否* | 目标状态；与 `transitionId` 至少提供一个 |
| transitionId | string | 否* | 指定流转；对当前状态不合法时该条 `SKIPPED` |
| fields | object | 否 | 流转同时更新的字段 |
| versions | object | 提交必填 | `{ "<id>": version }` |
| dryRun | boolean | 否 | 仅校验，不执行后置函数 |

\* `toStatus` 与 `transitionId` 至少提供一个；仅给 `toStatus` 且存在多个可达流转时该条 `SKIPPED`，需改用 `transitionId`。

**正常响应：**

```json
{
  "code": 0,
  "msg": null,
  "data": {
    "batchId": "5f0c2b7e-4a1d-4f0a-9c11-0d2e3a4b5c6d",
    "dryRun": false,
    "total": 2,
    "success": 1,
    "skipped": 1,
    "failed": 0,
    "items": [
      { "id": "9101", "outcome": "SUCCESS", "fromStatus": "in_progress", "toStatus": "done", "version": 8 },
      { "id": "9102", "outcome": "SKIPPED", "fromStatus": "open", "code": 21012, "message": "当前状态不允许流转到 done" }
    ]
  },
  "requestId": "a1b2c3d4"
}
```

**失败响应（缺少目标）：**

```json
{ "code": 21014, "msg": "目标状态不能为空", "data": null, "requestId": "a1b2c3d4" }
```

---

## 5. 事项评论

Base path: `/pm/work-items`（与事项共用前缀）

### 5.1 评论列表

**GET** `/pm/work-items/{id}/comments`

**响应 data：** `WorkItemCommentVo[]`

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 评论 ID |
| workItemId | string | 事项 ID |
| parentId | string | 回复目标评论 ID |
| content | string | 内容 |
| authorName | string | 作者显示名（当前登录用户） |
| authorId | string | 作者 ID |
| createTime | string | 创建时间 |
| deletable | boolean | 当前用户是否可删除 |

---

### 5.2 单条事项评论数

**GET** `/pm/work-items/{id}/comments/count`

**响应 data：** `number`

---

### 5.3 批量评论数

**POST** `/pm/work-items/comments/counts`

**请求体：** 事项 ID 数组

```json
["1", "2", "3"]
```

**响应 data：**

```json
{
  "1": 3,
  "2": 0,
  "3": 1
}
```

---

### 5.4 发表评论

**POST** `/pm/work-items/comments/save`

**请求体：**

```json
{
  "workItemId": "1",
  "content": "这是一条评论",
  "parentId": null
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| workItemId | string/long | 是 | 事项 ID |
| content | string | 是 | 评论内容 |
| parentId | string/long | 否 | 回复的评论 ID |

> 作者信息由后端从当前登录用户填充，无需传 `authorName`。

**响应 data：** `string` — 评论 ID

---

### 5.5 删除评论

**POST** `/pm/work-items/comments/delete?id={id}`

仅作者本人可删除。

---

## 6. 事项导入导出

Base path: `/pm/work-items/io`

支持需求 / 任务 / 缺陷 / 测试用例四类事项的 Excel 导入导出。

### 6.1 可导入导出列

**GET** `/pm/work-items/io/columns?projectId={projectId}&typeCode={typeCode}`

**响应 data：** `WorkItemIoColumn[]`

| 字段 | 类型 | 说明 |
|------|------|------|
| fieldKey | string | 字段键 |
| fieldName | string | 列标题 |
| fieldType | string | 字段类型 |
| systemField | boolean | 是否系统字段 |
| exportable | boolean | 可否导出 |
| importable | boolean | 可否导入 |
| defaultSelected | boolean | 默认是否选中 |

---

### 6.2 下载导入模板

**POST** `/pm/work-items/io/import/template`

**请求体：** `WorkItemExportRequest`（仅需 `projectId`、`typeCode`、`fieldKeys`）

**响应：** Excel 文件（`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`）

---

### 6.3 导出 Excel

**POST** `/pm/work-items/io/export`

**请求体：** `WorkItemExportRequest`

```json
{
  "projectId": "2073615378310627330",
  "typeCode": "bug",
  "ids": ["1", "2"],
  "querySpec": null,
  "fieldKeys": ["itemKey", "title", "status", "priority"]
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| projectId | string/long | 项目 ID |
| typeCode | string | 事项类型 |
| ids | string[] | 选中 ID 按序导出，空数组拒绝。省略 ids 按 querySpec 导出，上限 10,000 行 |
| querySpec | object | 与列表查询相同的 `QuerySpec` |
| fieldKeys | string[] | 导出列 |

**响应：** Excel 文件

---

### 6.4 导入预览

**POST** `/pm/work-items/io/import/preview`

**Content-Type：** `multipart/form-data`

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| projectId | long | 是 | 项目 ID |
| typeCode | string | 是 | 事项类型 |
| file | file | 是 | Excel 文件 |

**响应 data：** `WorkItemImportPreview`

| 字段 | 说明 |
|------|------|
| totalRows | 总行数 |
| validRows | 有效行数 |
| detectedHeaders | 检测到的表头 |
| sampleRows | 样例行 |
| warnings | 警告信息 |

---

### 6.5 执行导入

**POST** `/pm/work-items/io/import`

**Content-Type：** `multipart/form-data`

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| projectId | long | 是 | 项目 ID |
| typeCode | string | 是 | 事项类型 |
| rowRevisions | string | 更新已有行时必填 | 传入预览返回的同名映射的 JSON 字符串。文件、行或版本变化需重新预览，最多 5,000 行 |
| mode | string | 否 | `CREATE`（默认）或 `UPSERT`（按 itemKey 匹配更新） |
| fieldKeys | string | 否 | JSON 数组字符串，如 `["title","status"]` |
| file | file | 是 | Excel 文件 |

**响应 data：** `WorkItemImportResult`

| 字段 | 说明 |
|------|------|
| created | 新建数 |
| updated | 更新数 |
| skipped | 跳过数 |
| failed | 失败数 |
| errors | 错误明细 |
| warnings | 警告 |

---

## 7. 字段定义

Base path: `/pm/fields/definitions`

### 7.1 按项目+类型获取字段 Schema

**POST** `/pm/fields/definitions/list`

**请求体：**

```json
{
  "projectId": "2073615378310627330",
  "typeCode": "bug"
}
```

**响应 data：** `FieldDefinition[]`（含布局标记 `showInList` / `searchable` / `showInCreate` / `listOrder`）

---

### 7.2 字段目录（项目下全部字段）

**POST** `/pm/fields/definitions/catalog`

**请求体：** `{ "projectId": "..." }`

**响应 data：** `FieldDefinition[]`

---

### 7.3 可添加到类型的字段

**POST** `/pm/fields/definitions/available`

**请求体：** `{ "projectId": "...", "typeCode": "bug" }`

**响应 data：** 尚未绑定到该类型的项目字段列表

---

### 7.4 字段详情

**GET** `/pm/fields/definitions/{id}`

---

### 7.5 保存字段定义

**POST** `/pm/fields/definitions/save`

**请求体：**

```json
{
  "definition": {
    "projectId": "2073615378310627330",
    "fieldKey": "severity",
    "fieldName": "严重程度",
    "fieldType": "SELECT",
    "applicableTypes": ["bug"]
  },
  "options": [
    { "optionKey": "critical", "optionLabel": "严重" }
  ]
}
```

**响应 data：** `string` — 字段定义 ID

---

### 7.6 删除字段

**POST** `/pm/fields/definitions/delete?id={id}`

系统字段不可删除。

---

### 7.7 绑定 / 解绑事项类型

**POST** `/pm/fields/definitions/add-to-type`

**POST** `/pm/fields/definitions/remove-from-type`

**请求体：**

```json
{
  "projectId": "2073615378310627330",
  "fieldId": "1",
  "typeCode": "bug"
}
```

---

### 7.7.1 字段配置写入示例

**新建字段**

POST /pm/fields/definitions/save。无路径及查询参数。Authorization: Bearer {{token}}，X-Tenant-Id: {{tenantId}}，Content-Type: application/json，X-Request-Id 可选。需要项目访问权。新建时 definition 必填。projectId 为雪花 ID，fieldName、fieldType、fieldKey 为必填字符串，编码以字母或下划线开头，仅含字母数字下划线，最长 64。applicableTypes 为非空类型编码数组。requiredFlag 可选 0/1，sortOrder 为可选整数。showInCreate、showInList、searchable 为可选布尔值，新增时与类型布局原子写入，未指定沿用原规则。选项见 §7.5。返回字段 ID。

成功，请求 `{"definition": {"projectId": "{{projectId}}", "fieldKey": "acceptance", "fieldName": "验收说明", "fieldType": "TEXT", "applicableTypes": ["task"], "requiredFlag": 0, "sortOrder": 20, "showInCreate": true, "showInList": false, "searchable": true}}`，HTTP 200 响应 `{"code": 0, "msg": null, "data": "2136394215945621505", "requestId": "pm-field-01"}`。

参数缺失，请求 `{"definition": {"projectId": null, "fieldKey": "acceptance", "fieldName": "验收说明", "fieldType": "TEXT", "applicableTypes": ["task"], "requiredFlag": 0, "sortOrder": 20, "showInCreate": true, "showInList": false, "searchable": true}}`，HTTP 400 响应 `{"code": 20005, "msg": "projectId 不能为空", "data": null, "requestId": "pm-field-01"}`。

业务失败，请求 `{"definition": {"projectId": "{{projectId}}", "fieldKey": "acceptance", "fieldName": "验收说明", "fieldType": "TEXT", "applicableTypes": ["task"], "requiredFlag": 0, "sortOrder": 20, "showInCreate": true, "showInList": false, "searchable": true}}`，HTTP 200 响应 `{"code": 10002, "msg": "字段编码已存在或为系统保留字段", "data": null, "requestId": "pm-field-01"}`。

无权限，请求 `{"definition": {"projectId": "99999", "fieldKey": "acceptance", "fieldName": "验收说明", "fieldType": "TEXT", "applicableTypes": ["task"], "requiredFlag": 0, "sortOrder": 20, "showInCreate": true, "showInList": false, "searchable": true}}`，HTTP 403 响应 `{"code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "pm-field-01"}`。

**添加已有字段**

POST /pm/fields/definitions/add-to-type。无路径及查询参数。Authorization: Bearer {{token}}，X-Tenant-Id: {{tenantId}}，Content-Type: application/json，X-Request-Id 可选。需要项目访问权。projectId、fieldId 为必填雪花 ID，typeCode 为必填非空字符串。系统字段不可绑定或解绑。为当前类型加入字段并加入新建和列表布局。

成功，请求 `{"projectId": "{{projectId}}", "fieldId": "{{fieldId}}", "typeCode": "task"}`，HTTP 200 响应 `{"code": 0, "msg": null, "data": null, "requestId": "pm-field-01"}`。

参数缺失，请求 `{"projectId": "{{projectId}}", "fieldId": "{{fieldId}}", "typeCode": ""}`，HTTP 400 响应 `{"code": 20006, "msg": "projectId 与 typeCode 不能为空", "data": null, "requestId": "pm-field-01"}`。

业务失败，请求 `{"projectId": "{{projectId}}", "fieldId": null, "typeCode": "task"}`，HTTP 200 响应 `{"code": 10002, "msg": "fieldId 不能为空", "data": null, "requestId": "pm-field-01"}`。

无权限，请求 `{"projectId": "99999", "fieldId": "{{fieldId}}", "typeCode": "task"}`，HTTP 403 响应 `{"code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "pm-field-01"}`。

**从当前类型移除字段**

POST /pm/fields/definitions/remove-from-type。无路径及查询参数。Authorization: Bearer {{token}}，X-Tenant-Id: {{tenantId}}，Content-Type: application/json，X-Request-Id 可选。需要项目访问权。projectId、fieldId 为必填雪花 ID，typeCode 为必填非空字符串。系统字段不可绑定或解绑。仅解除当前类型关联并清理其布局。最后解绑也保留字段和选项，可通过 available 再次添加。

成功，请求 `{"projectId": "{{projectId}}", "fieldId": "{{fieldId}}", "typeCode": "task"}`，HTTP 200 响应 `{"code": 0, "msg": null, "data": null, "requestId": "pm-field-01"}`。

参数缺失，请求 `{"projectId": "{{projectId}}", "fieldId": "{{fieldId}}", "typeCode": ""}`，HTTP 400 响应 `{"code": 20006, "msg": "projectId 与 typeCode 不能为空", "data": null, "requestId": "pm-field-01"}`。

业务失败，请求 `{"projectId": "{{projectId}}", "fieldId": null, "typeCode": "task"}`，HTTP 200 响应 `{"code": 10002, "msg": "fieldId 不能为空", "data": null, "requestId": "pm-field-01"}`。

无权限，请求 `{"projectId": "99999", "fieldId": "{{fieldId}}", "typeCode": "task"}`，HTTP 403 响应 `{"code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "pm-field-01"}`。

### 7.8 字段静态选项

**GET** `/pm/fields/definitions/options?fieldId={fieldId}`

**响应 data：** `FieldOption[]`

---

### 7.9 解析字段选项（含远程选项）

**GET** `/pm/fields/definitions/options/resolve?fieldId={fieldId}`

**响应 data：** `ResolvedFieldOption[]`（远程 SELECT 会实时拉取）

---

### 7.10 预览远程选项请求

**POST** `/pm/fields/definitions/options/remote/preview`

**请求体：** `FieldRemoteOptionsConfig`

**响应 data：** `RemoteOptionFetchResult`

---

## 8. 字段布局

Base path: `/pm/fields/layout`

### 8.1 获取布局配置

### 字段默认值


**设置字段默认值**

POST /pm/fields/layout/default-value。无路径和查询参数。Authorization: Bearer {{token}}，X-Tenant-Id: {{tenantId}}，Content-Type: application/json，X-Request-Id 可选。需要项目访问权。projectId 为必填雪花 ID，typeCode、fieldKey 为必填非空字符串。value 为 1–255 字符的字符串，多选传非空选项编码字符串数组，null 或省略表示清空。成员和模块传 ID 字符串，日期 YYYY-MM-DD，日期时间 YYYY-MM-DDTHH:mm，布尔 true/false 字符串。字段列表 defaultValue 返回该值，无配置为空。布局 get/save 中 defaultValues 为字段编码到默认值的对象。工作流状态、事项类型、更新时间不可设置，非法值返回 10002。新建表单预填，显式输入优先，不回写历史工作项。

成功，请求 `{"projectId": "{{projectId}}", "typeCode": "task", "fieldKey": "priority", "value": "medium"}`，HTTP 200 响应 `{"code": 0, "msg": null, "data": null, "requestId": "pm-field-01"}`。

参数缺失，请求 `{"projectId": "{{projectId}}", "typeCode": "", "fieldKey": "priority", "value": "medium"}`，HTTP 400 响应 `{"code": 20006, "msg": "projectId 与 typeCode 不能为空", "data": null, "requestId": "pm-field-01"}`。

业务失败，请求 `{"projectId": "{{projectId}}", "typeCode": "task", "fieldKey": "status", "value": "medium"}`，HTTP 200 响应 `{"code": 10002, "msg": "字段不支持默认值", "data": null, "requestId": "pm-field-01"}`。

无权限，请求 `{"projectId": "99999", "typeCode": "task", "fieldKey": "priority", "value": "medium"}`，HTTP 403 响应 `{"code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "pm-field-01"}`。

**清空字段默认值**

POST /pm/fields/layout/default-value。无路径和查询参数。Authorization: Bearer {{token}}，X-Tenant-Id: {{tenantId}}，Content-Type: application/json，X-Request-Id 可选。需要项目访问权。projectId 为必填雪花 ID，typeCode、fieldKey 为必填非空字符串。value 为 1–255 字符的字符串，多选传非空选项编码字符串数组，null 或省略表示清空。成员和模块传 ID 字符串，日期 YYYY-MM-DD，日期时间 YYYY-MM-DDTHH:mm，布尔 true/false 字符串。字段列表 defaultValue 返回该值，无配置为空。布局 get/save 中 defaultValues 为字段编码到默认值的对象。工作流状态、事项类型、更新时间不可设置，非法值返回 10002。新建表单预填，显式输入优先，不回写历史工作项。

成功，请求 `{"projectId": "{{projectId}}", "typeCode": "task", "fieldKey": "priority", "value": null}`，HTTP 200 响应 `{"code": 0, "msg": null, "data": null, "requestId": "pm-field-01"}`。

参数缺失，请求 `{"projectId": "{{projectId}}", "typeCode": "", "fieldKey": "priority", "value": null}`，HTTP 400 响应 `{"code": 20006, "msg": "projectId 与 typeCode 不能为空", "data": null, "requestId": "pm-field-01"}`。

业务失败，请求 `{"projectId": "{{projectId}}", "typeCode": "task", "fieldKey": "status", "value": null}`，HTTP 200 响应 `{"code": 10002, "msg": "字段不支持默认值", "data": null, "requestId": "pm-field-01"}`。

无权限，请求 `{"projectId": "99999", "typeCode": "task", "fieldKey": "priority", "value": null}`，HTTP 403 响应 `{"code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "pm-field-01"}`。

### 字段开关与必填校验

布局 get/save 的 requiredOverrides 为可选字段编码到布尔值的映射，覆盖定义默认值。新建工作项缺失必填值会被拒绝。

**切换字段配置**

POST /pm/fields/layout/toggle。无路径和查询参数。Authorization: Bearer {{token}}，X-Tenant-Id: {{tenantId}}，Content-Type: application/json，X-Request-Id 可选。需要项目访问权。projectId 雪花 ID、typeCode 类型编码、fieldKey 字段编码、property 字符串 required、showInCreate、showInList 或 searchable（后两项独立增删 listFields 或 searchFields 中的字段，允许系统字段，未知属性返回 10002）、enabled 布尔值均必填。开启必填同步显示，取消保留显示，隐藏必填字段返回 10002。

成功，请求 `{"projectId": "{{projectId}}", "typeCode": "task", "fieldKey": "description", "property": "required", "enabled": true}`，HTTP 200 响应 `{"code": 0, "msg": null, "data": null, "requestId": "pm-field-01"}`。

参数缺失，请求 `{"projectId": "{{projectId}}", "typeCode": "", "fieldKey": "description", "property": "required", "enabled": true}`，HTTP 400 响应 `{"code": 20006, "msg": "projectId 与 typeCode 不能为空", "data": null, "requestId": "pm-field-01"}`。

业务失败，请求 `{"projectId": "{{projectId}}", "typeCode": "task", "fieldKey": "title", "property": "required", "enabled": true}`，HTTP 200 响应 `{"code": 10002, "msg": "字段不可配置或缺少开关值", "data": null, "requestId": "pm-field-01"}`。

无权限，请求 `{"projectId": "99999", "typeCode": "task", "fieldKey": "description", "property": "required", "enabled": true}`，HTTP 403 响应 `{"code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "pm-field-01"}`。

**POST** `/pm/fields/layout/get`

**请求体：** `{ "projectId": "...", "typeCode": "bug" }`

**响应 data：** `TypeFieldLayoutConfig`

```json
{
  "listFields": ["title", "status", "priority", "assignee_id"],
  "searchFields": ["title", "status", "priority"],
  "createFields": ["title", "description"],
  "detailTabs": ["description", "activity", "comments", "links"],
  "features": {
    "work_item_io": {
      "enabled": true,
      "exportFieldKeys": [],
      "importFieldKeys": []
    }
  }
}
```

`detailTabs`：详情页 Tab id 有序列表。缺省或空时服务端回填默认（详情 / 操作记录 / 评论 / 关联）。非法或未实现 id 会被忽略。

`features`：事项类型功能配置。缺省时服务端回填默认（`work_item_io.enabled=true`，字段列表为空表示前端回退现有默认勾选逻辑）。

目录查询：

- **POST** `/pm/meta/detail-tabs` → `DetailTabDefinition[]`（仅已实现项）
- **POST** `/pm/meta/features` → `FeatureDefinition[]`（仅已实现项）

---

### 8.2 保存布局配置

**POST** `/pm/fields/layout/save`

**请求体：**

```json
{
  "projectId": "2073615378310627330",
  "typeCode": "bug",
  "layout": {
    "listFields": ["title", "status"],
    "searchFields": ["title"],
    "createFields": ["title"],
    "detailTabs": ["description", "comments", "activity"],
    "features": {
      "work_item_io": {
        "enabled": true,
        "exportFieldKeys": ["title", "status", "priority"],
        "importFieldKeys": ["title", "status"]
      }
    }
  }
}
```

---

## 9. 状态流转配置

Base path: `/pm/status/workflow`

### 9.1 获取工作流

**POST** `/pm/status/workflow/get`

**请求体：** `{ "projectId": "...", "typeCode": "task" }`

**响应 data：** `StatusWorkflowVO`

| 字段 | 说明 |
|------|------|
| projectId | 项目 ID |
| typeCode | 事项类型 |
| customized | 是否已自定义（非默认模板） |
| statuses | 状态列表 |

**StatusDefinitionVO：**

| 字段 | 说明 |
|------|------|
| statusCode | 状态编码 |
| statusName | 状态名称 |
| sortOrder | 排序 |
| isInitial | 是否初始状态（1/0） |
| isFinal | 是否终态 |
| layoutX / layoutY | 可视化设计器节点坐标（可选；无则前端网格兜底） |
| transitions | `Transition[]`：`id`、`name`、`toStatus`、`conditions`、`validators[]`、`postFunctions[]` |

**Transition：**

| 字段 | 说明 |
|------|------|
| id | 流转 UUID |
| name | 显示名（如「开始处理」） |
| toStatus | 目标状态编码 |
| paused | 布尔值，默认 false，true 暂停 |
| conditions | 可见条件（QuerySpec 条件同形；空 = 始终可见） |
| validators | 校验器列表 |
| postFunctions | 后置函数列表 |

**TransitionConditionSpec：**

| 字段 | 说明 |
|------|------|
| logic | `AND` / `OR`（默认 AND） |
| conditions | `QueryCondition[]` |
| groups | `QueryConditionGroup[]` |

特殊值：`value = "__current_user__"` 在用户类字段上解析为当前登录用户 ID。

**TransitionValidator：**

| 字段 | 说明 |
|------|------|
| type | 目前仅 `REQUIRED_FIELDS` |
| fieldKeys | 必填字段 key 列表 |

**TransitionPostFunction（后置函数）：**

| 字段 | 说明 |
|------|------|
| type | `SET_FIELD` / `NOTIFY_ASSIGNEE` / `NOTIFY_USER` / `WEBHOOK` |
| fieldKey / value | `SET_FIELD`：目标字段与值 |
| userId | `NOTIFY_USER`：接收人 |
| title / content | 通知标题与正文；支持 `{title}` `{itemKey}` `{fromStatus}` `{toStatus}` |

`WEBHOOK` 推送到租户已启用的钉钉/飞书渠道，不接受独立 URL。

事项 `transition` 或 `save` 导致 status 变更时，按源状态行与 `__any__` 行的规则顺序执行后置函数。

---

### 9.2 状态下拉选项

**POST** `/pm/status/workflow/options`

**请求体：** `{ "projectId": "...", "typeCode": "task" }`

**响应 data：** `StatusDefinitionVO[]`

---

### 9.3 允许的流转目标

**POST** `/pm/status/workflow/allowed`

**请求体：**

```json
{
  "projectId": "2073615378310627330",
  "typeCode": "task",
  "fromStatus": "open",
  "workItemId": "123"
}
```

`workItemId` 可选。有值时按事项字段评估 Condition；无值时仅返回**无 Condition** 的流转。

**响应 data：** `AllowedTransitionsVO`

| 字段 | 说明 |
|------|------|
| fromStatus | 当前状态 |
| transitions | `TransitionOption[]`：`id`、`name`、`toStatus`、`toStatusName` |

---

### 9.4 后置函数配置元数据

**POST** `/pm/status/workflow/post-function-meta`

**请求体：** `{ "projectId": "...", "typeCode": "task" }`

**响应 data：** `TransitionPostFunctionMetaVO`

| 字段 | 说明 |
|------|------|
| presets | 快捷预设（通知、群通知、优先级模板、字段模板） |
| fields | 可被 `SET_FIELD` 写入的字段元数据（含 options） |
| placeholders | 通知模板占位符列表 |

---

### 9.5 流转校验元数据

**POST** `/pm/status/workflow/transition-meta`

**请求体：**

```json
{
  "projectId": "...",
  "typeCode": "task",
  "version": 7,
  "transitionId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "fromStatus": "done"
}
```

**响应 data：** `TransitionMetaVO`

| 字段 | 说明 |
|------|------|
| transitionId | 流转 ID |
| name | 流转显示名 |
| fromStatus / toStatus | 源/目标状态 |
| validators | 合并后的校验器列表（含 `__any__`） |
| requiredFields | 需在流转弹窗中填写的字段元数据 |

---

### 9.6 保存工作流

**POST** `/pm/status/workflow/save`

**请求体：**

```json
{
  "projectId": "2073615378310627330",
  "typeCode": "task",
  "statuses": [ /* StatusDefinitionVO[]，含 transitions: Transition[] */ ]
}
```

保存时校验：状态编码唯一、恰有一个初始状态、流转目标存在且非自身；允许同一 from→to 多条边；后置函数与校验器 type 合法；`REQUIRED_FIELDS` 需非空 `fieldKeys` 且不得包含 `status`；Condition 字段/运算符合法。

---

### 9.7 重置为默认工作流

**POST** `/pm/status/workflow/reset`

**请求体：** `{ "projectId": "...", "typeCode": "task" }`

### 9.8 即时启停工作流方向

POST /pm/status/workflow/toggle。无路径参数及查询参数。Authorization: Bearer {{token}}，X-Tenant-Id: {{tenantId}}，Content-Type: application/json，X-Request-Id 可选。沿用工作流保存的项目访问校验。projectId 为雪花 ID，typeCode 为事项类型编码，fromStatus 和 toStatus 为两个不同的状态编码，enabled 为布尔值，均必填。启用不存在的方向会创建普通动作。暂停同方向全部动作，保留配置；get、options、save 和方案导入导出的 transitions[].paused 默认 false，暂停后 allowed 排除该动作，直接执行也会拒绝。

成功，请求 `{"projectId": "{{projectId}}", "typeCode": "task", "fromStatus": "open", "toStatus": "closed", "enabled": false}`，HTTP 200 响应 `{"code": 0, "msg": null, "data": null, "requestId": "pm-toggle-01"}`。

缺少项目，请求 `{"projectId": null, "typeCode": "task", "fromStatus": "open", "toStatus": "closed", "enabled": false}`，HTTP 400 响应 `{"code": 20005, "msg": "projectId 不能为空", "data": null, "requestId": "pm-toggle-01"}`。

最后一个出口，请求 `{"projectId": "{{projectId}}", "typeCode": "task", "fromStatus": "done", "toStatus": "closed", "enabled": false}`，HTTP 200 响应 `{"code": 10002, "msg": "请为非终态「已完成」保留至少一个出口", "data": null, "requestId": "pm-toggle-01"}`。

无权限，请求 `{"projectId": "99999", "typeCode": "task", "fromStatus": "open", "toStatus": "closed", "enabled": false}`，HTTP 403 响应 `{"code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "pm-toggle-01"}`。

---

## 10. 事项类型方案（配置导入导出）

Base path: `/pm/issue-type-schemes`

导出/导入某一事项类型的完整配置（字段方案 + 状态工作流等），JSON 格式。

### 10.1 导出单类型方案

**POST** `/pm/issue-type-schemes/export`

**请求体：** `{ "projectId": "...", "typeCode": "bug" }`

**响应 data：** `IssueTypeSchemeExport`

---

### 10.2 导出项目全部类型方案

**POST** `/pm/issue-type-schemes/export-project`

**请求体：** `{ "projectId": "..." }`

**响应 data：** `ProjectIssueTypeSchemeExport`

---

### 10.3 导入预览

**POST** `/pm/issue-type-schemes/preview`

**请求体：** `IssueTypeSchemePreviewDto`（含 `projectId`、`typeCode`、`scheme`）

---

### 10.4 导入单类型方案

**POST** `/pm/issue-type-schemes/import`

**请求体：** `IssueTypeSchemeImportDto`（含 `mode`：`MERGE` / `REPLACE` 等）

---

### 10.5 导入项目全部类型方案

**POST** `/pm/issue-type-schemes/import-project`

**请求体：** `IssueTypeSchemeImportDto`（含 `projectScheme` 或兼容旧格式 `legacyProjectScheme`）

---

## 11. 保存视图

Base path: `/pm/views`

### 11.1 保存视图

**POST** `/pm/views/save`

**请求体：** `PmSavedView`（`id` 为空则创建）

| 字段 | 说明 |
|------|------|
| projectId | 项目 ID |
| name | 视图名称 |
| typeCode | 事项类型 |
| querySpec | 查询条件（同 QuerySpec） |
| columns | 列配置 |
| isDefault | 是否默认 |

**响应 data：** `string` — 视图 ID

---

### 11.2 视图列表

**POST** `/pm/views/list`

**请求体：** `{ "projectId": "...", "typeCode": "bug" }`

---

### 11.3 删除视图

**POST** `/pm/views/delete?id={id}`

---

## 12. 元数据与看板

Base path: `/pm`

### 12.1 事项类型

**POST** `/pm/meta/types`

**请求体：**

```json
{ "includeDisabled": false }
```

| 字段 | 说明 |
|------|------|
| includeDisabled | 可选；`true` 时含停用类型（管理页用） |

**响应 data：** `PmWorkItemType[]`

| 字段 | 类型 | 说明 |
|------|------|------|
| code / name / color / icon / sortOrder / enabled | — | 展示与启停 |
| builtIn | integer | `1` 内置类型；内置类型不可删除，名称/图标/颜色只读 |
| description | string | 类型说明 |
| templateCode | string | 创建该类型时使用的工作流模板 |
| workItemCount | integer | 项目启用类型列表返回：该类型事项数（项目级聚合） |
| fieldCount | integer | 项目启用类型列表返回：系统字段 + 该类型适用自定义字段数 |

种子类型：`requirement` / `task` / `bug` / `iteration` / `test_case`（5 个内置类型）；自定义类型可增删。

---

### 12.1.1 保存事项类型

**POST** `/pm/meta/types/save`

**请求体：** `code`（新建后不可改）、`name`、`color`、`icon`、`sortOrder`、`enabled`、`description`、`templateCode`；更新时带 `id`。

新建成功后按 `templateCode` 复制对应内置类型的工作流到新 `typeCode`；未传时默认 `task`。模板不存在返回 `21039`。

`code` 须匹配 `^[a-z][a-z0-9_]{1,31}$`，禁止 `__any__` 等保留字。内置类型的 `name`/`icon`/`color` 由系统维护，更新请求中的对应值会被忽略。

---

### 12.1.2 删除事项类型

**POST** `/pm/meta/types/delete`

**请求体：** `{ "code": "story" }`

有事项引用时不可删；可先停用。删除时同步移除各项目 scheme 行与系统默认工作流。内置类型删除返回 `21038`。

---

### 12.1.3 项目启用类型（Scheme）

**POST** `/pm/projects/issue-types/list`

**请求体：** `{ "projectId": "..." }`

**响应 data：** 项目启用的 `PmWorkItemType[]`（按 scheme `sortOrder`）。项目无任何 scheme 行时，返回全部全局 `enabled=1` 类型。每项附 `builtIn`、`description`、`templateCode`、`workItemCount`、`fieldCount`。

**POST** `/pm/projects/issue-types/save`

**请求体：** `{ "projectId": "...", "typeCodes": ["task", "bug"] }` — 全量替换项目 scheme。新建项目时自动写入当前全部启用类型。

---

### 12.1.4 内置类型模板

**GET** `/pm/meta/types/templates`

**响应 data：**

```json
[
  {
    "code": "requirement",
    "name": "需求",
    "description": "业务需求与用户价值",
    "icon": null,
    "color": "#2080f0",
    "workflowTemplateCode": "requirement"
  },
  {
    "code": "iteration",
    "name": "迭代",
    "description": "按周期规划交付范围的工作项集合",
    "icon": "IterationCw",
    "color": "#7c3aed",
    "workflowTemplateCode": "iteration"
  }
]
```

只返回 `builtIn=1` 且 `enabled=1` 的类型。新建自定义类型时把 `workflowTemplateCode` 作为 `templateCode` 提交。

**失败响应（未登录）：**

```json
{ "code": 11001, "msg": "未登录或登录已过期", "data": null, "requestId": "a1b2c3d4" }
```

---

### 12.2 看板数据

**POST** `/pm/board/counts` 接收 projectId、typeCode，返回状态编码到数量的映射，含历史状态。配置中未出现的状态追加到看板末尾。

**POST** `/pm/board/column` 与 **POST** `/pm/work-items/scroll` 接受下列结构。列表须省略 status，按创建时间和 ID 倒序。看板要求 status 和 query.typeCode，按更新时间和 ID 倒序。两者不支持自定义排序。

```json
{"query":{"projectId":"123","typeCode":"task"},"status":"open","limit":50}
```

返回 records、hasMore 和 nextCursor，不含正文。limit 默认为 50，范围 1–100。下一次原样携带 query 和 status，将 nextCursor 放入 cursor。多实例共享环境变量 PM_CURSOR_SECRET，缺省时重启需重新翻页。游标不提供快照隔离。集合筛选接受 1–100 项。

**GET** `/pm/meta/types/impact` 仅管理员可读，返回继承默认类型方案的项目数量。

活动新增可空 itemVersion、actionCode 和 requestKey。详情使用 activities/page，每页最多 100 条。

兼容接口每个配置状态最多取 50 条，完整数据使用分列接口。

**POST** `/pm/board`

**请求体：**

```json
{
  "projectId": "2073615378310627330",
  "typeCode": "task"
}
```

**响应 data：** `Map<string, PmWorkItem[]>`

Key 为 **工作流中的 statusCode**（按 `sortOrder` 排序），Value 为该状态下的事项列表。非固定 `open/in_progress/done` 四列，而是跟随项目类型的状态配置动态生成。

---

### 12.4 批量动作配置

Base path: `/pm/projects/{projectId}/batch-action-configs`

#### 12.4.1 配置列表

**GET** `/pm/projects/{projectId}/batch-action-configs`

返回已保存配置与默认值合并结果。动作编码：`UPDATE_FIELDS`、`TRANSITION`、`IMPORT`、`EXPORT`、`DELETE`、`COPY`。

**正常响应：**

```json
{
  "code": 0,
  "msg": null,
  "data": [
    {
      "actionCode": "UPDATE_FIELDS",
      "enabled": true,
      "maxItems": 100,
      "requireConfirm": false,
      "allowedRoles": ["admin", "user"],
      "fieldWhitelist": ["priority", "assignee_id", "module_id", "end_time"],
      "configured": false
    },
    {
      "actionCode": "DELETE",
      "enabled": false,
      "maxItems": 100,
      "requireConfirm": true,
      "allowedRoles": ["admin", "user"],
      "fieldWhitelist": null,
      "configured": false
    }
  ],
  "requestId": "a1b2c3d4"
}
```

**失败响应（无权限）：**

```json
{ "code": 20002, "msg": "项目不存在或无权访问", "data": null, "requestId": "a1b2c3d4" }
```

#### 12.4.2 保存配置

**POST** `/pm/projects/{projectId}/batch-action-configs`

仅平台管理员。请求体为单个配置对象：

```json
{
  "actionCode": "UPDATE_FIELDS",
  "enabled": true,
  "maxItems": 100,
  "requireConfirm": true,
  "allowedRoles": ["admin", "user"],
  "fieldWhitelist": ["priority", "assignee_id", "end_time"]
}
```

- `maxItems`：普通动作 1–1000，导入/导出 1–5000。
- `fieldWhitelist`：字段必须存在且 `batchEditable=1`。
- `allowedRoles`：仅支持 `admin` / `user`（项目级成员角色尚未建模）。

**失败响应（非管理员）：**

```json
{ "code": 11003, "msg": "需要管理员权限", "data": null, "requestId": "a1b2c3d4" }
```

**失败响应（字段不可批量编辑）：**

```json
{ "code": 21036, "msg": "字段不允许批量编辑: risk", "data": null, "requestId": "a1b2c3d4" }
```

---

## 13. 接口索引

| 模块 | 方法 | 路径 | 说明 |
|------|------|------|------|
| 健康 | GET | `/health/check` | 健康检查 |
| 项目 | POST | `/pm/projects/page` | 项目分页 |
| 项目 | POST | `/pm/projects/save` | 创建/更新项目 |
| 项目 | GET | `/pm/projects/{id}` | 项目详情 |
| 项目 | GET | `/pm/projects/{id}/access-context` | 项目租户上下文 |
| 项目 | POST | `/pm/projects/delete` | 删除项目 |
| 模块 | GET | `/pm/project-modules/tree` | 模块树 |
| 模块 | GET | `/pm/project-modules/flat` | 模块扁平列表 |
| 模块 | POST | `/pm/project-modules/save` | 保存模块 |
| 模块 | POST | `/pm/project-modules/delete` | 删除模块 |
| 事项 | POST | `/pm/work-items/page` | 事项分页查询 |
| 事项 | POST | `/pm/work-items/save` | 创建/更新事项 |
| 事项 | GET | `/pm/work-items/{id}` | 事项详情 |
| 事项 | POST | `/pm/work-items/delete` | 删除事项 |
| 事项 | POST | `/pm/work-items/{id}/transition` | 状态流转 |
| 事项 | POST | `/pm/work-items/links/save` | 添加关联 |
| 事项 | GET | `/pm/work-items/{id}/links` | 查询关联 |
| 事项 | GET | `/pm/work-items/{id}/activities` | 活动日志（全量，兼容） |
| 事项 | GET | `/pm/work-items/{id}/activities/page` | 活动日志分页 |
| 事项 | PATCH | `/pm/work-items/{id}/fields` | 单字段更新（乐观锁） |
| 事项 | POST | `/pm/work-items/batch-update` | 批量更新字段 |
| 事项 | POST | `/pm/work-items/batch-transition` | 批量状态流转 |
| 评论 | GET | `/pm/work-items/{id}/comments` | 评论列表 |
| 评论 | GET | `/pm/work-items/{id}/comments/count` | 评论数 |
| 评论 | POST | `/pm/work-items/comments/counts` | 批量评论数 |
| 评论 | POST | `/pm/work-items/comments/save` | 发表评论 |
| 评论 | POST | `/pm/work-items/comments/delete` | 删除评论 |
| IO | GET | `/pm/work-items/io/columns` | 导入导出列 |
| IO | POST | `/pm/work-items/io/import/template` | 导入模板下载 |
| IO | POST | `/pm/work-items/io/export` | 导出 Excel |
| IO | POST | `/pm/work-items/io/import/preview` | 导入预览 |
| IO | POST | `/pm/work-items/io/import` | 执行导入 |
| 字段 | POST | `/pm/fields/definitions/list` | 字段 Schema |
| 字段 | POST | `/pm/fields/definitions/catalog` | 字段目录 |
| 字段 | POST | `/pm/fields/definitions/available` | 可添加字段 |
| 字段 | GET | `/pm/fields/definitions/{id}` | 字段详情 |
| 字段 | POST | `/pm/fields/definitions/save` | 保存字段 |
| 字段 | POST | `/pm/fields/definitions/delete` | 删除字段 |
| 字段 | POST | `/pm/fields/definitions/add-to-type` | 绑定类型 |
| 字段 | POST | `/pm/fields/definitions/remove-from-type` | 解绑类型 |
| 字段 | GET | `/pm/fields/definitions/options` | 静态选项 |
| 字段 | GET | `/pm/fields/definitions/options/resolve` | 解析选项 |
| 字段 | POST | `/pm/fields/definitions/options/remote/preview` | 预览远程选项 |
| 布局 | POST | `/pm/fields/layout/get` | 获取布局 |
| 布局 | POST | `/pm/fields/layout/save` | 保存布局 |
| 工作流 | POST | `/pm/status/workflow/get` | 获取工作流 |
| 工作流 | POST | `/pm/status/workflow/options` | 状态选项 |
| 工作流 | POST | `/pm/status/workflow/allowed` | 允许流转 |
| 工作流 | POST | `/pm/status/workflow/post-function-meta` | 后置函数元数据 |
| 工作流 | POST | `/pm/status/workflow/transition-meta` | 流转校验元数据 |
| 工作流 | POST | `/pm/status/workflow/save` | 保存工作流 |
| 工作流 | POST | `/pm/status/workflow/toggle` | 启停流转方向 |
| 工作流 | POST | `/pm/status/workflow/reset` | 重置工作流 |
| 方案 | POST | `/pm/issue-type-schemes/export` | 导出类型方案 |
| 方案 | POST | `/pm/issue-type-schemes/export-project` | 导出项目方案 |
| 方案 | POST | `/pm/issue-type-schemes/preview` | 导入预览 |
| 方案 | POST | `/pm/issue-type-schemes/import` | 导入类型方案 |
| 方案 | POST | `/pm/issue-type-schemes/import-project` | 导入项目方案 |
| 视图 | POST | `/pm/views/save` | 保存视图 |
| 视图 | POST | `/pm/views/list` | 视图列表 |
| 视图 | POST | `/pm/views/delete` | 删除视图 |
| 元数据 | POST | `/pm/meta/types` | 事项类型列表 |
| 元数据 | POST | `/pm/meta/types/save` | 新建/更新事项类型 |
| 元数据 | POST | `/pm/meta/types/delete` | 删除事项类型 |
| 元数据 | GET | `/pm/meta/types/templates` | 内置类型模板 |
| 批量配置 | GET | `/pm/projects/{projectId}/batch-action-configs` | 批量动作配置列表 |
| 批量配置 | POST | `/pm/projects/{projectId}/batch-action-configs` | 保存批量动作配置 |
| 元数据 | POST | `/pm/meta/detail-tabs` | 详情 Tab 目录 |
| 元数据 | POST | `/pm/meta/features` | 事项类型功能目录 |
| 项目 | POST | `/pm/projects/issue-types/list` | 项目启用类型 |
| 项目 | POST | `/pm/projects/issue-types/save` | 保存项目类型 Scheme |
| 看板 | POST | `/pm/board` | 看板数据 |

---

## 14. 错误处理

业务失败时 HTTP 通常为 `200`（Security 层认证/授权失败为 `401`/`403`），body 示例：

```json
{
  "code": 20002,
  "msg": "项目不存在或无权访问",
  "data": null,
  "requestId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

| PM 常见 code | 含义 |
|--------------|------|
| 10002 | 请求参数错误 |
| 11001 | 未登录 |
| 11005 | 无权访问该租户 |
| 20001 | 项目不存在 |
| 20002 | 项目不存在或无权访问 |
| 20004 | 项目编码重复 |
| 21001 | 事项不存在 |
| 21012 | 状态流转不允许 |
| 21032 | 日期格式错误 |
| 21033 | 数据已被修改（版本冲突） |
| 21034 | 批量操作条数超过上限 |
| 21035 | 批量操作未启用 |
| 21036 | 字段不允许批量编辑 |
| 21037 | 批量操作不能跨项目 |
| 21038 | 内置事项类型不可删除 |
| 21039 | 事项类型模板不存在或不可用 |
| 22018 | 未知字段 |
| 22019 | 不支持的操作符 |

完整错误码定义见 [error-code-design.md](./error-code-design.md)。

前端 axios 拦截器在 `code !== 0` 时抛出 `ApiError`（含 `code` 与 `msg`）；`11001` 或 HTTP `401` 时自动跳转登录页。

```typescript
import { errorMessage, isApiError } from '@/shared/errors/apiError'
import { ResultCode } from '@/shared/errors/resultCode'

try {
  await pmProjectApi.getById(id)
} catch (e) {
  message.error(errorMessage(e))
}
```

---

## 15. 相关文档

| 文档 | 说明 |
|------|------|
| [pm-design.md](./pm-design.md) | PM 模块架构与领域设计 |
| [error-code-design.md](./error-code-design.md) | 全局错误码规范 |


## 全局设置 v1.28

平台管理员或当前租户有效 tenant_admin 使用 POST，路径中 fields 表示字段、statuses 表示状态，无查询参数。请求头 Authorization: Bearer {{token}}、Content-Type: application/json 必填，X-Tenant-Id: {{tenantId}} 可选，缺省沿用登录租户。X-Request-Id 可选，未提供时服务端生成。租户非法返回 HTTP 400，未登录 401，权限不足 403，未知定义 404。沿用统一异常映射，业务校验 HTTP 200 时仍需检查 code。

list 接收空对象，返回当前分类全部定义数组，客户端按名称过滤，每页 10 条。自定义项按 ID 降序，随后为系统项。id 为字符串，系统项以 system: 开头。system 是只读标识，author 是创建人，date 是 UTC 日期或 null，refs 是引用数。系统字段取注册表，系统状态按默认工作流状态名合并。系统类型还包括 MARKDOWN、STATUS、PRIORITY、MODULE、DATETIME、NUMBER。

save 新建省略 id，编辑必传字符串 id，返回字符串 ID。name 必填字符串，去首尾空白后 1–40 字，同租户同分类唯一。description 可选字符串，最多 200 字，默认空串。type 必填且编辑锁定。字段取 TEXT、TEXTAREA、SELECT、MULTI_SELECT、INTEGER、DECIMAL、DATE、USER、MULTI_USER，状态取 TODO、IN_PROGRESS、DONE。options 为字符串数组，两个列表类型必填、非空且选项不可重复，其余省略或空数组。10002 表示输入无效，10004 表示重名。

delete 仅需 id 字符串，成功返回 null。系统项禁止编辑或删除，引用中拒删。项目引用码采用 global_ 加定义 ID。

### POST /pm/global/fields/list · 查询字段

请求 `{}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":[{"id":"2136394215945621505","name":"交付结果","type":"SELECT","options":["通过","退回"],"description":"交付核对","system":false,"author":"陈思远","date":"2026-12-27","refs":0}],"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"无权访问","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/global/fields/save · 保存字段

请求 `{"name":"交付结果","type":"SELECT","options":["通过","退回"],"description":"交付核对"}`。编辑时增加 `"id":"{{globalFieldId}}"`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":"2136394215945621505","requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|name 为空|200|`{"code":10002,"msg":"名称必须为 1 至 40 个字符","data":null,"requestId":"pm-demo-01","success":false}`|
|重复提交同名记录|200|`{"code":10004,"msg":"名称已存在","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/global/fields/delete · 删除字段

请求 `{"id":"{{globalFieldId}}"}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|id 指向已引用定义|200|`{"code":10005,"msg":"已有引用，无法删除","data":null,"requestId":"pm-demo-01","success":false}`|
|id 指向已移除定义|404|`{"code":10003,"msg":"资源不存在","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/global/statuses/list · 查询状态

请求 `{}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":[{"id":"2136394215945621505","name":"待确认","type":"TODO","options":[],"description":"交付核对","system":false,"author":"陈思远","date":"2026-12-27","refs":0}],"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"无权访问","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/global/statuses/save · 保存状态

请求 `{"name":"待确认","type":"TODO","options":[],"description":"交付核对"}`。编辑时增加 `"id":"{{globalStatusId}}"`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":"2136394215945621505","requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|name 为空|200|`{"code":10002,"msg":"名称必须为 1 至 40 个字符","data":null,"requestId":"pm-demo-01","success":false}`|
|重复提交同名记录|200|`{"code":10004,"msg":"名称已存在","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/global/statuses/delete · 删除状态

请求 `{"id":"{{globalStatusId}}"}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|id 指向已引用定义|200|`{"code":10005,"msg":"已有引用，无法删除","data":null,"requestId":"pm-demo-01","success":false}`|
|id 指向已移除定义|404|`{"code":10003,"msg":"资源不存在","data":null,"requestId":"pm-demo-01","success":false}`|


## 项目绑定 v1.30

POST /pm/project-bindings/{kind}/{operation}，kind 为 fields 或 statuses，无查询参数。Authorization: Bearer {{token}}、Content-Type: application/json 必填，X-Tenant-Id: {{tenantId}} 可选，默认登录租户，须与项目一致。X-Request-Id 可选，省略时自动生成。需有项目访问权，且为平台管理员、有效租户管理员、项目创建者或项目 admin/owner。

JSON 必填 projectId（十进制雪花 ID 字符串）和 typeCode（项目已启用的非空事项类型编码）。list 返回当前租户自定义项，unavailable 为 null、已绑定或同名冲突。bind、unbind 还需正整数 ID 字符串 definitionId。仅状态 bind 必填 fromStatus、toStatus，取当前流程中两个不同状态编码。保留原方向并增加两个方向。字段复用本项目第一次绑定的快照，候选显示快照名称、描述及列表选项，快照名或现名冲突均禁选。全局 list 的 refs 为数字。

400 表示缺少项目或类型，401 表示未登录，403 表示无管理权限，404 表示定义不在当前租户或分类中。HTTP 200 时检查 code，10002 表示禁用类型、重复绑定、同名、非法方向、存量数据或规则依赖等业务校验失败。

### POST /pm/project-bindings/fields/list · 查询字段

请求 `{"projectId":"{{projectId}}","typeCode":"task"}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":[{"id":"2136394215945621505","name":"交付结果","type":"SELECT","description":"交付核对","options":["内部","外部"],"unavailable":null}],"requestId":"pm-demo-01","success":true}`|
|typeCode 为空|400|`{"code":20006,"msg":"projectId 与 typeCode 不能为空","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"请联系项目管理员绑定","data":null,"requestId":"pm-demo-01","success":false}`|
|typeCode=missing|200|`{"code":10002,"msg":"项目未启用该事项类型","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/project-bindings/fields/bind · 绑定字段

请求 `{"projectId":"{{projectId}}","typeCode":"task","definitionId":"{{globalFieldId}}"}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|typeCode 为空|400|`{"code":20006,"msg":"projectId 与 typeCode 不能为空","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"请联系项目管理员绑定","data":null,"requestId":"pm-demo-01","success":false}`|
|typeCode=missing|200|`{"code":10002,"msg":"项目未启用该事项类型","data":null,"requestId":"pm-demo-01","success":false}`|
|definitionId 指向异租户|404|`{"code":10003,"msg":"资源不存在","data":null,"requestId":"pm-demo-01","success":false}`|
|重复绑定|200|`{"code":10002,"msg":"字段已绑定","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/project-bindings/fields/unbind · 解除字段

请求 `{"projectId":"{{projectId}}","typeCode":"task","definitionId":"{{globalFieldId}}"}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|typeCode 为空|400|`{"code":20006,"msg":"projectId 与 typeCode 不能为空","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"请联系项目管理员绑定","data":null,"requestId":"pm-demo-01","success":false}`|
|typeCode=missing|200|`{"code":10002,"msg":"项目未启用该事项类型","data":null,"requestId":"pm-demo-01","success":false}`|
|definitionId 指向异租户|404|`{"code":10003,"msg":"资源不存在","data":null,"requestId":"pm-demo-01","success":false}`|
|存在依赖|200|`{"code":10002,"msg":"已有工作项填写该字段，请先处理已有数据","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/project-bindings/statuses/list · 查询状态

请求 `{"projectId":"{{projectId}}","typeCode":"task"}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":[{"id":"2136394215945621505","name":"待确认","type":"IN_PROGRESS","description":"交付核对","options":[],"unavailable":null}],"requestId":"pm-demo-01","success":true}`|
|typeCode 为空|400|`{"code":20006,"msg":"projectId 与 typeCode 不能为空","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"请联系项目管理员绑定","data":null,"requestId":"pm-demo-01","success":false}`|
|typeCode=missing|200|`{"code":10002,"msg":"项目未启用该事项类型","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/project-bindings/statuses/bind · 绑定状态

请求 `{"projectId":"{{projectId}}","typeCode":"task","definitionId":"{{globalStatusId}}","fromStatus":"open","toStatus":"done"}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|typeCode 为空|400|`{"code":20006,"msg":"projectId 与 typeCode 不能为空","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"请联系项目管理员绑定","data":null,"requestId":"pm-demo-01","success":false}`|
|typeCode=missing|200|`{"code":10002,"msg":"项目未启用该事项类型","data":null,"requestId":"pm-demo-01","success":false}`|
|definitionId 指向异租户|404|`{"code":10003,"msg":"资源不存在","data":null,"requestId":"pm-demo-01","success":false}`|
|重复绑定|200|`{"code":10002,"msg":"状态已绑定","data":null,"requestId":"pm-demo-01","success":false}`|

### POST /pm/project-bindings/statuses/unbind · 解除状态

请求 `{"projectId":"{{projectId}}","typeCode":"task","definitionId":"{{globalStatusId}}"}`。

|场景与输入（其余同上）|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|typeCode 为空|400|`{"code":20006,"msg":"projectId 与 typeCode 不能为空","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|普通成员 token|403|`{"code":11002,"msg":"请联系项目管理员绑定","data":null,"requestId":"pm-demo-01","success":false}`|
|typeCode=missing|200|`{"code":10002,"msg":"项目未启用该事项类型","data":null,"requestId":"pm-demo-01","success":false}`|
|definitionId 指向异租户|404|`{"code":10003,"msg":"资源不存在","data":null,"requestId":"pm-demo-01","success":false}`|
|存在依赖|200|`{"code":10002,"msg":"该状态存在其他流转依赖，请先调整工作流","data":null,"requestId":"pm-demo-01","success":false}`|

### 既有项目配置接口保护

项目字段 definitions/available 过滤 global_ 加数字编码。definitions/save、delete、add-to-type、remove-from-type 禁止直接维护该编码。项目工作流 workflow/save、reset 禁止覆盖已绑定状态，save 也禁止伪造此编码。方向开关仍可用。沿用原接口鉴权和请求格式。

#### POST /pm/fields/definitions/available · 可添加项目字段

需有项目访问权。请求头同项目绑定，除 delete 外无查询参数。projectId、typeCode 必填，分别为项目 ID 字符串和非空事项类型编码。返回未加入当前类型的项目自定义字段，过滤 global_ 加数字编码。 请求 `{"projectId":"{{projectId}}","typeCode":"task"}`。

|场景与输入|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":[],"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|不可访问的项目|403|`{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-demo-01","success":false}`|

#### POST /pm/fields/definitions/save · 保存项目字段

需有项目访问权。请求头同项目绑定，除 delete 外无查询参数。definition 必填，projectId 为项目 ID 字符串，fieldName、fieldKey、fieldType 为非空字符串，applicableTypes 为非空类型编码数组。普通字段示例使用 TEXT，返回字段 ID。禁止通过普通字段接口修改 global_ 加数字编码的绑定副本。 请求 `{"definition":{"projectId":"{{projectId}}","fieldKey":"acceptance","fieldName":"验收结果","fieldType":"TEXT","applicableTypes":["task"]}}`。

|场景与输入|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":"2136394215945621505","requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|不可访问的项目|403|`{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|fieldKey=global_1|200|`{"code":10002,"msg":"请通过全局字段绑定入口维护","data":null,"requestId":"pm-demo-01","success":false}`|

#### POST /pm/fields/definitions/add-to-type · 添加到类型

需有项目访问权。请求头同项目绑定，除 delete 外无查询参数。projectId、typeCode 必填，分别为项目 ID 字符串和非空事项类型编码。fieldId 必填，使用项目字段 ID 字符串。禁止通过普通字段接口修改 global_ 加数字编码的绑定副本。 请求 `{"projectId":"{{projectId}}","typeCode":"task","fieldId":"{{fieldId}}"}`。

|场景与输入|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|不可访问的项目|403|`{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|指定绑定副本 ID|200|`{"code":10002,"msg":"请通过全局字段绑定入口维护","data":null,"requestId":"pm-demo-01","success":false}`|

#### POST /pm/fields/definitions/remove-from-type · 从类型移除

需有项目访问权。请求头同项目绑定，除 delete 外无查询参数。projectId、typeCode 必填，分别为项目 ID 字符串和非空事项类型编码。fieldId 必填，使用项目字段 ID 字符串。禁止通过普通字段接口修改 global_ 加数字编码的绑定副本。 请求 `{"projectId":"{{projectId}}","typeCode":"task","fieldId":"{{fieldId}}"}`。

|场景与输入|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|不可访问的项目|403|`{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|指定绑定副本 ID|200|`{"code":10002,"msg":"请通过全局字段绑定入口维护","data":null,"requestId":"pm-demo-01","success":false}`|

#### POST /pm/fields/definitions/delete?id={{fieldId}} · 删除项目字段

需有项目访问权。请求头同项目绑定，除 delete 外无查询参数。必填查询参数 id 为项目字段的十进制 ID 字符串。禁止通过普通字段接口修改 global_ 加数字编码的绑定副本。 请求 `{}`。

|场景与输入|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|不可访问的项目|403|`{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|指定绑定副本 ID|200|`{"code":10002,"msg":"请通过全局字段绑定入口维护","data":null,"requestId":"pm-demo-01","success":false}`|

#### POST /pm/status/workflow/save · 保存项目流程

需有项目访问权。请求头同项目绑定，除 delete 外无查询参数。projectId、typeCode 必填，分别为项目 ID 字符串和非空事项类型编码。statuses 为非空状态数组，statusCode 和 statusName 非空，isInitial、isFinal 为 0 或 1，仅一个初始状态。transitions 为方向数组，toStatus 指向其他已有状态。存在绑定时禁止覆盖工作流。 请求 `{"projectId":"{{projectId}}","typeCode":"task","statuses":[{"statusCode":"open","statusName":"待处理","isInitial":1,"isFinal":0,"transitions":[{"id":"finish","name":"完成","toStatus":"done"}]},{"statusCode":"done","statusName":"已完成","isInitial":0,"isFinal":1,"transitions":[]}]}`。

|场景与输入|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|不可访问的项目|403|`{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|已绑定状态|200|`{"code":10002,"msg":"请先通过绑定入口解除全局状态","data":null,"requestId":"pm-demo-01","success":false}`|

#### POST /pm/status/workflow/reset · 重置项目流程

需有项目访问权。请求头同项目绑定，除 delete 外无查询参数。projectId、typeCode 必填，分别为项目 ID 字符串和非空事项类型编码。存在绑定时禁止覆盖工作流。 请求 `{"projectId":"{{projectId}}","typeCode":"task"}`。

|场景与输入|HTTP|完整响应|
|---|---|---|
|成功|200|`{"code":0,"msg":null,"data":null,"requestId":"pm-demo-01","success":true}`|
|X-Tenant-Id=invalid|400|`{"code":11006,"msg":"无效的租户 ID","data":null,"requestId":"pm-demo-01","success":false}`|
|缺少 Authorization|401|`{"code":11001,"msg":"未登录或登录已过期","data":null,"requestId":"pm-demo-01","success":false}`|
|不可访问的项目|403|`{"code":20002,"msg":"项目不存在或无权访问","data":null,"requestId":"pm-demo-01","success":false}`|
|已绑定状态|200|`{"code":10002,"msg":"请先通过绑定入口解除全局状态","data":null,"requestId":"pm-demo-01","success":false}`|

## PM 自动化规则（v1.31）

所有接口为 POST /pm/automation/{path}，JSON 请求。Authorization、X-Tenant-Id 与项目配置保持一致。读使用项目访问权限；写需要平台管理员、项目创建者、项目 admin/owner 或有效租户管理员。ID 一律十进制字符串，版本可传数字或数字字符串。

| Path | 请求字段（均含 projectId） | 成功 data |
|---|---|---|
| meta | — | writable、currentUserId、types[{code,name,fields[{key,label,type,writable}],statuses[{value,label}]}]、users[{value,label}] |
| rules/page | pageNo=1, pageSize=10 (1–100), keyword, status, trigger, typeCode | records、total、current、size、writable；记录含 id/name/status/config/version/ownerId/ownerName/updateTime/revision/hasDraftChanges/publishedConfig/lastStatus/lastTime |
| rules/save-draft | id 和 version（编辑必填）、ownerId（可选）、config | 规则 ID |
| rules/validate | config | null（无写入） |
| rules/publish | id/version（更新必填）、ownerId、config | 规则 ID；新增/草稿启用，已停用保持停用 |
| rules/toggle | id、version、enabled | null；未发布不能启用；启停使 generation 变化 |
| rules/copy | id | 新草稿 ID |
| rules/archive | id、version | null；已启用规则需先停用，保留日志 |
| rules/dry-run | itemId、config | matched、actions、message（仅当前工作项条件，不模拟过去的触发变化，不写入） |
| runs/page | pageNo/pageSize、keyword、status、trigger、ruleId、days=7（7/30/90） | records、total、current、size、writable |
| runs/detail | id | 运行记录、actionTypes、steps[{stepNo,attempt,actionType,status,result,durationMs,createTime}] |
| runs/retry | id | null；只有可重试失败/部分成功且 generation 一致、规则仍启用才可重试 |

规则状态 draft/enabled/disabled/archived；默认排除 archived，status=all 查询全部。运行状态 queued/running/success/skipped/failed/partial。运行记录含 id/ruleId/itemId/ruleName/revision/triggerType/typeCode/publisherId/publisherName/actorId/status/result/conditionStatus/eventId/itemKey/nextStep/attempts/canRetry/durationMs/createTime/updateTime；canRetry 是布尔或 0/1。

发布示例：

```json
{
  "projectId": "9001",
  "config": {
    "name": "创建任务后提升优先级",
    "description": "仅在标题符合条件时执行",
    "types": ["task"], "trigger": "created", "triggerField": "priority",
    "from": "", "to": "", "logic": "AND",
    "conditions": [{"field":"title","op":"contains","value":"交付"}],
    "actions": [{"type":"field","field":"priority","value":"high"}]
  }
}
```

created/field/status 分别表示创建、指定字段变化、状态变化；status 支持空 from（任意）以及必填 to。条件 AND/OR、eq/ne/contains/empty/notempty，动作 assign（值为有效租户成员 ID）、field（白名单字段及值）、transition（目标状态编码）、notify（assignee/reporter 或有效成员 ID，仅站内信）。规则名 1–80 Unicode 字符、描述 ≤500、条件 ≤20、动作 1–5（草稿可不完整），禁止控制字符，禁止使用任意脚本、SQL、URL。字段/状态按项目实际绑定校验，执行使用已有工作项接口与乐观锁。

成功：`{"code":0,"msg":null,"data":"2137184239523983362"}`。业务校验失败：`{"code":10002,"msg":"规则名称必填，最多80字符且不能含控制字符","data":null}`。无权限沿用项目/租户权限错误（HTTP 403 或业务 code，未登录 HTTP 401）。失效版本、跨项目 ID、不可重试、非法字段均拒绝，不改变已生效版本。配置修改审计复用 sys_oper_log，执行步骤独立记录。已发布规则列表展示在线版本配置；config 为草稿，publishedConfig 为不可变在线版本。自动化动作的隐式指派及流转通知不外发；显式 notify 在站内通道未启用时失败并可重试。
