# 项目概览 · 原型契约

> 日期：2026-12-31
> 版本：v0.2

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-28 | 确定 P15 A2 验收基线与共享组件差异 |
| v0.2 | 2026-12-31 | 记录实际实现、16 态比对及回归结果 |

---

## 1. 基本信息与权责

[统一原型 v1.32](../../../product/06-prototype/pm/index.html#/project-overview)，P15、O16–19，A2，macOS Chrome 1440×900 @2x，补查 1280 宽。原型定义页面、状态、文案、弹层、导航和布局。平台主题提供颜色、字号与圆角。权限、数据和校验见 [设计](design.md)。生产端负责响应式、可访问性和真实请求。

## 2. 必须一致与允许差异

标题“概览”与右上编辑按钮同排。资料在动态上方，公告、统计、成员依次垂直排列。桌面容器 24px 水平留白、16px 卡间距，资料封面 72px，动态行高 56px，统计三列居中。字段顺序、空态、编辑动作、清空确认、邀请范围与日期分组一致。

- 数据导致。项目名、菜单类型、计数、时间和人员来自真实项目；权限不足隐藏管理入口。使用固定数据验收。
- 产品决策。生产沿用 AppShell，无原型索引菜单。无权限返回正式项目列表，原型返回统一索引。生产收藏按本机用户保存。
- 环境差异。共享 Select、Dialog、焦点、系统字体及图标细节以生产组件为准。不同屏宽允许单栏。

## 3. 数据 profile

`pm-project-overview-v1`。原型用统一 index.html 内 projectOverview，参数与 AC-98–113 见 [画板清单](../../../product/06-prototype/pm/prototype-spec.md)。生产页面用 frontend/e2e/pm-project-overview.mjs 隔离 API 响应，固定项目、人员、日期及头像，无生产密钥。默认、空、加载、业务失败、网络失败、无权限、只读、密集、长文、暗色、编辑、无效、公告、清空、邀请与筛选依序对应画板 193–208，用例 UI1–UI4。

## 4. 映射和共享组件对账

| 画面 / 路由 | 实现 | 共享组件与决策 |
|---|---|---|
| P15 /pm/projects/:projectId/overview | ProjectOverviewPage.tsx | AppSidebar、PageHeader、Card，控制内边距和标题层级。项目状态只读用 StatusIcon，可写用 Select |
| 统计 | ResourceOverview.tsx | OverviewMetricCards 默认独立卡，补可选紧凑分栏模式和图标，默认行为不变 |
| 动态、成员 | ProjectOverviewPage.tsx | Avatar、Select、Button，按日期显示时间线，账号与角色遵守租户权限 |
| O16、O17 | ProjectOverviewDialogs.tsx | Dialog、Input、Label、Textarea、Select 和 Zod，保留共享关闭按钮 |
| O18、O19 | ProjectOverviewDialogs.tsx | 受控 ConfirmDialog、Dialog、RadioGroup，清空确认与租户授权提示可读 |

## 5. 冻结与偏差登记

评审记录以[统一原型 README](../../../product/06-prototype/pm/README.md) 为准，冻结后修改先升版、重审。实现后按前端规范 §10.5 登记偏差、执行独立核验。

2026-12-28，基于 759b0380 工作区冻结 v1.32，未提交。index.html SHA-256 为 27acf8f96c68fe1c7b768098e0ce59b0c57d6581a6ec1546bc4b6e327c8deb7b。独立 agent 代行产品、前端、测试三角色。首评指出无权限信息残留、暗色侧栏对比不足和校验提示位置。修正后三角色复评通过，画板 193–208、1280 长文本、动态筛选、失败重试及取消清空均通过。

## 6. 实际应用与统一画板对照

通过 frontend/e2e/pm-project-overview.mjs 重现 193–208，真实应用输出到 frontend/test-results/pm-project-overview/。截图为本地设计验收产物，未作为人工批准的像素回归基线。

| 画板 | 分类与差异 | 处理与验证 |
|---|---|---|
| 193、200、202、208 | 实现漂移。首轮封面终点为黄色，动态线继承前景色 | 改用共享语义紫色和边框 token，复看默认、密集、暗色与筛选态通过 |
| 194–199 | 产品决策。应用使用 EmptyState、ErrorState、NoPermissionState，加载或失败时不展示项目名及数量。只读状态保持个人星标 | 保留共享反馈和重试动作，403 返回项目列表，不回写原型 |
| 201 | 数据导致。长名称进入真实顶栏与项目菜单，正文长度随数据变化 | 省略名称、正文换行，1440 与 1280 均未横向溢出 |
| 203–207 | 环境差异。共享对话框带关闭图标和焦点环，清空时保留编辑框，候选展示账号辅助区分重名 | 保留确认和取消路径，验证字段错误、清空取消与账号选择，不改原型 |
| 全部 | 产品决策。AppShell 使用内嵌内容区，顶部和右侧各有额外 8px 留白，使用正式项目导航 | 保留全局壳与卡片间距，不更改其他产品 |
