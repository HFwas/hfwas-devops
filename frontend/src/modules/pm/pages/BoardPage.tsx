import { useMemo } from 'react'
import { WorkItemCard, WorkItemStatus, type WorkItemPeople } from '@/modules/pm/components/work-item'
import { useWorkItemPeople } from '@/modules/pm/hooks/useWorkItemPeople'
import { boardStatuses } from './boardStatuses'
import { Button } from '@/components/ui/button'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { PageHeader } from '@/components/console/PageHeader'
import { pmMetaApi, pmProjectApi, pmProjectIssueTypeApi, pmStatusApi } from '@/modules/pm/api'
import { typeLabel, type StatusDefinition } from '@/modules/pm/types'
import { asId } from '@/modules/pm/utils/id'
import { resolveRouteProjectId } from '@/modules/pm/utils/projectRoute'

export function BoardPage() {
  const { projectId: projectParam = '', typeCode = 'task' } = useParams()
  const projectId = resolveRouteProjectId(projectParam)
  const { usersById } = useWorkItemPeople(projectId)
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
          <BoardColumn people={usersById} key={status.statusCode} projectId={projectId} typeCode={typeCode} status={status} total={counts.data?.[status.statusCode]} />
        ))}
        {statusQuery.isSuccess && counts.isSuccess && !statuses.length && <p className="text-sm text-muted-foreground">还没有状态列</p>}
      </div>
    </div>
  )
}

function BoardColumn({ projectId, typeCode, status, total, people }: {
  people: WorkItemPeople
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
  const items = useMemo(() => {
    const pairs = column.data?.pages.flatMap(page => page.records.map(item => [asId(item.id), item] as const))
    return [...new Map(pairs).values()]
  }, [column.data])
  return (
    <section className="flex w-72 shrink-0 flex-col rounded-lg border bg-muted/40">
      <header className="flex h-10 items-center justify-between gap-2 border-b bg-card px-2">
        <WorkItemStatus definition={status} />
        <span className="text-xs text-muted-foreground">{total ?? items.length}</span>
      </header>
      <div className="flex min-h-40 flex-col gap-2 p-2">
        {column.isLoading && <p className="text-sm text-muted-foreground">加载中…</p>}
        {column.isError && <Button variant="outline" onClick={() => void column.refetch()}>重试</Button>}
        {column.isSuccess && !items.length && <p className="px-1 py-6 text-center text-xs text-muted-foreground">空列</p>}
        {items.map(item => (
          <WorkItemCard
            key={asId(item.id)}
            item={item}
            people={people}
            to={`/pm/projects/${projectId}/items/${typeCode}?detail=${asId(item.id)}`}
          />
        ))}
        {column.hasNextPage && <Button variant="ghost" disabled={column.isFetching}
          onClick={() => void column.fetchNextPage()}>加载更多</Button>}
      </div>
    </section>
  )
}
