# 登录页原型规格

> 日期：2026-12-25
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-25 | 初版：登录页原型规格 |

---

P01_Login_Desktop 对应 /login，原型 #/login。1440×900 @2x，面板宽 856，右侧表单宽 360。768px 以下单栏。使用 default.css 语义色、系统字体，面板圆角 16px。

AC1 品牌与帮助在顶部，标题、插画与表单居中。AC2 空表单提交聚焦首个错误，密码开关不提交，登录中禁用提交。AC3 O01_Help_Dialog 通过右上角或忘记密码打开，Esc 退出。原型只模拟成功提示，真实应用跳转。AC4 失败原位重试，支持 theme=dark。状态为 default、empty、loading、error、forbidden、invalid、long、visible、success。大数据边界以超长输入覆盖，无删除操作。
