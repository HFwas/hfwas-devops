# 项目设置 · 项目绑定测试用例

> 日期：2026-12-27
> 版本：v0.3

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-27 | 初版，记录项目绑定测试用例 |
| v0.2 | 2026-12-27 | 加入引用数的 JSON 数字类型断言 |
| v0.3 | 2026-12-27 | 补充改名、快照冲突和方向开关回归 |

---

## 后端
前置为 MySQL 8 Testcontainers，运行 mvn -B -f backend/pom.xml -pl server -am -Dtest=PmProjectBindingTest,PmGlobalDefinitionTest,PmFieldBindingTest,PmWorkflowToggleTest -Dsurefire.failIfNoSpecifiedTests=false test。

|编号|前置、步骤与输入|预期|自动化|
|---|---|---|---|
|B1|项目管理员新建列表字段并绑定 task、bug，重复绑定，逐一解除|默认新建可见，列表搜索关闭，选项保留，引用为 JSON 数字 2→1→0，重复与存量数据拦截|PmProjectBindingTest.java::fields|
|B2|在默认工作流新增节点，验证同端点、状态占用、额外方向，解除|拒绝非法方向或占用，保留原路径，解除后引用归零|PmProjectBindingTest.java::statuses|
|B3|请求异租户定义、未知类型、普通成员及项目管理员请求|隔离并拒绝越权，项目管理员可读取候选|PmProjectBindingTest.java::access|

## 前端
B4：安装依赖并运行 node e2e/pm-binding.mjs。pm-binding.mjs::exercise 用可控接口逐页检查默认、选择、空、加载、失败、权限、未选、密集、长名称、暗色、绑定、解除和受阻，对照画板 131–156。

B5：手工在 localhost:5173 使用独立测试定义，从项目任务字段配置与工作流完成选择、保存、刷新、核对引用数为 JSON 数字 1→0、解除，清理测试定义。保留原工作项和配置。

## 补充回归
B6：PmProjectBindingTest.java::snapshot。先绑定 task，再修改全局名称、描述和选项，检查 bug 候选保持原快照。在 bug 增加与快照同名字段，应显示同名冲突并拒绝提交。

B7：StatusDefinitionServiceTest.java::toggleDirection、reloadSavedDirection。使用模拟工作流暂停和恢复方向，校验重复方向、最后出口和保存后重读。运行 mvn -B -f backend/pom.xml -pl pm-core -am test。
