import { useState } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { pmFieldApi, pmFieldLayoutApi, pmModuleApi } from '../api'
import { useWorkItemPeople } from '../hooks/useWorkItemPeople'
import { PRIORITY_OPTIONS, type FieldDefault, type FieldDefinition, type ResolvedFieldOption } from '../types'
import { filled, type Choices } from '../utils/fieldDefaults'

export function useFieldChoices(projectId: string, fields: FieldDefinition[]) {
  const { users, isLoading: usersLoading } = useWorkItemPeople(
    projectId,
    fields.some((f) => f.fieldType === 'USER'),
  )
  const modules = useQuery({
    queryKey: ['pm-modules', projectId],
    queryFn: () => pmModuleApi.flat(projectId),
    enabled: !!projectId && fields.some((f) => f.fieldType === 'MODULE'),
  })
  const selects = fields.filter(
    (f) => !f.systemFlag && f.id != null && ['SELECT', 'MULTI_SELECT', 'STATUS'].includes(f.fieldType),
  )
  const results = useQueries({
    queries: selects.map((f) => ({
      queryKey: ['pm-field-options', projectId, 'default', f.id],
      queryFn: () => pmFieldApi.resolveOptions(f.id!),
    })),
  })
  const choices: Choices = {}
  for (const f of fields) {
    if (f.fieldType === 'USER')
      choices[f.fieldKey] = users.map((u) => ({ value: String(u.id), label: u.displayName || u.username }))
    if (f.fieldType === 'MODULE')
      choices[f.fieldKey] = (modules.data ?? [])
        .filter((m) => m.enabled !== 0 && m.id != null)
        .map((m) => ({ value: String(m.id), label: m.name }))
    if (f.fieldType === 'PRIORITY') choices[f.fieldKey] = PRIORITY_OPTIONS
    if (f.fieldType === 'BOOLEAN')
      choices[f.fieldKey] = [
        { value: 'true', label: '是' },
        { value: 'false', label: '否' },
      ]
  }
  selects.forEach((f, i) => {
    choices[f.fieldKey] = results[i].data ?? []
  })
  const pending = new Set<string>()
  for (const f of fields) {
    if ((f.fieldType === 'USER' && usersLoading) || (f.fieldType === 'MODULE' && modules.isLoading)) {
      pending.add(f.fieldKey)
    }
  }
  selects.forEach((f, i) => {
    if (results[i].isLoading) pending.add(f.fieldKey)
  })
  return { choices, pending }
}

type Props = { field: FieldDefinition; options?: ResolvedFieldOption[] }
export function FieldInput({
  field,
  options,
  value,
  onChange,
  disabled,
  inline = false,
}: Props & {
  value: FieldDefault
  onChange: (v: FieldDefault) => void
  disabled?: boolean
  inline?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [draft, setDraft] = useState<string>()
  const text = typeof value === 'string' ? value : ''
  const label = field.fieldName + (inline ? ' · 默认值' : '')
  const common = { id: inline ? undefined : 'pm-create-' + field.fieldKey, 'aria-label': label, disabled }
  const multi = field.fieldType === 'MULTI_SELECT'
  const active = Array.isArray(value) ? value : [value]
  const names = options?.filter((o) => active.includes(o.value)).map((o) => o.label)
  const placeholder = filled(value) ? '选项已失效' : '未指定'
  const style = 'h-8! min-w-0 w-full px-2 text-xs shadow-none'
  const inputType =
    field.fieldType === 'DATE'
      ? 'date'
      : field.fieldType === 'DATETIME'
        ? 'datetime-local'
        : field.fieldType === 'NUMBER'
          ? 'number'
          : 'text'
  const input = {
    ...common,
    className: style,
    placeholder: '未指定',
    maxLength: inline ? 255 : undefined,
    value: draft ?? text,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      inline ? setDraft(e.target.value) : onChange(e.target.value),
    onBlur: () => {
      if (draft !== undefined) {
        setDraft(undefined)
        if (draft.trim() !== text) onChange(draft.trim())
      }
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!inline || e.nativeEvent.isComposing) return
      if (e.key === 'Escape') {
        e.preventDefault()
        setDraft(undefined)
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        e.currentTarget.blur()
      }
    },
  }
  return (
    <div className="flex items-center gap-1 min-w-0">
      {multi ? (
        <Popover
          open={open}
          onOpenChange={(next) => {
            if (next)
              setSelected(Array.isArray(value) ? value.filter((v) => options?.some((o) => o.value === v)) : [])
            setOpen(next)
          }}
        >
          <PopoverTrigger asChild>
            <Button {...common} variant="outline" className={style + ' justify-start'}>
              <span className="truncate">{names?.join('、') || placeholder}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent className="grid gap-2 max-h-72 overflow-auto">
            {options?.map((o) => (
              <label className="flex gap-2 items-center text-sm" key={o.value}>
                <Checkbox
                  checked={selected.includes(o.value)}
                  onCheckedChange={(checked) =>
                    setSelected(checked ? [...selected, o.value] : selected.filter((v) => v !== o.value))
                  }
                />
                {o.label}
              </label>
            ))}
            <Button
              size="sm"
              onClick={() => {
                setOpen(false)
                onChange(selected)
              }}
            >
              确定
            </Button>
          </PopoverContent>
        </Popover>
      ) : options ? (
        <Select value={names?.length ? text : ''} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger {...common} className={style}>
            {field.fieldType === 'USER' && <Users className="size-3.5" />}
            {field.fieldType === 'PRIORITY' && text && <span className="size-2 rounded-full bg-primary" />}
            <SelectValue className="flex-1 truncate text-left" placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.length ? (
              options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))
            ) : (
              <p className="text-xs text-muted-foreground p-2">暂无可用选项</p>
            )}
          </SelectContent>
        </Select>
      ) : ['TEXTAREA', 'MARKDOWN'].includes(field.fieldType) ? (
        <Textarea {...input} className={style + ' min-h-8 py-1.5 resize-y'} />
      ) : (
        <Input
          {...input}
          type={inline && inputType === 'number' ? 'text' : inputType}
          inputMode={inputType === 'number' ? 'decimal' : undefined}
        />
      )}
      {filled(value) && (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-5 shrink-0 text-muted-foreground"
          aria-label={'清空' + field.fieldName + (inline ? '默认值' : '')}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setDraft(undefined)
            onChange(multi ? [] : '')
          }}
        >
          <X className="size-3.5" />
        </Button>
      )}
    </div>
  )
}

export function FieldDefaultEditor({
  projectId,
  typeCode,
  field,
  options,
}: Props & { projectId: string; typeCode: string }) {
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: (value: FieldDefault) =>
      pmFieldLayoutApi.saveDefault(projectId, typeCode, field.fieldKey, filled(value) ? value : null),
    onSuccess: () => client.invalidateQueries({ queryKey: ['pm-list-fields', projectId, typeCode] }),
  })
  if (['status', 'type_code', 'update_time'].includes(field.fieldKey))
    return (
      <span
        className="text-muted-foreground"
        title={field.fieldKey === 'status' ? '由工作流初态决定' : '系统自动设置'}
      >
        —
      </span>
    )
  return (
    <>
      <FieldInput
        inline
        field={field}
        options={options}
        value={field.defaultValue ?? ''}
        disabled={mutation.isPending}
        onChange={(v) => mutation.mutate(v)}
      />
      {mutation.isError && (
        <p role="alert" className="text-xs whitespace-normal text-destructive">
          {mutation.error.message || '保存失败，已保留原值'}
        </p>
      )}
    </>
  )
}
