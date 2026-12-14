import { boardStatuses } from './boardStatuses'
import { Button } from '@/components/ui/button'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { PageHeader } from '@/components/console/PageHeader'
import { StatusIcon } from '@/components/console/StatusIcon'
import { pmMetaApi, pmProjectApi, pmProjectIssueTypeApi, pmStatusApi } from '@/modules/pm/api'
import { workflowStatusTone } from '@/modules/pm/statusTone'
import { typeLabel, type PmWorkItem, type StatusDefinition } from '@/modules/pm/types'
import { asId } from '@/modules/pm/utils/id'
import { resolveRouteProjectId } from '@/modules/pm/utils/projectRoute'

export function BoardPage() {
  const { projectId: projectParam = '', typeCode = 'task' } = useParams()
  const projectId = resolveRouteProjectId(projectParam)
  const projectQuery = useQuery({
    queryKey: ['pm-project', projectId],
    queryFn: () => pmProjectApi.getById(projectId!),
    enabled: !!projectId,
  })
  const typesQuery = useQuery({
    queryKey: ['pm-issue-types', projectId],
    queryFn: () => pmProjectIssueTypeApi.list(projectId!),
    enabled: !!projectId,
  })
  const statusQuery = useQuery({
    queryKey: ['pm-status-options', projectId, typeCode],
    queryFn: () => pmStatusApi.options(projectId!, typeCode),
    enabled: !!projectId && !!typeCode,
  })
  const counts = useQuery({
    queryKey: ['pm-board', projectId, typeCode, 'counts', 'summary'],
    queryFn: () => pmMetaApi.boardCounts(projectId!, typeCode),
    enabled: !!projectId && !!typeCode,
  })
  if (!projectId) return <p className="text-sm text-destructive">项目地址无效</p>

  const types = (typesQuery.data ?? []).filter((item) => item.enabled !== 0)
  const total = Object.values(counts.data ?? {}).reduce<number>((sum, value) => sum + Number(value), 0)
  const statuses = boardStatuses(statusQuery.data ?? [], counts.data ?? {})
  return (
    <div className="flex w-full flex-col gap-4 md:gap-6">
      <PageHeader
        title={projectQuery.data?.name ? `${projectQuery.data.name} · 看板` : '看板'}
        description={counts.isSuccess ? `${typeLabel(typeCode, types)} · ${total} 条事项` : '按状态分列查看事项'}
      />
      {(statusQuery.isError || counts.isError) && <p className="text-sm text-destructive">看板加载失败</p>}
      {statusQuery.isLoading && <p className="text-sm text-muted-foreground">加载中…</p>}
      <div className="flex gap-3 overflow-x-auto pb-2">
        {statuses.map(status => (
          <BoardColumn key={status.statusCode} projectId={projectId} typeCode={typeCode} status={status} total={counts.data?.[status.statusCode]} />
        ))}
        {statusQuery.isSuccess && counts.isSuccess && !statuses.length && <p className="text-sm text-muted-foreground">还没有状态列</p>}
      </div>
    </div>
  )
}

function BoardColumn({ projectId, typeCode, status, total }: {
  total?: number | string
  projectId: string
  typeCode: string
  status: StatusDefinition
}) {
  const column = useInfiniteQuery({
    queryKey: ['pm-board', projectId, typeCode, status.statusCode],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => pmMetaApi.boardColumn(projectId, typeCode, status.statusCode, pageParam),
    getNextPageParam: page => page.hasMore ? page.nextCursor : undefined,
  })
  const items = [...new Map(column.data?.pages.flatMap(p => p.records.map(item => [asId(item.id), item] as const))).values()]
  return (
    <section className="flex w-72 shrink-0 flex-col rounded-lg border bg-background">
      <header className="flex h-10 items-center justify-between gap-2 border-b bg-muted px-2">
        <StatusIcon status={status.statusCode} tone={workflowStatusTone(status)} label={status.statusName || status.statusCode} />
        <span className="text-xs text-muted-foreground">{total ?? items.length}</span>
      </header>
      <div className="flex min-h-40 flex-col gap-2 p-2">
        {column.isLoading && <p className="text-sm text-muted-foreground">加载中…</p>}
        {column.isError && <Button variant="outline" onClick={() => void column.refetch()}>重试</Button>}
        {column.isSuccess && !items.length && <p className="px-1 py-6 text-center text-xs text-muted-foreground">空列</p>}
        {items.map(item => <BoardCard key={asId(item.id)} projectId={projectId} typeCode={typeCode} item={item} />)}
        {column.hasNextPage && <Button variant="ghost" disabled={column.isFetching}
          onClick={() => void column.fetchNextPage()}>加载更多</Button>}
      </div>
    </section>
  )
}

function BoardCard({
  projectId,
  typeCode,
  item,
}: {
  projectId: string
  typeCode: string
  item: PmWorkItem
}) {
  return (
    <Link
      to={`/pm/projects/${projectId}/items/${typeCode}?detail=${asId(item.id)}`}
      className="block rounded-md border bg-card p-3 hover:bg-muted/50"
    >
      <div className="font-mono text-xs text-muted-foreground">{item.itemKey || '—'}</div>
      <div className="mt-1 text-sm font-medium">{item.title}</div>
    </Link>
  )
}
