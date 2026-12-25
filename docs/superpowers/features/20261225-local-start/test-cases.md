# 本地启动检查

> 日期：2026-12-25
> 版本：v0.1

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-25 | 初版：本地启动检查 |

---

从仓库根手工验证，前提为 JDK 21、Maven、Node、npm 与 Docker 可用。

- T1 执行 bash -n scripts/start-local.sh 及脚本 --help，均应成功。
- T2 设置 FRONTEND_PORT=0 启动，应拒绝且不创建容器。
- T3 执行 ./scripts/start-local.sh，访问输出的首页和 /api/health/ready，预期 200 和 UP。
- T4 在 T3 就绪后按 Ctrl+C，确认应用端口释放，容器移除，卷保留。
- T5 默认空用户库启动后，以 admin 和首次生成的口令 POST /api/user/auth/login，应取得令牌。
