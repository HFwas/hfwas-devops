# 登录原型评审

> 日期：2026-12-25
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-25 | 初版：登录原型评审 |
| v0.2 | 2026-12-25 | 记录用户确认及原型冻结依据 |

---

原型 v0.1 已冻结，文档版本单独管理。双击 index.html，路由 #/login 对应 /login。此页离线模拟，不发送或保存输入，请使用示例账号。输入任意非空示例账号与密码后可体验成功反馈。

## 画板

P01_Login_Desktop，1440×900 @2x。文件名 shots/01-login-状态.png。使用 index.html?state=error&capture=1#/login 等形式。O01_Help_Dialog 使用 overlay=help。另附 390×844 @2x 手机截图。

- [default](shots/01-login-default.png) · state=default
- [empty](shots/01-login-empty.png) · state=empty
- [loading](shots/01-login-loading.png) · state=loading
- [error](shots/01-login-error.png) · state=error
- [forbidden](shots/01-login-forbidden.png) · state=forbidden
- [invalid](shots/01-login-invalid.png) · state=invalid
- [long](shots/01-login-long.png) · state=long
- [visible](shots/01-login-visible.png) · state=visible
- [success](shots/01-login-success.png) · state=success

- [暗色](shots/01-login-dark.png) · theme=dark
- [帮助](shots/01-login-help.png) · overlay=help
- [手机](shots/01-login-mobile.png) · 390px

仓库根执行 `node docs/superpowers/features/20261225-login-refresh/prototype/capture.cjs`，需 frontend 已安装 Playwright 且本机有 Chrome。

## 评审记录

| 版本 | 日期 | 评审人 | 结论 | 冻结提交 | 备注 |
|---|---|---|---|---|---|
| v0.1 | 2026-12-25 | 产品、前端、测试待评审 | 待确认 | 未冻结 | 已完成浏览器自测 |
| v0.1 | 2026-12-25 | 用户确认实施，Codex 核对前端和测试清单 | 通过 | 未提交，采用文件摘要 | index.html SHA-256 0c8dabfa1436d4b9a2b20236c4a0f7875f8aceb104822064647c2ae87250b535 |
