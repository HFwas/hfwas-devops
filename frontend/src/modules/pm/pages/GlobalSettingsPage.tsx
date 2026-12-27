import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/console/ConfirmDialog'
import { DataTable } from '@/components/console/DataTable'
import { PageHeader } from '@/components/console/PageHeader'
import { StatusIcon } from '@/components/console/StatusIcon'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { errorMessage, isApiError } from '@/shared/errors/apiError'
import { useAuthStore } from '@/stores/auth'
import { globalApi, type Definition, type DefinitionInput, type Dictionary } from '../api/global'

const fieldTypes = {
  TEXT: '单行文本', TEXTAREA: '多行文本', SELECT: '单选列表', MULTI_SELECT: '多选列表',
  INTEGER: '整数', DECIMAL: '小数', DATE: '日期', USER: '单选用户', MULTI_USER: '多选用户',
}
const stages = { TODO: '待处理', IN_PROGRESS: '进行中', DONE: '已完成' }
const labels: Record<string, string> = {
  ...fieldTypes, ...stages, MARKDOWN: '富文本', DATETIME: '日期时间', NUMBER: '数字',
  PRIORITY: '优先级', STATUS: '状态', MODULE: '功能模块',
}
const title = { fields: '字段', statuses: '状态' }
const pageSize = 10
type Editor = { mode: 'new' } | { mode: 'edit' | 'detail'; item: Definition }

export function GlobalSettingsPage({ kind }: { kind: Dictionary }) {
  const userId = useAuthStore(s => s.user?.id)
  const tenant = useAuthStore(s => s.activeTenantId)
  const version = useAuthStore(s => s.tenantVersion)
  const scope = JSON.stringify([userId, tenant, version, kind])
  return <Catalog key={scope} scope={scope} kind={kind} />
}

function Unavailable({ kind }: { kind: Dictionary }) {
  return <><PageHeader title={'工作项' + title[kind]} />
    <p className="py-24 text-center text-sm text-muted-foreground">暂无权限，请联系组织管理员</p></>
}

function Catalog({ kind, scope }: { kind: Dictionary; scope: string }) {
  const client = useQueryClient()
  const queryKey = ['pm-global', scope]
  const list = useQuery({ queryKey, queryFn: () => globalApi.list(kind), retry: false })
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [editor, setEditor] = useState<Editor>()
  const [target, setTarget] = useState<Definition>()
  const label = title[kind]
  const fields = kind === 'fields'
  function apply(value: string) {
    setFilter(value.trim().toLowerCase())
    setPage(1)
  }
  function reset() {
    setSearch('')
    apply('')
  }
  const remove = useMutation({
    mutationFn: (id: string) => globalApi.remove(kind, id),
    onSuccess: () => toast.success(label + '已删除'),
    onError: e => toast.error(errorMessage(e)),
    onSettled: () => client.invalidateQueries({ queryKey }),
  })
  if (isApiError(list.error) && [11002, 11003, 11005].includes(list.error.code)) return <Unavailable kind={kind} />
  const rows = (list.data ?? []).filter(r => r.name.toLowerCase().includes(filter))
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages)
  return <div className="flex w-full min-w-0 flex-col gap-5">
    <PageHeader title={'工作项' + label} description={`管理当前组织下各项目共用的${label}定义`}
      actions={list.isSuccess && <>
        <form className="relative" onSubmit={e => { e.preventDefault(); apply(search) }}>
          <Button variant="ghost" size="icon" aria-label="搜索" className="absolute left-0 top-0 size-9"><Search /></Button>
          <Input className="w-64 pl-9" type="search" aria-label="搜索名称" placeholder={`输入${label}名称，回车查询`}
            value={search} onChange={e => { setSearch(e.target.value); if (!e.target.value) apply('') }} />
        </form>
        <Button onClick={() => setEditor({ mode: 'new' })}><Plus />新建{label}</Button>
      </>} />
    {!list.isSuccess ? <div role="status" className="py-24 text-center text-sm text-muted-foreground">
      {list.isPending ? '正在加载…' : <>加载失败，请重试 <Button variant="outline" onClick={() => void list.refetch()}>重试</Button></>}
    </div> : <>
      <DataTable fixed tableClassName="min-w-[840px]" getRowId={r => r.id}
        data={rows.slice((current - 1) * pageSize, current * pageSize)}
        empty={filter ? <>未找到匹配项 <Button variant="outline" onClick={reset}>清空搜索</Button></> : '暂无工作项' + label}
        columns={[
          { id: 'name', className: 'h-11', header: label+'名', headClassName: 'w-[24%]', cell: r =>
            <button title={r.name} className="block max-w-full cursor-pointer truncate font-medium hover:text-primary"
              onClick={() => setEditor({ mode: 'detail', item: r })}>{r.name}</button> },
          { id: 'type', header: fields ? '类型' : '所属阶段', headClassName: 'w-[15%]', cell: r => fields
            ? labels[r.type] ?? r.type
            : <StatusIcon variant="dot" tone={r.type === 'DONE' ? 'success' : r.type === 'TODO' ? 'neutral' : 'progress'} label={labels[r.type]} /> },
          { id: 'author', header: '创建人', headClassName: 'w-[14%]', cell: r => <div className="truncate" title={r.author ?? ''}>{r.author || '—'}</div> },
          { id: 'date', header: '创建时间', headClassName: 'w-[15%]', cell: r => r.date || '—' },
          { id: 'description', header: '描述', cell: r => <div className="truncate" title={r.description}>{r.description || '—'}</div> },
          { id: 'action', header: '操作', headClassName: 'w-32', cell: r => r.system
            ? <span className="rounded bg-muted px-2 py-1 text-xs text-muted-foreground">系统内置</span>
            : <><Button size="sm" className="h-7 text-muted-foreground" variant="ghost" onClick={() => setEditor({ mode: 'edit', item: r })}>编辑</Button>
              <Button size="sm" className="h-7 text-muted-foreground" variant="ghost" disabled={r.refs > 0 || remove.isPending}
                title={r.refs ? '已有引用，无法删除' : undefined} onClick={() => setTarget(r)}>删除</Button></> },
        ]} />
      <div className="flex items-center justify-end gap-3 text-xs text-muted-foreground">
        共 {rows.length} 条
        <Button size="sm" variant="outline" disabled={current === 1} onClick={() => setPage(current - 1)}>上一页</Button>
        {current} / {pages}
        <Button size="sm" variant="outline" disabled={current === pages} onClick={() => setPage(current + 1)}>下一页</Button>
      </div>
    </>}
    {editor && <DefinitionDialog kind={kind} editor={editor} close={() => setEditor(undefined)}
      saved={() => { reset(); setEditor(undefined); void client.invalidateQueries({ queryKey }) }} />}
    {target && <ConfirmDialog open destructive title={'删除'+label} confirmText="确认删除"
      description={`确定删除${label}「${target.name}」？删除后无法恢复。`}
      onOpenChange={open => { if (!open) setTarget(undefined) }} onConfirm={() => remove.mutate(target.id)} />}
  </div>
}

function DefinitionDialog({ kind, editor, close, saved }: {
  kind: Dictionary; editor: Editor; close: () => void; saved: () => void
}) {
  const row = editor.mode === 'new' ? undefined : editor.item
  const view = editor.mode === 'detail'
  const label = title[kind]
  const fields = kind === 'fields'
  const [name, setName] = useState(row?.name ?? '')
  const [type, setType] = useState(row?.type ?? (fields ? 'TEXT' : 'TODO'))
  const [description, setDescription] = useState(row?.description ?? '')
  const [options, setOptions] = useState(row?.options.join('\n') ?? '')
  const [error, setError] = useState('')
  const list = type.endsWith('SELECT') && (!row?.system || row.options.length > 0)
  const save = useMutation({
    mutationFn: (data: DefinitionInput) => globalApi.save(kind, data),
    onSuccess: () => { toast.success(label + '已保存'); saved() },
    onError: e => setError(errorMessage(e)),
  })
  function submit() {
    if (view || save.isPending) return
    const result = z.string().trim().min(1, '请输入'+label+'名称').max(40, '名称不能超过 40 个字符').safeParse(name)
    if (!result.success) return setError(result.error.issues[0].message)
    const values = list ? options.split('\n').map(v => v.trim()).filter(Boolean) : []
    if (list && (!values.length || values.length !== new Set(values).size)) return setError('请填写不重复的列表选项')
    setError('')
    save.mutate({ id: row?.id, name: result.data, type, description: description.trim(), options: values })
  }
  return <Dialog open onOpenChange={open => { if (!open && !save.isPending) close() }}>
    <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-auto sm:max-w-[440px]">
      <DialogTitle>{view ? '查看' : row ? '编辑' : '新建'}{label}</DialogTitle>
      <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); submit() }}>
        <div className="space-y-2">
          <Label htmlFor="global-name">{label}名称 *</Label>
          <Input id="global-name" maxLength={40} value={name} readOnly={view} placeholder={'请输入'+label+'名称'}
            onChange={e => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="global-type">{fields ? '字段类型' : '所属阶段'} *</Label>
          <Select value={type} disabled={!!row} onValueChange={setType}>
            <SelectTrigger id="global-type" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{(row ? [type] : Object.keys(fields ? fieldTypes : stages)).map(key =>
              <SelectItem key={key} value={key}>{labels[key] ?? key}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {list && <div className="space-y-2">
          <Label htmlFor="global-options">列表选项 *</Label>
          <Textarea id="global-options" value={options} placeholder="每行一个选项" readOnly={view} onChange={e => setOptions(e.target.value)} />
        </div>}
        <div className="space-y-2">
          <Label htmlFor="global-desc">描述</Label>
          <Textarea id="global-desc" value={description} maxLength={200} readOnly={view} onChange={e => setDescription(e.target.value)} />
        </div>
        {row && <p className="text-xs text-muted-foreground">已被 {row.refs} 个{fields ? '事项类型' : '工作流'}引用{row.system && ' · 系统内置，只读'}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" type="button" disabled={save.isPending} onClick={close}>{view ? '关闭' : '取消'}</Button>
          {!view && <Button disabled={save.isPending} type="submit">保存</Button>}
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
