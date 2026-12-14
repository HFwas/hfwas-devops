import { Link } from 'react-router'
import type { PmWorkItem } from '@/modules/pm/types'
import { WorkItemKey, WorkItemPerson, WorkItemPriority, type WorkItemPeople } from './fields'

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'

export function WorkItemTitleLink({ title, to }: { title: string; to: string }) {
  return (
    <Link
      className={`block truncate rounded-sm font-medium text-foreground hover:text-primary hover:underline ${focus}`}
      title={title}
      to={to}
    >
      {title || '—'}
    </Link>
  )
}

export function WorkItemCard({ item, to, people }: {
  item: Pick<PmWorkItem, 'title' | 'itemKey' | 'priority' | 'assigneeId'>
  to: string
  people: WorkItemPeople
}) {
  return (
    <Link
      to={to}
      title={item.title}
      className={`group block min-w-0 rounded-lg border bg-card p-3 text-card-foreground shadow-sm transition-colors hover:border-primary/50 ${focus}`}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <WorkItemKey value={item.itemKey} />
        <WorkItemPriority value={item.priority} />
      </div>
      <div className="my-2 line-clamp-3 text-sm font-medium leading-relaxed [overflow-wrap:anywhere] group-hover:text-primary">
        {item.title || '—'}
      </div>
      <div className="text-xs"><WorkItemPerson id={item.assigneeId} people={people} /></div>
    </Link>
  )
}
