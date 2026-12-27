import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bookmark, Bug, ListChecks, Network } from 'lucide-react'
import { ConfirmDialog } from '@/components/console/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { pmWorkItemApi } from '../api'
import { typeLabel, type FieldDefault, type FieldDefinition, type PmWorkItemType } from '../types'
import { filled, type Choices, type Values } from '../utils/fieldDefaults'
import { CreateDescription } from './CreateDescription'
import { FieldInput } from './FieldDefaultEditor'

type Props = {
  projectId: string
  projectName: string
  types: PmWorkItemType[]
  type: string
  fixed: boolean
  onType: (code: string) => void
  status: string
  fields: FieldDefinition[]
  choices: Choices
  values: Values
  onChange: (key: string, value: FieldDefault) => void
  loading: boolean
  error: boolean
  forbidden: boolean
  retry: () => void
  busy: boolean
  disabled: boolean
  sequence: number
  onSave: (again: boolean) => void
  onClose: () => void
}

function ParentPicker({ projectId, value, onPick, disabled }: { disabled: boolean; projectId: string; value: string; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState('')
  const parents = useQuery({
    queryKey: ['pm-create-parents', projectId, search],
    queryFn: () => pmWorkItemApi.page({ projectId, pageNo: 1, pageSize: 50,
      conditions: search ? [{ field: 'title', operator: 'LIKE', value: search }] : [] }),
    enabled: open,
  })
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button variant="ghost" disabled={disabled} aria-label="父项" className="max-w-1/2 text-muted-foreground">
      <Network /><span className="truncate">{value ? selected || value : '父项'}</span>
    </Button></PopoverTrigger>
    <PopoverContent align="end" className="w-80 p-2">
      <Input placeholder="搜索父事项标题" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="mt-1 max-h-60 overflow-auto">
        <Button variant="ghost" className="w-full justify-start" onClick={() => { onPick(''); setOpen(false) }}>无父项</Button>
        {parents.isLoading ? '加载中…' : parents.isError ? <Button variant="ghost" onClick={() => void parents.refetch()}>重试</Button>
          : !parents.data?.records.length ? '未找到工作项' : parents.data.records.map(item =>
            <Button key={item.id} variant="ghost" className="w-full justify-start" onClick={() => {
              onPick(String(item.id)); setSelected(item.itemKey || String(item.id)); setOpen(false)
            }}><span className="truncate">{item.itemKey} {item.title}</span></Button>)}
      </div>
    </PopoverContent>
  </Popover>
}

const row = 'grid min-h-[42px] grid-cols-[40%_minmax(0,1fr)] items-center gap-1 text-muted-foreground'
export function WorkItemCreateDialog(p: Props) {
  const [again, setAgain] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const title = useRef<HTMLInputElement>(null)
  const ready = !p.forbidden && !p.loading && !p.error
  const label = typeLabel(p.type, p.types)
  const Icon = p.type === 'bug' ? Bug : p.type === 'task' ? ListChecks : Bookmark
  const has = (key: string) => p.fields.some(f => f.fieldKey === key)
  const rest = p.fields.filter(f => !['description', 'parent_id', 'project_id'].includes(f.fieldKey))
  const missing = p.fields.find(f => f.requiredFlag === 1 && f.fieldKey !== 'status' && !filled(p.values[f.fieldKey]))
  const empty = !filled(p.values.title)
  useEffect(() => {
    setDirty(false)
    setAttempted(false)
  }, [p.sequence])
  useEffect(() => {
    if (ready && !p.busy) title.current?.focus()
  }, [ready, p.busy, p.sequence])
  function change(key: string, value: FieldDefault) {
    setDirty(true)
    p.onChange(key, value)
  }
  function close() {
    if (p.busy) return
    if (dirty) setDiscard(true)
    else p.onClose()
  }
  function field(f: FieldDefinition) {
    return <div className={row} key={p.type + f.fieldKey}>
      <label htmlFor={'pm-create-' + f.fieldKey} className="wrap-anywhere">{f.fieldName}
        {f.requiredFlag === 1 && f.fieldKey !== 'status' && <span className="text-destructive"> *</span>}
      </label>
      <div className="min-w-0 text-foreground [&_button]:max-w-full [&_input]:min-w-0 [&_input]:w-full [&_input]:border-transparent [&_input]:px-1 [&_input]:shadow-none [&_input:hover]:bg-muted [&_button]:border-transparent [&_button]:px-1 [&_button]:shadow-none [&_button:hover]:bg-muted">
        {f.fieldKey === 'status' ? p.status : <FieldInput field={f} options={p.choices[f.fieldKey]}
          value={p.values[f.fieldKey] ?? ''} onChange={v => change(f.fieldKey, v)} />}
      </div>
    </div>
  }
  return <>
    <Dialog open onOpenChange={open => { if (!open) close() }}>
      <DialogContent aria-describedby={undefined} onOpenAutoFocus={e => { if (title.current) { e.preventDefault(); title.current.focus() } }}
        className="grid h-[80dvh] w-[80vw] max-w-[1320px] grid-rows-[68px_minmax(0,1fr)_56px] overflow-hidden rounded-md p-0 text-sm max-[960px]:h-[94dvh] max-[960px]:w-[96vw] [&>button]:top-6 [&>button]:right-5">
        <header className="flex items-center justify-between border-b pr-14 pl-5">
          <DialogTitle className="truncate text-[17px]">新建{label}</DialogTitle>
          {ready && has('parent_id') && <ParentPicker disabled={p.busy} key={p.type} projectId={p.projectId}
            value={String(p.values.parent_id ?? '')} onPick={id => change('parent_id', id)} />}
        </header>
        {!ready ? <div role="alert" className="m-auto">{p.forbidden ? '暂无新建工作项权限' : p.error
          ? <>字段加载失败 <Button variant="outline" onClick={p.retry}>重试</Button></> : '正在加载字段…'}</div> :
          <fieldset disabled={p.busy} className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)_31%] grid-rows-[minmax(0,1fr)] max-[960px]:block max-[960px]:overflow-auto">
            <div className="flex min-w-0 flex-col overflow-auto p-5">
              <div className="flex min-h-[42px] items-center gap-2 rounded border px-3 focus-within:border-primary">
                <Icon className="size-4 shrink-0 text-primary" />
                <Input ref={title} aria-label="标题" aria-invalid={attempted && empty} placeholder="请输入标题"
                  className="border-0 px-1 font-semibold shadow-none focus-visible:ring-0 md:text-[17px]"
                  value={String(p.values.title ?? '')} onChange={e => change('title', e.target.value)} />
              </div>
              {attempted && (empty || missing) && <p className="text-destructive" role="alert">{empty ? '请输入标题' : '请填写' + missing?.fieldName}</p>}
              {has('description') && <CreateDescription key={p.sequence} value={String(p.values.description ?? '')}
                onChange={v => change('description', v)} />}
            </div>
            <div className="overflow-auto border-l p-6 max-[960px]:border-t">
              <h3 className="mb-4 font-semibold">基础字段</h3>
              <div className={row}>工作项类型{p.fixed ? <span className="text-foreground">{label}</span> :
                <Select value={p.type} onValueChange={v => { setAttempted(false); p.onType(v) }}>
                  <SelectTrigger aria-label="工作项类型" className="w-full border-0 px-1 text-foreground shadow-none"><SelectValue /></SelectTrigger>
                  <SelectContent>{p.types.map(t => <SelectItem key={t.code} value={t.code}>{t.name}</SelectItem>)}</SelectContent>
                </Select>}</div>
              {rest.filter(f => ['assignee_id','priority'].includes(f.fieldKey)).map(field)}
              <div className={row}>归属项目<span className="truncate text-foreground" title={p.projectName}>{p.projectName}</span></div>
              {rest.filter(f => f.systemFlag && !['assignee_id','priority'].includes(f.fieldKey)).map(field)}
              {rest.some(f => !f.systemFlag) && <h3 className="mt-5 mb-4 border-t pt-6 font-semibold">更多字段</h3>}
              {rest.filter(f => !f.systemFlag && !['assignee_id','priority'].includes(f.fieldKey)).map(field)}
            </div>
          </fieldset>}
        <footer className="flex items-center gap-2 border-t px-5 shadow-sm max-sm:px-2">
          {ready && <label className="mr-auto flex items-center gap-2 text-muted-foreground">
            <Checkbox checked={again} disabled={p.busy} onCheckedChange={v => setAgain(v === true)} />继续新建下一个</label>}
          <Button className="ml-auto min-w-[70px]" variant="outline" disabled={p.busy} onClick={close}>取消</Button>
          {ready && <Button className="min-w-[70px]" disabled={p.disabled || p.busy} onClick={() => {
            setAttempted(true)
            if (empty) title.current?.focus()
            else if (!missing) p.onSave(again)
          }}>{p.busy ? '新建中…' : '新建'}</Button>}
        </footer>
      </DialogContent>
    </Dialog>
    <ConfirmDialog open={discard} onOpenChange={setDiscard} title="放弃尚未保存的工作项？"
      cancelText="继续编辑" confirmText="放弃" destructive onConfirm={p.onClose} />
  </>
}
