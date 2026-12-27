import { useState, type ReactNode } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/console/ConfirmDialog'
import { Badge } from '@/components/ui/badge'
import { errorMessage } from '@/shared/errors/apiError'
import { pmWorkItemApi } from '../../api'
import { choices, automationApi, triggerLabels, actionLabels, type Rule, type RuleConfig, type Meta, type FieldMeta, type Choice, type RuleAction, type RuleCondition } from '../../api/automation'
import { AutomationSelect, AutomationStatus } from './AutomationControls'

const operators = choices({eq:'等于',ne:'不等于',contains:'包含',empty:'为空',notempty:'不为空'})
const priorities=choices({low:'低',medium:'中',high:'高',critical:'紧急'})
const noValue=(op:string)=>op==='empty'||op==='notempty'
const invalidControl=/[\u0000-\u001f\u007f-\u009f\u202d\u202e]/u
const nameSchema=z.string().refine(v=>v.trim().length>0,'请输入规则名称')
  .refine(v=>[...v].length<=80,'规则名称最多80个字符').refine(v=>!invalidControl.test(v),'规则名称包含非法控制字符')
const descSchema=z.string().refine(v=>[...v].length<=500,'描述最多500个字符').refine(v=>!invalidControl.test(v),'描述包含非法控制字符')
function initial(meta:Meta):RuleConfig {
  return {name:'',description:'',types:meta.types.length?[meta.types[0].code]:[],trigger:'created',triggerField:'priority',
    from:'',to:'',logic:'AND',conditions:[],actions:[{type:'assign',field:'',value:''}]}
}
function Section({n,title,note,children}:{n:number;title:string;note?:string;children:ReactNode}) {
  return <section className="space-y-2 rounded-lg border p-3">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary text-xs">{n}</span>{title}
      {note&&<span className="ml-auto text-xs font-normal text-muted-foreground">{note}</span>}</h3>{children}
  </section>
}
function Field({label,children,wide=false}:{label:string;children:ReactNode;wide?:boolean}) {
  return <div className={wide?'col-span-2 space-y-1':'min-w-0 space-y-1'}><Label className="text-xs">{label}</Label>{children}</div>
}

export function RuleEditorDialog({projectId,rule,meta,close,saved}:{projectId:string;rule?:Rule;meta:Meta;close:()=>void;saved:()=>void}) {
  const readonly=!meta.writable||rule?.status==='archived'
  const [cfg,setConfig]=useState<RuleConfig>(()=>rule?structuredClone(rule.config):initial(meta))
  const [ownerId,setOwner]=useState(rule?.ownerId ?? meta.currentUserId)
  const [error,setError]=useState('')
  const [nameError,setNameError]=useState('')
  const [descError,setDescError]=useState('')
  const [review,setReview]=useState<'publish'|'trial'|null>(null)
  const [discard,setDiscard]=useState(false)
  const [itemId,setItemId]=useState('')
  const [trialResult,setTrialResult]=useState<{matched:boolean;actions:RuleAction[];message:string}>()
  const [dirty,setDirty]=useState(false)
  const scoped=meta.types.filter(t=>cfg.types.includes(t.code))
  const fields=scoped[0]?.fields.filter(f=>scoped.every(t=>t.fields.some(x=>x.key===f.key&&x.type===f.type))) ?? []
  const states=scoped[0]?.statuses.filter(s=>scoped.every(t=>t.statuses.some(x=>x.value===s.value))) ?? []
  const fieldChoices=(xs:FieldMeta[])=>xs.map(f=>({value:f.key,label:f.label}))
  const change=<K extends keyof RuleConfig,>(k:K,v:RuleConfig[K])=>{
    setConfig(p=>({...p,[k]:v}));setDirty(true);setError('');setReview(null)
  }
  const updateCondition=(i:number,patch:Partial<RuleCondition>)=>change('conditions',cfg.conditions.map((c,n)=>n===i?{...c,...patch}:c))
  const updateAction=(i:number,patch:Partial<RuleAction>)=>change('actions',cfg.actions.map((a,n)=>n===i?{...a,...patch}:a))
  const moveAction=(i:number,to:number)=>{const actions=[...cfg.actions];[actions[i],actions[to]]=[actions[to],actions[i]];change('actions',actions)}
  const payload={projectId,id:rule?.id,version:rule?.version,config:cfg,ownerId}
  const save=useMutation({mutationFn:(publish:boolean)=>publish?automationApi.publish(payload):automationApi.draft(payload),
    onSuccess:saved,onError:e=>setError(errorMessage(e))})
  const validation=useMutation({mutationFn:()=>automationApi.validate(payload),
    onSuccess:()=>setReview('publish'),onError:e=>setError(errorMessage(e))})
  const trial=useMutation({mutationFn:()=>automationApi.trial({projectId,itemId,config:cfg}),
    onSuccess:setTrialResult,onError:e=>{setTrialResult(undefined);setError(errorMessage(e))}})
  const samples=useQuery({queryKey:['pm-automation-samples',projectId,cfg.types],queryFn:()=>pmWorkItemApi.page({projectId,pageNo:1,pageSize:50}),
    enabled:review==='trial',retry:false})
  const busy=save.isPending||validation.isPending||trial.isPending
  function check() {
    const n=nameSchema.safeParse(cfg.name),d=descSchema.safeParse(cfg.description)
    setNameError(n.success?'':n.error.issues[0].message);setDescError(d.success?'':d.error.issues[0].message)
    setError('')
    return n.success&&d.success
  }
  function requestClose(){if(busy)return;if(dirty&&!readonly)setDiscard(true);else close()}
  function valueControl(field:string,value:string,onChange:(v:string)=>void,label:string){
    const def=fields.find(f=>f.key===field)
    const options:Choice[]|undefined=field==='priority'?priorities:field==='status'?states:field==='assignee_id'||field==='reporter_id'||def?.type==='USER'?meta.users:undefined
    return options?<AutomationSelect label={label} value={value} options={options} onChange={onChange} disabled={readonly||busy}/>:
      <Input aria-label={label} value={value} onChange={e=>onChange(e.target.value)} maxLength={500} disabled={readonly||busy} placeholder="输入字段值"/>
  }
  return <>
    <Dialog open onOpenChange={open=>{if(!open)requestClose()}}>
      <DialogContent className="flex max-h-[94vh] max-w-[960px] flex-col gap-0 p-0" onInteractOutside={e=>e.preventDefault()}>
        <DialogHeader className="px-6 pt-5 pb-4"><DialogTitle>{readonly?'查看自动化规则':rule?'编辑自动化规则':'新建自动化规则'}</DialogTitle>
          <p className="text-sm text-muted-foreground">{rule?('当前发布版本 '+(rule.revision?'v'+rule.revision:'未发布')+' · 修改草稿不会影响线上规则'):'新建规则默认保存为草稿，发布后才会执行。'}</p>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-5 py-3 [&_[data-slot=input]]:h-8 [&_[data-slot=select-trigger]]:h-8">
          <Section n={1} title="基本信息">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              <Field label="规则名称 *"><Input aria-label="规则名称" aria-invalid={!!nameError} aria-describedby={nameError?'automation-name-error':undefined} value={cfg.name}
                onChange={e=>{change('name',e.target.value);setNameError('')}} onBlur={()=>{if(!readonly){const r=nameSchema.safeParse(cfg.name);setNameError(r.success?'':r.error.issues[0].message)}}}
                disabled={readonly||busy} placeholder="请输入规则名称"/>
                {nameError&&<p id="automation-name-error" className="text-xs text-destructive" role="alert">{nameError}</p>}</Field>
              <Field label="规则负责人"><AutomationSelect label="规则负责人" value={ownerId} options={meta.users} onChange={v=>{setOwner(v);setDirty(true)}} disabled={readonly||busy}/></Field>
              <Field label={'描述 · '+[...cfg.description].length+' / 500'} wide><Textarea className="min-h-10" aria-label="规则描述" aria-invalid={!!descError} value={cfg.description}
                onChange={e=>{change('description',e.target.value);setDescError('')}} disabled={readonly||busy} placeholder="选填"/>
                {descError&&<p className="text-xs text-destructive" role="alert">{descError}</p>}</Field>
              <Field label="适用事项类型 *" wide><div className="flex flex-wrap gap-2">{meta.types.map(t=><label key={t.code} className="flex items-center gap-2 rounded-md border px-2 py-1 text-xs">
                <Checkbox checked={cfg.types.includes(t.code)} disabled={readonly||busy} onCheckedChange={v=>change('types',v?[...cfg.types,t.code]:cfg.types.filter(x=>x!==t.code))}/>{t.name}</label>)}</div></Field>
            </div>
          </Section>
          <Section n={2} title="当 · 触发事件" note="一个规则仅一个触发器">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              <Field label="事件类型 *"><AutomationSelect label="事件类型" value={cfg.trigger} options={choices(triggerLabels)} onChange={v=>change('trigger',v)} disabled={readonly||busy}/></Field>
              {cfg.trigger==='created'&&<p className="self-end rounded-md bg-muted p-2 text-xs text-muted-foreground">当适用类型的工作项创建时触发。</p>}
              {cfg.trigger==='field'&&<Field label="关注字段"><AutomationSelect label="关注字段" value={cfg.triggerField} options={fieldChoices(fields)} onChange={v=>change('triggerField',v)} disabled={readonly||busy}/></Field>}
              {cfg.trigger==='status'&&<><Field label="来源状态"><AutomationSelect label="来源状态" emptyLabel="任意状态" value={cfg.from} options={states} onChange={v=>change('from',v)} disabled={readonly||busy}/></Field>
                <Field label="目标状态 *"><AutomationSelect label="目标状态" value={cfg.to} options={states} onChange={v=>change('to',v)} disabled={readonly||busy}/></Field></>}
            </div>
          </Section>
          <Section n={3} title="如果 · 执行条件" note={cfg.conditions.length+' 条条件'}>
            <div className="flex items-center gap-2"><AutomationSelect className="w-48" label="条件匹配方式" value={cfg.logic} options={choices({AND:'满足全部条件（AND）',OR:'满足任意条件（OR）'})} onChange={v=>change('logic',v)} disabled={readonly||busy}/>
              {!readonly&&<Button variant="outline" size="sm" disabled={busy||cfg.conditions.length>=20||!fields.length} onClick={()=>change('conditions',[...cfg.conditions,{field:fields[0]?.key??'',op:'eq',value:''}])}><Plus/>添加条件</Button>}</div>
            {cfg.conditions.length===0&&<p className="text-xs text-muted-foreground">无附加条件：符合事件与事项类型的工作项均匹配。</p>}
            {cfg.conditions.map((c,i)=><div key={i} className="grid grid-cols-[1fr_1fr_1.3fr_auto] items-center gap-2">
              <AutomationSelect label={'条件 '+(i+1)+' 字段'} value={c.field} options={fieldChoices(fields)} onChange={v=>updateCondition(i,{field:v,value:''})} disabled={readonly||busy}/>
              <AutomationSelect label={'条件 '+(i+1)+' 运算符'} value={c.op} options={operators} onChange={v=>updateCondition(i,{op:v,value:noValue(v)?'':c.value})} disabled={readonly||busy}/>
              {noValue(c.op)?<span className="text-xs text-muted-foreground">无需填写值</span>:valueControl(c.field,c.value,v=>updateCondition(i,{value:v}),'条件 '+(i+1)+' 值')}
              {!readonly&&<Button size="icon" variant="ghost" aria-label={'删除条件 '+(i+1)} disabled={busy} onClick={()=>change('conditions',cfg.conditions.filter((_,n)=>n!==i))}><Trash2/></Button>}
            </div>)}
          </Section>
          <Section n={4} title="那么 · 执行动作" note="按顺序执行，失败停止">
            {cfg.actions.map((a,i)=><div key={i} className="flex items-center gap-2 rounded-md bg-muted/50 p-1.5">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs text-primary">{i+1}</span>
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
                <AutomationSelect label={'动作 '+(i+1)+' 类型'} value={a.type} options={choices(actionLabels)} onChange={v=>updateAction(i,{type:v,field:'',value:''})} disabled={readonly||busy}/>
                {a.type==='field'?<div className="grid grid-cols-2 gap-2">
                  <AutomationSelect label={'动作 '+(i+1)+' 字段'} value={a.field} options={fieldChoices(fields.filter(f=>f.writable))} onChange={v=>updateAction(i,{field:v,value:''})} disabled={readonly||busy}/>
                  {valueControl(a.field,a.value,v=>updateAction(i,{value:v}),'动作 '+(i+1)+' 值')}</div>:
                  <AutomationSelect label={'动作 '+(i+1)+' 值'} value={a.value} options={a.type==='assign'?meta.users:a.type==='transition'?states:[{value:'assignee',label:'工作项负责人'},{value:'reporter',label:'工作项报告人'},...meta.users]} onChange={v=>updateAction(i,{value:v})} disabled={readonly||busy}/>}
              </div>
              {!readonly&&<div className="flex shrink-0">
                <Button size="icon" variant="ghost" aria-label={'上移动作 '+(i+1)} disabled={busy||i===0} onClick={()=>moveAction(i,i-1)}><ArrowUp/></Button>
                <Button size="icon" variant="ghost" aria-label={'下移动作 '+(i+1)} disabled={busy||i===cfg.actions.length-1} onClick={()=>moveAction(i,i+1)}><ArrowDown/></Button>
                <Button size="icon" variant="ghost" aria-label={'删除动作 '+(i+1)} disabled={busy} onClick={()=>change('actions',cfg.actions.filter((_,n)=>n!==i))}><Trash2/></Button>
              </div>}
            </div>)}
            {!readonly&&<Button variant="outline" size="sm" disabled={busy||cfg.actions.length>=5} onClick={()=>change('actions',[...cfg.actions,{type:'assign',field:'',value:''}])}><Plus/>添加动作</Button>}
            <p className="text-xs text-muted-foreground">状态变更仍遵循已有工作流和必填校验。自动化产生的事件不触发其他规则。</p>
          </Section>
          {error&&<p className="rounded-md border border-destructive p-3 text-sm text-destructive" role="alert">{error}</p>}
          {review==='publish'&&<div className="space-y-2 rounded-lg border bg-muted/30 p-4"><h3 className="font-semibold">确认发布</h3>
            <p className="text-sm">适用类型：{scoped.map(t=>t.name).join('、')}；触发：{triggerLabels[cfg.trigger]}；共 {cfg.actions.length} 个动作。</p>
            <p className="text-xs text-muted-foreground">{rule?.status==='disabled'?'仅更新已发布版本，规则保持停用。':'发布后生效，历史版本及执行记录保留。'}</p>
            <div className="flex gap-2"><Button variant="outline" onClick={()=>setReview(null)} disabled={busy}>返回修改</Button><Button onClick={()=>save.mutate(true)} disabled={busy}>确认发布</Button></div>
          </div>}
          {review==='trial'&&<div className="space-y-3 rounded-lg border bg-muted/30 p-4"><h3 className="font-semibold">试运行 · 不写入工作项</h3>
            <AutomationSelect label="试运行工作项" options={(samples.data?.records??[]).filter(i=>cfg.types.includes(i.typeCode)).map(i=>({value:String(i.id),label:(i.itemKey??i.id)+' · '+i.title}))} value={itemId} onChange={v=>{setItemId(v);setTrialResult(undefined)}} disabled={busy}/>
            <Input aria-label="试运行工作项 ID" placeholder="或输入工作项 ID" value={itemId} onChange={e=>{setItemId(e.target.value);setTrialResult(undefined)}} disabled={busy}/>
            <div className="flex items-center gap-2"><Button disabled={busy||!/^\d+$/.test(itemId)} onClick={()=>trial.mutate()}>执行试运行</Button>{trialResult&&<AutomationStatus status={trialResult.matched?'success':'skipped'}/>}</div>
            {trialResult&&<><p className="text-xs text-muted-foreground">{trialResult.message}</p><div className="flex gap-2">{trialResult.actions.map((a,i)=><Badge key={i} variant="secondary">{actionLabels[a.type]}</Badge>)}</div></>}
            <Button variant="outline" disabled={busy} onClick={()=>setReview(null)}>关闭试运行</Button>
          </div>}
        </div>
        <DialogFooter className="m-0 items-center px-6 py-3">
          <p className="mr-auto text-xs text-muted-foreground">{readonly?'只读模式':'执行身份：发布人（每次重新检查权限）'}</p>
          <Button variant="outline" onClick={requestClose} disabled={busy}>{readonly?'关闭':'取消'}</Button>
          {!readonly&&<><Button variant="outline" disabled={busy} onClick={()=>{if(check()){setReview('trial');setTrialResult(undefined)}}}>试运行</Button>
            <Button variant="outline" disabled={busy} onClick={()=>{if(check())save.mutate(false)}}>保存草稿</Button>
            <Button disabled={busy} onClick={()=>{if(check())validation.mutate()}}>{rule?.revision?'更新并发布':'发布规则'}</Button></>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <ConfirmDialog open={discard} onOpenChange={setDiscard} title="放弃未保存修改？" description="当前编辑内容不会保存，已发布规则保持不变。" destructive confirmText="放弃修改" cancelText="继续编辑" onConfirm={close}/>
  </>
}
