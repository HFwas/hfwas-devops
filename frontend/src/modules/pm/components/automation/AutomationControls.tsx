import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { StatusIcon } from '@/components/console/StatusIcon'
import { ruleStatuses, runStatuses, type Choice } from '../../api/automation'

export function AutomationSelect({value,onChange,options,label,placeholder='请选择',disabled=false,emptyLabel,className}: {
  value:string; onChange:(value:string)=>void; options:Choice[];label:string;placeholder?:string
  disabled?:boolean;emptyLabel?:string;className?:string
}) {
  return <Select value={value || '__empty'} onValueChange={v=>onChange(v==='__empty'?'':v)} disabled={disabled}>
    <SelectTrigger aria-label={label} className={className ?? 'w-full'}><SelectValue placeholder={placeholder}/></SelectTrigger>
    <SelectContent>
      {emptyLabel && <SelectItem value="__empty">{emptyLabel}</SelectItem>}
      {!emptyLabel && !value && <SelectItem value="__empty" disabled>{placeholder}</SelectItem>}
      {value && !options.some(o=>o.value===value) && <SelectItem value={value} disabled>{value}（已不可用）</SelectItem>}
      {options.map(o=><SelectItem value={o.value} key={o.value}>{o.label}</SelectItem>)}
    </SelectContent>
  </Select>
}
export function AutomationStatus({status}:{status:string}) {
  const tone = ['success','enabled'].includes(status) ? 'success' : status==='failed' ? 'failed' : status==='partial' ? 'warning'
    : ['queued','running'].includes(status) ? 'progress' : 'neutral'
  return <StatusIcon variant="dot" status={status} tone={tone} label={ruleStatuses[status] ?? runStatuses[status] ?? status}/>
}
export const displayTime=(value?:string|null)=>value ? value.replace('T',' ').slice(0,19) : '—'
