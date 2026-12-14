# 项目管理业务组件规范

> 日期 2026-12-14 · 版本 v0.1 · 适用于 React 前端的工作项展示与详情入口

### 变更记录

| 版本 | 日期 | 变更说明 |
|---|---|---|
| v0.1 | 2026-12-14 | 统一八个工作项组件的接口、展示、复用边界与验收方法 |

## 1. 从这里开始

在列表、详情、看板或工作流中展示工作项，统一从 `@/modules/pm/components/work-item` 导入。新页面先查下表。编辑控件、查询、权限、状态流转和批量写入仍由原容器管理。组件随 PM 模块发布，无新增运行依赖。

![八个工作项组件的常规值、空值和未知值](../superpowers/features/20261214-pm-components/shots/components-light.png)

[查看暗色组件图例](../superpowers/features/20261214-pm-components/shots/components-dark.png) · 图例直接渲染公共导出的组件，包含配置类型“变更评审”、自定义终态和未解析人员。

| 要展示什么 | 组件与参数 | 展示规则 |
|---|---|---|
| 编号 | `WorkItemKey(value?)` | 保留项目编号原文，等宽小号字，空值为 — |
| 类型 | `WorkItemType(code, types?)` | 项目名称优先，依次回退至内置名称、原始编码。未知类型使用 Layers 图标 |
| 状态 | `WorkItemStatus(code?, definition?)` | 工作流名称与语义点同时显示。定义与编码不匹配时忽略定义。无值显示“未设置” |
| 优先级 | `WorkItemPriority(value?)` | 紧急、高、中、低对应双上箭头、上箭头、等号、下箭头。未知值显示原文，空值为 — |
| 负责人等人员 | `WorkItemPerson(id?, people, empty?)` | 头像首字加姓名。无昵称用账号，无匹配记录显示 #ID。未分配默认显示“未分配”，列表传入 — |
| 截止时间 | `WorkItemDueDate(value?, withTime?)` | 默认显示日期，详情传 withTime 展示至秒。分别用 — 和“未设置”表示空值。沿用服务端时间，不推断时区与逾期 |
| 列表标题 | `WorkItemTitleLink(title, to)` | 单行显示，超长省略，保留完整标题和键盘焦点。详情弹窗内使用 h1 |
| 看板卡片 | `WorkItemCard(item, to, people)` | 顶部编号和优先级，正文最多三行，底部负责人。整卡一个链接，状态由列头表示 |

[公共导出](../../frontend/src/modules/pm/components/work-item/index.ts) · [字段源码](../../frontend/src/modules/pm/components/work-item/fields.tsx) · [链接与卡片](../../frontend/src/modules/pm/components/work-item/links.tsx) · [领域类型](../../frontend/src/modules/pm/types/index.ts)

## 2. 页面效果与使用场景

以下为本地 Chromium 渲染的真实应用，使用模拟数据。截图用于说明组件效果，原型评审以[产品原型目录](../product/06-prototype/pm/README.md)为准。

### 列表与详情

列表通过 `renderPmCell` 分发列，统一编号、类型、状态、优先级、人员、截止时间和标题链接。保留用户列顺序、筛选、排序和分页。类型列按四个汉字加图标预留空间。列数过多时表格横向滚动，标题保留可读宽度。

![工作项列表，项目配置的研发任务、负责人和优先级](../superpowers/features/20261214-pm-components/shots/list.png)

详情标题桌面端 22px，窄屏 20px，长单词允许换行，操作区在窄屏移到下一行。顶部摘要、右侧属性和状态菜单使用相同定义。菜单中每项只显示一次名称，“当前”和“工作流不允许”保留为独立说明。

![工作项详情与属性区](../superpowers/features/20261214-pm-components/shots/detail.png)

[390px 详情](../superpowers/features/20261214-pm-components/shots/detail-mobile.png) · [状态菜单](../superpowers/features/20261214-pm-components/shots/status-menu.png) · [1024px 多列表格](../superpowers/features/20261214-pm-components/shots/list-wide-columns.png)

### 看板与工作流

卡片使用现有列分页返回的字段。查询没有提供截止时间时不展示日期，不为单张卡补查详情。工作流配置页复用同一状态组件呈现起点和终点，动作名称仍为文本。

![按状态分列的工作项看板](../superpowers/features/20261214-pm-components/shots/board.png)

[暗色看板](../superpowers/features/20261214-pm-components/shots/board-dark.png) · [工作流](../superpowers/features/20261214-pm-components/shots/workflow.png)

### 结果状态

| 状态 | 容器职责 |
|---|---|
| [首次加载](../superpowers/features/20261214-pm-components/shots/loading.png) | 使用 DataTable 骨架，等待请求结果 |
| [查询成功但无记录](../superpowers/features/20261214-pm-components/shots/empty.png) | 显示空态，提供清空条件的操作 |
| [请求失败](../superpowers/features/20261214-pm-components/shots/error.png) | 展示错误和重试，不显示误导性的总数和分页 |
| [无权访问](../superpowers/features/20261214-pm-components/shots/permission.png) | 展示无权提示，隐藏数据、总数和分页 |

## 3. 接入示例

在 Router 内渲染以下示例。人员映射由页面一次性准备，卡片只依赖四个业务字段。列表详情链接应通过现有 `detailHref` 构造，保留查询参数。

```tsx
import {
  WorkItemCard, WorkItemStatus, WorkItemType, type WorkItemPeople,
} from '@/modules/pm/components/work-item'

const people: WorkItemPeople = new Map([
  ['9007199254740993', { username: 'lin', displayName: '林小满' }],
])
const item = {
  title: '流水线超时后自动恢复日志订阅',
  itemKey: 'DEVOPS-2417',
  assigneeId: 7,
  priority: 'critical',
}

export function Sample() {
  return (
    <section>
      <WorkItemType code="audit" types={[{ code: 'audit', name: '变更评审' }]} />
      <WorkItemStatus definition={{ statusCode: 'verified', statusName: '已验收', isFinal: 1 }} />
      <WorkItemCard item={item} people={people} to="/pm/projects/1/items/task?detail=2417" />
    </section>
  )
}
```

上例有意让负责人 7 缺少映射，应显示 #7。将字典键换为 '7' 后显示林小满。项目配置新增 audit 类型即可显示“变更评审”，无需给每个页面增加分支。新类型的创建、工作流绑定和查询能力由后端配置决定。

## 4. 复用与扩展规则

| 层次 | 负责 | 约束 |
|---|---|---|
| 全局 UI 与控制台 | Avatar、StatusIcon、Dialog、DataTable、语义颜色和焦点 | 不在 PM 复制基础组件或新建色板 |
| PM 字段 | 名称、图标、空值、长文本和显示精度 | 无请求、无权限判断、无路由拼接。不依赖页面级状态 |
| PM 组合组件 | 卡片、标题链接 | 接收目的地址，保持单个焦点。禁止在链接内嵌套按钮或链接 |
| 页面、对话框和 Hook | 数据、字段元信息、选中态、路由、提交和重试 | 编辑用原有控件。原生 option、导航文案、摘要和操作名称可保留纯文本 |

- **单条状态**按工作项类型再按状态编码查找，防止不同工作流同码串名。终态优先使用 success，初态使用 progress，其余交给全局字典。未知状态保留文字并使用中性色。不能仅靠颜色传达状态。批量流转候选与筛选标签仍按编码合并，跨类型同码时保留首个定义。不同含义应使用不同编码。
- **优先级**共用 `PRIORITY_OPTIONS` 和 `priorityLabel`。现有四档的图标和颜色只在字段组件维护。新增业务优先级前先核对接口允许值。
- **人员**通过 [useWorkItemPeople](../../frontend/src/modules/pm/hooks/useWorkItemPeople.ts) 复用项目维度的查询缓存。接口提供人员选项，项目 ID 用来区分缓存。ID 作为字符串查表，禁止先转 Number。若接口已丢失精度，前端无法还原。人员数据变化后重建 Map，每个单元格只查一次。大组织场景需评估选项全量返回成本。
- **自定义字段**从 [columns.tsx](../../frontend/src/modules/pm/utils/columns.tsx) 接入。已有字段类型优先复用，新增字段类型同时核对列表、详情、编辑、筛选和排序支持。缺少定义的列显示 —，数值 0 与布尔值 false 均是有效值。
- **主题与可访问性**沿用 bg-card、bg-muted、text-foreground、text-muted-foreground 和全局状态令牌。装饰图标对读屏隐藏，操作保留可见焦点。长名称必须保留完整文本，不能用 title 属性替代可读标签。

## 5. 改动验收

在 frontend 目录运行以下命令。首次安装依赖执行 npm ci，缺少浏览器执行 npx playwright install chromium。也可设置 CHROMIUM_PATH 指向现有可执行文件。

```sh
npm test -- src/modules/pm
npm run build
npm test
node e2e/pm-components.mjs
```

- [ ] 使用公共导出，删除页面内重复的名称映射、图标与状态样式。
- [ ] 验证项目重命名、未知编码、空值、长 ID 和长标题。状态菜单保留禁用原因。
- [ ] 覆盖列表加载、空、失败、无权限及详情、看板，核对浅色和暗色、键盘焦点和窄屏。
- [ ] 核对单元格与卡片无逐条请求。路由参数、分页与写入行为保持兼容。
- [ ] 对比 frontend/test-results/pm-components 与原型，记录差异。更新规范和用例，评审通过后再更新视觉基线。

[用例与复现](../superpowers/features/20261214-pm-components/test-cases.md) · [变更与验收边界](../superpowers/features/20261214-pm-components/changes.md)
