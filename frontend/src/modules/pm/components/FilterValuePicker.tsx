import { useState } from 'react'
import dayjs from 'dayjs'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { zhCN } from 'react-day-picker/locale'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { FilterCondition } from '../types'
import type { PmColumnMeta } from '../utils/columns'
import { acceptsMultipleValues, acceptsRange } from '../utils/filterTree'

type Choice = { value: string; label: string }
type Commit = (value: string | string[]) => void
const dateFormat = 'YYYY-MM-DD'

function Dates({ range, values, commit }: { range: boolean; values: string[]; commit: Commit }) {
  const [month, setMonth] = useState(() => dayjs(values[0] || undefined).startOf('month'))
  const [start, setStart] = useState('')
  function choose(day: Date) {
    const value = dayjs(day).format(dateFormat)
    if (!range) commit(value)
    else if (start) commit([start, value].sort())
    else {
      setStart(value)
      setMonth(dayjs(day).startOf('month'))
    }
  }
  const navigation = [
    [-12, '上一年', ChevronsLeft], [-1, '上个月', ChevronLeft],
    [1, '下个月', ChevronRight], [12, '下一年', ChevronsRight],
  ] as const
  function move([step, name, Icon]: typeof navigation[number]) {
    return <Button key={name} variant="ghost" size="icon" className="size-7" aria-label={name}
      onClick={() => setMonth(month.add(step, 'month'))}><Icon /></Button>
  }
  return (
    <>
      <div className="flex items-center justify-between">
        {navigation.slice(0, 2).map(move)}
        <strong className="flex-1 text-center">{month.format('YYYY年 M月')}</strong>
        {navigation.slice(2).map(move)}
      </div>
      <Calendar locale={zhCN} weekStartsOn={1} month={month.toDate()} onMonthChange={value => setMonth(dayjs(value))}
        hideNavigation showOutsideDays={false} className="w-full p-0 [--cell-size:2rem]"
        classNames={{ month_caption: 'sr-only', month: 'w-full', months: 'w-full', week: 'mt-0.5 flex w-full', day: 'group/day relative flex-1 text-center', day_button: 'h-8 w-full text-xs' }}
        formatters={{ formatWeekdayName: day => '日一二三四五六'[day.getDay()] }}
        modifiers={{ selected: day => {
          const value = dayjs(day).format(dateFormat)
          return start ? value === start : range ? value >= values[0] && value <= values[1] : value === values[0]
        } }}
        onDayClick={choose} labels={{ labelDayButton: day => dayjs(day).format(dateFormat) }} />
      {range && <p className="text-center text-xs text-muted-foreground">{start ? start + ' 起 · 请选择结束日期' : '请选择开始日期'}</p>}
      <div className="mt-2 flex gap-1 border-t pt-2 text-primary">
        <Button size="sm" variant="ghost" className="mr-auto" onClick={() => commit(range ? [] : '')}>清空</Button>
        <Button size="sm" variant="ghost" onClick={() => choose(new Date())}>今天</Button>
        <Button size="sm" variant="ghost" onClick={() => choose(dayjs().add(1, 'day').toDate())}>明天</Button>
      </div>
    </>
  )
}

function Choices({ options, multi, values, commit }: {
  options: Choice[]; multi: boolean; values: string[]; commit: Commit
}) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(values)
  const choices = options.filter(option => option.label.toLowerCase().includes(query.trim().toLowerCase()))
  function choose(value: string) {
    if (!multi) commit(value)
    else setSelected(items => items.includes(value) ? items.filter(item => item !== value) : [...items, value])
  }
  return (
    <>
      <Input aria-label="搜索选项" placeholder="请输入关键字" className="h-8 md:text-[13px]"
        value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && choices[0]) choose(choices[0].value)
        }} />
      <div className="my-2 max-h-[184px] overflow-auto">
        {!choices.length && <p className="py-3 text-center text-xs text-muted-foreground">没有匹配的选项</p>}
        {choices.map(({ value, label }) => (
          <Button key={value} variant="ghost" aria-pressed={selected.includes(value)}
            className="h-[34px] w-full justify-start px-2 text-[13px] font-normal aria-pressed:bg-accent aria-pressed:text-primary"
            onClick={() => choose(value)}>
            {multi && <span className="grid size-4 shrink-0 place-items-center rounded-sm border data-[checked=true]:border-primary data-[checked=true]:bg-primary data-[checked=true]:text-primary-foreground"
              data-checked={selected.includes(value)}>{selected.includes(value) && <Check className="size-3!" />}</span>}
            <span className="truncate">{label}</span>
          </Button>
        ))}
      </div>
      <div className="flex justify-between border-t pt-2">
        <Button size="sm" variant="ghost" className="text-primary" onClick={() => commit(multi ? [] : '')}>清空</Button>
        {multi && <Button size="sm" onClick={() => commit(selected)}>确定</Button>}
      </div>
    </>
  )
}

export function FilterValuePicker({ meta, condition, options, onChange }: {
  meta: PmColumnMeta; condition: FilterCondition; options: Choice[]; onChange: Commit
}) {
  const [open, setOpen] = useState(false)
  const date = meta.filterType === 'date'
  const range = acceptsRange(condition.operator)
  const values = (Array.isArray(condition.value) ? condition.value : [condition.value])
    .filter(value => value != null && value !== '').map(String)
  const label = values.map(value => options.find(item => item.value === value)?.label ?? value).join(date ? ' 至 ' : '、')
  function commit(value: string | string[]) {
    onChange(value)
    setOpen(false)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" aria-label={'选择' + meta.label}
          className="h-full w-full min-w-0 justify-between rounded-l-none px-2.5 text-[13px] font-normal hover:bg-transparent">
          <span className="truncate data-[empty=true]:text-muted-foreground" data-empty={!label}>
            {label || (date ? range ? '请选择日期范围' : '请选择日期' : '请选择')}
          </span>
          {date ? <CalendarDays className="text-muted-foreground" /> : <ChevronDown className="text-muted-foreground" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-(--radix-popover-content-available-height) w-[clamp(248px,var(--radix-popover-trigger-width),360px)] overflow-auto p-3 data-[date=true]:w-[304px]" data-date={date}>
        {date ? <Dates range={range} values={values} commit={commit} />
          : <Choices multi={acceptsMultipleValues(condition.operator)} values={values} options={options} commit={commit} />}
      </PopoverContent>
    </Popover>
  )
}
