import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/console/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { errorMessage, isApiError } from '@/shared/errors/apiError'
import { pmProjectApi } from '../api'
import { projectBindings, type BindingScope, type Dictionary } from '../api/global'
import { useProjectTypes } from '../pages/useProjectTypes'
import { FIELD_TYPE_LABELS, type StatusDefinition } from '../types'

export const bindingLabels: Record<string, string> = {
  ...FIELD_TYPE_LABELS, TODO: '待处理', IN_PROGRESS: '进行中', DONE: '已完成',
  INTEGER: '整数', DECIMAL: '小数', MULTI_USER: '多选用户',
}

type Props = BindingScope & {
  kind: Dictionary
  states?: StatusDefinition[]
  release?: { key: string; name: string }
  onBound?: () => void
}

export function ProjectBinding({ kind, release, ...props }: Props) {
  const [open, setOpen] = useState(false)
  const label = kind === 'fields' ? '字段' : '状态'
  return <>
    {release ? (
      <Button variant="ghost" size="sm" className="px-1 text-xs" aria-label={'解除绑定' + release.name}
        onClick={() => setOpen(true)}>{kind === 'fields' ? '解除' : '解除绑定'}</Button>
    ) : (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Plus />绑定全局{label}</Button>
    )}
    {open && <BindingDialog key={props.projectId + ':' + props.typeCode} {...props}
      kind={kind} release={release} close={() => setOpen(false)} />}
  </>
}

function BindingDialog({ projectId, typeCode, kind, states = [], release, close, onBound }: Props & { close: () => void }) {
  const client = useQueryClient()
  const fields = kind === 'fields'
  const label = fields ? '字段' : '状态'
  const [search, setSearch] = useState('')
  const [selected, select] = useState('')
  const [error, setError] = useState('')
  const busy = useRef(false)
  const [from, setFrom] = useState(states.find(s => s.statusCode === 'in_progress')?.statusCode ?? states[0]?.statusCode)
  const [to, setTo] = useState(states.find(s => ['review','done'].includes(s.statusCode) && s.statusCode !== from)?.statusCode
    ?? states.find(s => s.statusCode !== from)?.statusCode)
  const project = useQuery({ queryKey: ['pm-project', projectId], queryFn: () => pmProjectApi.getById(projectId) })
  const types = useProjectTypes(projectId)
  const typeName = types.data?.find(t => t.code === typeCode)?.name ?? typeCode
  const scope = { projectId, typeCode }
  const list = useQuery({
    queryKey: ['pm-binding', projectId, typeCode, kind],
    queryFn: () => projectBindings.list(kind, scope),
    enabled: !release,
    retry: false,
    gcTime: 0,
  })
  const matches = list.data?.filter(r => r.name.toLowerCase().includes(search.trim().toLowerCase())) ?? []
  const mutation = useMutation({
    mutationFn: (definitionId: string) => projectBindings.change(kind, release ? 'unbind' : 'bind',
      { ...scope, definitionId, ...(!fields && !release ? { fromStatus: from, toStatus: to } : {}) }),
    onSuccess: async () => {
      const keys = ['pm-binding','pm-issue-types','pm-list-fields','pm-available-fields','pm-field-options',
        'pm-workflow','pm-list-statuses','pm-status-options','pm-allowed-transitions']
      await Promise.all([...keys.map(key => client.invalidateQueries({ queryKey: [key, projectId] })),
        client.invalidateQueries({ queryKey: ['pm-global'] })])
      if (!release) onBound?.()
      toast.success(release ? '已解除绑定' : '已绑定全局' + label)
      close()
    },
    onError: e => { busy.current = false; setError(errorMessage(e)) },
  })
  const cancel = () => { if (!busy.current) close() }
  function submit() {
    if (busy.current) return
    const id = release ? release.key.slice('global_'.length) : matches.find(r => r.id === selected && !r.unavailable)?.id
    const result = z.string().regex(/^[1-9]\d*$/).safeParse(id)
    if (!result.success) return setError('请选择一个全局' + label)
    if (!release && !fields && (!from || !to || from === to)) return setError('请选择不同的前后状态')
    busy.current = true
    setError('')
    mutation.mutate(result.data)
  }
  if (release) return <ConfirmDialog open destructive title="解除绑定" confirmText="确认解除"
    onOpenChange={open => { if (!open) cancel() }} confirmDisabled={mutation.isPending || (isApiError(mutation.error) && mutation.error.code === 10002)} onConfirm={submit}
    description={<>
      <span className="mb-2 block text-xs">{project.data?.name ?? projectId}　/　{typeName}</span>
      确定从「{typeName}」解除「{release.name}」的绑定？
      <span className="mt-2 block">{fields ? '当前类型的显示配置和默认值将被移除。' : '同时移除绑定时添加的两个流转方向。'}
      全局定义和其他类型不受影响。</span>
      {error && <span role="alert" className="mt-3 block text-destructive">{error}</span>}
    </>} />
  const denied = isApiError(list.error) && [11002,11003,11005,20002].includes(list.error.code)
  const route = (title: string, value: string | undefined, change: (v: string) => void) =>
    <div className="min-w-0 space-y-2 text-sm">{title}
      <Select value={value} onValueChange={change}>
        <SelectTrigger className="mt-2 w-full" aria-label={title}><SelectValue /></SelectTrigger>
        <SelectContent>{states.map(s => <SelectItem key={s.statusCode} value={s.statusCode}>{s.statusName}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  return <Dialog open onOpenChange={open => { if (!open) cancel() }}>
    <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-[520px]" aria-describedby={undefined}>
      <DialogTitle>绑定全局{label}</DialogTitle>
      <div className="text-xs text-muted-foreground">{project.data?.name ?? projectId}　/　{typeName}</div>
      {list.isPending ? <p>正在加载全局定义…</p> : list.isError ?
        <p>{denied ? '当前项目只读，请联系项目管理员绑定。' : '读取全局定义失败，请重试。'}</p> :
        <>
          <p className="text-sm text-muted-foreground">{fields ? '绑定后默认在新建时显示，可单独调整项目内的字段配置。'
            : '选择前后状态，新增两个流转方向，保留当前工作流。'}</p>
          <Input type="search" aria-label="搜索全局定义" placeholder={'搜索全局'+label+'名称'} value={search}
            onChange={e => { setSearch(e.target.value); select(''); setError('') }} />
          <RadioGroup className="max-h-[270px] gap-0 divide-y overflow-auto rounded-lg border" value={selected}
            onValueChange={v => { select(v); setError('') }}>
            {matches.map(r => <label key={r.id} className="flex cursor-pointer items-center gap-3 p-3 text-sm hover:bg-muted has-[[data-state=checked]]:bg-primary/10 has-[:disabled]:cursor-default has-[:disabled]:opacity-60">
              <RadioGroupItem value={r.id} disabled={!!r.unavailable} aria-label={r.name} />
              <span className="min-w-0 flex-1 wrap-anywhere">{r.name}
                <small className="mt-1 block text-xs text-muted-foreground">{[r.description, r.options.join('、')].filter(Boolean).join(' · ')}</small>
              </span>
              <span className="shrink-0 rounded bg-muted px-2 py-1 text-xs">{r.unavailable || bindingLabels[r.type] || r.type}</span>
            </label>)}
            {!matches.length && <p className="p-7 text-center text-sm text-muted-foreground">{list.data.length
              ? '无匹配结果，请调整搜索词。' : '暂无自定义'+label+'，请联系组织管理员创建。'}</p>}
          </RadioGroup>
          {!fields && <div className="grid grid-cols-2 gap-4">
            {route('从此状态进入',from,setFrom)}{route('流转至',to,setTo)}
          </div>}
        </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={mutation.isPending} onClick={cancel}>取消</Button>
        {list.isError && !denied && <Button onClick={() => void list.refetch()}>重试</Button>}
        {list.isSuccess && <Button disabled={mutation.isPending || !matches.some(r => !r.unavailable)} onClick={submit}>确认绑定</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
