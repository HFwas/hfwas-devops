import { useEffect, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { isApiError } from '@/shared/errors/apiError'
import { isForbiddenCode, ResultCode } from '@/shared/errors/resultCode'
import { pmStatusApi, pmWorkItemApi } from '../api'
import type { PmWorkItem, PmWorkItemType } from '../types'
import { asId } from '../utils/id'
import { WorkItemPerson, WorkItemPriority, WorkItemStatus, WorkItemType, type WorkItemPeople } from './work-item'

export function useRelatedItem(projectId: string, id: string) {
  const query = useQuery({
    queryKey: ['pm-work-item', id],
    queryFn: () => pmWorkItemApi.getById(id),
    enabled: !!id,
    retry: false,
  })
  const item = query.data
  return {
    loading: !!id && query.isPending,
    item: !query.isError && item && asId(item.projectId) === projectId && asId(item.id) === id ? item : undefined,
  }
}

function RelatedLink({ item, parent = false }: { item: PmWorkItem; parent?: boolean }) {
  const [params] = useSearchParams()
  const next = new URLSearchParams(params)
  next.set('detail', asId(item.id))
  next.delete('dtab')
  return (
    <Link to={'?' + next} title={item.title}
      className={parent
        ? 'flex min-w-0 flex-col text-primary hover:underline [overflow-wrap:anywhere]'
        : 'flex min-w-0 items-center gap-2 hover:text-primary hover:underline'}>
      <span className="shrink-0 font-mono text-xs text-primary">{item.itemKey}</span>
      <span className={parent ? 'text-xs leading-5' : 'truncate'}>{item.title}</span>
    </Link>
  )
}

export function ParentRow({ projectId, item, value, readOnly, editing, busy, onPick }: {
  projectId: string
  item: PmWorkItem
  value: string
  readOnly: boolean
  editing: boolean
  busy: boolean
  onPick: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const parent = useRelatedItem(projectId, value)
  const candidates = useQuery({
    queryKey: ['pm-parent-options', projectId, search],
    queryFn: () => pmWorkItemApi.page({ projectId, pageNo: 1, pageSize: 50,
      conditions: search ? [{ field: 'title', operator: 'LIKE', value: search }] : [] }),
    enabled: open,
  })
  const choices = candidates.data?.records.filter(row => row.id != null && asId(row.projectId) === projectId
    && asId(row.id) !== asId(item.id) && asId(row.parentId) !== asId(item.id)) ?? []
  if (readOnly && !value) return null
  const pick = (id: string) => {
    setOpen(false)
    setSearch('')
    if (id !== value) onPick(id)
  }
  return (
    <div className="flex items-start gap-2 border-b py-2 text-xs">
      <span className="w-[4.5rem] shrink-0 pt-1 text-muted-foreground">父事项</span>
      <div className="min-w-0 flex-1 pt-1">
        {!value ? '无父事项' : parent.loading ? '加载中…' : !parent.item ? '父事项不可用'
          : editing ? <span className="wrap-anywhere">{parent.item.itemKey} · {parent.item.title}</span>
            : <RelatedLink item={parent.item} parent />}
      </div>
      {!readOnly && <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button disabled={busy} aria-label="编辑父事项" variant="ghost" size="icon" className="size-6 text-muted-foreground"><Pencil /></Button>
        </PopoverTrigger>
        <PopoverContent align="end" side="bottom" collisionPadding={12}
          className="flex max-h-[min(280px,var(--radix-popover-content-available-height))] w-[min(340px,90vw)] flex-col gap-1 p-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">更新父事项<span>{editing ? '随表单保存' : '即时保存'}</span></div>
          <Input placeholder="搜索父事项标题" className="shrink-0" value={search} onChange={e => setSearch(e.target.value)} />
          <div className="min-h-0 overflow-y-auto overscroll-contain text-xs">
            <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => pick('')}>无父事项</Button>
            {candidates.isLoading ? '加载中…' : candidates.isError
              ? <Button variant="ghost" onClick={() => void candidates.refetch()}>重试</Button>
              : !choices.length ? '未找到工作项' : choices.map(row =>
                <Button variant="ghost" key={row.id} onClick={() => pick(asId(row.id))}
                  className="h-auto w-full justify-between py-2 text-left text-xs whitespace-normal">
                  <span className="min-w-0 wrap-anywhere">{row.itemKey} · {row.title}</span>
                  <span className="shrink-0 text-muted-foreground">{asId(row.id) === value ? '当前' : '设为父事项'}</span>
                </Button>)}
          </div>
        </PopoverContent>
      </Popover>}
    </div>
  )
}

const PAGE_SIZE = 6
export function ChildItems({ projectId, parentId, types, people }: {
  projectId: string
  parentId: string
  types?: PmWorkItemType[]
  people: WorkItemPeople
}) {
  const [params, setParams] = useSearchParams()
  const raw = Number(params.get('childPage'))
  const page = Number.isSafeInteger(raw) && raw > 0 ? raw : 1
  const query = useQuery({
    queryKey: ['pm-work-items', projectId, 'children', parentId, page],
    queryFn: () => pmWorkItemApi.page({
      projectId, pageNo: page, pageSize: PAGE_SIZE,
      conditions: [{ field: 'parent_id', operator: 'EQ', value: parentId }],
    }),
    retry: false,
  })
  const denied = isApiError(query.error) && (isForbiddenCode(query.error.code)
    || query.error.code === ResultCode.PROJECT_ACCESS_DENIED || query.error.code === 403)
  const rows = query.isSuccess ? query.data.records : []
  const total = Number(query.data?.total ?? 0)
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const codes = [...new Set(rows.map(row => row.typeCode))]
  const statuses = useQueries({ queries: codes.map(code => ({
    queryKey: ['pm-status-options', projectId, code],
    queryFn: () => pmStatusApi.options(projectId, code),
  })) })
  function jump(n: number) {
    const next = new URLSearchParams(params)
    if (n === 1) next.delete('childPage')
    else next.set('childPage', String(n))
    setParams(next, { replace: true })
  }
  useEffect(() => {
    if (query.isSuccess && page > pages) jump(pages)
  }, [query.isSuccess, page, pages])
  return (
    <section className="overflow-hidden rounded-lg border" aria-label="关联子工作项">
      <h3 className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold">
        关联子工作项{query.isSuccess && <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">{total}</span>}
      </h3>
      {!rows.length ? (
        <div role="status" className="flex min-h-24 items-center justify-center gap-2 text-xs text-muted-foreground">
          {query.isPending ? '正在加载子工作项…' : denied ? '暂无权限查看子工作项' : query.isError
            ? <>子工作项加载失败<Button variant="outline" size="sm" onClick={() => void query.refetch()}>重试</Button></>
            : '暂无关联子工作项'}
        </div>
      ) : (
        <Table containerClassName="rounded-none border-0" className="min-w-[620px] table-fixed text-xs">
          <TableHeader><TableRow>
            <TableHead>工作项</TableHead><TableHead className="w-28">状态</TableHead>
            <TableHead className="w-24">优先级</TableHead><TableHead className="w-28">负责人</TableHead>
          </TableRow></TableHeader>
          <TableBody>{rows.map(row => (
            <TableRow key={row.id}>
              <TableCell><div className="flex items-center gap-2">
                <WorkItemType code={row.typeCode} types={types} />
                <RelatedLink item={row} />
              </div></TableCell>
              <TableCell><WorkItemStatus code={row.status}
                definition={statuses[codes.indexOf(row.typeCode)].data?.find(s => s.statusCode === row.status)} /></TableCell>
              <TableCell><WorkItemPriority value={row.priority} /></TableCell>
              <TableCell><WorkItemPerson id={row.assigneeId} people={people} /></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      )}
      {query.isSuccess && pages > 1 && <nav aria-label="子工作项分页" className="flex items-center justify-end gap-2 border-t p-2 text-xs">
        <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => jump(page - 1)}>上一页</Button>
        第 {page} / {pages} 页
        <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => jump(page + 1)}>下一页</Button>
      </nav>}
    </section>
  )
}
