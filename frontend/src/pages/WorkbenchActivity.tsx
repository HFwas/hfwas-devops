import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Activity, ArrowUpRight, ListChecks } from 'lucide-react'
import { StatusIcon } from '@/components/console/StatusIcon'
import { STATUS_DOT_CLASS } from '@/components/console/status'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { pipelineApi } from '@/modules/pipeline/api/pipeline'
import { formatDateTime, runStatusLabel } from '@/modules/pipeline/status'
import { pmProjectApi, pmWorkItemApi } from '@/modules/pm/api'
import type { PmWorkItem } from '@/modules/pm/types'
import { summarize } from './workbench'

const defaultStatuses = new Map([
  ['open', '待处理'],
  ['in_progress', '进行中'],
  ['done', '已完成'],
  ['closed', '已关闭'],
])

function statusText(status?: string) {
  return status ? (defaultStatuses.get(status) ?? status) : '未设置'
}

function statusStyle(status?: string) {
  switch (statusText(status)) {
    case '待处理':
    case '已关闭':
      return 'bg-muted text-muted-foreground'
    case '待评审':
    case '已完成':
      return 'bg-chart-2/10 text-chart-2'
    default:
      return 'bg-primary/10 text-primary'
  }
}

function Retry({ error, retry, label }: { error: Error; retry: () => void; label: string }) {
  return (
    <div role="alert" className="text-center text-muted-foreground">
      {error.message === 'Network Error' ? '网络连接失败' : label}
      <Button variant="ghost" size="sm" className="text-primary" onClick={retry}>
        重试
      </Button>
    </div>
  )
}

export function MyTasks({ identity, userId }: { identity: string; userId?: number | string }) {
  const [status, setStatus] = useState('')
  const [detail, setDetail] = useState<PmWorkItem>()
  const tasks = useQuery({
    queryKey: ['workbench', identity, 'mine'],
    enabled: userId != null,
    queryFn: () =>
      pmWorkItemApi.page({
        pageNo: 1,
        pageSize: 60,
        conditions: [{ field: 'assignee_id', operator: 'EQ', value: String(userId) }],
        sort: [{ field: 'update_time', order: 'DESC' }],
      }),
  })
  const rows = tasks.data?.records ?? []
  const projects = useQuery({
    queryKey: ['workbench', identity, 'projects'],
    enabled: rows.length > 0,
    queryFn: () => pmProjectApi.page({ pageNo: 1, pageSize: 100 }),
    staleTime: 60000,
  })
  const names = new Map(projects.data?.records.map((project) => [String(project.id), project.name]))
  const projectName = (item: PmWorkItem) => names.get(String(item.projectId)) ?? '项目 ' + item.projectId
  const states = [...new Set(rows.map((item) => item.status).filter((value): value is string => !!value))]
  const filter = states.includes(status) ? status : ''
  const visible = rows.filter((item) => !filter || filter === item.status)

  return (
    <Card data-panel="">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="mb-0!">
          <ListChecks />
          我的事项
        </h2>
        <Select
          value={'status:' + filter}
          onValueChange={(value) => setStatus(value.slice(7))}
          disabled={!states.length}
        >
          <SelectTrigger aria-label="事项状态" className="max-w-40 border-none text-[13px] shadow-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="status:">全部状态</SelectItem>
            {states.map((value) => (
              <SelectItem value={'status:' + value} key={value}>
                {statusText(value)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {userId == null ? (
        <p>无法识别当前用户</p>
      ) : tasks.isPending ? (
        <p role="status" className="py-5 text-center text-muted-foreground">正在加载事项…</p>
      ) : tasks.isError ? (
        <Retry error={tasks.error} label="事项读取失败" retry={() => void tasks.refetch()} />
      ) : !rows.length ? (
        <p className="py-4 text-center text-muted-foreground">
          暂无事项{' '}
          <Link className="text-primary" to="/pm/projects">
            进入项目管理 ↗
          </Link>
        </p>
      ) : (
        <div className="max-h-80 overflow-auto">
          {visible.map((item) => (
            <Button
              key={item.id}
              variant="ghost"
              onClick={() => setDetail(item)}
              className="grid h-[46px] w-full grid-cols-[1fr_auto] gap-3 rounded-none border-t px-2 text-left text-[13px] font-normal sm:grid-cols-[95px_1fr_18%_80px]"
            >
              <span className="hidden truncate text-xs text-muted-foreground sm:block">
                {item.itemKey || item.id}
              </span>
              <span className="truncate">{item.title}</span>
              <span className="hidden truncate text-xs text-muted-foreground sm:block">{projectName(item)}</span>
              <span className={'max-w-20 truncate justify-self-end rounded px-2 py-1 text-xs ' + statusStyle(item.status)}>
                {statusText(item.status)}
              </span>
            </Button>
          ))}
        </div>
      )}
      {tasks.data && Number(tasks.data.total) > rows.length && (
        <p className="mt-2 text-xs text-muted-foreground">仅展示最近更新的 {rows.length} 项</p>
      )}
      <Dialog
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setDetail(undefined)
        }}
      >
        {detail && (
          <DialogContent aria-describedby={undefined} className="max-h-[85dvh] overflow-auto wrap-anywhere">
            <DialogTitle className="pr-5">{detail.title}</DialogTitle>
            <p className="my-4 text-sm text-muted-foreground">
              {detail.itemKey} · {projectName(detail)} · {statusText(detail.status)}
            </p>
            <Button variant="ghost" className="text-primary" onClick={() => setDetail(undefined)}>
              返回工作台
            </Button>
          </DialogContent>
        )}
      </Dialog>
    </Card>
  )
}

export function Delivery({ identity }: { identity: string }) {
  const query = useQuery({
    queryKey: ['workbench', identity, 'pipelines'],
    queryFn: () => pipelineApi.page({ pageNo: 1, pageSize: 20 }),
  })
  const { latest, outcomes, succeeded } = summarize(query.data?.records ?? [])
  return (
    <Card data-panel="">
      <h2>
        <Activity />
        交付概况
        <Link
          className="ml-auto flex items-center gap-1 text-[13px] font-normal text-primary"
          to="/pipeline/pipelines"
        >
          查看流水线
          <ArrowUpRight className="size-4" />
        </Link>
      </h2>
      {query.isPending ? (
        <p role="status">正在加载流水线…</p>
      ) : query.isError ? (
        <Retry error={query.error} label="流水线读取失败" retry={() => void query.refetch()} />
      ) : !latest.length ? (
        <p className="text-center text-muted-foreground">暂无运行记录</p>
      ) : (
        <>
          <div className="mb-2 rounded-lg bg-linear-to-br from-primary/10 to-sidebar p-4 text-xs text-muted-foreground">
            最近活跃流水线成功率
            <p className="mt-1 text-[28px] leading-10 font-bold text-foreground tabular-nums">
              {outcomes.length ? ((100 * succeeded) / outcomes.length).toFixed(1) + '%' : '—'}
            </p>
            <div className="my-2 flex gap-1">
              {outcomes
                .slice()
                .reverse()
                .map((row) => (
                  <span
                    key={row.id}
                    title={row.name + ' · ' + runStatusLabel(row.lastRunStatus)}
                    className={
                      'h-2 flex-1 rounded-sm ' +
                      STATUS_DOT_CLASS[row.lastRunStatus === 'SUCCEEDED' ? 'success' : 'failed']
                    }
                  />
                ))}
            </div>
            成功 {succeeded} 条　失败 {outcomes.length - succeeded} 条
            <p className="mt-1">最近更新的 20 条流水线中，取末次运行成功或失败的最近 7 条</p>
          </div>
          {latest.map((row) => (
            <Link
              key={row.id}
              to={'/pipeline/pipelines/' + row.id + (row.lastRunId ? '/runs/' + row.lastRunId : '')}
              className="flex items-center gap-2 border-b py-3 text-[13px] hover:text-primary"
            >
              <StatusIcon status={row.lastRunStatus} label={runStatusLabel(row.lastRunStatus)} showLabel={false} />
              <span className="truncate">{row.name}</span>
              <span
                className="ml-auto shrink-0 text-xs text-muted-foreground"
                title={formatDateTime(row.lastRunTime)}
              >
                {runStatusLabel(row.lastRunStatus)} · {formatDateTime(row.lastRunTime).slice(11, 16)}
              </span>
            </Link>
          ))}
        </>
      )}
    </Card>
  )
}
