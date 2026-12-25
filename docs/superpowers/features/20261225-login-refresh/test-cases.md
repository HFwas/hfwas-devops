# 登录页验收用例

> 日期：2026-12-25
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-25 | 初版：登录页验收用例 |
| v0.2 | 2026-12-25 | 补充帮助遮罩对齐与回归验证 |

---

前置条件为 frontend 已安装依赖及 Chrome。进入 frontend 后执行 node e2e/login.mjs，启用独立 Vite 临时端口、无会话浏览器，模拟登录接口。以下用例对应 e2e/login.mjs 中同名函数。

| 编号 | 自动化位置 | 操作与输入 | 预期 |
|---|---|---|---|
| T1 | e2e/login.mjs::layout | 1440 桌面亮暗及 390 手机访问 /login | 亮暗切换正确，手机隐藏插画，无横向滚动 |
| T2 | e2e/login.mjs::validate | 空表单、105 字、100 字账号与空白密码提交 | 聚焦首错且无请求，100 字允许 |
| T3 | e2e/login.mjs::controls | 填入示例密码，切换两次显隐，分别打开帮助和忘记密码，Esc 与知道了退出 | 值保留、焦点返回、无请求 |
| T4 | e2e/login.mjs::authenticate | 账号带空格，密码保留空格，Enter 提交后重复提交，模拟 401、403 并重试 | 请求仅一次，错误可读，修改清除，恢复按钮 |
| T5 | e2e/login.mjs::redirect | 成功响应，分别传站内 next 及 //example.org | 保存令牌，站内返回，外部目标回工作台 |
| T6 | 手工 | 启动本地环境，在隔离浏览器使用本地账号登录并查看工作台 | 真服务登录成功且显示工作台，不保存含密码画板 |

截图存储在 frontend/test-results/login，按 prototype/shots 同名对照，成功态以实际导航为准。

T3 补充核对帮助遮罩使用前景色 26%，关闭后无残留。共享组件默认行为由 frontend/src/components/ui/dialog.test.tsx::uses the kite surface tokens 验证。
