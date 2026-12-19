# 本地认证变更

> 日期：2026-12-16
> 版本：v0.4

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-15 | 初版：本地认证变更 |
| v0.2 | 2026-12-15 | 记录实现、UI 和验证进度 |
| v0.3 | 2026-12-16 | 补充会话撤销修复、截图差异与独立复核 |
| v0.4 | 2026-12-16 | 记录独立复验和全量测试结果 |

---

## 计划

- 设计 §2–3，backend/server、user-core、db-migration 及数据库与接口文档，恢复认证和登录审计。
- §2，prototype/index.html → /login → frontend/src/Login.tsx → Card、Label、Input、Button。修改启动、路由、请求、WebSocket 和代理。
- §1，deploy、脚本与运维指南清理两个组件。

## 校验结果

2026-12-16 独立复验通过（源码与自动化范围）。Maven 全量 BUILD SUCCESS，包括 LocalLoginTest、5 项 Flyway 与 4 项容器 WebSocket 测试。前端构建成功，86 个测试文件，376 通过，1 跳过。Chrome 对照 9 张截图。Compose config、前后端 Desktop Helm lint/template 和迁移检查通过。4 个接口的 Markdown 与 Postman 示例一致。未实测部署后 Pod 日志和终端。

首次独立复核未通过。旧实现依赖 Spring 自动擦除的 credentials，导致切换和注销无法读取 jti。现由 AuthUserPrincipal 传递会话编号，并新增非成员租户拒绝断言。复核还发现长账号场景保留过期提示，已在输入时清除，重截画板。

## 实施与偏差

LocalSessions 使用 HS256 和 MySQL 会话表，LocalJwtAuthConverter 加载本地用户。V7 清理审计事件列，保留 LDAP 连接器共用的 external_id 与 connector_id。登录仅发令牌，刷新后原有 me 获取资料。前端通过 shared/session、stores/auth 维护会话，Nginx 接管 /api/ 与 Upgrade。Compose、Helm、CI、启动脚本、README 及产品接口和字典已更新。

使用 Chrome 验证构建后的 /login，actual 下为 1440×900 @2x。错误和禁止状态使用模拟 HTTP 响应，成功直接回跳，不额外等待。未在实际集群卸载。

## 真实画面对照

|状态|实现与原型对照|分类与处理|
|---|---|---|
|default、empty、dark|居中卡片，品牌、标题、账号、密码、提交顺序一致|共享主题蓝色、卡片阴影及行高有差异，沿用应用主题|
|invalid、long、large|缺失项聚焦，重新输入清错，长文本在输入框滚动|焦点环由 Input 提供|
|loading、error、forbidden|模拟网络等待、401、403，按钮禁用，反馈位一致|真实输入展示掩码，禁用透明度取共享 Button|
|success|通过 Chrome 检查 /workbench 地址跳转|即时跳转，无额外停留画面；后续工作台数据未在预览服务联调|
|confirm|仅原型清空演示数据|不属于生产界面|

独立复核使用实际工作区 diff，排除已有全局错误码与镜像脚本修改。产品入口文档、旧迁移方案状态、CI 与部署工具一并清理。AUTH_ADMIN_PASSWORD 仅空库初始化时使用。Windows 测试 PATH 临时指向真实 Python 解释器和 Git 的 echo.exe，不修改系统 PATH。
