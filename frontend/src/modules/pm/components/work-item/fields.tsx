import { ArrowDown, ArrowUp, Bookmark, Bug, ChevronsUp, CircleDashed, Equal, FlaskConical, Layers, SquareCheck } from 'lucide-react'
import { StatusIcon } from '@/components/console/StatusIcon'
import { STATUS_TONE_CLASS } from '@/components/console/status'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { priorityLabel, workflowStatusTone } from '@/modules/pm/statusTone'
import { typeLabel, type PmWorkItemType, type StatusDefinition } from '@/modules/pm/types'
import { formatDate, formatDateTime } from '@/modules/pm/utils/format'
import { asId, type EntityId } from '@/modules/pm/utils/id'
import type { UserProfile } from '@/modules/user/types'

export type WorkItemPeople = ReadonlyMap<string, Pick<UserProfile, 'displayName' | 'username'>>

export function WorkItemKey({ value }: { value?: string | null }) {
  return (
    <span className="inline-block max-w-full truncate align-middle font-mono text-xs tabular-nums text-muted-foreground" title={value || undefined}>
      {value || '—'}
    </span>
  )
}

export function WorkItemType({ code, types }: { code: string; types?: PmWorkItemType[] }) {
  const name = typeLabel(code, types)
  const Icon = typeIcons.get(code) ?? Layers
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 align-middle" title={name}>
      <Icon aria-hidden className={`size-3.5 shrink-0 ${code === 'bug' ? 'text-destructive' : 'text-primary'}`} />
      <span className="truncate">{name}</span>
    </span>
  )
}

const typeIcons = new Map([
  ['bug', Bug], ['task', SquareCheck], ['requirement', Bookmark], ['test_case', FlaskConical],
])

export function WorkItemStatus({ code, definition }: {
  code?: string | null
  definition?: StatusDefinition
}) {
  const status = code ?? definition?.statusCode
  const match = definition?.statusCode === status ? definition : undefined
  const label = match?.statusName?.trim() || status?.trim() || '未设置'
  return (
    <StatusIcon
      variant="dot"
      status={status}
      label={<span title={label}>{label}</span>}
      tone={workflowStatusTone(match)}
      className="max-w-full gap-1.5 rounded-full bg-muted px-2 py-0.5 align-middle text-xs font-medium text-foreground [&>span:last-child]:truncate"
    />
  )
}

const priorityIcons = new Map([
  ['critical', ChevronsUp], ['high', ArrowUp], ['medium', Equal], ['low', ArrowDown],
])

export function WorkItemPriority({ value }: { value?: string | null }) {
  const code = value?.trim().toLowerCase()
  if (!code) return <>—</>
  const Icon = priorityIcons.get(code) ?? CircleDashed
  const label = priorityLabel(value)
  const color = code === 'critical' ? 'text-destructive'
    : code === 'high' ? STATUS_TONE_CLASS.warning : code === 'medium' ? 'text-primary' : 'text-muted-foreground'
  return (
    <span className="inline-flex max-w-full items-center gap-1 align-middle" title={label}>
      <Icon aria-hidden className={`size-3.5 shrink-0 ${color}`} />
      <span className="truncate">{label}</span>
    </span>
  )
}

export function WorkItemPerson({ id, people, empty = '未分配' }: {
  id?: EntityId | null
  people: WorkItemPeople
  empty?: string
}) {
  const key = asId(id)
  if (!key) return <span className="text-muted-foreground">{empty}</span>
  const person = people.get(key)
  const name = person?.displayName?.trim() || person?.username?.trim()
  if (!name) return <span className="block truncate text-muted-foreground" title={`#${key}`}>#{key}</span>
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle" title={name}>
      <Avatar className="size-5" aria-hidden>
        <AvatarFallback className="bg-primary/10 text-[11px] text-foreground">{Array.from(name)[0]}</AvatarFallback>
      </Avatar>
      <span className="truncate">{name}</span>
    </span>
  )
}

export function WorkItemDueDate({ value, withTime = false }: { value?: string | null; withTime?: boolean }) {
  if (!value) return <>{withTime ? '未设置' : '—'}</>
  return (
    <span className="tabular-nums" title={formatDateTime(value)}>
      {withTime ? formatDateTime(value) : formatDate(value)}
    </span>
  )
}
