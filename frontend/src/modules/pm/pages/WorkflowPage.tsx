import { ProjectBinding, bindingLabels } from '../components/ProjectBindingDialog'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Info } from 'lucide-react'
import { useParams } from 'react-router'
import { Switch } from '@/components/ui/switch'
import { pmStatusApi } from '../api'
import type { StatusDefinition } from '../types'
import { resolveRouteProjectId } from '../utils/projectRoute'
import { SettingsHeading } from './SettingsHeading'
import { SettingsMessage, isSettingsDenied } from './SettingsPage'

function Pill({ state }: { state: StatusDefinition }) {
  const tone =
    state.isFinal === 1
      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
      : state.statusCode === 'blocked'
        ? 'bg-destructive/10 text-destructive'
        : state.isInitial === 1
          ? 'bg-muted text-muted-foreground'
          : /verify|review|test/.test(state.statusCode)
            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
            : 'bg-primary/10 text-primary'
  return (
    <span
      title={state.statusName}
      className={`inline-block min-w-20 max-w-32 truncate rounded px-2 py-1 text-center align-middle text-xs font-medium ${tone}`}
    >
      {state.statusName}
    </span>
  )
}

export function WorkflowPage() {
  const { projectId: id, typeCode = 'task' } = useParams()
  const projectId = resolveRouteProjectId(id)
  if (!projectId) return <p>项目地址无效</p>
  return <Workflow key={projectId + ':' + typeCode} projectId={projectId} typeCode={typeCode} />
}

function Workflow({ projectId, typeCode }: { projectId: string; typeCode: string }) {
  const client = useQueryClient()
  const queryKey = ['pm-workflow', projectId, typeCode]
  const query = useQuery({ queryKey, queryFn: () => pmStatusApi.get(projectId, typeCode), retry: false })
  const toggle = useMutation({
    mutationFn: ({ from, to, enabled }: { from: string; to: string; enabled: boolean }) =>
      pmStatusApi.toggle(projectId, typeCode, from, to, enabled),
    onSettled: () =>
      Promise.all(
        [
          queryKey,
          ['pm-allowed-transitions', projectId, typeCode],
          ['pm-status-options', projectId, typeCode],
        ].map((key) => client.invalidateQueries({ queryKey: key })),
      ),
  })
  const states = [...(query.data?.statuses ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  const locked = isSettingsDenied(toggle.error)
  return (
    <section className="flex w-full min-w-0 flex-col gap-5">
      <SettingsHeading projectId={projectId} typeCode={typeCode}>
        {!!states.length && !locked && <ProjectBinding kind="statuses" projectId={projectId} typeCode={typeCode} states={states} />}
      </SettingsHeading>
      {query.error ? (
        <SettingsMessage error={query.error} retry={() => query.refetch()} />
      ) : !states.length && !query.isLoading ? (
        <SettingsMessage />
      ) : !states.length ? (
        <p className="py-12 text-center text-sm text-muted-foreground">正在加载…</p>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-md bg-primary/10 px-4 py-3 text-sm text-primary">
            <Info className="size-4 shrink-0" />
            {locked
              ? '当前为只读模式，请联系项目管理员修改。'
              : '行表示起始状态，列表示目标状态。点击开关即可启用或暂停该方向，立即生效。'}
          </div>
          <div className="overflow-auto rounded-lg border">
            <table
              aria-label="状态流转矩阵"
              className="w-full border-separate border-spacing-0 text-center text-xs text-muted-foreground [&_th]:bg-muted/40 [&_tr>*]:h-[62px] [&_tr>*]:border-r [&_tr>*]:border-b [&_tr>*:last-child]:border-r-0 [&_tbody_tr:last-child>*]:border-b-0"
            >
              <thead>
                <tr>
                  <th className="relative min-w-44 bg-[linear-gradient(to_top_right,transparent_49.5%,var(--border)_50%,transparent_50.5%)]">
                    <span className="absolute top-2 right-4">目标状态</span>
                    <span className="absolute bottom-2 left-4">起始状态</span>
                  </th>
                  {states.map((s) => (
                    <th key={s.statusCode} scope="col" className="min-w-32 px-3">
                      <Pill state={s} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {states.map((from) => {
                  const stage = from.transitions?.find(t => t.id?.startsWith(from.statusCode + ':out:'))?.id.split(':')[2]
                  const active = new Set(from.transitions?.filter((t) => !t.paused).map((t) => t.toStatus))
                  return (
                    <tr key={from.statusCode}>
                      <th scope="row" className="px-5 text-left whitespace-nowrap">
                        <Pill state={from} />
                        {stage && /^global_[0-9]+$/.test(from.statusCode) && <span className="ml-2 text-xs font-normal">
                          全局 · {bindingLabels[stage]}
                          {!locked && <ProjectBinding kind="statuses" projectId={projectId} typeCode={typeCode}
                            release={{key: from.statusCode, name: from.statusName}} />}
                        </span>}
                        {from.isInitial === 1 && <small className="ml-2 font-normal">默认</small>}
                      </th>
                      {states.map((to) => {
                        if (to === from)
                          return (
                            <td key={to.statusCode} className="bg-muted/40" aria-label="同一状态不可流转">
                              <Ban className="mx-auto size-3.5" />
                            </td>
                          )
                        const on = active.has(to.statusCode)
                        const label = from.statusName + ' → ' + to.statusName
                        return (
                          <td key={to.statusCode} className="hover:bg-muted/30">
                            <label className="inline-flex cursor-pointer items-center gap-2" title={label}>
                              <Switch
                                checked={on}
                                aria-label={label}
                                disabled={toggle.isPending || !!locked}
                                className="data-[state=unchecked]:bg-muted-foreground/45"
                                onCheckedChange={(enabled) =>
                                  toggle.mutate({ from: from.statusCode, to: to.statusCode, enabled })
                                }
                              />
                              <span className={on ? 'text-primary' : ''}>{on ? '启用' : '暂停'}</span>
                            </label>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {toggle.error && (
            <p role="alert" className="text-sm text-destructive">
              {toggle.error.message}
            </p>
          )}
        </>
      )}
    </section>
  )
}
