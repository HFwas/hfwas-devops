import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { ListPageShell } from '@/components/console/ListPageShell'
import { DataTable } from '@/components/console/DataTable'
import { Pagination } from '@/components/console/Pagination'
import { ConfirmDialog } from '@/components/console/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet'
import { errorMessage } from '@/shared/errors/apiError'
import { automationApi, choices, actionLabels, triggerLabels, ruleStatuses, runStatuses, type Meta, type Rule, type Run } from '../api/automation'
import { AutomationSelect, AutomationStatus, displayTime } from '../components/automation/AutomationControls'
import { RuleEditorDialog } from '../components/automation/RuleEditorDialog'
import { isSettingsDenied } from './SettingsPage'
import { resolveRouteProjectId } from '../utils/projectRoute'

export function AutomationRulePage() {
  const projectId=resolveRouteProjectId(useParams().projectId)
  return projectId?<AutomationPage key={projectId} projectId={projectId}/>:<p>项目地址无效</p>
}
function AutomationPage({projectId}:{projectId:string}) {
  const client=useQueryClient()
  const [params,setParams]=useSearchParams()
  const logs=params.get('tab')==='logs'
  const [keyword,setKeyword]=useState(params.get('q')??'')
  const [editor,setEditor]=useState<{rule?:Rule}>()
  const [confirm,setConfirm]=useState<{rule:Rule;action:'toggle'|'archive'}>()
  const [detail,setDetail]=useState<string>()
  const [mutationError,setMutationError]=useState('')
  const status=params.get('status')??'',trigger=params.get('trigger')??'',typeCode=params.get('typeCode')??'',ruleId=params.get('ruleId')??''
  const days=Number(params.get('days'))||7,page=Math.max(1,Number(params.get('page'))||1)
  function param(key:string,value:string) {setParams(old=>{const next=new URLSearchParams(old);if(value)next.set(key,value);else next.delete(key);if(key!=='page')next.delete('page');return next})}
  function tab(value:string,rule?:string){setKeyword('');setParams(new URLSearchParams(value==='logs'?{tab:'logs',...(rule?{ruleId:rule}:{})}:{}))}
  const meta=useQuery({queryKey:['pm-automation',projectId,'meta'],queryFn:()=>automationApi.meta(projectId),retry:false})
  const filter={projectId,pageNo:page,pageSize:10,keyword:params.get('q')??'',status,trigger}
  const rules=useQuery({queryKey:['pm-automation',projectId,'rules',filter,typeCode],queryFn:()=>automationApi.rules({...filter,typeCode}),enabled:!logs&&meta.isSuccess,retry:false})
  const runs=useQuery({queryKey:['pm-automation',projectId,'runs',filter,ruleId,days],queryFn:()=>automationApi.runs({...filter,ruleId:ruleId||undefined,days}),enabled:logs&&meta.isSuccess,retry:false,refetchInterval:5000})
  const allRules=useQuery({queryKey:['pm-automation',projectId,'rule-filter'],queryFn:()=>automationApi.rules({projectId,status:'all',pageSize:100}),enabled:logs&&meta.isSuccess,retry:false})
  const writable=meta.data?.writable===true
  const refresh=()=>client.invalidateQueries({queryKey:['pm-automation',projectId]})
  const action=useMutation({mutationFn:async(data:{rule:Rule;action:'toggle'|'archive'|'copy'})=>{
    const payload={projectId,id:data.rule.id,version:data.rule.version,enabled:data.rule.status!=='enabled'}
    if(data.action==='copy')return automationApi.copy(payload)
    if(data.action==='archive')return automationApi.archive(payload)
    return automationApi.toggle(payload)
  },onSuccess:()=>{toast.success('规则已更新');setMutationError('');void refresh()},onError:e=>{setMutationError(errorMessage(e));void refresh()}})
  const query=logs?runs:rules
  const failure=meta.error??query.error
  const denied=isSettingsDenied(failure)
  const ready=meta.isSuccess&&query.isSuccess
  const pageTotal=Number(query.data?.total??0)
  const typeLabels=new Map(meta.data?.types.map(t=>[t.code,t.name])??[])
  return <>
    <ListPageShell className="gap-4 md:gap-4" title="自动化规则" description="仅作用于当前项目的工作项。通过事件、条件与动作，减少重复操作。"
      actions={ready&&writable&&!logs?<Button onClick={()=>setEditor({})}><Plus/>新建规则</Button>:undefined}
      tabs={<Tabs value={logs?'logs':'rules'} onValueChange={v=>tab(v)}><TabsList variant="line"><TabsTrigger className="after:bg-primary" value="rules">规则列表</TabsTrigger><TabsTrigger className="after:bg-primary" value="logs">执行日志</TabsTrigger></TabsList></Tabs>}
      forbidden={denied?'请联系项目管理员申请访问权限。':undefined}
      error={failure&&!denied?errorMessage(failure):undefined}
      onRetry={()=>{void meta.refetch();if(meta.isSuccess)void query.refetch()}}
      loading={meta.isPending||query.isPending}
      toolbar={meta.isSuccess&&<><form id="automation-query" className="relative" onSubmit={e=>{e.preventDefault();param('q',keyword.trim())}}>
        <Button variant="ghost" size="icon" aria-label="搜索" className="absolute left-0 top-0 size-9"><Search/></Button>
        <Input className="w-64 pl-9" type="search" maxLength={80} aria-label={logs?'搜索日志':'搜索规则'} placeholder={logs?'搜索规则、工作项、运行编号':'搜索规则名称'} value={keyword}
          onChange={e=>{setKeyword(e.target.value);if(!e.target.value)param('q','')}}/>
      </form>
        <AutomationSelect className="w-32" label="筛选状态" value={status} onChange={v=>param('status',v)} emptyLabel="全部状态" options={choices(logs?runStatuses:ruleStatuses)}/>
        <AutomationSelect className="w-36" label="筛选触发器" value={trigger} onChange={v=>param('trigger',v)} emptyLabel="全部触发事件" options={choices(triggerLabels)}/>
        {logs?<><AutomationSelect className="w-44" label="筛选规则" value={ruleId} onChange={v=>param('ruleId',v)} emptyLabel="全部规则" options={(allRules.data?.records??[]).map(r=>({value:r.id,label:r.name}))}/>
          <AutomationSelect className="w-32" label="时间范围" value={String(days)} onChange={v=>param('days',v)} options={choices({'7':'最近 7 天','30':'最近 30 天','90':'最近 90 天'})}/></>
          :<AutomationSelect className="w-36" label="筛选事项类型" value={typeCode} onChange={v=>param('typeCode',v)} emptyLabel="全部事项类型" options={meta.data.types.map(t=>({value:t.code,label:t.name}))}/>}
        <Button variant="outline" size="sm" type="submit" form="automation-query">查询</Button><Button variant="ghost" size="sm" onClick={()=>{setKeyword('');tab(logs?'logs':'rules')}}>重置</Button><span className="ml-auto text-xs text-muted-foreground">共 {pageTotal} 条</span></>}
      filters={meta.isSuccess&&!writable?<p className="rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">当前为只读模式，请联系项目管理员修改规则。</p>:mutationError?<p role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{mutationError}</p>:undefined}
      footer={ready?<Pagination page={page} pageCount={Math.max(1,Math.ceil(pageTotal/10))} total={pageTotal} pageSize={10} onPageChange={v=>param('page',String(v))} alwaysShowControls/>:undefined}>
      {logs?<DataTable fixed loading={runs.isPending} data={runs.data?.records??[]} getRowId={r=>r.id} tableClassName="min-w-[920px]"
        empty="暂无执行记录" columns={[
          {id:'id',header:'运行编号 / 触发时间',headClassName:'w-[17%]',cell:r=><><button className="block max-w-full truncate font-medium text-primary hover:underline" title={r.id} onClick={()=>setDetail(r.id)}>RUN-{r.id}</button><div className="text-xs text-muted-foreground">{displayTime(r.createTime)}</div></>},
          {id:'name',header:'规则名称',headClassName:'w-[23%]',cell:r=><><div className="truncate font-medium" title={r.ruleName}>{r.ruleName}</div><div className="text-xs text-muted-foreground">版本 v{r.revision}</div></>},
          {id:'item',header:'工作项',headClassName:'w-[12%]',cell:r=><Link className="block truncate text-primary hover:underline" title={r.itemId} to={`/pm/projects/${projectId}/items/${r.typeCode}?detail=${r.itemId}`}>{r.itemKey??'#'+r.itemId}</Link>},
          {id:'trigger',header:'触发事件',headClassName:'w-[12%]',cell:r=>triggerLabels[r.triggerType]},
          {id:'status',header:'执行状态',cell:r=><><AutomationStatus status={r.status}/><div className="truncate text-xs text-muted-foreground" title={r.result??''}>{r.result}</div></>},
          {id:'duration',header:'耗时',headClassName:'w-[8%]',cell:r=>r.durationMs>=1000?(r.durationMs/1000).toFixed(1)+'s':r.durationMs+'ms'},
          {id:'action',header:'操作',headClassName:'w-[10%]',cell:r=><Button variant="ghost" size="sm" onClick={()=>setDetail(r.id)} className="text-primary">查看详情</Button>},
        ]}/>:<DataTable fixed loading={rules.isPending} data={rules.data?.records??[]} getRowId={r=>r.id} tableClassName="min-w-[960px]"
        empty={params.get('q')||status||trigger||typeCode?'未找到匹配规则':'暂无自动化规则'} columns={[
          {id:'name',header:'规则名称',headClassName:'w-[24%]',cell:r=><><button className="block max-w-full truncate text-left font-medium hover:text-primary" title={r.name} onClick={()=>setEditor({rule:r})}>{r.name}</button><div className="truncate text-xs text-muted-foreground" title={(r.publishedConfig??r.config).description}>{(r.publishedConfig??r.config).description||'—'}</div></>},
          {id:'scope',header:'适用类型 / 触发器',headClassName:'w-[17%]',cell:r=><><div className="flex flex-wrap gap-1">{(r.publishedConfig??r.config).types.map(t=><Badge key={t} variant="secondary">{typeLabels.get(t)??t}</Badge>)}</div><div className="text-xs text-muted-foreground">{triggerLabels[(r.publishedConfig??r.config).trigger]}</div></>},
          {id:'status',header:'启用状态',headClassName:'w-[16%]',cell:r=><><div className="flex items-center gap-2">
            {r.revision&&<Switch checked={r.status==='enabled'} aria-label={'启停规则 '+r.name} disabled={!writable||!r.revision||r.status==='archived'||action.isPending} onCheckedChange={()=>setConfirm({rule:r,action:'toggle'})}/>}<AutomationStatus status={r.status}/></div>
            <div className="text-xs text-muted-foreground">{r.revision?'v'+r.revision:'未发布'}{r.hasDraftChanges?' · 有未发布草稿':''}</div></>},
          {id:'recent',header:'最近执行',headClassName:'w-[14%]',cell:r=>r.lastStatus?<><AutomationStatus status={r.lastStatus}/><div className="text-xs text-muted-foreground">{displayTime(r.lastTime)}</div></>:'—'},
          {id:'owner',header:'负责人 / 更新',headClassName:'w-[12%]',cell:r=><><div className="truncate" title={r.ownerName??r.ownerId}>{r.ownerName??r.ownerId}</div><div className="text-xs text-muted-foreground">{displayTime(r.updateTime)}</div></>},
          {id:'action',header:'操作',cell:r=><div className="flex flex-wrap gap-0.5">
            <Button size="sm" variant="ghost" className="h-7 px-1.5 text-primary" onClick={()=>setEditor({rule:r})}>{writable&&r.status!=='archived'?'编辑':'查看'}</Button>
            {writable&&<Button size="sm" variant="ghost" className="h-7 px-1.5 text-primary" disabled={action.isPending} onClick={()=>action.mutate({rule:r,action:'copy'})}>复制</Button>}
            <Button size="sm" variant="ghost" className="h-7 px-1.5 text-primary" onClick={()=>tab('logs',r.id)}>日志</Button>
            {writable&&r.status!=='archived'&&<Button size="sm" variant="ghost" className="h-7 px-1.5 text-primary" disabled={action.isPending||r.status==='enabled'} title={r.status==='enabled'?'请先停用':undefined} onClick={()=>setConfirm({rule:r,action:'archive'})}>归档</Button>}
          </div>},
        ]}/>}
    </ListPageShell>
    {editor&&meta.data&&<RuleEditorDialog projectId={projectId} rule={editor.rule} meta={meta.data} close={()=>setEditor(undefined)} saved={()=>{setEditor(undefined);toast.success('规则已保存');void refresh()}}/>}
    {confirm&&<ConfirmDialog open onOpenChange={v=>{if(!v)setConfirm(undefined)}} title={confirm.action==='archive'?'归档规则':confirm.rule.status==='enabled'?'停用规则':'启用规则'}
      description={confirm.rule.name+'：'+(confirm.action==='archive'?'规则将从默认列表隐藏，历史执行记录仍可查询。':confirm.rule.status==='enabled'?'停用后不再接纳新运行及未开始的动作，已完成的动作不会撤销。':'规则通过校验后生效，仅处理启用后的新事件，不补跑停用期间的事件。')}
      destructive={confirm.action==='archive'} confirmText={confirm.action==='archive'?'确认归档':confirm.rule.status==='enabled'?'确认停用':'确认启用'}
      onConfirm={()=>action.mutate(confirm)} confirmDisabled={action.isPending}/>}
    {detail&&meta.data&&<RunDetail projectId={projectId} id={detail} meta={meta.data} close={()=>setDetail(undefined)}/>}
  </>
}
function RunDetail({projectId,id,meta,close}:{projectId:string;id:string;meta:Meta;close:()=>void}) {
  const client=useQueryClient()
  const query=useQuery({queryKey:['pm-automation',projectId,'detail',id],queryFn:()=>automationApi.detail({projectId,id}),retry:false,refetchInterval:3000})
  const retry=useMutation({mutationFn:()=>automationApi.retry({projectId,id}),onSuccess:()=>{toast.success('已提交失败步骤重试');void client.invalidateQueries({queryKey:['pm-automation',projectId]})},onError:e=>toast.error(errorMessage(e))})
  const run:Run|undefined=query.data
  return <Sheet open onOpenChange={v=>{if(!v)close()}}><SheetContent className="flex w-full flex-col gap-0 sm:max-w-[700px]">
    <SheetHeader className="border-b px-5 py-4"><SheetTitle>执行详情</SheetTitle><SheetDescription>RUN-{id} · 规则执行记录</SheetDescription></SheetHeader>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-3">
      {query.isPending?<p>加载中…</p>:query.error?<p role="alert">{errorMessage(query.error)} <Button variant="outline" onClick={()=>void query.refetch()}>重试</Button></p>:run&&<>
        <div className="flex items-center gap-3"><h3 className="font-semibold break-all">{run.ruleName}</h3><AutomationStatus status={run.status}/></div>
        <p className="text-sm text-muted-foreground">{run.result??'等待执行'}</p>
        <div className="grid grid-cols-2 gap-3 rounded-lg border p-4 text-sm">
          {Object.entries({'工作项':run.itemKey??'#'+run.itemId,'规则版本':'v'+run.revision,'触发事件':triggerLabels[run.triggerType],'触发时间':displayTime(run.createTime),'触发人':meta.users.find(u=>u.value===run.actorId)?.label??run.actorId??'—','执行身份':run.publisherName??run.publisherId,'耗时':run.durationMs+' ms','追踪 ID':run.eventId??run.id}).map(([label,val])=><div key={label}><div className="text-xs text-muted-foreground">{label}</div><p className="break-all">{val}</p></div>)}
        </div>
        <h3 className="text-sm font-semibold">执行步骤</h3>
        <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">1. 触发 · {triggerLabels[run.triggerType]}<span className="float-right"><AutomationStatus status="success"/></span></summary><p className="mt-2 text-xs text-muted-foreground">事件已持久化，固定规则版本 v{run.revision}</p></details>
        <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">2. 条件 · 执行条件<span className="float-right">{run.conditionStatus==='matched'?<AutomationStatus status="success"/>:run.conditionStatus==='not_matched'?<AutomationStatus status="skipped"/>:<span className="text-xs text-muted-foreground">待评估</span>}</span></summary><p className="mt-2 text-xs text-muted-foreground">{run.conditionStatus==='matched'?'事件快照满足执行条件':run.conditionStatus==='not_matched'?'事件快照未匹配执行条件':'尚未评估条件'}</p></details>
        {(run.actionTypes??[]).map((action,i)=>{
          const steps=(run.steps??[]).filter(s=>s.stepNo===i)
          const last=steps.at(-1)
          return <details key={i} className="rounded-lg border p-3" open={last?.status==='failed'}>
            <summary className="cursor-pointer text-sm font-medium">{i+3}. 动作 {i+1} · {actionLabels[action]??action}<span className="float-right">{last?<AutomationStatus status={last.status}/>:<span className="text-xs text-muted-foreground">未执行</span>}</span></summary>
            {steps.length===0?<p className="mt-2 text-xs text-muted-foreground">尚无执行记录</p>:steps.map(s=><div key={s.attempt} className="mt-2 border-t pt-2 text-xs text-muted-foreground">第 {s.attempt} 次 · {displayTime(s.createTime)} · {s.durationMs}ms<br/>{s.result}</div>)}
          </details>
        })}
        <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">已完成动作保留；重试不会重新执行成功步骤。尝试次数：{run.attempts}</p>
      </>}
    </div>
    <SheetFooter className="flex-row justify-end border-t"><Button variant="outline" onClick={close}>关闭</Button>{run&&meta.writable&&!!run.canRetry&&<Button disabled={retry.isPending} onClick={()=>retry.mutate()}>重试失败步骤</Button>}</SheetFooter>
  </SheetContent></Sheet>
}
