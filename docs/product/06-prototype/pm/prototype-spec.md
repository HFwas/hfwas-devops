# PM 模块总原型规格（人读版）

> 日期：2026-12-28
> 版本：v1.42
> 机器可读版本：[prototype-spec.json](./prototype-spec.json)
> 功能设计：[20261019-pm-list-config-bulk/design.md](../../../superpowers/features/20261019-pm-list-config-bulk/design.md)
> 关联原型：[工作台改版](../../../superpowers/features/20261019-pm-workbench-redesign/prototype/index.html)、[事项类型](../../../superpowers/features/20261019-pm-work-item-types/prototype/index.html)

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v1.0 | 2026-10-19 | 初版：项目类型导航、配置驱动的显示列/搜索/筛选、批量编辑、导入导出、批量操作配置与模块总览 |
| v1.1 | 2026-10-19 | 筛选升级为字段 + 操作符 + 值 + AND/OR + 嵌套条件组，增加表达式预览与缺值校验 |
| v1.2 | 2026-10-19 | 新增可编辑事项详情：双栏布局、标题/描述/属性编辑、状态流转、评论与活动、校验与未保存确认 |
| v1.3 | 2026-10-20 | 详情描述支持 Markdown：阅读渲染、编辑/预览页签、工具栏插入、HTML 转义与链接白名单 |
| v1.4 | 2026-10-20 | 详情页签上移并改为详情/操作记录/评论；默认详情，右栏属性常驻，编辑态禁止切页签 |
| v1.5 | 2026-10-20 | 详情右栏支持单字段内联更新：状态/优先级点击即改，日期/数字/标签行内保存 |
| v1.6 | 2026-10-20 | 详情全部业务字段支持单字段更新；每次变更追加操作记录；非法状态保持置灰 |
| v1.7 | 2026-10-20 | 操作记录分页展示，默认最新在前，支持每页 5/10/20 条与页码切换 |
| v1.8 | 2026-10-20 | 评审修复：分页 10/20/50/100 默认 10 并自洽；截止时间 key 改 `end_time`；导出范围与字段可交互；只读态封堵写操作；评论/预览接入 Markdown；批量动作遵守启停；统一总数与列宽；多列排序 |
| v1.9 | 2026-10-20 | 复评修复：导出字段勾选、画板 42 `end_time`、页大小文案、AC-29 字段名；删除动作启用态与直链拦截；保存配置/视图、跳页校验、预览 404 |
| v1.10 | 2026-10-22 | 布局评审：删除页头（类型标题 + 平台/视图/总数/更新时间）；导入/导出/新建下移到视图页签行右侧；移除「+ 添加筛选」条件行，筛选入口只保留工具栏「筛选」，已应用条件仅在存在时展示 |
| v1.11 | 2026-10-22 | 事项详情由独立页面改为居中大弹窗：URL 收敛为 `#/workbench?detail=<id>`，移除 `/items/:itemId` 路由；详情状态改用 `dstate`、页签改用 `dtab`；页面数 6、弹层 13 |
| v1.12 | 2026-10-22 | 全局布局：页头改为跨全屏的全局 header（品牌 + 面包屑 + 全局搜索 + 账号），左侧为产品菜单、右侧为菜单内容；品牌从侧栏移到 header |
| v1.13 | 2026-10-22 | 顶部左侧改为产品选择（品牌 + 产品下拉），其后展示当前产品名称；侧栏只保留菜单，移除项目切换块 |
| v1.14 | 2026-12-25 | 项目配置接入统一 PM 原型，新增可启停的状态流转矩阵 |
| v1.15 | 2026-12-25 | 流转开关即时更新，移除草稿与保存操作栏，用户确认实施并冻结 |
| v1.16 | 2026-12-25 | v1.16 调整 P08 事项类型字段页 |
| v1.17 | 2026-12-25 | 移除字段页签和查看操作，支持添加字段和删除当前类型的额外字段 |
| v1.18 | 2026-12-26 | P08 必填和新建显示改为联动开关 |
| v1.19 | 2026-12-26 | 确认实施并冻结 P08 开关 |
| v1.20 | 2026-12-26 | P08 列表显示与可搜索独立切换 |
| v1.21 | 2026-12-26 | 确认并冻结四列开关原型 |
| v1.22 | 2026-12-26 | P08 增加按事项类型编辑默认值 |
| v1.23 | 2026-12-26 | P08 在来源后增加字段描述 |
| v1.24 | 2026-12-26 | 确认并冻结 v1.21 描述与默认值 |
| v1.25 | 2026-12-26 | P01 列表布局 v1.22 待评审 |
| v1.26 | 2026-12-26 | P01 v1.23 固定底部分页，仅全部匹配，移除条件组 |
| v1.27 | 2026-12-26 | P01 v1.24 常驻字段搜索和表头过滤 |
| v1.28 | 2026-12-26 | P01 v1.25 过滤条件整行展示与值选择面板 |
| v1.29 | 2026-12-26 | 用户确认冻结工作项列表 v1.25 |
| v1.30 | 2026-12-26 | v1.26 事项类型下钻与双页签 |
| v1.31 | 2026-12-26 | 用户通过 v1.26 事项类型下钻评审 |
| v1.32 | 2026-12-27 | P01 新建工作项双栏弹窗待评审 |
| v1.33 | 2026-12-27 | 记录 v1.27 冻结 |
| v1.34 | 2026-12-27 | 增加 v1.28 全局字段与状态管理，待评审 |
| v1.35 | 2026-12-27 | P06 v1.29 父事项跳转、迭代名称与直接子工作项列表，待评审 |
| v1.36 | 2026-12-27 | 用户确认冻结 P06 v1.29，进入开发 |
| v1.37 | 2026-12-27 | P08、P09 增加项目绑定全局定义 v1.30，待评审 |
| v1.38 | 2026-12-27 | 同步 P08、P09 项目绑定与 P11、P12 全局设置冻结记录 |
| v1.39 | 2026-12-27 | 项目独立自动化规则，包含启停、草稿、发布、试运行、日志与详情 |
| v1.40 | 2026-12-27 | 用户明确要求按 v1.31 原型修改业务代码，冻结 v1.31 |
| v1.41 | 2026-12-28 | P15 项目概览与 O16–19 进入统一原型 v1.32 |
| v1.42 | 2026-12-28 | 记录权限态、暗色、字段校验修订及 v1.32 冻结 |

---

## v1.32 项目概览（已冻结）

2026-12-28，基于 759b0380 工作区冻结 v1.32，未提交。index.html SHA-256 为 27acf8f96c68fe1c7b768098e0ce59b0c57d6581a6ec1546bc4b6e327c8deb7b。独立 agent 代行产品、前端、测试三角色。首评指出无权限信息残留、暗色侧栏对比不足和校验提示位置。修正后三角色复评通过，画板 193–208、1280 长文本、动态筛选、失败重试及取消清空均通过。

[进入 P15](./index.html#/project-overview) · [设计](../../../superpowers/features/20261228-pm-project-overview/design.md) · [A2 契约](../../../superpowers/features/20261228-pm-project-overview/prototype-contract.md)

P00 仍为原型索引。侧栏概览和 P00 节点进入 P15，正式路由 `/pm/projects/:projectId/overview`。1440×900 @2x，顶栏 56，侧栏 256，左右留白 24，卡间距 16，左栏约占 2/3。沿用全局主题和状态语义。状态支持快速选择，星标独立切换。最近 100 条动态按日期分组，每次显示 10 条，操作者和范围组合筛选。事项链接进入 P06，统计进入 P01 和对应类型列表。成员采用租户口径，平台管理员可查看全部或确认邀请。O16–19 分别为资料、公告、清空确认和邀请。原型只在内存中模拟，刷新重置。

| 画板 | P15 参数 | 验收 |
|---|---|---|
| [193 default](./shots/193-P15-default.png) | [默认](./index.html#/project-overview) | AC-98 左侧概览高亮，项目资料和动态在左，公告、统计、成员在右 |
| [194 empty](./shots/194-P15-empty.png) | [state=empty](./index.html#/project-overview?state=empty) | AC-99 暂无描述、公告、动态、成员；统计为零，有编辑与工作项入口 |
| [195 loading](./shots/195-P15-loading.png) | [state=loading](./index.html#/project-overview?state=loading) | AC-100 展示正在加载项目概览 |
| [196 error](./shots/196-P15-error.png) | [state=error](./index.html#/project-overview?state=error) | AC-101 加载失败可重试 |
| [197 network](./shots/197-P15-network.png) | [state=network](./index.html#/project-overview?state=network) | AC-102 网络连接失败可重试 |
| [198 permission](./shots/198-P15-permission.png) | [state=permission](./index.html#/project-overview?state=permission) | AC-103 无权查看项目，隐藏项目名称与计数，正式页面返回项目列表，原型返回索引 |
| [199 readonly](./shots/199-P15-readonly.png) | [state=readonly](./index.html#/project-overview?state=readonly) | AC-104 无写入口，成员受限 |
| [200 dense](./shots/200-P15-dense.png) | [state=dense](./index.html#/project-overview?state=dense) | AC-105 五位数计数、分批显示动态 |
| [201 long](./shots/201-P15-long.png) | [state=long](./index.html#/project-overview?state=long) | AC-106 长名称、描述与公告可读，无横向溢出 |
| [202 dark](./shots/202-P15-dark.png) | [theme=dark](./index.html#/project-overview?theme=dark) | AC-107 暗色主题层级清晰 |
| [203 edit](./shots/203-P15-edit.png) | [overlay=edit](./index.html#/project-overview?overlay=edit) | AC-108 编辑名称、状态及描述后保存 |
| [204 invalid](./shots/204-P15-invalid.png) | [overlay=edit&state=invalid](./index.html#/project-overview?overlay=edit&state=invalid) | AC-109 空名称显示字段错误和汇总提示 |
| [205 announcement](./shots/205-P15-announcement.png) | [overlay=announcement](./index.html#/project-overview?overlay=announcement) | AC-110 公告纯文本编辑 |
| [206 clear](./shots/206-P15-clear.png) | [overlay=clear](./index.html#/project-overview?overlay=clear) | AC-111 清空已有公告需再次确认 |
| [207 invite](./shots/207-P15-invite.png) | [overlay=invite](./index.html#/project-overview?overlay=invite) | AC-112 搜索、选择账号，明确加入租户后确认 |
| [208 filtered](./shots/208-P15-filtered.png) | [scope=project&actor=1](./index.html#/project-overview?scope=project&actor=1) | AC-113 操作者与范围交叉筛选，显示匹配动态 |

## v1.31 自动化规则（已冻结）

[规则列表](./index.html#/settings/automation) · [新建](./index.html#/settings/automation?overlay=new) · [编辑](./index.html#/settings/automation?overlay=edit&aid=101) · [编辑动作](./index.html#/settings/automation?overlay=edit&aid=101&scroll=bottom) · [执行日志](./index.html#/settings/automation?atab=logs) · [运行详情](./index.html#/settings/automation?atab=logs&overlay=run&aid=1007) · [功能设计](../../../superpowers/features/20261227-pm-automation/design.md)

P13 独立项目规则列表：名称、适用类型和触发器、启用状态/发布版本、最近执行、负责人/更新时间、操作。搜索、事项类型/状态/事件筛选、分页；新建/编辑采用四区表单（基本信息、当、如果、那么），支持 AND/OR 平面条件、顺序动作、草稿、试运行、确认发布、启停、复制、归档与未保存确认。P14 执行日志独立页签：筛选规则、事件、运行状态、工作项/运行编号、相对时间范围，详情右侧抽屉展示固定版本、触发/执行身份、耗时、步骤及脱敏错误；失败步骤仅在可重试且规则开启时操作。均为 mock 演示，不调用业务接口；刷新恢复样例。嵌套条件、多种字段、完整权限及后台执行属于后续服务实现契约。

| 画板 | 场景 | Hash 参数（相对 #/settings/automation） |
|---|---|---|
| 157–166 | P13 默认、空、加载、失败、网络、无权限、只读、密集、长文本、暗色 | 空、state=empty/loading/error/network/permission/readonly/dense/long、theme=dark |
| 167–175 | 新建、编辑、校验、发布确认、试运行、停用、启用、归档、放弃 | overlay=new/edit；state=invalid；review=publish/trial/discard；overlay=disable/enable/archive |
| 176–184 | P14 默认、空、加载、失败、网络、无权限、密集、长文本、暗色 | atab=logs + 共用 state/theme |
| 185–190 | 部分成功、成功、失败、跳过、运行中、只读详情 | atab=logs&overlay=run&aid=1007/1006/1004/1005/1002；只读加 state=readonly |
| 191–192 | 动作配置、启停失败 | overlay=edit&aid=101&scroll=bottom；state=toggle-error |

统一截图 1440×900 @2x，capture=1。P13/P14 是新增评审范围，旧页面冻结记录不变；用户已确认进入生产实现；冻结基线为当前工作区 v1.31，尚未提交 Git。

## v1.30 项目侧绑定（已冻结）

[绑定全局字段](./index.html#/settings/fields?type=task&overlay=bind) · [绑定全局状态](./index.html#/settings/workflow?type=task&overlay=bind) · [功能设计](../../../superpowers/features/20261227-pm-project-binding/design.md)

事项类型下搜索并选择全局自定义项。字段沿用项目开关，状态选择前后节点。已绑定和重名项禁选。ASSUMPTION：绑定保留快照；引用中禁止全局删除，有数据或流转依赖时禁止解除。

画板 131–156，每页依次为 default、picker、empty、loading、error、permission、invalid、dense、long、dark、bound、unbind、blocked。默认去掉 overlay，选择器使用 overlay=bind，暗色加 theme=dark，其他场景加 binding=场景名。支持 capture=1。2026-12-27 按正式开发指令冻结 815c025c 中画板 131–156。


## v1.28 全局设置（已冻结）

[字段管理](./index.html#/global/fields) 与 [状态管理](./index.html#/global/statuses) 共用名称搜索、分页和详情。ASSUMPTION：系统项只读，已引用项不可删除，编辑保留类型或阶段。字段列表选项按行维护。状态分待处理、进行中、已完成。刷新恢复样例。

画板见 shots/ 下 P11、P12 各 13 张。默认页可加 ?capture=1，异常与数据场景用 state=empty/loading/error/permission/invalid/dense/long，暗色用 theme=dark，弹窗用 overlay=new/edit/detail/delete。2026-12-27 用户确认冻结 P11、P12 及画板 105–130。

## P01 v1.25 已冻结（本节优先于旧版基线）

分页固定在列表底部右侧，工具栏固定在顶部，所有条件全部匹配，表头吸顶，仅数据区滚动。搜索框常驻，默认自动识别，在本视图可搜索字段中匹配关键词，也可指定单字段。点击搜索或按 Enter 提交。状态、优先级和风险等级列提供快捷过滤，选全部仅解除该列条件。保留表头排序，移除工具栏显示、排序和密度切换。过滤器独立展开，条件可增删，过滤后回第一页，取消保留原结果。保留预设页签，移除保存视图。

画板见 shots/list-*.png，入口为 [长列表](index.html#/workbench?size=50)、[搜索](index.html#/workbench?menu=search)、[表头筛选](index.html#/workbench?menu=status)、[过滤器](index.html#/workbench?overlay=filter&fpreset=advanced)。

## 1. 范围

本原型是 PM 模块的唯一总入口，验证：

- 项目启用类型进入左侧导航，并展示各类型数量；
- 显示列、搜索字段、筛选字段由视图配置驱动；
- 批量编辑、导入、导出、删除与动作配置；
- 模块总览把已有工作台与事项类型原型收敛到同一入口。

不在本版：看板列映射、迭代燃尽、工时、自动化规则。

## 2. 页面

| ID | 页面 | 路由（规划） | 状态 |
|----|------|--------------|------|
| P00 | PM 模块总原型 | `/pm/overview` | default |
| P01 | 项目工作项列表 | `/pm/projects/:projectId/items/:typeCode` | default / type / empty / loading / error / permission / dense / long / selected |
| P02 | 类型筛选 | 同上 | default |
| P03 | 事项类型管理 | `/pm/projects/:projectId/settings/types` | 外部原型 |
| P04 | 视图与搜索设置 | `/pm/projects/:projectId/settings/views` | default |
| P05 | 批量操作配置 | `/pm/projects/:projectId/settings/bulk-actions` | default |
| P06 | 事项详情弹窗（叠加在工作项列表上） | `#/workbench?detail=:itemId` | default / edit / invalid / permission / activity / comments / inline / loading / error |

### 2.1 工作台信息层级

```text
全局 header：产品选择（品牌 + 下拉）| 产品名称 | 面包屑 | 全局搜索 | 帮助 / 通知 / 账号
左侧：只展示菜单（原型总览 / 工作项类型（全部 + 7 个启用类型 + 数量）/ 协作 / 配置）
右侧：当前菜单内容
视图页签行：研发待办 | 我的事项 | 本周到期 | 阻塞风险     [导入] [导出] [新建]
工具栏：自动识别 / 指定字段 | 关键词 | 搜索 | 过滤器
条件行：仅在已应用筛选时出现（条件 chip / 清空 / 筛后 N 条）
批量栏：已选 N 项 | 批量编辑 | 状态流转 | 导出 | 删除 | 取消
表格：选择 / 配置列（默认 8 列）/ 操作
底部分页：总数 / 每页 10（可切换 20/50/100）/ 页码 / 跳页
```

### 2.2 类型导航

| 类型 | code | 数量 | 来源 |
|------|------|------|------|
| 全部工作项 | all | 128 | — |
| 需求 | requirement | 24 | 内置 |
| 任务 | task | 52 | 内置 |
| 缺陷 | bug | 18 | 内置 |
| 迭代 | iteration | 6 | 内置 |
| 测试用例 | test_case | 14 | 内置 |
| 用户故事 | story | 9 | 自定义 |
| 技术债 | tech_debt | 5 | 自定义 |

类型数量合计 128，与「全部工作项」一致。数据来源为项目类型方案，顺序即 scheme 顺序。

## 3. 弹层

| ID | 名称 | 触发 | 状态 |
|----|------|------|------|
| O01 | 视图配置 | 视图与搜索设置 | columns / search / filter |
| O02 | 批量编辑 | 批量栏「批量编辑」「状态流转」 | default / invalid |
| O03 | 导入事项 | 视图页签行「导入」 | upload / mapping / result |
| O04 | 导出事项 | 视图页签行「导出」/ 批量栏「导出」 | query / selected / all |

| O06 | 批量动作编辑 | P05「配置」 | default |
| O07 | 筛选构建器 | 工具栏「筛选」 | default / invalid |
| O08 | 批量删除确认 | 批量栏「删除」 | default |
| O09 | 事项快速预览 | 行预览图标 | default |
| O10 | 状态流转 | P06「状态流转」 | default |
| O11 | 放弃修改 | P06 返回/取消（编辑态） | default |
| O12 | 删除事项 | P06「删除」 | default |

## 4. 视图配置

| Tab | 配置项 | 行为 |
|-----|--------|------|
| 显示列 | 勾选列、上移/下移、恢复默认；标准/紧凑；默认排序 | 立即重绘表格 |
| 搜索字段 | 勾选参与搜索的字段，至少 1 个 | 搜索提示与匹配范围同步 |
| 筛选字段 | 勾选筛选面板字段 | 筛选面板只展示勾选项 |

配置与筛选、排序一起保存为视图；修改后页签出现脏标记。

## 4.1 筛选构建器

- 字段来自视图配置的「筛选字段」。
- 仅全部匹配，支持逐条添加和移除。
- 操作符按字段类型变化：文本（包含/不包含/等于/不等于/为空）、枚举（属于/不属于/是/不是/为空）、用户、日期（早于/晚于/区间/今天/本周）、数字（大于/小于/区间）。
- 值编辑器：`属于` 使用可搜索多选；日期区间在日历中选择起止日期，数字区间使用两个输入；`为空/今天/本周` 无需值。
- 实时显示预计匹配条数。
- 缺值条件阻止应用，顶部汇总提示。

```text
根：AND
├─ 状态 属于 [进行中, 已阻塞]
├─ 优先级 属于 [最高, 高]
└─ 负责人 属于 [陈思远, 林小满]
```

## 4.2 事项详情弹窗

- 双栏：左侧为当前页签内容，右侧为常驻高频属性。
- 呈现为居中大弹窗：宽 `min(1280px, 94vw)`、高 `min(860px, 88vh)`，顶部条固定事项编号/类型/复制链接/关闭，内容区独立滚动，列表作为背景保留。
- 打开方式：列表标题、快速预览「打开完整详情」、深链 `#/workbench?detail=<id>`；关闭只移除 `detail` 等详情参数，列表的视图/搜索/筛选/分页状态不丢。
- 页签固定在标题下方、内容区上方：详情 / 操作记录 / 评论；默认详情。
- 阅读态点击标题、描述或属性行进入编辑态；顶部「编辑」进入完整编辑态。
- 标题必填；描述支持 Markdown；属性含状态、优先级、负责人、截止时间、迭代、故事点、风险、标签。
- 状态流转只展示工作流允许的目标状态。
- 操作记录与评论为顶层页签，不再放在描述卡片内部；评论支持发表与追加。
- 操作记录默认最新在前并分页，支持每页 5/10/20 条、页码与翻页；新增记录出现在第一页顶部。
- 编辑态只保留详情页签并提示保存后可查看其他页签。
- 阅读态点击字段打开内联编辑器：标题直接输入；描述打开 Markdown 编辑器；状态/优先级/类型/负责人/报告人/迭代/风险/修复版本/模块/父事项为选项菜单；截止时间/故事点/标签/环境为输入保存；关注者为多选切换。状态受工作流限制，非法目标置灰。
- 每次字段变更追加操作记录；完整编辑按字段逐条记录；评论追加「添加了评论」。
- 校验失败保留编辑态并显示顶部汇总与字段错误。
- 编辑态返回/取消弹出「放弃未保存的修改？」。
- 只读成员隐藏编辑、流转、删除与评论输入。

## 5. 批量操作

| 动作 | 说明 |
|------|------|
| 批量编辑字段 | 字段白名单 → 设值/清空 → 影响预览 → 提交 |
| 批量状态流转 | 走工作流校验，不允许的流转跳过 |
| 复制事项 | 复制标题、描述与字段 |
| 导出所选 | 范围与字段集可选 |
| 删除事项 | 默认关闭，二次确认写明数量 |
| 导入事项 | 模板 → 映射 → 校验 → 执行 |

配置项：启停、允许角色、单次上限、二次确认、可编辑字段、默认导出字段、默认导入模式、审计。

## 6. URL 参数

| 参数 | 取值 | 说明 |
|------|------|------|
| `type` | 类型 code | 左侧类型筛选 |
| `view` | `dev` / `mine` / `week` / `blocked` | 视图 |
| `q` | 文本 | 搜索 |
| `by` | 搜索字段 key | 缺省自动识别 |
| `menu` | search / status / priority / risk | 展开字段或表头菜单 |
| `cols` | 字段 key 列表 | 显示列 |
| `search` | 字段 key 列表 | 搜索字段 |
| `ff` | 字段 key 列表 | 筛选字段 |
| `density` | `standard` / `compact` | 密度 |
| `sort` | `field:ASC\|DESC`，逗号分隔多列 | 排序，如 `priority:ASC,updated:DESC` |
| `page` | 数字 | 当前页码 |
| `size` | `10` / `20` / `50` / `100` | 每页条数，默认 10 |
| `sel` | 行 id 列表 | 当前页选中 |
| `scope` | `selected` / `query` / `all` | 导出范围 |
| `ef` | 字段 key 列表 | 导出字段集 |
| `state` | `empty` / `loading` / `error` / `permission` / `dense` / `long` / `selected` | 页面状态 |
| `overlay` | `view-config` / `bulk-edit` / `import` / `export` / `filter` / `delete` / `preview` / `action-edit` / `transition` / `discard` | 弹层 |
| `detail` | 事项 id | 打开事项详情弹窗 |
| `dstate` | `loading` / `error` / `permission` | 详情弹窗自身状态（不影响背后的列表） |
| `tab` | `columns` / `search` / `filter` | 视图配置页签 |
| `dtab` | `detail` / `activity` / `comments` | 详情弹窗页签 |
| `step` | `upload` / `mapping` / `result` | 导入步骤 |
| `field` | 字段 key | 批量编辑当前字段 |
| `id` | 事项 id | 快速预览目标 |
| `disabledActions` | 动作 code 列表 | 演示批量动作关闭 |
| `enabledActions` | 动作 code 列表 | 演示启用默认关闭的动作（如 `delete`） |
| `code` | 动作 code | 动作编辑弹层目标 |
| `ty` / `rp` / `mod` / `parent` / `fix` / `labels` / `watch` / `env` | 文本 | 详情保存后的扩展字段覆盖 |
| `invalid` | `1` | 批量编辑或详情校验失败 |
| `f` | JSON | 平铺条件列表，固定 AND |
| `fpreset` | `advanced` | 应用内置高级筛选，便于直达演示 |
| `preset` | `incomplete` | 缺值条件演示 |
| `filterInvalid` | `1` | 筛选缺值校验失败 |
| `c_status` / `c_priority` / `c_risk` | 值列表 | 简单筛选条件 |
| `descTab` | `write` / `preview` | 详情描述编辑/预览页签 |
| `desc` | `short` | 短描述样例（用于评论/活动截图） |
| `inline` | `status` / `priority` / `type` / `assignee` / `reporter` / `iteration` / `risk` / `end_time` / `storyPoints` / `fixVersion` / `module` / `parent` / `labels` / `watchers` / `environment` / `title` | 直接打开对应字段的内联编辑器 |
| `descEdit` | `1` | 描述单字段 Markdown 编辑 |
| `recent` | `status` | 操作记录追加示例（用于截图） |
| `actPage` | 数字 | 操作记录页码 |
| `actSize` | `5` / `10` / `20` | 操作记录每页条数 |
| `edit` | `1` | 详情编辑态（只读状态下强制失效） |
| `n` / `d` / `s` / `p` / `a` / `end_time` / `it` / `sp` / `risk` | 文本 | 详情保存后的字段覆盖 |
| `theme` | `dark` | 暗色 |
| `capture` | `1` | 截图模式 |

## 7. 状态矩阵

| 状态 | URL |
|------|-----|
| 默认 | `#/workbench` |
| 第 2 页 | `#/workbench?page=2` |
| 每页 50 条 | `#/workbench?size=50` |
| 类型筛选 | `#/workbench?type=bug` |
| 选中 | `#/workbench?state=selected` |
| 空态 | `#/workbench?state=empty` |
| 加载 | `#/workbench?state=loading` |
| 失败 | `#/workbench?state=error` |
| 无权限 | `#/workbench?state=permission` |
| 大数据 | `#/workbench?state=dense` |
| 长文本 | `#/workbench?state=long` |
| 视图配置 | `#/workbench?overlay=view-config` |
| 批量编辑 | `#/workbench?state=selected&overlay=bulk-edit` |
| 批量编辑错误 | `#/workbench?state=selected&overlay=bulk-edit&invalid=1` |
| 导入上传 | `#/workbench?overlay=import&step=upload` |
| 导入映射 | `#/workbench?overlay=import&step=mapping` |
| 导入校验 | `#/workbench?overlay=import&step=result` |
| 导出 | `#/workbench?overlay=export` |
| 导出全部 | `#/workbench?overlay=export&scope=all` |

| 快速预览 | `#/workbench?overlay=preview&id=1` |
| 批量配置 | `#/settings/bulk-actions` |
| 筛选构建器 | `#/workbench?overlay=filter` |
| 筛选缺值 | `#/workbench?overlay=filter&preset=incomplete&filterInvalid=1` |
| 已应用高级筛选 | `#/workbench?fpreset=advanced` |
| 事项详情弹窗 | `#/workbench?detail=1` |
| 详情编辑 | `#/workbench?detail=1&edit=1` |
| 状态内联更新 | `#/workbench?detail=1&inline=status` |
| 优先级内联更新 | `#/workbench?detail=1&inline=priority` |
| 截止时间内联更新 | `#/workbench?detail=1&inline=end_time` |
| 类型内联更新 | `#/workbench?detail=1&inline=type` |
| 关注者内联更新 | `#/workbench?detail=1&inline=watchers` |
| 标题内联更新 | `#/workbench?detail=1&inline=title` |
| 描述单字段编辑 | `#/workbench?detail=1&descEdit=1` |
| 操作记录已更新 | `#/workbench?detail=1&dtab=activity&recent=status` |
| 操作记录第 2 页 | `#/workbench?detail=1&dtab=activity&actPage=2` |
| 操作记录 | `#/workbench?detail=1&dtab=activity` |
| 评论 | `#/workbench?detail=1&dtab=comments` |
| 详情 Markdown 预览 | `#/workbench?detail=1&edit=1&descTab=preview` |
| 详情校验失败 | `#/workbench?detail=1&edit=1&invalid=1` |
| 详情只读 | `#/workbench?detail=1&dstate=permission` |
| 只读 + 编辑 URL | `#/workbench?detail=1&dstate=permission&edit=1`（强制只读） |
| 状态流转 | `#/workbench?detail=1&overlay=transition` |
| 放弃修改 | `#/workbench?detail=1&edit=1&overlay=discard` |
| 删除事项 | `#/workbench?detail=1&overlay=delete&enabledActions=delete` |
| 删除动作已关闭 | `#/workbench?detail=1&overlay=delete`（显示动作关闭提示） |
| 事项不存在 | `#/workbench?detail=999` |

## 8. 组件映射

| 组件 | 位置 | 说明 |
|------|------|------|
| `ProjectTypeNav` | `modules/pm/components/ProjectTypeNav` | 项目启用类型与数量 |
| `ListPageShell` | `components/console/ListPageShell` | 视图页签行（含 `rowActions`）、工具栏、条件行、内容、分页 |
| `DataTable` | 扩展既有组件 | 动态列、选择、排序、密度 |
| `Pagination` | 扩展既有组件 | 总数、每页、跳页 |
| `SearchInput` | `components/console/SearchInput` | 字段选择、回车与按钮提交 |
| `FilterBar` | `components/console/FilterBar` | 条件 chip |
| `FilterBuilder` | `modules/pm/components/FilterBuilder` | 字段/操作符/值、全部匹配 |
| `ViewConfigDrawer` | `modules/pm/components/ViewConfigDrawer` | 列/搜索/筛选配置 |
| `BulkActionBar` | `components/console/BulkActionBar` | 底部批量操作 |
| `BulkEditDialog` | `modules/pm/components/BulkEditDialog` | 字段白名单与预览 |
| `ImportWizard` | `modules/pm/components/ImportWizard` | 上传/映射/校验 |
| `ExportDialog` | `modules/pm/components/ExportDialog` | 范围与字段集 |
| `BatchActionSettingsTable` | `modules/pm/components/BatchActionSettingsTable` | 动作配置 |
| `ActionEditDialog` | `modules/pm/components/ActionEditDialog` | 角色/上限/确认/字段 |
| `useListUrlState` | `modules/pm/utils/useListUrlState` | URL 状态同步 |
| `DetailPageShell` | `modules/pm/components/DetailPageShell` | 详情弹窗内容：双栏骨架 |
| `InlinePropertyEditor` | `modules/pm/components/InlinePropertyEditor` | 字段内联编辑 |
| `ActivityTimeline` | `modules/pm/components/ActivityTimeline` | 活动记录 |
| `CommentThread` | `modules/pm/components/CommentThread` | 评论列表与输入 |
| `MarkdownRenderer` | `modules/pm/components/MarkdownRenderer` | 描述/评论 Markdown 渲染，HTML 转义与链接白名单 |
| `MarkdownEditor` | `modules/pm/components/MarkdownEditor` | 编辑/预览页签、工具栏、字符数 |

## 9. 验收标准

见 `prototype-spec.json` 的 `acceptance`（AC-01–AC-30）。其中 AC-26–AC-30 为 2026-10-20 评审后新增：分页、导出范围、`end_time`、多列排序与只读封堵。

## 10. 假设

| 编号 | 假设 | 确认方 |
|------|------|--------|
| A1 | 新增批量更新接口 `POST /pm/work-items/batch-update` | 后端 |
| A2 | 新增批量流转接口 `POST /pm/work-items/batch-transition` | 后端 |
| A3 | 新增批量操作配置接口或项目设置 JSON | 后端 |
| A4 | 字段定义补 `batchEditable` / `batchOrder` | 后端 |

| A6 | 类型列表补 `workItemCount` 或前端聚合 | 后端 |
| A7 | 批量结果明细可下载 | 后端 |
| A8 | 导入失败行明细可下载 | 后端 |
| A9 | 截止时间作为系统字段 `end_time`，支持列、筛选、排序、批量与导入导出 | 后端 |
| A10 | 列表分页支持 `pageNo` / `pageSize`，`pageSize` 取值 10/20/50/100，默认 10 | 后端 |
| A11 | 操作记录接口支持 `pageNo` / `pageSize`，默认时间倒序 | 后端 |
| A12 | 单字段更新接口 `PATCH /pm/work-items/{id}/fields`，携带版本号 | 后端 |


## 项目配置与流转矩阵 v1.15（已冻结）

从总览进入 [工作流](./index.html#/settings/workflow?type=task)。P07–P10 路由为 #/settings/ 下的 issue-types、fields、workflow、members。使用 type=task 或 bug，state 参数见 JSON，theme=dark，capture=1 隐藏原型标识。参考 1440×900 @2x，A2。工作流使用原有状态标签、原生表格和带可访问名称的开关，正式实现对应 SidebarMenuButton、Switch、Button 与语义表头。样例为内存数据，按类型即时更新，直接联动单项详情，刷新还原。只读角色不能修改。不提供删除操作。

开关按方向独立生效。校验失败时保持原值并说明原因。无底部操作栏、待保存计数或变更底色。刷新重置。


## P08 事项类型字段 v1.17（已冻结）
字段页不设页签，工作流通过侧栏进入。保留返回、类型选择、搜索和新建时隐藏筛选。添加字段可选择已有字段或新建自定义字段；仅额外字段显示删除按钮，确认后只移出当前类型。原型按类型在内存保存，刷新重置。画板 65–74、97–99，state=add 或 delete 直达弹窗。

## P08 字段开关 v1.18（已冻结）
[字段开关](index.html#/settings/fields?type=task) 按事项类型独立切换是否必填、新建时显示。开启必填同步显示红星和新建字段，必填期间禁止隐藏。取消必填保留显示，隐藏数量和筛选实时更新。标题、自动生成的更新时间锁定，列表显示及可搜索保留只读。正式版需同步新建表单及服务端校验，写入失败恢复，不能影响其他类型。原型仅内存演示。新增 100–101 画板，state=required、switch-error。

用户确认 v1.18，基线 24e4f14 工作区，SHA256 c7bf9900e3782c92b8a427549bec3ab98934fa057b5ec1c11c195734c8cde60a。复用 Switch。POST /pm/fields/layout/toggle 单项更新 createFields、requiredOverrides，类型由新建入口决定，禁止修改。

## P08 四列开关 v1.19（已冻结）
[需求字段配置](index.html#/settings/fields?type=requirement) 沿用 A2 和既有 15 态。列表显示决定该类型默认展示列，可搜索决定该类型可选搜索字段。两列均可单独切换，包含系统字段，不改变必填、新建显示、其他类型或已保存的个人视图。正式版复用 Switch 和 layout/toggle，按项目、类型更新 listFields、searchFields，失败保留原值。原型仅内存演示，刷新重置。

用户确认按 v1.19 实施。24e4f14 工作区 SHA256 633c76eeef319c65e69ef82e9b26e41b2fbe1d967c06fafd25084752c343689f。编号作为固定入口和检索项，保留个人视图。

## P08 默认值 v1.20（已并入 v1.21）
[任务字段配置](index.html#/settings/fields?type=task) 在可搜索与操作之间增加默认值列，四个开关独立保留。优先级、成员、模块、列表按选项选择，数字、日期、日期时间和文本按类型录入。选择立即生效，输入按回车或失焦确认，Esc 恢复，可清空。状态取工作流初态，更新时间由系统生成。非法输入或保存失败保留原值。解绑清除当前类型默认值。
正式版计划按项目、类型、字段键保存到布局 defaultValues，不改共享定义。仅预填新建项，用户显式填写优先，隐藏字段也可带默认值，不回写历史事项。失效选项不自动提交，必填仍校验。原型使用内存样例，刷新重置，不写业务库。
A2，1440×900 @2x，沿用 DataTable、Switch，对应 Input、Select、Textarea、日期控件。沿用 15 态，新增 102–104，state=defaults、default-error、default-invalid。

## P08 字段描述 v1.21（已冻结）
沿用 v1.20 默认值与四列开关，在来源之后、是否必填之前增加只读描述。复用 DataTable，正文左对齐、最多两行，悬停查看全文，缺失显示“—”。系统字段展示用途，自定义字段展示已有说明。1440×900 @2x，窄屏表格横滚。沿用 18 态，long 验证长描述，dense 验证空描述。仅原型数据。

用户确认 v1.21，835de1a 工作区，统一原型 SHA256 6d1600409aadec2549f68d8380486470d4655a397d9fdfc61bfd3a19b0bff7ab。POST /pm/fields/layout/default-value 保存字符串或多选字符串数组，null 清空。字段列表 defaultValue 供新建表单使用，描述取系统说明或 config.description。

## P01 过滤条件 v1.25（已冻结）

字段、操作符和值共用一行边框，点击整个值区域可选值。枚举与负责人支持关键词搜索、单选及多选确认。截止时间支持年月切换、今天、明天与闭区间，反向选取自动按日期排序。沿用模拟今天 2026-10-19。清空后须补值或移除条件。面板使用 Popover、Command 和 Calendar 语义。

## v1.26 事项类型下钻（已冻结）
项目配置侧栏保留事项类型、成员与权限。P07 每行的字段配置和工作流分别进入 P08 和 P09。详情首行显示返回箭头与固定类型名，第二行仅有字段、工作流两个页签，右侧操作仅在字段页显示。切换保留类型，返回恢复本次列表搜索。
从 `#/settings/issue-types` 进入，直达示例 `#/settings/workflow?type=test_case`。画板沿用 shots 下 P07–P09 全部状态。本节替代旧版平级导航和类型下拉规则。

2026-12-26 用户通过 v1.26，基于 8022f802 工作区冻结，index.html SHA256 c555fb557b81f0acf4c09a49cbb3c251c3d4e42940559ada73a6a2f8471082ea。

## P01 新建工作项 · v1.27 已冻结

[打开需求弹窗](index.html#/workbench?type=requirement&overlay=create)；去掉 type 可选类型。左侧标题与格式编辑，右侧基础字段，顶部父项，底部连续新建、取消、新建。画板 shots/P01-create-{state}.png 对应 state 参数 default、empty、loading、error、permission、invalid、long、dense、discard、dark，深色使用 theme=dark，截图追加 capture=1。用户已确认冻结，基线见 README。

## P06 关联信息 · v1.29 已冻结

[父需求](index.html#/workbench?detail=5) → 点击子项编号或标题进入 [子任务](index.html#/workbench?detail=13) → 点击父事项返回需求。原列表的筛选和页码保留。顶部和右侧计划显示迭代名称。

父事项编号与完整标题共用链接，独立铅笔保留行内编辑。需求详情的描述下展示直接子项数量、类型、编号、标题、状态、优先级和负责人，每页六项。子项加载失败局部重试，无权隐藏内容；关联失效不展示内部 ID。只读允许浏览，编辑过程隐藏列表链接。使用 rel 指定局部状态，childPage 指定分页。

2026-12-27 用户确认冻结 P06 v1.29，基于未提交的统一原型，index.html SHA-256 为 2bbb26cd3356969a1eca5a6d3e041bbf73ef4259a59ac1ff9638b621a861db6e。
