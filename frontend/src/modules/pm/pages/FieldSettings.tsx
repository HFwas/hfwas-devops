import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, Filter, Plus, Search, Settings, SlidersHorizontal, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { DataTable, type DataTableColumn } from '@/components/console/DataTable'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectTrigger, SelectValue, SelectItem } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { FieldDefaultEditor, useFieldChoices } from '../components/FieldDefaultEditor'
import { fieldDescription } from '../utils/fieldDefaults'
import { pmFieldApi, pmFieldLayoutApi } from '../api'
import { FIELD_TYPE_LABELS, type FieldDefinition } from '../types'

const fieldSchema = z.object({
  fieldName: z.string().trim().min(1, '请输入字段名称').max(40),
  fieldKey: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{0,63}$/, '编码须以小写字母开头，仅支持小写字母、数字和下划线'),
  fieldType: z.enum(['TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'DATETIME']),
})
const flags = ['必填', '新建时显示', '列表显示', '可搜索']
const required = (f: FieldDefinition) => f.fieldKey === 'title' || f.requiredFlag === 1
const center = { className: 'text-center', headClassName: 'text-center' }
type Props = { projectId: string; typeCode: string }
export function FieldSettings({ projectId, typeCode, selector }: Props & { selector: ReactNode }) {
  const [search, setSearch] = useState('')
  const [hidden, setHidden] = useState(false)
  const [action, setAction] = useState<'add' | FieldDefinition | null>(null)
  const query = useQuery({
    queryKey: ['pm-list-fields', projectId, typeCode],
    queryFn: () => pmFieldApi.list(projectId, typeCode),
    retry: false,
  })
  const client = useQueryClient()
  type Property = 'required' | 'showInCreate' | 'showInList' | 'searchable'
  const toggle = useMutation({
    mutationFn: ({ key, property, enabled }: { key: string; property: Property; enabled: boolean }) =>
      pmFieldLayoutApi.toggle(projectId, typeCode, key, property, enabled),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['pm-list-fields', projectId, typeCode] })
    },
  })
  function control(field: FieldDefinition, property: Property) {
    const mandatory = property === 'required'
    const label = { required: '是否必填', showInCreate: flags[1], showInList: flags[2], searchable: flags[3] }
    const reason =
      (mandatory || property === 'showInCreate') && ['title', 'type_code', 'update_time'].includes(field.fieldKey)
        ? '系统固定字段'
        : property === 'showInCreate' && required(field)
          ? '必填字段不能隐藏'
          : undefined
    return (
      <span title={reason}>
        <Switch
          aria-label={field.fieldName + ' · ' + label[property]}
          disabled={!!reason || toggle.isPending}
          checked={mandatory ? required(field) : !!field[property]}
          onCheckedChange={(enabled) => toggle.mutate({ key: field.fieldKey, property, enabled })}
        />
      </span>
    )
  }
  const fields = query.data ?? []
  const { choices, pending } = useFieldChoices(projectId, fields)
  const keyword = search.trim().toLowerCase()
  const filtered = fields.filter(
    (f) =>
      (!hidden || f.showInCreate === false) &&
      [f.fieldName, f.fieldKey].some((text) => text.toLowerCase().includes(keyword)),
  )
  const columns: DataTableColumn<FieldDefinition>[] = [
    {
      id: 'name',
      header: '字段名',
      headClassName: 'w-[15%] pl-4',
      className: 'pl-4',
      cell: (f) => (
        <div className="max-w-56">
          <div className="flex font-medium">
            <span className="truncate" title={f.fieldName}>
              {f.fieldName}
            </span>
            {required(f) && <span className="ml-1 text-destructive">*</span>}
          </div>
          <div className="truncate font-mono text-xs text-muted-foreground" title={f.fieldKey}>
            {f.fieldKey}
          </div>
        </div>
      ),
    },
    {
      id: 'type',
      headClassName: 'w-[9%]',
      header: '类型',
      cell: (f) => FIELD_TYPE_LABELS[f.fieldType] ?? f.fieldType,
    },
    {
      id: 'source',
      headClassName: 'w-[10%]',
      header: '来源',
      cell: (f) => {
        const system = f.systemFlag === 1
        const Icon = system ? Settings : SlidersHorizontal
        return (
          <span className="flex items-center gap-2 text-xs">
            <Icon
              className={
                'size-6 rounded-full p-1.5 ' +
                (system ? 'bg-primary/10 text-primary' : 'bg-violet-500/10 text-violet-600 dark:text-violet-300')
              }
            />
            {system ? '系统' : '自定义'}
          </span>
        )
      },
    },
    {
      id: 'description',
      header: '描述',
      headClassName: 'w-[15%]',
      cell: (f) => (
        <span
          className="line-clamp-2 whitespace-normal break-all text-xs leading-5 text-muted-foreground"
          title={fieldDescription(f)}
        >
          {fieldDescription(f)}
        </span>
      ),
    },
    { ...center, id: 'required', header: '是否必填', cell: (f) => control(f, 'required') },
    { ...center, id: 'create', header: flags[1], cell: (f) => control(f, 'showInCreate') },
    { ...center, id: 'list', header: flags[2], cell: (f) => control(f, 'showInList') },
    { ...center, id: 'search', header: flags[3], cell: (f) => control(f, 'searchable') },
    {
      id: 'defaultValue',
      header: '默认值',
      headClassName: 'w-[20%]',
      cell: (f) =>
        pending.has(f.fieldKey) ? (
          <span className="text-xs text-muted-foreground">加载中…</span>
        ) : (
          <FieldDefaultEditor
            key={typeCode + ':' + f.fieldKey}
            projectId={projectId}
            typeCode={typeCode}
            field={f}
            options={choices[f.fieldKey]}
          />
        ),
    },
    {
      ...center,
      headClassName: 'w-[5%] text-center',
      id: 'action',
      header: '操作',
      cell: (f) =>
        f.systemFlag !== 1 && f.id != null && String(f.projectId) === projectId ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={'删除' + f.fieldName}
            title="删除字段"
            className="size-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setAction(f)}
          >
            <Trash2 />
          </Button>
        ) : (
          <span className="text-muted-foreground" title="系统字段不可删除">
            —
          </span>
        ),
    },
  ]
  return (
    <section className="flex min-w-0 flex-col gap-5" aria-label="字段配置">
      {toggle.isError && (
        <p role="alert" className="text-sm text-destructive">
          {toggle.error.message}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button asChild variant="secondary" size="icon" className="size-8">
            <Link
              aria-label="返回事项类型"
              to={'/pm/projects/' + projectId + '/settings/issue-types?type=' + encodeURIComponent(typeCode)}
            >
              <ChevronLeft />
            </Link>
          </Button>
          {selector}
          {query.isSuccess && <span className="text-xs text-muted-foreground">共 {fields.length} 个字段</span>}
        </div>
        {query.isSuccess && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative">
              <Search className="absolute top-2 left-3 size-4 text-muted-foreground" />
              <Input
                type="search"
                aria-label="搜索字段"
                placeholder="搜索字段名称或编码"
                className="h-8 w-60 pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              aria-pressed={hidden}
              className="aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
              onClick={() => setHidden(!hidden)}
            >
              <Filter />
              新建时隐藏 · {fields.filter((f) => f.showInCreate === false).length}
            </Button>
            <Button size="sm" onClick={() => setAction('add')}>
              <Plus />
              添加字段
            </Button>
          </div>
        )}
      </div>
      {query.error ? (
        <div role="alert" className="flex items-center justify-center gap-3 py-12 text-sm text-muted-foreground">
          {query.error.message === 'Network Error' ? '网络连接失败' : query.error.message}
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            重试
          </Button>
        </div>
      ) : query.isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">正在加载…</p>
      ) : (
        <DataTable
          columns={columns}
          data={keyword.length > 80 ? [] : filtered}
          getRowId={(f) => f.fieldKey}
          density="standard"
          stickyHeader
          maxHeight="calc(100dvh - 190px)"
          className="[&_table]:min-w-[1100px] [&_table]:table-fixed [&_th]:px-1 [&_td]:px-1.5 [&_td]:h-[60px] [&_td]:text-[13px] [&_th]:text-xs"
          empty={keyword.length > 80 ? '搜索词不能超过 80 个字符' : fields.length ? '未找到匹配结果' : '暂无配置'}
        />
      )}
      {action && (
        <FieldDialog
          projectId={projectId}
          typeCode={typeCode}
          action={action}
          fields={fields}
          close={() => setAction(null)}
          added={() => {
            setSearch('')
            setHidden(false)
          }}
        />
      )}
    </section>
  )
}

function FieldDialog({
  projectId,
  typeCode,
  action,
  fields,
  close,
  added,
}: Props & { action: 'add' | FieldDefinition; fields: FieldDefinition[]; close: () => void; added: () => void }) {
  const client = useQueryClient()
  const [pick, setPick] = useState('new')
  const [options, setOptions] = useState([false, true, false, false])
  const available = useQuery({
    queryKey: ['pm-available-fields', projectId, typeCode],
    queryFn: () => pmFieldApi.listAvailable(projectId, typeCode),
    enabled: action === 'add',
    retry: false,
  })
  const mutation = useMutation({
    mutationFn: async (data: FormData) => {
      if (action !== 'add') return pmFieldApi.removeFromType(projectId, action.id!, typeCode)
      if (pick !== 'new') return pmFieldApi.addToType(projectId, pick, typeCode)
      const parsed = fieldSchema.safeParse(Object.fromEntries(data))
      if (!parsed.success) throw new Error(parsed.error.issues[0].message)
      const field = parsed.data
      if (
        [...fields, ...(available.data ?? [])].some(
          (f) => f.fieldKey === field.fieldKey || f.fieldName === field.fieldName,
        )
      )
        throw new Error('字段名称或编码已存在，请选择已有字段或修改后重试')
      await pmFieldApi.save({
        ...field,
        projectId,
        applicableTypes: [typeCode],
        sortOrder: Math.max(0, ...fields.map((f) => f.sortOrder ?? 0)) + 1,
        requiredFlag: Number(options[0]),
        showInCreate: options[1],
        showInList: options[2],
        searchable: options[3],
      })
    },
    onSuccess: async () => {
      await Promise.all(
        ['pm-list-fields', 'pm-available-fields', 'pm-issue-types', 'pm-field-options'].map((key) =>
          client.invalidateQueries({ queryKey: [key, projectId] }),
        ),
      )
      if (action === 'add') added()
      close()
    },
  })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) close()
      }}
    >
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-auto">
        <form
          className="flex flex-col gap-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            mutation.mutate(new FormData(e.currentTarget))
          }}
        >
          <DialogTitle>{action === 'add' ? '添加字段' : '删除字段'}</DialogTitle>
          {action !== 'add' ? (
            <div className="break-all">
              确定从当前事项类型中删除「{action.fieldName}」？
              <p className="mt-2 text-muted-foreground">其他事项类型和已有数据不受影响。</p>
            </div>
          ) : (
            <>
              <div className="grid gap-1.5">
                选择字段
                <Select
                  value={pick}
                  onValueChange={(v) => {
                    setPick(v)
                    mutation.reset()
                  }}
                  disabled={mutation.isPending}
                >
                  <SelectTrigger aria-label="选择字段" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">新建自定义字段</SelectItem>
                    {available.data?.map((f) => (
                      <SelectItem key={f.fieldKey} value={String(f.id)}>
                        {f.fieldName} · {FIELD_TYPE_LABELS[f.fieldType] ?? f.fieldType}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {available.error && (
                <p role="alert">
                  可用字段加载失败{' '}
                  <Button type="button" variant="outline" size="sm" onClick={() => available.refetch()}>
                    重试
                  </Button>
                </p>
              )}
              {pick === 'new' && (
                <>
                  <label className="grid gap-1.5">
                    字段名称
                    <Input name="fieldName" required maxLength={40} placeholder="例如：验收标准" />
                  </label>
                  <label className="grid gap-1.5">
                    字段编码
                    <Input
                      name="fieldKey"
                      required
                      maxLength={64}
                      placeholder="英文小写字母开头，可含数字和下划线"
                    />
                  </label>
                  <div className="grid gap-1.5">
                    字段类型
                    <Select name="fieldType" defaultValue="TEXT">
                      <SelectTrigger aria-label="字段类型" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {fieldSchema.shape.fieldType.options.map((k) => (
                          <SelectItem key={k} value={k}>
                            {FIELD_TYPE_LABELS[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    {flags.map((label, i) => (
                      <label key={label} className="flex items-center gap-1.5 text-xs">
                        <Checkbox
                          checked={options[i]}
                          disabled={i === 1 && options[0]}
                          onCheckedChange={(v) =>
                            setOptions((prev) =>
                              prev.map((old, j) =>
                                j === i ? v === true : i === 0 && v === true && j === 1 ? true : old,
                              ),
                            )
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {mutation.error && (
            <p role="alert" className="text-destructive">
              {mutation.error.message}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" type="button" disabled={mutation.isPending} onClick={close}>
              取消
            </Button>
            <Button
              type="submit"
              variant={action === 'add' ? 'default' : 'destructive'}
              disabled={mutation.isPending || (action === 'add' && !available.isSuccess)}
            >
              {mutation.isPending ? '处理中…' : action === 'add' ? '添加' : '删除'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
