# PM 模块总原型

> 日期：2026-12-28
> 版本：v1.52
> 状态：P15 v1.32 已冻结；P13/P14 v1.31 已冻结；P08/P09 v1.30 已冻结，P06 v1.29 已冻结，P11/P12 v1.28 已冻结，v1.27 已冻结，v1.26 已冻结，P01 v1.25 已冻结，v1.21 已冻结，v1.19 已冻结，v1.18 已冻结，v1.17 已冻结，v1.15 已冻结，历史基线**已冻结**（v1.13，2026-10-24 用户确认后进入实现；v1.11 为上一基线）
> 功能设计：[20261019-pm-list-config-bulk/design.md](../../../superpowers/features/20261019-pm-list-config-bulk/design.md)
> 原型规格：[prototype-spec.md](./prototype-spec.md)

### 变更记录

| 版本 | 日期 | 变更说明 |
|------|------|----------|
| v1.0 | 2026-10-19 | 初版：PM 模块总览、项目类型导航、配置驱动的列表/搜索、批量编辑、导入导出与批量操作配置 |
| v1.1 | 2026-10-19 | 筛选升级为高级构建器：字段/操作符/值、AND/OR、嵌套条件组、表达式预览与缺值校验 |
| v1.2 | 2026-10-19 | 新增可编辑事项详情：双栏布局、标题/描述/属性编辑、状态流转、评论与活动、校验与未保存确认 |
| v1.3 | 2026-10-20 | 详情描述支持 Markdown：阅读渲染、编辑/预览页签、工具栏插入、HTML 转义与链接白名单 |
| v1.4 | 2026-10-20 | 详情页签上移并改为详情/操作记录/评论；默认详情，右栏属性常驻，编辑态禁止切页签 |
| v1.5 | 2026-10-20 | 详情右栏支持单字段内联更新：状态/优先级点击即改，日期/数字/标签行内保存 |
| v1.6 | 2026-10-20 | 详情全部业务字段支持单字段更新；每次变更追加操作记录；非法状态保持置灰 |
| v1.7 | 2026-10-20 | 操作记录分页展示，默认最新在前，支持每页 5/10/20 条与页码切换 |
| v1.8 | 2026-10-20 | 评审修复：分页 10/20/50/100 默认 10 并修复循环取页；截止时间统一 `end_time`；导出范围/字段可交互；只读态封堵写操作；评论与预览接入 Markdown；批量动作遵守启停；统一总数、列宽与选中数；补多列排序与 404 态 |
| v1.9 | 2026-10-20 | 复评修复：导出字段勾选恢复交互；42 号画板改用 `end_time`；删除动作可显式启用并拦截关闭直链；保存配置/视图落内存状态；只读保留导出；跳页校验；预览 404；参数表补齐 |
| v1.10 | 2026-10-21 | 角色评审（独立 agent 代行产品/前端/测试）：有条件通过，登记列排序、筛选字段越界、批量编辑假成功、批量配置仅启停可用 4 项冻结前必须关闭项 |
| v1.11 | 2026-10-21 | 角色复评：4 项 P1 全部关闭，AC-03/05/10 复验通过；结论改为通过 / 可冻结，保留历史评审行 |
| v1.12 | 2026-10-21 | 用户确认冻结：v1.11（视觉基线 v1.9）冻结于提交 6741712；作为 PM 改造阶段 1 及后续页面的唯一验收基线 |
| v1.13 | 2026-10-22 | 布局修订 v1.10：删除页头行；导入/导出/新建移到视图页签行右侧；移除「+ 添加筛选」条件行，筛选只保留工具栏入口；重出 02–27、49、50、52 号画板 |
| v1.14 | 2026-10-22 | 用户确认冻结 v1.10 作为新视觉基线；三角色评审待实施阶段补签 |
| v1.15 | 2026-10-22 | 事项详情由独立页面改为居中大弹窗：`#/workbench?detail=<id>`，移除 `/items/:itemId` 路由；详情状态参数改 `dstate`、页签改 `dtab`；重出 01、28–48、51、53、54 号画板 |
| v1.16 | 2026-10-22 | 用户确认 v1.11 进入实现并冻结为当前视觉基线 |
| v1.17 | 2026-10-22 | 全局布局：页头改为跨全屏 header（品牌 + 面包屑 + 搜索 + 账号），品牌从侧栏移入 header；左侧为产品菜单、右侧为菜单内容；重出全部画板 |
| v1.18 | 2026-10-22 | 顶部左侧改为产品选择下拉并展示产品名称；侧栏只保留菜单，移除项目切换块；重出全部画板 |
| v1.19 | 2026-10-24 | 用户确认 v1.13 进入实现并冻结为当前视觉基线 |
| v1.20 | 2026-12-25 | 项目配置接入统一 PM 原型，新增可启停的状态流转矩阵 |
| v1.21 | 2026-12-25 | 流转开关即时更新，移除草稿与保存操作栏 |
| v1.22 | 2026-12-25 | 用户确认 v1.15，冻结项目配置与即时流转 |
| v1.23 | 2026-12-25 | v1.16 调整 P08 事项类型字段页 |
| v1.24 | 2026-12-25 | 移除字段页签和查看操作，支持添加字段和删除当前类型的额外字段 |
| v1.25 | 2026-12-26 | 用户确认字段配置 v1.17，冻结实施基线 |
| v1.26 | 2026-12-26 | P08 必填和新建显示改为联动开关 |
| v1.27 | 2026-12-26 | 确认实施并冻结 P08 开关 |
| v1.28 | 2026-12-26 | P08 列表显示与可搜索独立切换 |
| v1.29 | 2026-12-26 | 确认并冻结四列开关原型 |
| v1.30 | 2026-12-26 | P08 增加按事项类型编辑默认值 |
| v1.31 | 2026-12-26 | P08 在来源后增加字段描述 |
| v1.32 | 2026-12-26 | 确认并冻结 v1.21 描述与默认值 |
| v1.33 | 2026-12-26 | P01 列表布局 v1.22 待评审 |
| v1.34 | 2026-12-26 | P01 v1.23 固定底部分页，仅全部匹配，移除条件组 |
| v1.35 | 2026-12-26 | P01 v1.24 常驻字段搜索和表头过滤 |
| v1.36 | 2026-12-26 | P01 v1.25 过滤条件整行展示与值选择面板 |
| v1.37 | 2026-12-26 | 用户确认冻结工作项列表 v1.25 |
| v1.38 | 2026-12-26 | v1.26 事项类型下钻与双页签 |
| v1.39 | 2026-12-26 | 用户通过 v1.26 事项类型下钻评审 |
| v1.40 | 2026-12-27 | P01 新建工作项双栏弹窗待评审 |
| v1.41 | 2026-12-27 | 用户确认冻结 v1.27 |
| v1.42 | 2026-12-27 | 增加 v1.28 全局字段与状态管理，待评审 |
| v1.43 | 2026-12-27 | P06 v1.29 父事项跳转、迭代名称与直接子工作项列表，待评审 |
| v1.44 | 2026-12-27 | 修复侧栏底部遮挡，统一总览、导航和环境标识的版本来源 |
| v1.45 | 2026-12-27 | 用户确认冻结 P11、P12 v1.28，进入正式开发 |
| v1.46 | 2026-12-27 | 用户确认冻结 P06 v1.29，进入开发 |
| v1.47 | 2026-12-27 | P08、P09 增加项目绑定全局定义 v1.30，待评审 |
| v1.48 | 2026-12-27 | 用户确认进入正式开发，冻结 P08/P09 项目绑定 v1.30 |
| v1.49 | 2026-12-27 | P13/P14 自动化规则与执行日志 v1.31 待评审 |
| v1.50 | 2026-12-27 | 用户明确要求按 v1.31 原型修改业务代码，冻结 v1.31 |
| v1.51 | 2026-12-28 | 加入 P15 项目概览、编辑和邀请流程，待评审 |
| v1.52 | 2026-12-28 | 三角色复评通过，冻结 P15 v1.32 |

---

## v1.32 项目概览（已冻结）

2026-12-28，基于 759b0380 工作区冻结 v1.32，未提交。index.html SHA-256 为 27acf8f96c68fe1c7b768098e0ce59b0c57d6581a6ec1546bc4b6e327c8deb7b。独立 agent 代行产品、前端、测试三角色。首评指出无权限信息残留、暗色侧栏对比不足和校验提示位置。修正后三角色复评通过，画板 193–208、1280 长文本、动态筛选、失败重试及取消清空均通过。

[项目概览](./index.html#/project-overview) · [画板 193–208、路由参数及验收清单](./prototype-spec.md) · [功能设计](../../../superpowers/features/20261228-pm-project-overview/design.md)

统一入口保持 `#/overview`。从仓库根目录执行 `node docs/superpowers/features/20261228-pm-project-overview/verify-prototype.mjs` 输出画板（Chrome，1440×900 @2x，capture=1）。仅验证可指定 PM_CAPTURE=0。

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

画板 131–156，每页依次为 default、picker、empty、loading、error、permission、invalid、dense、long、dark、bound、unbind、blocked。默认去掉 overlay，选择器使用 overlay=bind，暗色加 theme=dark，其他场景加 binding=场景名。支持 capture=1。2026-12-27 用户要求进入正式开发，冻结 815c025c 中的统一原型和画板 131–156。


## v1.28 全局设置（已冻结）

[字段管理](./index.html#/global/fields) 与 [状态管理](./index.html#/global/statuses) 共用名称搜索、分页和详情。ASSUMPTION：系统项只读，已引用项不可删除，编辑保留类型或阶段。字段列表选项按行维护。状态分待处理、进行中、已完成。刷新恢复样例。

画板见 shots/ 下 P11、P12 各 13 张。默认页可加 ?capture=1，异常与数据场景用 state=empty/loading/error/permission/invalid/dense/long，暗色用 theme=dark，弹窗用 overlay=new/edit/detail/delete。2026-12-27 用户确认冻结 P11、P12 及画板 105–130。基于 8022f802 工作区，未提交。P06 v1.29 不在本次冻结范围。

## P01 v1.25 已冻结（本节优先于旧版基线）

分页固定在列表底部右侧，工具栏固定在顶部，所有条件全部匹配，表头吸顶，仅数据区滚动。搜索框常驻，默认自动识别，在本视图可搜索字段中匹配关键词，也可指定单字段。点击搜索或按 Enter 提交。状态、优先级和风险等级列提供快捷过滤，选全部仅解除该列条件。保留表头排序，移除工具栏显示、排序和密度切换。过滤器独立展开，条件可增删，过滤后回第一页，取消保留原结果。保留预设页签，移除保存视图。

画板见 shots/list-*.png，入口为 [长列表](index.html#/workbench?size=50)、[搜索](index.html#/workbench?menu=search)、[表头筛选](index.html#/workbench?menu=status)、[过滤器](index.html#/workbench?overlay=filter&fpreset=advanced)。

## 1. 怎么打开

零依赖单文件，直接双击：

```text
docs/product/06-prototype/pm/index.html
```

默认进入 PM 模块总览 `#/overview`；直接访问 `#/workbench` 进入项目工作项列表。点击左侧帮助中心上方的「原型导航」可切换状态，按 Esc 收起；`capture=1` 时隐藏导航与版本角标。

## 2. 路由

| 页面 | Hash |
|------|------|
| PM 模块总览（默认） | `#/overview` |
| 项目工作项列表 | `#/workbench` |
| 事项详情弹窗（叠加在列表上） | `#/workbench?detail=1` |
| 类型筛选 | `#/workbench?type=requirement|task|bug|iteration|test_case|story|tech_debt` |
| 视图与搜索设置 | `#/settings/views` |
| 批量操作配置 | `#/settings/bulk-actions` |

事项类型管理仍在专题原型：[20261019-pm-work-item-types](../../../superpowers/features/20261019-pm-work-item-types/prototype/index.html)。

## 3. 状态参数

| 参数 | 取值 |
|------|------|
| `type` | 类型 code |
| `view` | `dev` / `mine` / `week` / `blocked` |
| `q` | 搜索关键词 |
| `cols` | 显示列字段 key，逗号分隔 |
| `search` | 搜索字段 key，逗号分隔 |
| `ff` | 筛选字段 key，逗号分隔 |
| `density` | `standard` / `compact` |
| `sort` | `field:ASC` / `field:DESC`，多列用逗号分隔，如 `priority:ASC,updated:DESC` |
| `page` | 当前页码 |
| `size` | `10` / `20` / `50` / `100`（默认 10） |
| `sel` | 选中行 id，逗号分隔（仅当前页） |
| `scope` | `selected` / `query` / `all`（导出范围） |
| `ef` | 导出字段 key，逗号分隔 |
| `state` | `empty` / `loading` / `error` / `permission` / `dense` / `long` / `selected` |
| `overlay` | `view-config` / `bulk-edit` / `import` / `export` / `filter` / `delete` / `preview` / `action-edit` / `transition` / `discard` |
| `tab` | 视图配置：`columns` / `search` / `filter` |
| `detail` | 事项 id（打开详情弹窗） |
| `dstate` | 详情弹窗状态：`loading` / `error` / `permission` |
| `dtab` | 详情弹窗页签：`detail` / `activity` / `comments` |
| `step` | `upload` / `mapping` / `result` |
| `field` | 批量编辑当前字段 key |
| `id` | 快速预览事项 id |
| `disabledActions` | 演示关闭的批量动作 code，逗号分隔 |
| `enabledActions` | 演示启用默认关闭的动作（如 `delete`） |
| `code` | 动作编辑弹层目标动作 code |
| `ty` / `rp` / `mod` / `parent` / `fix` / `labels` / `watch` / `env` | 详情保存后的扩展字段覆盖 |
| `invalid` | `1`（批量编辑或详情校验失败） |
| `f` | 筛选条件树 JSON |
| `fpreset` | `advanced`（应用内置高级筛选） |
| `preset` | `incomplete`（缺值条件演示） |
| `filterInvalid` | `1`（筛选缺值校验失败） |
| `c_status` / `c_priority` / `c_risk` | 简单筛选条件值，逗号分隔 |
| `edit` | `1`（详情编辑态；只读状态下强制失效） |
| `descTab` | `write` / `preview`（描述编辑/预览） |
| `desc` | `short`（评论截图用短描述） |
| `inline` | `status` / `priority` / `type` / `assignee` / `reporter` / `iteration` / `risk` / `end_time` / `storyPoints` / `fixVersion` / `module` / `parent` / `labels` / `watchers` / `environment` / `title`（直接打开内联编辑器） |
| `descEdit` | `1`（描述单字段 Markdown 编辑） |
| `recent` | `status`（操作记录追加示例） |
| `actPage` / `actSize` | 操作记录页码 / 每页条数（5、10、20） |
| `n` / `d` / `s` / `p` / `a` / `end_time` / `it` / `sp` / `risk` | 详情保存后的字段覆盖 |
| `theme` | `dark` |
| `capture` | `1` |

## 4. 画板清单

除标注 1280 的三张外，其余为 1440×900 @2x。

| # | 文件 | URL |
|---|------|-----|
| 01 | `shots/01-overview.png` | `?capture=1#/overview` |
| 02 | `shots/02-workbench-default.png` | `?capture=1#/workbench` |
| 03 | `shots/03-workbench-type-bug.png` | `?capture=1#/workbench?type=bug` |
| 04 | `shots/04-workbench-empty.png` | `?capture=1#/workbench?state=empty` |
| 05 | `shots/05-workbench-loading.png` | `?capture=1#/workbench?state=loading` |
| 06 | `shots/06-workbench-error.png` | `?capture=1#/workbench?state=error` |
| 07 | `shots/07-workbench-permission.png` | `?capture=1#/workbench?state=permission` |
| 08 | `shots/08-workbench-dense.png` | `?capture=1#/workbench?state=dense` |
| 09 | `shots/09-workbench-long.png` | `?capture=1#/workbench?state=long` |
| 10 | `shots/10-workbench-selected.png` | `?capture=1#/workbench?state=selected` |
| 11 | `shots/11-overlay-view-config.png` | `?capture=1#/workbench?overlay=view-config&tab=columns` |
| 12 | `shots/12-overlay-view-search.png` | `?capture=1#/workbench?overlay=view-config&tab=search` |
| 13 | `shots/13-overlay-bulk-edit.png` | `?capture=1#/workbench?state=selected&overlay=bulk-edit` |
| 14 | `shots/14-overlay-bulk-edit-invalid.png` | `?capture=1#/workbench?state=selected&overlay=bulk-edit&invalid=1` |
| 15 | `shots/15-overlay-import-upload.png` | `?capture=1#/workbench?overlay=import&step=upload` |
| 16 | `shots/16-overlay-import-mapping.png` | `?capture=1#/workbench?overlay=import&step=mapping` |
| 17 | `shots/17-overlay-import-result.png` | `?capture=1#/workbench?overlay=import&step=result` |
| 18 | `shots/18-overlay-export.png` | `?capture=1#/workbench?overlay=export` |
| 19 | `shots/19-overlay-filter.png` | `?capture=1#/workbench?overlay=filter` |
| 20 | `shots/20-overlay-delete.png` | `?capture=1#/workbench?state=selected&overlay=delete&enabledActions=delete` |
| 21 | `shots/21-overlay-preview.png` | `?capture=1#/workbench?overlay=preview&id=1` |
| 22 | `shots/22-settings-views.png` | `?capture=1#/settings/views` |
| 23 | `shots/23-settings-bulk-actions.png` | `?capture=1#/settings/bulk-actions` |
| 24 | `shots/24-overlay-action-edit.png` | `?capture=1#/settings/bulk-actions?overlay=action-edit&code=bulk-edit` |
| 25 | `shots/25-workbench-dark.png` | `?capture=1#/workbench?theme=dark` |
| 26 | `shots/26-overlay-filter-invalid.png` | `?capture=1#/workbench?overlay=filter&preset=incomplete&filterInvalid=1` |
| 27 | `shots/27-workbench-filtered.png` | `?capture=1#/workbench?fpreset=advanced` |
| 28 | `shots/28-detail-default.png` | `?capture=1#/workbench?detail=1` |
| 29 | `shots/29-detail-edit.png` | `?capture=1#/workbench?detail=1&edit=1` |
| 30 | `shots/30-detail-invalid.png` | `?capture=1#/workbench?detail=1&edit=1&invalid=1` |
| 31 | `shots/31-detail-permission.png` | `?capture=1#/workbench?detail=1&dstate=permission` |
| 32 | `shots/32-detail-comments.png` | `?capture=1#/workbench?detail=1&dtab=comments` |
| 33 | `shots/33-overlay-transition.png` | `?capture=1#/workbench?detail=1&overlay=transition` |
| 34 | `shots/34-overlay-discard.png` | `?capture=1#/workbench?detail=1&edit=1&overlay=discard` |
| 35 | `shots/35-detail-loading.png` | `?capture=1#/workbench?detail=1&dstate=loading` |
| 36 | `shots/36-detail-error.png` | `?capture=1#/workbench?detail=1&dstate=error` |
| 37 | `shots/37-detail-dark.png` | `?capture=1#/workbench?detail=1&theme=dark` |
| 38 | `shots/38-detail-markdown-preview.png` | `?capture=1#/workbench?detail=1&edit=1&descTab=preview` |
| 39 | `shots/39-detail-activity.png` | `?capture=1#/workbench?detail=1&dtab=activity` |
| 40 | `shots/40-inline-status.png` | `?capture=1#/workbench?detail=1&inline=status` |
| 41 | `shots/41-inline-priority.png` | `?capture=1#/workbench?detail=1&inline=priority` |
| 42 | `shots/42-inline-date.png` | `?capture=1#/workbench?detail=1&inline=end_time` |
| 43 | `shots/43-inline-type.png` | `?capture=1#/workbench?detail=1&inline=type` |
| 44 | `shots/44-inline-watchers.png` | `?capture=1#/workbench?detail=1&inline=watchers` |
| 45 | `shots/45-inline-title.png` | `?capture=1#/workbench?detail=1&inline=title` |
| 46 | `shots/46-description-edit.png` | `?capture=1#/workbench?detail=1&descEdit=1` |
| 47 | `shots/47-activity-updated.png` | `?capture=1#/workbench?detail=1&dtab=activity&recent=status` |
| 48 | `shots/48-activity-page2.png` | `?capture=1#/workbench?detail=1&dtab=activity&actPage=2` |

| 50 | `shots/50-overlay-preview.png` | `?capture=1#/workbench?overlay=preview&id=2` |
| 51 | `shots/51-detail-delete.png` | `?capture=1#/workbench?detail=1&overlay=delete&enabledActions=delete` |
| 52 | `shots/52-workbench-1280.png` | `?capture=1#/workbench`（1280×800 @2x） |
| 53 | `shots/53-detail-1280.png` | `?capture=1#/workbench?detail=1`（1280×800 @2x） |
| 54 | `shots/54-overview-1280.png` | `?capture=1#/overview`（1280×800 @2x） |

### 4.1 重新截图

```bash
cd docs/product/06-prototype/pm
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BASE="file://$PWD/index.html"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=2 --window-size=1440,900 --virtual-time-budget=2500 \
  --screenshot=shots/01-overview.png "$BASE?capture=1#/overview"
```

## 5. 已实现的原型交互

- 左侧项目类型导航，7 个启用类型与数量，点击即筛选；
- 类型数量合计与「全部工作项」一致；
- 视图页签、脏标记；
- 显示列勾选、顺序、恢复默认、默认排序；
- 搜索字段配置，搜索提示与匹配范围同步；
- 筛选字段配置与条件 chip；
- 高级筛选构建器：字段、操作符、值、全部匹配、预计匹配数；
- 缺值条件阻止应用并汇总提示；
- 行选择、全选当前页、底部批量栏；翻页、切类型、切视图会清空选择；
- 分页每页 10/20/50/100（默认 10），页码、跳页与每页条数写入 URL；视图页签行、工具栏与分页使用同一总数；
- 事项详情以弹窗叠加在列表上，关闭后列表的视图/搜索/筛选/分页状态保持不变；
- Shift+点击表头追加多列排序；
- 批量编辑字段切换、清空值、影响预览、校验失败；
- 导入三段式：上传 → 字段映射 → 校验与执行；
- 导出范围（选中/查询/全部）与字段勾选可交互，条数与摘要随范围变化，至少保留 1 个字段；
- 批量操作配置：动作启停、角色、上限、二次确认、字段白名单；关闭的动作不出现在批量栏与行操作，直接构造弹层 URL 会提示动作已关闭；
- 默认关闭的删除可在批量配置中显式启用；
- 保存配置在当前会话内生效，脏标记随之清除；
- 无权限状态隐藏全部写操作；直接构造 `edit=1`、`inline=*`、写操作弹层也强制只读；
- 事项详情双栏，顶部页签「详情 / 操作记录 / 评论」，右栏属性常驻；
- 标题/描述/属性内联编辑、完整编辑态、状态流转、评论与活动、校验与未保存确认；
- 描述支持 Markdown：阅读态渲染、编辑/预览页签、工具栏插入语法、字符数统计；
- 评论与快速预览共用 Markdown 渲染器，评论发表后立即刷新计数与列表；
- 事项不存在时展示 404 态，快速预览与详情一致；跳页超出范围会提示并不写入 URL；
- 亮 / 暗主题。

## 6. 覆盖与资产

| 资产 | 位置 |
|------|------|
| 模块总览 | 本原型 `#/overview` |
| 工作台改版专题 | [20261019-pm-workbench-redesign](../../../superpowers/features/20261019-pm-workbench-redesign/prototype/index.html) |
| 事项类型专题 | [20261019-pm-work-item-types](../../../superpowers/features/20261019-pm-work-item-types/prototype/index.html) |
| 列表配置与批量设计 | [design.md](../../../superpowers/features/20261019-pm-list-config-bulk/design.md) |
| PM 设计 / 接口 | [pm-design.md](../../../pm/pm-design.md)、[pm-api.md](../../../pm/pm-api.md) |

## 7. 评审记录

| 版本 | 日期 | 评审人 | 结论 | 冻结提交 | 备注 |
|------|------|--------|------|----------|------|
| 1.0 | 2026-10-19 | 产品 / 前端 / 测试 | 已冻结 | — | 等待查看效果 |
| 1.1 | 2026-10-19 | 产品 / 前端 / 测试 | 已冻结 | — | 新增高级筛选构建器 |
| 1.2 | 2026-10-19 | 产品 / 前端 / 测试 | 已冻结 | — | 新增可编辑事项详情 |
| 1.3 | 2026-10-20 | 产品 / 前端 / 测试 | 已冻结 | — | 详情描述支持 Markdown |
| 1.4 | 2026-10-20 | 产品 / 前端 / 测试 | 已冻结 | — | 详情页签上移并改为详情/操作记录/评论 |
| 1.5 | 2026-10-20 | 产品 / 前端 / 测试 | 已冻结 | — | 详情支持单字段内联更新 |
| 1.6 | 2026-10-20 | 产品 / 前端 / 测试 | 已冻结 | — | 全部字段单字段更新 + 操作记录 |
| 1.7 | 2026-10-20 | 产品 / 前端 / 测试 | 已冻结 | — | 操作记录分页 + 最新在前 |
| 1.8 | 2026-10-20 | 独立评审 agent | **不可冻结 → 已修复，待复评** | — | 发现 P0 2 项、P1 7 项、P2 14 项、P3 12 项；P0/P1 与必须修复项已修复，等待再次独立评审 |
| 1.9 | 2026-10-20 | 独立复评 agent | **4 个阻断项已修复，待二次复评** | — | 复评确认 8 项通过、4 项未通过；导出字段勾选、画板 42、规格页大小与 AC-29 字段名已修复 |
| 1.9 | 2026-10-20 | 独立验证 agent | **通过，可进入冻结流程** | 待签字后填写 | 4 个阻断项全部关闭；12 个 URL 回归无 JS 错误与横向滚动；待产品 / 前端 / 测试签字 |
| 1.9 | 2026-10-21 | 产品 / 前端 / 测试（独立评审 agent 代行） | **有条件通过** | 待用户确认提交号 | 需先关闭 4 项 P1：显示列上移/下移无处理器（AC-03）、筛选面板越出筛选字段配置（AC-05）、批量配置仅启停可设置（AC-10）、批量编辑空值假成功；其余 P2 见 contract §9 |
| 1.9 | 2026-10-21 | 产品 / 前端 / 测试（独立复评 agent 代行） | **通过，可冻结** | 6741712 | 4 项 P1 全部关闭；列排序、筛选白名单、批量编辑空值校验/清空、批量配置保存复验通过；52 个 URL×视口回归 0 JS 错误、0 横向滚动。遗留 P2：`actionConfig` 仅随当前 URL 保留，「返回工作项」或侧栏入口会丢失，建议实现阶段补会话变量或参数透传。 |
| 1.10 | 2026-10-22 | 用户（布局评审） | **已冻结** | 本分支本次提交 | 删除页头；导入/导出/新建移至视图页签行；移除「+ 添加筛选」条件行，筛选只保留工具栏入口；独立 agent 两轮校验通过（见 changes.md §6.5/§6.6） |
| 1.11 | 2026-10-22 | 用户（详情形态） | **已冻结** | 本分支本次提交 | 事项详情改为居中大弹窗，URL 收敛到列表 `detail` 参数并移除 `/items` 路由；React 实现已对齐，差异见 `20261022-pm-detail-modal/changes.md` 偏差 23–28 |
| 1.12 | 2026-10-22 | 用户（全局布局） | **已被 1.13 取代** | — | header 改为全局；左侧为产品菜单，右侧为菜单内容 |
| 1.13 | 2026-10-24 | 用户（全局布局） | **已冻结** | 本分支本次提交 | 顶部左侧为产品选择（品牌 + 下拉）；其后展示产品名称；侧栏只保留菜单；React 实现已对齐，差异见 `20261022-pm-global-layout/changes.md` §3 |

| 1.31 | 2026-12-27 | 用户 | **已冻结** | 当前工作区，待明确提交 | 用户要求按该原型修改业务代码；独立审查与回归见功能 changes.md |

## 8. 维护规则

1. 本页是 PM 模块唯一原型入口；新增页面、状态或弹层必须先登记到 `#/overview`。
2. 功能目录只引用本原型，不复制页面，避免出现多份基线。
3. 修改核心画面后同步更新 `shots/` 与 `prototype-spec.json`，并升版本。
4. 事项类型与工作台专题原型保留为细节参考，模块总览负责串联。

## 9. 已知限制

- 批量更新、批量流转、批量操作配置接口尚未落地，原型为交互规格；
- 导入导出的列与错误明细为固定样例；
- 视图配置与批量动作配置仅会话/URL 生效，刷新后回到默认；
- 批量动作的角色、字段白名单、单次上限与二次确认在当前会话/URL 内生效，刷新后重置；
- 详情校验错误汇总固定为「标题 + 故事点」两个字段，用于演示字段级错误；
- 类型数量与 128 条事项为样例数据，需后端聚合；
- 看板、燃尽、工时未在本版原型范围；自动化 P13/P14 已于 v1.31 纳入。
- 首版只提供可视化筛选构建器，不提供原始 JQL/表达式编辑。
- 详情描述使用内置 Markdown 渲染器，支持常用语法；生产接入统一 Markdown 渲染器并做安全审计。
- 评论与活动首版分页签；Markdown 暂不支持图片上传、@ 提及与内联评论。


## 项目配置与流转矩阵 v1.15（已冻结）

从总览进入 [工作流](./index.html#/settings/workflow?type=task)。P07–P10 路由为 #/settings/ 下的 issue-types、fields、workflow、members。使用 type=task 或 bug，state 参数见 JSON，theme=dark，capture=1 隐藏原型标识。参考 1440×900 @2x，A2。工作流使用原有状态标签、原生表格和带可访问名称的开关，正式实现对应 SidebarMenuButton、Switch、Button 与语义表头。样例为内存数据，按类型即时更新，直接联动单项详情，刷新还原。只读角色不能修改。不提供删除操作。

画板按规格 AC-31 起依次编号 55–96，文件名 NN-Pxx-state.png。v1.15 尚未冻结。

开关按方向独立生效。校验失败时保持原值并说明原因。无底部操作栏、待保存计数或变更底色。刷新重置。

## v1.15 实施基线
2026-12-25 用户确认实施，基于 832c8d2 工作区，统一原型 SHA256 1c9e4d7f4f3a8faa7593b04933a91a814bfe3d8cfe4944963d36e55b9e94819b，尚未提交。正式版 POST /pm/status/workflow/toggle 按项目加锁，沿用保存权限，在流转 JSON 保存 paused，无表迁移。成功刷新仍有效，失败保持原值。


## P08 事项类型字段 v1.17（已冻结）
字段页不设页签，工作流通过侧栏进入。保留返回、类型选择、搜索和新建时隐藏筛选。添加字段可选择已有字段或新建自定义字段；仅额外字段显示删除按钮，确认后只移出当前类型。原型按类型在内存保存，刷新重置。画板 65–74、97–99，state=add 或 delete 直达弹窗。

2026-12-26 用户确认实施，基于 24e4f14 工作区，统一原型 SHA256 9407d3d6e3f0f29811f3cc570eb12acca50a5307050ff72202a72d4f3893d7ed。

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

[选项面板](index.html#/workbench?overlay=filter&preset=picker&menu=values) · [日历](index.html#/workbench?overlay=filter&preset=picker&menu=calendar) · 画板 list-values.png、list-calendar.png。

2026-12-26 用户确认 P01 v1.25，基于 0709607 工作区，未提交。index.html SHA256 为 08e2d19c7acba3e7f118c92e3387b1447261262eed12f236cb8261a8d111b83b。评审依据为前端组件核对、Chrome 原型验证及用户确认。

## v1.26 事项类型下钻（已冻结）
项目配置侧栏保留事项类型、成员与权限。P07 每行的字段配置和工作流分别进入 P08 和 P09。详情首行显示返回箭头与固定类型名，第二行仅有字段、工作流两个页签，右侧操作仅在字段页显示。切换保留类型，返回恢复本次列表搜索。
从 `#/settings/issue-types` 进入，直达示例 `#/settings/workflow?type=test_case`。画板沿用 shots 下 P07–P09 全部状态。本节替代旧版平级导航和类型下拉规则。

2026-12-26 用户通过 v1.26，基于 8022f802 工作区冻结，index.html SHA256 c555fb557b81f0acf4c09a49cbb3c251c3d4e42940559ada73a6a2f8471082ea。

## P01 新建工作项 · v1.27 已冻结

[打开需求弹窗](index.html#/workbench?type=requirement&overlay=create)；去掉 type 可选类型。左侧标题与格式编辑，右侧基础字段，顶部父项，底部连续新建、取消、新建。画板 shots/P01-create-{state}.png 对应 state 参数 default、empty、loading、error、permission、invalid、long、dense、discard、dark，深色使用 theme=dark，截图追加 capture=1。2026-12-27 用户通过评审，冻结 v1.27。未提交，index.html SHA-256 为 f9fc6a072aad7c725476fdb6c82b9f1a61fd6c399bc014a590457047b9de1bee。

## P06 关联信息 · v1.29 已冻结

[父需求](index.html#/workbench?detail=5) → 点击子项编号或标题进入 [子任务](index.html#/workbench?detail=13) → 点击父事项返回需求。原列表的筛选和页码保留。顶部和右侧计划显示迭代名称。

画板为 1440×900 @2x，截图追加 capture=1。用户已通过评审。

| 状态 | 路由 | 画板 |
|---|---|---|
| parent | [打开](index.html#/workbench?detail=5) | [截图](shots/P06-rel-parent.png) |
| child | [打开](index.html#/workbench?detail=13) | [截图](shots/P06-rel-child.png) |
| empty | [打开](index.html#/workbench?detail=2) | [截图](shots/P06-rel-empty.png) |
| loading | [打开](index.html#/workbench?detail=5&rel=loading) | [截图](shots/P06-rel-loading.png) |
| error | [打开](index.html#/workbench?detail=5&rel=error) | [截图](shots/P06-rel-error.png) |
| permission | [打开](index.html#/workbench?detail=5&rel=permission) | [截图](shots/P06-rel-permission.png) |
| readonly | [打开](index.html#/workbench?detail=13&dstate=permission) | [截图](shots/P06-rel-readonly.png) |
| missing | [打开](index.html#/workbench?detail=13&rel=missing) | [截图](shots/P06-rel-missing.png) |
| dense | [打开](index.html#/workbench?detail=5&rel=dense) | [截图](shots/P06-rel-dense.png) |
| long | [打开](index.html#/workbench?detail=13&rel=long) | [截图](shots/P06-rel-long.png) |
| dark | [打开](index.html#/workbench?detail=5&theme=dark) | [截图](shots/P06-rel-dark.png) |
| edit | [打开](index.html#/workbench?detail=13&edit=1) | [截图](shots/P06-rel-edit.png) |
| invalid | [打开](index.html#/workbench?detail=13&edit=1&invalid=1) | [截图](shots/P06-rel-invalid.png) |
| delete | [打开](index.html#/workbench?detail=13&overlay=delete&enabledActions=delete) | [截图](shots/P06-rel-delete.png) |

2026-12-27 用户确认冻结 P06 v1.29，基于未提交的统一原型，index.html SHA-256 为 2bbb26cd3356969a1eca5a6d3e041bbf73ef4259a59ac1ff9638b621a861db6e。
