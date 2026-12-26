# 工作项列表 test-cases

> 日期：2026-12-26
> 版本：v0.3

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-26 | 冻结 v1.25 后首版 |
| v0.2 | 2026-12-26 | 增加成员 ID 精度和失败画板检查 |
| v0.3 | 2026-12-26 | 增加真实后端联调与隔离分页验证 |

---

## 验收

前置为 frontend 已安装依赖，Vitest 使用页面夹具，Chrome 使用本地 Vite 和拦截 API 的确定数据。页面测试路径为 src/modules/pm/pages/WorkItemListPage.test.tsx。

| 编号 | 输入与操作 | 预期 | 自动化 |
|---|---|---|---|
| T1 | 默认页打开保存视图旧链接 | 无保存、显示、排序和密度入口，无保存请求 | WorkItemListPage.test.tsx::removesListActions |
| T2 | 输入登录并回车，另按编号搜索 | 输入不立即提交，提交查询指定范围并回首页 | WorkItemListPage.test.tsx::searchWritesUrl、e2e/pm-list-toolbar.mjs::search |
| T3 | 添加空条件、提交、删除并取消 | 阻止缺值，草稿不改变结果，无分组 | WorkItemListPage.test.tsx::validatesDraft |
| T4 | URL 状态属于 open，应用过滤 | AND 查询、条件标签及数量正确 | WorkItemListPage.test.tsx::appliesFilter |
| T5 | 50 行滚动、翻页，列筛选叠加及清除 | 表头、全选、分页不动，列与草稿相交，选择重置 | e2e/pm-list-toolbar.mjs::list |
| T6 | 选项搜无匹配、状态多选、日期跨月逆选 | 空提示、确认、闭区间排序，取消还原 | e2e/pm-list-toolbar.mjs::values |
| T7 | 403、空、失败和加载 | 无越权、空态可清空、请求失败可重试、加载保留表头 | WorkItemListPage.test.tsx::forbiddenState、emptyAndErrorStates、加载态保留表头与 8 行骨架 |
| T8 | 1440×900 @2x 逐状态比对 | A2 固定区域、控件和流程一致，偏差登记 | e2e/pm-list-toolbar.mjs::screens，手工对照统一 shots/list-*.png |
| T9 | 负责人姓名片段和 19 位 ID，单选、多选和搜索 | 用户 ID 无精度损失 | src/modules/pm/utils/querySpec.test.ts::preservesMemberIds |
| T10 | 接口 500 和批量删除确认 | 等待列表错误区域就绪，删除只打开批量确认，不执行 | e2e/pm-list-toolbar.mjs::screens |
| T11 | 真实登录 kokoko，需求切全部，搜 KOKO-1、标题空空，分别清空，再筛高、中、叠加待处理、清空并切测试用例 | 依次为 0、2、1、2、1、2、0、2、2、2、1 条，核对页面与接口编号 | 手工 Chrome，Network 查看 work-items/page |
| T12 | 独立 Spring Boot 与 MySQL 8，PMQA 任务 1–26，偶数高、奇数中，截止 2026 年 12 月对应日中午。翻页、改每页 50 条、滚动 450px、筛高并加 2–10 日区间 | 前两页各 10 条不重复，表头分页固定，高 13 条，预计和应用均为 2、4、6、8、10 共 5 条 | 手工 Chrome，核对 DOM 坐标、页面编号与 Network 响应 |
