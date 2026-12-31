import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

export interface MetricItem {
  label: string
  icon?: ReactNode
  value: ReactNode
  hint?: ReactNode
  /** 大号数字。状态句子用 false。 */
  emphasis?: boolean
}

/** 指标卡列数。Tailwind 需要静态类名，不能按变量拼。 */
const METRIC_COLUMNS: Record<number, string> = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-2 lg:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
  5: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
  6: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6',
}

/** 概览 Tab 下方的一排状态/指标卡：状态、期望、就绪、最新、可用、创建。 */
export function OverviewMetricCards({
  items,
  columns = 6,
  compact = false,
}: {
  items: MetricItem[]
  /** 嵌在已有卡片内时用分隔线，避免重复的边框和阴影。 */
  compact?: boolean
  /** 默认 6 列；页面按实际卡数传入，避免末行留空。 */
  columns?: number
}) {
  return (
    <div
      data-slot="overview-metric-cards"
      data-columns={columns}
      className={compact ? 'grid grid-flow-col auto-cols-fr divide-x text-center'
        : cn('grid gap-3', METRIC_COLUMNS[columns] ?? METRIC_COLUMNS[6])}
    >
      {items.map((item) => (
        <div key={item.label} className={cn('relative min-w-0 overflow-hidden', !compact && 'rounded-lg border bg-card px-4 py-3 shadow-sm')}>
          <div className={cn('text-xs text-muted-foreground', compact && 'flex flex-wrap items-center justify-center gap-1')}>
            {item.icon}{item.label}
          </div>
          <div
            className={cn(
              'mt-2 min-w-0 tabular-nums',
              item.emphasis ? 'text-2xl font-bold tracking-tight' : 'text-base font-semibold',
            )}
          >
            {item.value}
          </div>
          {item.hint ? <div className={cn('text-xs text-muted-foreground', compact ? 'mt-2' : 'mt-1')}>{item.hint}</div> : null}
        </div>
      ))}
    </div>
  )
}

/** 工作负载概览共用的六张卡，Deployment / StatefulSet 填同一组标签。 */
export function replicaMetricCards(input: {
  status: ReactNode
  desired: ReactNode
  ready: ReactNode
  updated: ReactNode
  available: ReactNode
  created: ReactNode
  createdHint?: ReactNode
}): MetricItem[] {
  return [
    { label: '状态', value: input.status },
    { label: '期望', value: input.desired, hint: '个 Pod', emphasis: true },
    { label: '就绪', value: input.ready, hint: '个 Pod', emphasis: true },
    { label: '最新', value: input.updated, hint: '个 Pod', emphasis: true },
    { label: '可用', value: input.available, hint: '个 Pod', emphasis: true },
    { label: '创建', value: input.created, hint: input.createdHint, emphasis: true },
  ]
}

export function OverviewCard({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-lg border bg-card shadow-sm">
      <header className="border-b px-4 py-3 text-sm font-medium">{title}</header>
      <div className="px-4 py-3">{children}</div>
    </section>
  )
}

export function InfoGrid({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-3 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="pt-0.5 text-xs text-muted-foreground">{row.label}</dt>
          <dd className="min-w-0">{row.value == null || row.value === '' ? '—' : row.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** 信息卡里的两列字段。`span` 的行（镜像列表）占满整行。 */
export function InfoPairs({ rows }: { rows: { label: string; value: ReactNode; span?: boolean }[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-3 text-sm md:grid-cols-2">
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn('grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-x-3', row.span && 'md:col-span-2')}
        >
          <dt className="pt-0.5 text-xs text-muted-foreground">{row.label}</dt>
          <dd className="min-w-0">{row.value == null || row.value === '' ? '—' : row.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function ImageList({ items }: { items?: { name: string; image: string; pullPolicy?: string | null }[] }) {
  if (!items?.length) return <span className="text-sm text-muted-foreground">—</span>
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.name} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs">{item.name}</span>
          <span className="min-w-0 text-muted-foreground">{item.image}</span>
          {item.pullPolicy ? <span className="ml-auto text-muted-foreground">{item.pullPolicy}</span> : null}
        </li>
      ))}
    </ul>
  )
}

export function PillList({
  items,
  empty = '—',
  stacked = false,
  copyLabel,
}: {
  items: string[]
  empty?: ReactNode
  /** 标签和注解按行铺开。选择器继续用默认的横排小药丸。 */
  stacked?: boolean
  /** 复制全部条目。长选择器可以换行，同时留一份完整文本。 */
  copyLabel?: string
}) {
  if (items.length === 0) return <span className="text-sm text-muted-foreground">{empty}</span>
  const copy = copyLabel ? (
    <button
      type="button"
      className="self-start text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      onClick={() => {
        void navigator.clipboard.writeText(items.join('\n')).then(
          () => toast.success('已复制'),
          () => toast.error('复制失败'),
        )
      }}
    >
      {copyLabel}
    </button>
  ) : null
  if (stacked) {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <ul className="flex min-w-0 flex-col gap-1.5">
          {items.map((item, index) => (
            <li key={`${item}-${index}`} className="rounded-md border bg-muted/50 px-2 py-1 font-mono text-xs break-all">
              {item}
            </li>
          ))}
        </ul>
        {copy}
      </div>
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {items.map((item, index) => (
          <span
            key={`${item}-${index}`}
            className="inline-block max-w-full min-w-0 rounded-md border bg-muted px-2 py-0.5 font-mono text-xs break-all text-foreground"
            title={item}
          >
            {item}
          </span>
        ))}
      </div>
      {copy}
    </div>
  )
}

/**
 * 资源详情概览：指标卡 + 左主栏（表、信息）+ 右侧栏（事件、关联、标签）。
 */
export function ResourceOverview({
  metrics,
  main,
  side,
}: {
  /** 也可以改挂到 DetailShell 的 metrics，避免和 Tab 下的卡重复。 */
  metrics?: MetricItem[]
  main: ReactNode
  side: ReactNode
}) {
  return (
    <div data-slot="resource-overview" className="flex flex-col gap-4">
      {metrics && metrics.length > 0 ? <OverviewMetricCards items={metrics} /> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.85fr)]">
        <div className="flex min-w-0 flex-col gap-4">{main}</div>
        <div className="flex min-w-0 flex-col gap-4">{side}</div>
      </div>
    </div>
  )
}
