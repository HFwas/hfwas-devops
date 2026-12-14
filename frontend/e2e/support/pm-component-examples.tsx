import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import '@/index.css'
import {
  WorkItemCard, WorkItemDueDate, WorkItemKey, WorkItemPerson,
  WorkItemPriority, WorkItemStatus, WorkItemTitleLink, WorkItemType,
} from '@/modules/pm/components/work-item'

const people = new Map([['7', { username: 'lin', displayName: '林小满' }]])
const item = { itemKey: 'DEVOPS-2417', title: '流水线超时后自动恢复日志订阅', assigneeId: 7, priority: 'critical' }
const route = '/pm/projects/1/items/task?detail='
const due = '2026-12-18T18:00:00'

function Example({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  return (
    <section className="flex items-center border-b py-4 last:border-b-0">
      <h2 className="flex w-80 shrink-0 items-center gap-4 font-medium">
        <span className="w-16">{label}</span>
        <code className="text-xs text-muted-foreground">{name}</code>
      </h2>
      <div className="flex min-w-0 items-center gap-6">{children}</div>
    </section>
  )
}

// Only mounted in the Playwright fixture, with the same theme and public exports as the app.
function Examples() {
  const { pathname, search } = useLocation()
  return (
    <main className="bg-background px-8 py-4 text-sm text-foreground" data-location={pathname + search}>
      <Example label="编号" name="WorkItemKey">
        <WorkItemKey value={item.itemKey} /><WorkItemKey />
      </Example>
      <Example label="类型" name="WorkItemType">
        <WorkItemType code="requirement" /><WorkItemType code="task" /><WorkItemType code="bug" />
        <WorkItemType code="test_case" /><WorkItemType code="audit" types={[{ code: 'audit', name: '变更评审' }]} />
      </Example>
      <Example label="状态" name="WorkItemStatus">
        <WorkItemStatus definition={{ statusCode: 'in_progress', statusName: '进行中' }} />
        <WorkItemStatus definition={{ statusCode: 'blocked', statusName: '已阻塞' }} />
        <WorkItemStatus definition={{ statusCode: 'verified', statusName: '已验收', isFinal: 1 }} />
        <WorkItemStatus />
      </Example>
      <Example label="优先级" name="WorkItemPriority">
        {['critical', 'high', 'medium', 'low', 'P0'].map(value => <WorkItemPriority key={value} value={value} />)}
      </Example>
      <Example label="人员" name="WorkItemPerson">
        <WorkItemPerson id={7} people={people} /><WorkItemPerson people={people} /><WorkItemPerson id={42} people={people} />
      </Example>
      <Example label="截止时间" name="WorkItemDueDate">
        <WorkItemDueDate value={due} /><WorkItemDueDate value={due} withTime /><WorkItemDueDate withTime />
      </Example>
      <Example label="标题" name="WorkItemTitleLink">
        <WorkItemTitleLink title={item.title} to={route + '2417'} />
      </Example>
      <Example label="看板卡片" name="WorkItemCard">
        <div className="w-72"><WorkItemCard item={{ ...item, itemKey: 'DEVOPS-2418', title: '保留日志面板的滚动位置' }} people={people} to={route + '2418'} /></div>
      </Example>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<MemoryRouter><Examples /></MemoryRouter>)
