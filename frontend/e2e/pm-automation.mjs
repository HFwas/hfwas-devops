// Real Vite application with fully isolated API fixtures, never touches business data.
// cd frontend && PM_BASE_URL=http://localhost:5173 node e2e/pm-automation.mjs
import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=new URL(process.env.PM_BASE_URL??'http://localhost:5173').origin
const repeat=Number(process.env.PM_REPEAT??1)
assert(Number.isInteger(repeat)&&repeat>0)
const output='test-results/pm-automation/'+new Date().toISOString().replace(/[:.]/g,'-')
await mkdir(output,{recursive:true})
const project={id:'1',tenantId:'1',code:'E2E',name:'平台研发项目'}
const user={id:'1',username:'e2e',displayName:'验收管理员',role:'admin',tenantId:'1',tenantName:'验收租户'}
const types=[{id:'1',code:'task',name:'任务',enabled:1,workItemCount:1},{id:'2',code:'bug',name:'缺陷',enabled:1,workItemCount:1}]
const meta={writable:true,currentUserId:'1',types:types.map(t=>({...t,fields:[{key:'priority',label:'优先级',type:'PRIORITY',writable:true},{key:'title',label:'标题',type:'TEXT',writable:true},{key:'assignee_id',label:'负责人',type:'USER',writable:false}],statuses:[{value:'open',label:'待处理'},{value:'in_progress',label:'进行中'}]})),users:[{value:'1',label:'验收管理员'},{value:'2',label:'林晓雨'}]}
const config={name:'高优先级缺陷自动指派',description:'创建工作项后自动指派处理人',types:['task'],trigger:'created',triggerField:'priority',from:'',to:'',logic:'AND',conditions:[],actions:[{type:'assign',field:'',value:'2'}]}
const seedRule={id:'101',name:config.name,status:'enabled',config,publishedConfig:config,version:1,ownerId:'1',ownerName:'验收管理员',revision:1,updateTime:'2026-12-27T09:10:00',hasDraftChanges:false,lastStatus:'partial',lastTime:'2026-12-27T09:09:00'}
const seedRun={id:'1007',ruleId:'101',ruleName:config.name,itemId:'23',typeCode:'task',revision:1,triggerType:'created',status:'partial',result:'第二个动作执行失败',durationMs:1600,createTime:'2026-12-27T09:09:00',updateTime:'2026-12-27T09:09:01',publisherId:'1',publisherName:'验收管理员',actorId:'2',conditionStatus:'matched',itemKey:'E2E-23',eventId:'123456',attempts:2,nextStep:1,canRetry:1,actionTypes:['assign','field'],steps:[{stepNo:0,attempt:1,actionType:'assign',status:'success',result:'已完成',durationMs:12,createTime:'2026-12-27T09:09:00'},{stepNo:1,attempt:1,actionType:'field',status:'failed',result:'可重试',durationMs:14,createTime:'2026-12-27T09:09:01'}]}
const browser=await chromium.launch({headless:process.env.PM_HEADED!=='1',...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})})
const path='/pm/projects/1/settings/automation'
for(let round=1;round<=repeat;round++){
 const context=await browser.newContext({baseURL:base,viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'})
 const page=await context.newPage(); const errors=[];page.on('pageerror',e=>errors.push(e.message))
 let rules=[structuredClone(seedRule)],run=structuredClone(seedRun),writable=true,failToggle=false,denied=false,metaFailure=false,metaDelay=false,extraRuns=[],next=102
 const requests=[]
 await context.addInitScript(()=>{localStorage.setItem('devops.session','pm-auto-fixture');localStorage.setItem('hfwas.auth.tenantId','1');localStorage.setItem('hfwas.auth.tenantName','验收租户')})
 await context.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url())
  if(u.origin!==base)return r.abort()
  if(!u.pathname.startsWith('/api/'))return r.continue()
  const key=u.pathname.slice(5),q=req.postDataJSON()??{}
  requests.push({key,q});const ok=data=>r.fulfill({json:{code:0,data}});const error=(msg,code=10002)=>r.fulfill({json:{code,msg,data:null}})
  const listing=records=>({records:records.slice(((q.pageNo??1)-1)*(q.pageSize??10),(q.pageNo??1)*(q.pageSize??10)),total:records.length,current:q.pageNo??1,size:q.pageSize??10,writable})
  if(key==='user/auth/me')return ok(user)
  if(key==='user/auth/my-tenants')return ok([{id:'1',name:'验收租户'}])
  if(key==='pm/projects/1')return ok(project)
  if(key==='pm/projects/1/access-context')return ok({projectId:'1',projectName:project.name,tenantId:'1'})
  if(key==='pm/projects/issue-types/list')return ok(types)
  if(key==='pm/work-items/page')return ok(listing([{id:'23',projectId:'1',typeCode:'task',itemKey:'E2E-23',title:'测试项',status:'open',priority:'high'}]))
  if(key==='pm/automation/meta'){if(metaDelay)await new Promise(r=>setTimeout(r,1800));if(denied)return error('无权访问',11002);if(metaFailure)return r.abort();return ok({...meta,writable})}
  if(key==='pm/automation/rules/page')return ok(listing(rules.filter(x=>(q.status==='all'||(q.status?x.status===q.status:x.status!=='archived'))&&(!q.keyword||x.name.includes(q.keyword))&&(!q.trigger||(x.publishedConfig??x.config).trigger===q.trigger)&&(!q.typeCode||(x.publishedConfig??x.config).types.includes(q.typeCode)))))
  if(key==='pm/automation/runs/page')return ok(listing([run,...extraRuns].filter(x=>(!q.ruleId||q.ruleId===x.ruleId)&&(!q.status||q.status===x.status)&&(!q.trigger||q.trigger===x.triggerType))))
  if(key==='pm/automation/runs/detail')return ok(run)
  if(!writable&&key.startsWith('pm/automation/'))return error('只读',11002)
  if(key==='pm/automation/rules/validate')return q.config.actions.length?ok(null):error('至少配置一个动作')
  if(key==='pm/automation/rules/dry-run')return ok({matched:true,actions:q.config.actions,message:'仅预览，不写入工作项'})
  if(['pm/automation/rules/save-draft','pm/automation/rules/publish'].includes(key)){
   const publish=key.endsWith('publish'),old=rules.find(x=>x.id===q.id),id=old?.id??String(next++)
   const row={...seedRule,id,name:!publish&&old?.revision?old.name:q.config.name,config:q.config,publishedConfig:publish?q.config:old?.publishedConfig??null,ownerId:q.ownerId,version:(old?.version??0)+1,status:publish?(old?.status==='disabled'?'disabled':'enabled'):(old?.status??'draft'),revision:publish?(old?.revision??0)+1:(old?.revision??null),hasDraftChanges:!publish&&!!old?.revision}
   rules=rules.filter(x=>x.id!==id);rules.push(row);return ok(id)
  }
  if(key==='pm/automation/rules/toggle'){if(failToggle)return error('状态更新失败');rules=rules.map(x=>x.id===q.id?{...x,status:q.enabled?'enabled':'disabled',version:x.version+1}:x);return ok(null)}
  if(key==='pm/automation/rules/archive'){rules=rules.map(x=>x.id===q.id?{...x,status:'archived'}:x);return ok(null)}
  if(key==='pm/automation/rules/copy'){const old=rules.find(x=>x.id===q.id),id=String(next++);rules.push({...old,id,name:old.name+'（副本）',config:{...old.config,name:old.name+'（副本）'},status:'draft',revision:null,publishedConfig:null});return ok(id)}
  if(key==='pm/automation/runs/retry'){run={...run,status:'queued',canRetry:0,result:'已提交重试'};return ok(null)}
  return ok([])
 })
 const capture=async name=>{await expect(page.locator('[data-sonner-toast]')).toHaveCount(0,{timeout:12000});return page.screenshot({path:output+'/'+round+'-'+name+'.png',animations:'disabled',caret:'hide'})}
 const heading=()=>page.getByRole('heading',{name:'自动化规则',exact:true})
 const choose=async(label,option)=>{await page.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name:option,exact:true}).click()}
 try{
  await page.goto(path);await expect(heading()).toBeVisible();await expect(page.getByText(config.name,{exact:true})).toBeVisible()
  await expect(page.locator('[data-slot="sidebar-content"]').getByRole('link',{name:'自动化规则'})).toHaveAttribute('data-active','true')
  await capture('P13-default')
  await page.getByRole('searchbox',{name:'搜索规则'}).fill('不存在');await page.getByRole('searchbox',{name:'搜索规则'}).press('Enter');await expect(page.getByText('未找到匹配规则')).toBeVisible()
  await page.getByRole('button',{name:'重置',exact:true}).click();await expect(page.getByText(config.name,{exact:true})).toBeVisible()
  await page.getByRole('switch',{name:'启停规则 '+config.name}).click();await expect(page.getByText('停用规则',{exact:true})).toBeVisible();await page.getByRole('button',{name:'取消',exact:true}).click()
  await expect(page.getByRole('switch',{name:'启停规则 '+config.name})).toBeChecked()
  failToggle=true;await page.getByRole('switch',{name:'启停规则 '+config.name}).click();await page.getByRole('button',{name:'确认停用'}).click();await expect(page.getByRole('alert').filter({hasText:'状态更新失败'})).toBeVisible();failToggle=false
  await page.getByRole('switch',{name:'启停规则 '+config.name}).click();await page.getByRole('button',{name:'确认停用'}).click();await expect(page.getByRole('switch',{name:'启停规则 '+config.name})).not.toBeChecked()
  await page.waitForTimeout(3500);await page.getByRole('button',{name:'新建规则'}).click();await capture('P13-new')
  await page.getByRole('button',{name:'保存草稿'}).click();await expect(page.getByRole('textbox',{name:'规则名称'})).toHaveAttribute('aria-invalid','true')
  await page.getByRole('textbox',{name:'规则名称'}).fill('😀'.repeat(81));await page.getByRole('button',{name:'保存草稿'}).click();await expect(page.getByText('规则名称最多80个字符')).toBeVisible()
  await capture('P13-invalid')
  await page.getByRole('textbox',{name:'规则名称'}).fill("自动化 <script> ' OR '1'='1")
  await choose('动作 1 值','林晓雨')
  await page.getByRole('button',{name:'添加条件'}).click();await choose('条件 1 字段','标题');await page.getByRole('textbox',{name:'条件 1 值'}).fill('验收')
  await page.getByRole('button',{name:'添加动作'}).click();await choose('动作 2 类型','流转状态');await choose('动作 2 值','进行中')
  await page.getByRole('button',{name:'上移动作 2'}).click();await page.getByRole('button',{name:'下移动作 1'}).click()
  await page.getByRole('button',{name:'保存草稿'}).click();await expect(page.getByRole('dialog')).toHaveCount(0)
  const literal="自动化 <script> ' OR '1'='1";await expect(page.getByText(literal,{exact:true})).toBeVisible()
  await page.getByRole('button',{name:literal,exact:true}).click();await page.getByRole('button',{name:'试运行',exact:true}).click()
  await page.getByRole('textbox',{name:'试运行工作项 ID'}).fill('23');await page.getByRole('button',{name:'执行试运行'}).click();await expect(page.getByText('仅预览，不写入工作项')).toBeVisible()
  await page.getByRole('button',{name:'关闭试运行'}).click();await page.getByRole('button',{name:'发布规则'}).click();await page.getByRole('button',{name:'确认发布'}).click()
  await expect(page.getByRole('switch',{name:'启停规则 '+literal})).toBeChecked()
  // Saving a draft must not change the live list name or effective trigger.
  await page.getByRole('button',{name:literal,exact:true}).click()
  await page.getByRole('textbox',{name:'规则名称'}).fill('未发布名称')
  await page.getByRole('button',{name:'保存草稿'}).click()
  await expect(page.getByRole('button',{name:literal,exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'未发布名称',exact:true})).toHaveCount(0)
  await expect(page.getByText('v1 · 有未发布草稿')).toBeVisible()
  const liveRow=page.getByRole('row').filter({has:page.getByRole('button',{name:literal,exact:true})})
  await expect(liveRow.getByRole('button',{name:'归档'})).toBeDisabled()
  await liveRow.getByRole('button',{name:'复制'}).click()
  await expect(page.getByRole('button',{name:literal+'（副本）',exact:true})).toBeVisible()
  await page.getByRole('row').filter({has:page.getByRole('button',{name:literal+'（副本）',exact:true})}).getByRole('button',{name:'归档'}).click()
  await page.getByRole('button',{name:'确认归档'}).click()
  await expect(page.getByRole('button',{name:literal+'（副本）',exact:true})).toHaveCount(0)
  await page.waitForTimeout(3500)
  await page.getByRole('tab',{name:'执行日志'}).click();await expect(page.getByText('RUN-1007')).toBeVisible();await capture('P14-default')
  await page.getByRole('button',{name:'RUN-1007'}).click();await expect(page.getByRole('heading',{name:'执行详情'})).toBeVisible();await expect(page.getByText('部分成功',{exact:true}).last()).toBeVisible();await capture('P14-partial')
  await page.getByRole('button',{name:'重试失败步骤'}).click();await expect(page.getByText('已提交重试',{exact:true}).last()).toBeVisible()
  await page.getByRole('button',{name:'关闭',exact:true}).last().click()
  writable=false;await page.goto(path);await expect(page.getByText('当前为只读模式，请联系项目管理员修改规则。')).toBeVisible();await expect(page.getByRole('button',{name:'新建规则'})).toHaveCount(0)
  await capture('P13-readonly')
  denied=true;await page.reload();await expect(page.getByText('请联系项目管理员申请访问权限。')).toBeVisible();await capture('P13-permission')
  denied=false;metaFailure=true;await page.reload();await expect(page.getByRole('button',{name:'重试'})).toBeVisible();await capture('P13-error')
  // Visual-state fixtures on the actual application: isolated, no real service mutation.
  metaFailure=false;writable=true;rules=[];metaDelay=true
  await page.goto(path);await expect(heading()).toBeVisible();await capture('P13-loading')
  metaDelay=false;await expect(page.getByText('暂无自动化规则')).toBeVisible();await capture('P13-empty')
  rules=Array.from({length:80},(_,i)=>({...structuredClone(seedRule),id:String(300+i),name:'自动化规则 '+i,config:{...config,name:'自动化规则 '+i},publishedConfig:{...config,name:'自动化规则 '+i}}))
  rules[0].name='超长规则名称'.repeat(8)
  await page.reload();await expect(page.getByRole('button',{name:rules[0].name,exact:true})).toBeVisible();await capture('P13-dense-long')
  await page.getByRole('button',{name:'下一页'}).click();await expect(page.getByRole('button',{name:'自动化规则 10',exact:true})).toBeVisible()
  await page.evaluate(()=>localStorage.setItem('hfwas.console.theme','dark'));await page.goto(path);await expect(page.locator('html')).toHaveClass(/dark/);await expect(page.getByRole('button',{name:rules[0].name,exact:true})).toBeVisible();await capture('P13-dark')
  await page.evaluate(()=>localStorage.setItem('hfwas.console.theme','light'))
  run=structuredClone(seedRun);extraRuns=['success','skipped','failed','queued','running','success'].map((status,i)=>({...seedRun,id:String(1008+i),status,ruleName:'其他规则 '+i,canRetry:0}))
  await page.goto(path+'?tab=logs');await expect(page.getByRole('button',{name:'RUN-1007'})).toBeVisible();await capture('P14-state-list')
  for(const status of ['success','failed','skipped','running']){
    run={...seedRun,status,conditionStatus:status==='skipped'?'not_matched':'matched',canRetry:status==='failed'?1:0}
    await page.reload();await page.getByRole('button',{name:'RUN-1007'}).click();await expect(page.getByRole('heading',{name:'执行详情'})).toBeVisible();await capture('P14-'+status)
  }
  await page.goto(path+'?tab=logs&status=partial');await expect(page.getByText('暂无执行记录')).toBeVisible();await capture('P14-empty')
  assert.equal(errors.length,0,errors.join('\n'))
  assert(requests.some(x=>x.key==='pm/automation/rules/publish'))
  console.log('PASS round',round,'search, toggle failure/recovery, required/Unicode length, literal persistence, draft/publish, actions ordering, dry-run, logs/retry, readonly/permission/error')
 } catch(e){await capture('failure');throw e}
 finally{await context.close()}
}
await browser.close()
