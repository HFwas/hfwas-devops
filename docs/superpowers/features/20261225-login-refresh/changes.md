# 登录页实施记录

> 日期：2026-12-25
> 版本：v0.3

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-25 | 初版：登录页实施记录 |
| v0.2 | 2026-12-25 | 补充帮助遮罩对齐与回归验证 |
| v0.3 | 2026-12-25 | 记录实际画板对照与实施偏差 |

---

## 计划与映射

冻结 v0.1，A2，见 prototype/README.md。设计 §1 P01 /login → frontend/src/Login.tsx 与 LoginArtwork.tsx，复用 Input、Label、Button 及主题。§2 O01 → Login.tsx，复用 Dialog 与 Lucide。保留原认证、会话和 next 行为。§3 新增 frontend/e2e/login.mjs 执行浏览器验证。仅改登录页，无后端变更。

## 偏差与校验结果

已按上述映射实施。原型与应用截图分别位于 prototype/shots 和 frontend/test-results/login，文件名前缀均为 01-login-。同一 Chrome，桌面 1440×900、手机 390×844，均以 2 倍输出。

| 画板 | 分类及原因 | 处理与验证 |
|---|---|---|
| default、empty、dark | 实现漂移，混用 px 和 rem 断点导致桌面表单过窄 | 统一 rem，自动断言表单 360、插画 384，亮暗复核通过 |
| mobile | 环境差异，系统字体和行高 | 390 宽无横向溢出，单栏可用 |
| invalid、long、visible | 组件差异，焦点环与 Lucide 图标 | 使用共享组件，首错聚焦、值保留验证通过 |
| error、forbidden、loading | 数据差异，保留密码空格、焦点 | 模拟 401、403、延迟响应与重复提交通过 |
| help | 实现漂移，遮罩过深 | 已修复。保留共享关闭按钮和 Esc，焦点回到触发入口 |
| success | 设计约定，原型仅演示成功文案 | 实际后端登录进入 /workbench，模拟站内及站外 next 验证通过 |

未修改冻结画面。上述差异已关闭。

对比帮助画板发现共享遮罩黑色 40% 过深。在 frontend/src/components/ui/dialog.tsx 增加可选 overlayClassName，登录页传入前景色 26%，保留其他页面默认值。

## 校验结果

通过。独立复核确认冻结 SHA-256 一致，T1–T6 及 Dialog 默认样式单测通过。11 个登录页状态 RGB 平均绝对差为 1.20–1.90/255，成功态按契约验证真实工作台。帮助画板使用已填示例账号，与空表单背景不同。无遗漏或未关闭差异。npm run build 成功，npm test 328 通过、1 跳过。
