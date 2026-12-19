# 本地登录测试

> 日期：2026-12-15
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-15 | 初版：本地登录测试 |
| v0.2 | 2026-12-15 | 关联自动化与实测步骤 |

---

## 手工与集成验证

|编号|前置|步骤及输入|预期|
|---|---|---|---|
|01|前端启动|访问受保护页，空提交|显示登录页并提示账号|
|02|后端启动且初始化管理员|错误密码再正确密码登录，刷新 me|先拒绝后成功且保持身份|
|03|已登录|切换无权租户，注销后重放令牌|两次均拒绝|
|04|已部署|访问 Pod 日志与终端，匿名再授权|仅授权可用|
|05|本地工具可用|执行 Compose config、Helm template，检查依赖|无两个组件|
|06|源码依赖就绪|运行 Maven test、npm test 和 build|无失败|
|07|前端启动|按原型 README 各状态对照截图|符合 A2 契约|

## 自动化位置

02、03 登录与令牌轮换及注销使用 backend/server/src/test/java/com/hfwas/devops/LocalLoginTest.java::loginRotateAndRevoke；审计失败路径用 LoginLogServiceTest.java::recordsFailureWithoutPassword。04 使用 ContainerWsAuthInterceptorTest，真实集群需另验。07 成功以跳转为准，确认清空仅属演示。
