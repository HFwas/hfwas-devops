# 事项字段配置实施

> 日期：2026-12-26
> 版本：v0.7

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v0.1 | 2026-12-26 | 初版：事项字段配置实施 |
| v0.2 | 2026-12-26 | 登记真实页面验收差异 |
| v0.3 | 2026-12-26 | 加入即时开关 |
| v0.4 | 2026-12-26 | 补充 WorkItemRequiredTest 校验新建系统字段 |
| v0.5 | 2026-12-26 | 记录 v1.18 校验及独立复核 |
| v0.6 | 2026-12-26 | 四列开关实施 |
| v0.7 | 2026-12-26 | 记录 v1.19 独立校验 |

---

P08 → /pm/projects/:projectId/settings/fields/:typeCode → SettingsPage、FieldSettings，复用 DataTable、Select、Button、Input、Dialog、Checkbox。前端类型保留字符串 ID。服务端 FieldDefinitionService 和 FieldLayoutService 对应设计的数据边界。同时调整 PmFieldDefinitionController 新建字段参数校验和 FieldDefinitionService 的 addToType、removeFromType 项目、类型及字段 ID 校验，说明数据字典 applicable_types 空数组含义。同步 PM API Markdown 和 Postman、PmFieldBindingTest。
## 校验结果

### v1.19
独立复核通过，原型哈希一致，15 态沿用 v1.18 共享组件差异。前端构建通过，335 项通过、1 项既有跳过，PM 核心 69 项与 MySQL 8 集成 1 项通过。Chrome 受控响应验证开关、刷新、失败、列表表头、检索请求和新建联动。真实项目只读验证 11 行 44 个开关，1024 宽表内滚动 60px。首次人员检索测试发现数字 ID 变为字符串，修正为安全整数沿用数字，超长 ID 使用字符串。编号保留详情链接以支持关闭标题。未修改用户项目数据。

### v1.18
通过。独立复核覆盖 15 态、MySQL 8 集成 1 项、PM 核心 69 项及两组 Chrome 脚本。前端 build 通过，334 项通过、1 项既有跳过。浏览器使用受控响应测试开关、刷新、保存失败及表单禁用。数据库写入使用 Testcontainers。实际类型由入口决定，类型开关锁定，状态由工作流初始化，表单只读展示。沿用共享 Switch 样式。复核发现的两处相对链接已修正。

### v1.17
独立复核通过。前端构建通过，334 通过、1 既有跳过。PM 核心 68 通过，MySQL 8 PmFieldBindingTest 1 通过。Chrome 模拟接口逐态比对 [13 张截图](verification/)，1024 宽表内滚动通过。切换类型时复测等待目标页字段总数更新后再断言，通过。真实开发项目只读检查 list、available 均返回成功。无失败用例。

## 计划外偏差
- 产品决策：新建必填字段时勾选并锁定「新建时显示」，避免创建时无从填写。删除仅解绑，不销毁字段。重新添加沿用现有绑定规则，将字段放入新建和列表布局。
- 数据导致：列顺序按原型，行顺序和中文类型取实际接口，标题为必填。无匹配时保留筛选工具，空列表保留表头、搜索与添加，避免空项目无法新增。正式页的删除确认使用“当前事项类型”，保留名称和影响范围。
- 环境差异：真实控制台沿用共享表格边框、暗色主题、图标、弹窗宽度、关闭按钮与错误提示，长字段名悬停可读，窄屏表内滚动。原型是内存模拟，真实页保存到项目。

P08 原路由复用 Switch。FieldSettings 调用 PmFieldLayoutController，FieldDefinitionService、FieldLayoutService、TypeFieldLayoutConfig 按项目类型更新 JSON，WorkItemListPage 与 WorkItemWriteService 同步校验。同步接口及字典。

P08 原路由复用 Switch，FieldSettings、api/index 和 FieldDefinitionService 扩展 showInList/searchable；WorkItemListPage、columns、viewConfig、querySpec 读取布局，保留编号与个人视图。同步 PM API 两份文档与用例 7–9。
