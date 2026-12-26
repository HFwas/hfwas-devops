import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FilterValuePicker } from './FilterValuePicker'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { UserProfile } from '@/modules/user/types'
import type { FilterCondition, FilterOperator, FilterTree } from '@/modules/pm/types'
import type { ColumnCatalog, PmColumnMeta } from '@/modules/pm/utils/columns'
import {
  acceptsMultipleValues,
  acceptsRange,
  createCondition,
  isValueLessOperator,
  operatorsFor,
  validateFilterTree,
} from '@/modules/pm/utils/filterTree'

interface Option {
  value: string
  label: string
}

function optionsFor(
  meta: PmColumnMeta,
  optionLabels: Map<string, Map<string, string>>,
  users: UserProfile[],
): Option[] {
  if (meta.filterType === 'user') {
    return users.map((user) => ({ value: String(user.id), label: user.displayName || user.username }))
  }
  const labels = optionLabels.get(meta.key)
  if (!labels) return []
  return [...labels.entries()].map(([value, label]) => ({ value, label }))
}

function ValueEditor({
  condition,
  meta,
  options,
  onChange,
}: {
  condition: FilterCondition
  meta: PmColumnMeta
  options: Option[]
  onChange: (value: unknown) => void
}) {
  if (isValueLessOperator(condition.operator)) {
    return <span className="px-3 text-xs text-muted-foreground">无需填写</span>
  }
  if (['enum', 'user', 'date'].includes(meta.filterType)) {
    return <FilterValuePicker key={meta.key + condition.operator} meta={meta} condition={condition} options={options} onChange={onChange} />
  }
  if (acceptsRange(condition.operator)) {
    const values = Array.isArray(condition.value) ? condition.value : ['', '']
    const type = meta.filterType === 'number' ? 'number' : meta.filterType === 'date' ? 'date' : 'text'
    return (
      <div className="flex items-center gap-1">
        <Input
          aria-label={`${meta.label}起始值`}
          className="h-8 min-w-0 border-none shadow-none"
          type={type}
          value={String(values[0] ?? '')}
          onChange={(event) => onChange([event.target.value, values[1] ?? ''])}
        />
        <span className="text-xs text-muted-foreground">至</span>
        <Input
          aria-label={`${meta.label}结束值`}
          className="h-8 min-w-0 border-none shadow-none"
          type={type}
          value={String(values[1] ?? '')}
          onChange={(event) => onChange([values[0] ?? '', event.target.value])}
        />
      </div>
    )
  }
  const type = meta.filterType === 'number' ? 'number' : meta.filterType === 'date' ? 'date' : 'text'
  return (
    <Input
      aria-label={`${meta.label}值`}
      className="h-8 w-full border-none shadow-none"
      type={type}
      value={String(condition.value ?? '')}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

function ConditionRow({
  condition,
  metas,
  optionLabels,
  users,
  onChange,
  onRemove,
}: {
  condition: FilterCondition
  metas: PmColumnMeta[]
  optionLabels: Map<string, Map<string, string>>
  users: UserProfile[]
  onChange: (condition: FilterCondition) => void
  onRemove: () => void
}) {
  const meta = metas.find((item) => item.key === condition.field) ?? metas[0]
  if (!meta) return null
  const operators = operatorsFor(meta.filterType)
  const options = optionsFor(meta, optionLabels, users)
  return (
    <div className="grid min-w-0 grid-cols-[24%_20%_minmax(0,1fr)_30px] items-center">
      <Select
        value={meta.key}
        onValueChange={(value) => {
          const next = metas.find((item) => item.key === value)
          if (!next) return
          const operator = operatorsFor(next.filterType)[0].value
          onChange({ ...condition, field: value, operator, value: '' })
        }}
      >
        <SelectTrigger aria-label="条件字段" className="w-full min-w-0 rounded-r-none bg-background px-2 text-[13px] shadow-none data-[size=default]:h-[34px]"><SelectValue /></SelectTrigger>
        <SelectContent>
          {metas.map((item) => (
            <SelectItem key={item.key} value={item.key}>{item.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={condition.operator}
        onValueChange={(value) => {
          const operator = value as FilterOperator
          const reset = acceptsMultipleValues(operator) ? [] : acceptsRange(operator) ? ['', ''] : ''
          onChange({ ...condition, operator, value: reset })
        }}
      >
        <SelectTrigger aria-label="操作符" className="w-full min-w-0 rounded-none border-l-0 bg-background px-2 text-[13px] shadow-none data-[size=default]:h-[34px]"><SelectValue /></SelectTrigger>
        <SelectContent>
          {operators.map((operator) => (
            <SelectItem key={operator.value} value={operator.value}>{operator.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex h-[34px] min-w-0 items-center rounded-r-md border border-l-0 bg-background has-[[aria-expanded=true]]:ring-1 has-[[aria-expanded=true]]:ring-ring">
        <ValueEditor
          condition={condition}
          meta={meta}
          options={options}
          onChange={(value) => onChange({ ...condition, value })}
        />
      </div>
      <Button type="button" className="ml-1 size-6 hover:text-destructive" size="icon" variant="ghost" title="删除此条件" aria-label="移除条件" onClick={onRemove}>
        <Trash2 className="size-4" />
      </Button>
    </div>
  )
}

export function FilterBuilder({
  tree, catalog, filterFields, optionLabels, users, onApply, onCancel, onEstimate,
}: {
  onCancel: () => void
  tree: FilterTree
  catalog: ColumnCatalog
  filterFields: string[]
  optionLabels: Map<string, Map<string, string>>
  users: UserProfile[]
  onApply: (tree: FilterTree) => void
  onEstimate?: (tree: FilterTree) => Promise<number>
}) {
  const [conditions, setConditions] = useState(() => tree.conditions.filter(c => !String(c.id).startsWith('column-')))
  const [estimate, setEstimate] = useState<number | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const draft = useMemo<FilterTree>(() => ({
    logic: 'AND', groups: [],
    conditions: [...tree.conditions.filter(c => String(c.id).startsWith('column-')), ...conditions],
  }), [conditions, tree])

  const metas = useMemo(
    () => filterFields
      .map((key) => catalog.missing(key))
      .filter((meta) => !meta.missing && meta.filterable),
    [catalog, filterFields],
  )
  const fieldTypes = useMemo(
    () => new Map(metas.map((meta) => [meta.key, meta.filterType])),
    [metas],
  )
  const fieldLabels = useMemo(
    () => new Map(metas.map((meta) => [meta.key, meta.label])),
    [metas],
  )
  const errors = validateFilterTree(draft, { fieldTypes, fieldLabels })

  const invalid = errors.length > 0
  useEffect(() => {
    setEstimate(null)
    if (invalid || !onEstimate) return
    let active = true
    const timer = setTimeout(() => {
      onEstimate(draft).then(count => { if (active) setEstimate(count) }).catch(() => {
        if (active) setEstimate(null)
      })
    }, 400)
    return () => { active = false; clearTimeout(timer) }
  }, [draft, invalid, onEstimate])

  const first = metas[0]
  return (
    <section aria-label="过滤器" className="max-h-[35vh] shrink-0 overflow-auto rounded-lg bg-muted p-3">
      <div className="mb-2.5 flex justify-between text-xs text-muted-foreground">
        <span>全部匹配</span>
        <span aria-live="polite">{invalid ? '请补全条件' : estimate !== null ? '预计匹配 ' + estimate + ' 条' : null}</span>
      </div>
      {showErrors && invalid && <p role="alert" className="mb-2 rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">请补全条件值，或移除未填写的条件。{errors[0]}</p>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,460px),1fr))] gap-x-5 gap-y-2.5">
        {conditions.map(condition => (
          <ConditionRow key={condition.id} condition={condition} metas={metas} optionLabels={optionLabels} users={users}
            onChange={next => setConditions(items => items.map(item => item.id === next.id ? next : item))}
            onRemove={() => setConditions(items => items.filter(item => item.id !== condition.id))} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2 [&_button]:h-7 [&_button]:text-[13px]">
        <Button type="button" variant="ghost" className="text-primary" size="sm" disabled={!first} onClick={() => {
          setShowErrors(false)
          const condition = createCondition(first.key, operatorsFor(first.filterType)[0].value)
          setConditions(items => [...items, condition])
        }}><Plus />添加条件</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => onApply({ logic: 'AND', conditions: [], groups: [] })}>清空全部</Button>
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>取消</Button>
        <Button type="button" size="sm" onClick={() => invalid ? setShowErrors(true) : onApply(draft)}>过滤</Button>
      </div>
    </section>
  )
}
