import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Filter, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export function ListSearch({ query, by, fields, labels, onSearch }: {
  query: string
  by: string
  fields: string[]
  labels: Map<string, string>
  onSearch: (query: string, by: string) => void
}) {
  const [field, setField] = useState(by)
  const [text, setText] = useState(query)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function focus(event: KeyboardEvent) {
      if (event.key !== '/' || event.defaultPrevented || document.querySelector('[role=dialog]') ||
        (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))) return
      event.preventDefault()
      input.current?.focus()
    }
    document.addEventListener('keydown', focus)
    return () => document.removeEventListener('keydown', focus)
  }, [])
  function clear() {
    setText('')
    onSearch('', field)
  }
  return (
    <form role="search" className="flex h-[34px] min-w-0 basis-[540px] items-center rounded-md border bg-card focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/15"
      onSubmit={event => { event.preventDefault(); onSearch(text.trim(), field) }}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" aria-label="选择搜索字段" className="gap-1.5 text-[13px]">
            <Search />{labels.get(field) ?? '自动识别'}<ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[148px]" onCloseAutoFocus={event => {
          event.preventDefault()
          input.current?.focus()
        }}>
          {['', ...fields].map(key => (
            <DropdownMenuItem key={key} className={field === key ? 'bg-accent text-primary' : ''}
              onSelect={() => setField(key)}>
              {labels.get(key) ?? '自动识别'}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Input ref={input} value={text} aria-label="搜索工作项" autoComplete="off"
        placeholder={field ? '请输入' + labels.get(field) : '选择工作项属性或输入关键词搜索'}
        className="h-5 min-w-0 flex-1 rounded-none border-0 border-l shadow-none focus-visible:ring-0 md:text-[13px]"
        onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') clear()
        }} />
      {text && <Button type="button" variant="ghost" size="icon" aria-label="清空搜索" onClick={clear}><X /></Button>}
      <Button type="submit" variant="secondary" size="sm" className="h-full rounded-l-none border-l px-4 text-[13px]">搜索</Button>
    </form>
  )
}

export function ColumnFilter({ label, options, value, onChange }: {
  label: string
  options: Map<string, string>
  value: string
  onChange: (value: string) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={'筛选' + label}
          className="float-right size-5 rounded-sm data-[active=true]:bg-accent data-[active=true]:text-primary [&_svg]:size-3.5"
          data-active={!!value}><Filter /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[148px]">
        {[['', '全部'], ...options].map(([key, name]) => (
          <DropdownMenuItem key={key} className={value === key ? 'bg-accent text-primary' : ''}
            onSelect={() => onChange(key)}>{name}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
