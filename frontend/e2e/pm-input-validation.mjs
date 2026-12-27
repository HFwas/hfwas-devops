// 输入校验专项：cd frontend && node e2e/pm-input-validation.mjs
// PM_REPEAT=2 可复跑；PM_CASE=project-code 可筛选用例；有缺陷时非零退出。
// 只测试本地真实前端，使用 Mock API；不证明后端注入防护或数据库行为。
import { chromium, expect } from '@playwright/test'
import { mkdir,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const base=new URL(process.env.PM_BASE_URL||'http://localhost:5173').origin
const repeat=Number(process.env.PM_REPEAT||1)
assert(Number.isInteger(repeat)&&repeat>0)
const output='test-results/pm-input-validation/'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid
const root='/pm/projects/1'
const project={id:'1',tenantId:'1',code:'E2E',name:'验收项目',description:''}
const user={id:'1',username:'e2e',displayName:'验收管理员',role:'admin',tenantId:'1',tenantName:'验收租户'}
const type={code:'task',name:'任务',id:'1',enabled:1,builtIn:1,workItemCount:1}
const item={id:'101',projectId:'1',typeCode:'task',itemKey:'E2E-1',itemNo:1,title:'验收任务',description:'描述',status:'open',priority:'medium',version:1}
const fields=[
 {id:'1',fieldKey:'title',fieldName:'标题',fieldType:'TEXT',systemFlag:1,requiredFlag:1,showInCreate:true,showInList:true,searchable:true},
 {id:'2',fieldKey:'description',fieldName:'描述',fieldType:'MARKDOWN',systemFlag:1,showInCreate:true},
 {id:'3',projectId:'1',fieldKey:'acceptance',fieldName:'验收说明',fieldType:'TEXT',systemFlag:0,showInCreate:true},
 {id:'4',projectId:'1',fieldKey:'effort',fieldName:'预计工时',fieldType:'NUMBER',systemFlag:0,showInCreate:true},
 {id:'5',projectId:'1',fieldKey:'plan_date',fieldName:'计划日期',fieldType:'DATE',systemFlag:0,showInCreate:true},
]
const statuses=[{statusCode:'open',statusName:'待处理',isInitial:1,sortOrder:1,transitions:[]}]
const pageResult=(records,q={})=>({records,total:records.length,current:q.pageNo||1,size:q.pageSize||10,pages:1})
const results=[]
const cases=[]
const launch={headless:process.env.PM_HEADED!=='1'}
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{...launch,executablePath:process.env.CHROMIUM_PATH}:{...launch,channel:process.env.PM_BROWSER_CHANNEL||'chrome'})
const text='中A_验收 & O\'Brien 😀'
const markup='<b data-pm-e2e-marker="1">验收文本</b>'
const by=(p,name)=>p.getByRole('button',{name,exact:true})
const mutationPaths=new Set(['pm/projects/save','pm/work-items/save','pm/work-items/101/fields','pm/fields/definitions/save','pm/global/fields/save','pm/global/statuses/save','pm/work-items/comments/save','pm/fields/layout/default-value'])
function add(id,scope,rule,fn){cases.push({id,scope,rule,fn})}

async function run(c,round){
 const dir=output+'/run-'+round+'/'+c.id
 await mkdir(dir,{recursive:true})
 const context=await browser.newContext({baseURL:base,locale:'zh-CN',viewport:{width:1440,height:900},serviceWorkers:'block'})
 await context.tracing.start({screenshots:true,snapshots:true,sources:true})
 const page=await context.newPage(),calls=[],requests=[],errors=[]
 page.setDefaultTimeout(8000)
 page.on('pageerror',e=>errors.push(e.message))
 let projects=[project], current=structuredClone(item), comments=[], fieldRows=structuredClone(fields)
 await context.addInitScript(()=>{
  localStorage.setItem('devops.session','pm-input-fixture')
  localStorage.setItem('hfwas.auth.tenantId','1')
  localStorage.setItem('hfwas.auth.tenantName','验收租户')
 })
 await context.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url())
  if(url.origin!==base)return r.abort()
  if(!url.pathname.startsWith('/api/'))return r.continue()
  const path=url.pathname.slice(5),q=req.postDataJSON()??{}
  requests.push({path,body:q})
  const ok=data=>r.fulfill({json:{code:0,data}})
  const bad=msg=>r.fulfill({status:400,json:{code:10001,msg}})
  if(mutationPaths.has(path))calls.push({path,body:q})
  if(path==='user/auth/me')return ok(user)
  if(path==='user/auth/my-tenants')return ok([{id:'1',name:'验收租户'}])
  if(path==='user/users/options')return ok([user])
  if(path==='pm/projects/page')return ok(pageResult(projects.filter(p=>!q.keyword||p.name.includes(q.keyword)||p.code.includes(q.keyword)),q))
  if(path==='pm/projects/save'){
   // DB 列宽只用来模拟后端错误，不能算前端拦截通过。
   if(q.code==='E2E')return bad('模拟后端：项目编码已存在')
   if(q.code.length>64||q.name.length>128)return bad('模拟数据库列宽超限')
   projects.push({...q,id:'2',tenantId:'1'})
   return ok('2')
  }
  if(path==='pm/projects/1')return ok(project)
  if(path==='pm/projects/1/access-context')return ok({projectId:'1',projectName:project.name,tenantId:'1'})
  if(path==='pm/projects/issue-types/list')return ok([type])
  if(['pm/fields/definitions/list','pm/fields/definitions/catalog'].includes(path))return ok(fieldRows)
  if(path==='pm/fields/definitions/available')return ok([])
  if(path==='pm/fields/definitions/save')return ok('9')
  if(path==='pm/fields/layout/default-value'){const f=fieldRows.find(x=>x.fieldKey===q.fieldKey);if(f)f.defaultValue=q.value;return ok(null)}
  if(path==='pm/status/workflow/options')return ok(statuses)
  if(path==='pm/status/workflow/allowed')return ok({transitions:[]})
  if(path==='pm/work-items/page')return ok(pageResult([current],q))
  if(path==='pm/work-items/save'){
   if(q.title.trim().length>255)return bad('模拟后端：标题长度必须为 1 到 255')
   return ok('102')
  }
  if(path==='pm/work-items/101')return ok(current)
  if(path==='pm/work-items/101/fields'){current={...current,[q.field]:q.value,version:current.version+1};return ok({item:current})}
  if(path==='pm/work-items/101/comments/count')return ok(comments.length)
  if(path==='pm/work-items/101/comments')return ok(comments)
  if(path==='pm/work-items/comments/save'){comments.push({id:'1',content:q.content,authorName:user.displayName,createTime:'2026-12-27T00:00:00'});return ok('1')}
  if(path==='pm/work-items/comments/counts')return ok({})
  if(path==='user/tenants/1/members/page')return ok(pageResult([{userId:'1',displayName:user.displayName,username:'e2e',tenantRole:'tenant_admin',status:1}],q))
  if(/^pm\/global\/(fields|statuses)\/list$/.test(path))return ok([{id:'1',name:'全局只读样例',type:path.includes('/fields/')?'TEXT':'TODO',options:[],description:'',refs:0,system:true}])
  if(/^pm\/global\/(fields|statuses)\/save$/.test(path))return ok('9')
  return ok([])
 })
 const dialog=()=>page.getByRole('dialog')
 const click=async(name,scope=page)=>by(scope,name).click()
 async function open(kind){
  if(kind==='project'){
   await page.goto('/pm/projects');await page.getByRole('main').getByRole('link',{name:project.name}).waitFor()
   await click('新建项目');await dialog().locator('#code').fill('E2E2');await dialog().locator('#name').fill('有效项目')
  }else if(kind==='create'){
   await page.goto(root+'/items/task');await page.getByText(item.title,{exact:true}).waitFor()
   await click('新建');await dialog().getByLabel('标题',{exact:true}).fill('有效标题')
  }else if(kind==='edit'||kind==='comment'){
   await page.goto(root+'/items/task?detail=101'+(kind==='comment'?'&dtab=comments':''))
   await dialog().getByRole('heading',{name:item.title,exact:true,level:1}).waitFor()
   if(kind==='edit')await click('完整编辑',dialog())
   else await dialog().getByLabel('评论内容').waitFor()
  }else if(kind==='field'){
   await page.goto(root+'/settings/fields/task');await click('添加字段')
   await dialog().locator('[name="fieldName"]').fill('有效字段')
   await dialog().locator('[name="fieldKey"]').fill('valid_field')
   await expect(by(dialog(),'添加')).toBeEnabled()
  }else if(kind==='fields'||kind==='statuses'){
   await page.goto('/pm/global/'+kind);await click('新建'+(kind==='fields'?'字段':'状态'))
   await dialog().locator('#global-name').fill('有效名称')
  }
 }
 // 根据可见错误、原生 validity、实际 API 请求判定，拒绝把 Mock 拒绝当作前端校验。
 async function submit({input,button,value,path,key,mode,limit,message}){
  await input.fill(value)
  const actual=await input.inputValue()
  const before=calls.length
  if(mode==='reject'&&await button.isDisabled()){
   return {outcome:'PASS',observed:'提交禁用',inputLength:value.length,actualLength:actual.length,requests:0}
  }
  await button.click()
  if(mode==='accept'||mode==='observe'||(mode==='limit'&&actual.length<=limit&&actual.length<value.length)){
   await expect.poll(()=>calls.length,{timeout:4000}).toBeGreaterThan(before)
   const call=calls[before];assert.equal(call.path,path)
   const submitted=key(call.body)
   const expected=actual.trim()
   assert.equal(submitted,expected,'提交内容被意外修改')
   if(mode==='accept')assert.equal(actual,value,'合法输入被截断')
   if(mode==='limit')assert(submitted.length<=limit)
   return {outcome:mode==='observe'?'OBSERVE':'PASS',observed:mode==='limit'?'输入被 maxlength 限制':'向 Mock API 提交了预期内容',inputLength:value.length,actualLength:actual.length,submittedLength:submitted.length,requests:calls.length-before}
  }
  // reject/limit: 以明确错误或原生约束作为阻止成功证据，不接受仅无响应。
  const wait=async()=>{
   if(calls.length>before)return 'request'
   if(await input.evaluate(el=>!el.validity?.valid).catch(()=>false))return 'native-invalid'
   if(message&&await page.getByText(message,{exact:message==='编码'||message==='名称'?true:false}).first().isVisible().catch(()=>false))return 'validation'
   return 'pending'
  }
  let event='pending'
  await expect.poll(async()=>{event=await wait();return event},{timeout:4000}).not.toBe('pending')
  if(event==='request'){
   const sent=key(calls[before].body)
   return {outcome:'GAP',observed:'越界/非法输入未经前端拦截，已发出 Mock 请求',inputLength:value.length,actualLength:actual.length,submittedLength:typeof sent==='string'?sent.length:null,requests:calls.length-before}
  }
  return {outcome:'PASS',observed:event,inputLength:value.length,actualLength:actual.length,requests:calls.length-before}
 }
 try {
  const result=await c.fn({page,open,dialog,submit,by,click,calls,requests})
  assert.deepEqual(errors,[],'页面 JS 异常')
  await page.screenshot({path:dir+'/result.png',animations:'disabled',caret:'hide'})
  if(result.outcome==='GAP')await context.tracing.stop({path:dir+'/trace.zip'})
  else await context.tracing.stop()
  results.push({round,id:c.id,scope:c.scope,rule:c.rule,...result,artifacts:dir})
  console.log(result.outcome,round,c.id,result.observed)
 }catch(e){
  await page.screenshot({path:dir+'/failure.png'}).catch(()=>{})
  await context.tracing.stop({path:dir+'/trace.zip'}).catch(()=>{})
  results.push({round,id:c.id,scope:c.scope,rule:c.rule,outcome:'ERROR',observed:String(e),artifacts:dir})
  console.error('ERROR',round,c.id,String(e))
 }finally{await context.close()}
}

const forms={
 'project-code':{kind:'project',selector:'#code',button:'保存',path:'pm/projects/save',key:q=>q.code,scope:'项目编码'},
 'project-name':{kind:'project',selector:'#name',button:'保存',path:'pm/projects/save',key:q=>q.name,scope:'项目名称'},
 'project-desc':{kind:'project',selector:'#description',button:'保存',path:'pm/projects/save',key:q=>q.description,scope:'项目描述'},
 'create-title':{kind:'create',label:'标题',button:'新建',path:'pm/work-items/save',key:q=>q.title,scope:'工作项新建标题'},
 'create-desc':{kind:'create',label:'描述',button:'新建',path:'pm/work-items/save',key:q=>q.description,scope:'工作项描述'},
 'edit-title':{kind:'edit',label:'标题',button:'保存修改',path:'pm/work-items/101/fields',key:q=>q.value,scope:'工作项编辑标题'},
 'field-name':{kind:'field',selector:'[name="fieldName"]',button:'添加',path:'pm/fields/definitions/save',key:q=>q.definition.fieldName,scope:'字段名称'},
 'field-key':{kind:'field',selector:'[name="fieldKey"]',button:'添加',path:'pm/fields/definitions/save',key:q=>q.definition.fieldKey,scope:'字段编码'},
 'comment':{kind:'comment',label:'评论内容',button:'发表',path:'pm/work-items/comments/save',key:q=>q.content,scope:'评论内容'},
}
for(const kind of ['fields','statuses']){
 forms['global-'+kind+'-name']={kind,selector:'#global-name',button:'保存',path:'pm/global/'+kind+'/save',key:q=>q.name,scope:kind==='fields'?'全局字段名称':'全局状态名称'}
 forms['global-'+kind+'-desc']={kind,selector:'#global-desc',button:'保存',path:'pm/global/'+kind+'/save',key:q=>q.description,scope:kind==='fields'?'全局字段描述':'全局状态描述'}
}
function formCase(form,id,value,mode,rule,limit,message){
 const f=forms[form]
 add(form+'-'+id,f.scope,rule,async({open,dialog,submit})=>{
  await open(f.kind)
  const d=dialog(),input=f.selector?d.locator(f.selector):d.getByLabel(f.label,{exact:true})
  return submit({input,button:by(d,f.button),value,mode,limit,message,path:f.path,key:f.key})
 })
}
function boundaries(form,max,unit,rule,message){
 formCase(form,'max-minus-1',unit.repeat(max-1),'accept',rule)
 formCase(form,'max',unit.repeat(max),'accept',rule)
 formCase(form,'max-plus-1',unit.repeat(max+1),'limit',rule,max,message)
}
formCase('project-code','empty','','reject','必填',null,'请填写编码')
formCase('project-code','whitespace','   ','reject','必填（trim）',null,'请填写编码')
boundaries('project-code',64,'A','数据库 pm_project.code VARCHAR(64)，前端应提前拦截','编码')
formCase('project-code','illegal-symbol','Ab/空 格@?','reject','建议：编码只允许英文、数字和下划线（当前无明确后端正则）',null,'编码')
formCase('project-code','illegal-leading-digit','1ABC','reject','建议：编码以字母开头（依据工作项编号搜索语法）',null,'编码')
formCase('project-name','empty','','reject','必填',null,'请填写名称')
formCase('project-name','whitespace','    ','reject','必填（trim）',null,'请填写名称')
boundaries('project-name',128,'中','数据库 pm_project.name VARCHAR(128)，前端应提前拦截','名称')
formCase('project-name','unicode-punctuation',text,'accept','名称允许正常中文、标点、emoji')
formCase('project-name','html-literal',markup,'accept','普通文本应保留合法符号，不应当作 HTML')
formCase('project-desc','large','描'.repeat(4096),'observe','无明确业务最大长度；观察 4096 字符')
formCase('create-title','blank','   ','reject','标题必填',null,'请输入标题')
formCase('create-title','1','中','accept','后端新建标题 1–255')
formCase('create-title','120','中'.repeat(120),'accept','编辑上限 120，验证创建一致性边界')
formCase('create-title','121','中'.repeat(121),'observe','创建/编辑限制不一致：观察是否能创建超过 120 字符的标题')
boundaries('create-title',255,'中','WorkItemWriteService 新建标题 1–255','标题')
formCase('create-title','unicode',text,'accept','自由文本允许中文、正常符号')
formCase('create-desc','large','描'.repeat(4096),'observe','无明确业务最大长度；观察 4096 字符')
formCase('edit-title','empty','','reject','编辑标题必填',null,'标题不能为空')
boundaries('edit-title',120,'中','详情页标题最长 120','标题不能为空，且不超过 120')
formCase('field-name','empty','','reject','字段名称必填',null,'请输入字段名称')
boundaries('field-name',40,'中','字段名称 maxlength=40','字段名称')
boundaries('field-key',64,'a','字段编码 [a-z][a-z0-9_]{0,63}','编码须以小写字母开头')
for(const [id,value] of [['uppercase','BadKey'],['leading-digit','1abc'],['chinese','中文'],['space','a b'],['punctuation','a-b!'],['leading-underscore','_abc']])
 formCase('field-key',id,value,'reject','字段编码仅支持小写字母开头、数字、下划线',null,'编码须以小写字母开头')
for(const kind of ['fields','statuses']){
 const name='global-'+kind+'-name',desc='global-'+kind+'-desc'
 formCase(name,'blank','   ','reject','去空格后不能为空',null,'请输入')
 boundaries(name,40,'中','全局字典名称 1–40','名称不能超过')
 boundaries(desc,200,'中','全局字典描述最长 200','描述不能超过')
 formCase(name,'unicode',text,'accept','普通显示名称允许中文及标点')
}
formCase('comment','blank','   ','reject','评论不能为空')
formCase('comment','large','评'.repeat(4096),'observe','无明确业务最大长度；观察 4096 字符')
add('global-field-options-duplicate','全局字段列表选项','不得为空或重复',async({page,open,dialog,calls})=>{
 await open('fields')
 await dialog().getByRole('combobox').click()
 await page.getByRole('option',{name:'单选列表',exact:true}).click()
 await dialog().locator('#global-options').fill('同值\n同值')
 await by(dialog(),'保存').click()
 await expect(dialog().getByRole('alert')).toContainText('不重复')
 assert.equal(calls.length,0)
 return {outcome:'PASS',observed:'重复选项有提示且未请求',requests:0}
})
add('description-markup-render','工作项描述','HTML 应以纯文本呈现，不创建对应 DOM',async({page,open,dialog})=>{
 await open('create')
 await dialog().getByLabel('描述',{exact:true}).fill(markup)
 await by(dialog(),'预览').click()
 await expect(dialog().getByText(markup,{exact:true}).filter({visible:true})).toBeVisible()
 await expect(page.locator('[data-pm-e2e-marker]')).toHaveCount(0)
 return {outcome:'PASS',observed:'预览呈现原始标记文本，未生成 HTML 元素'}
})
add('project-name-markup-render','项目名称','保存后列表文本应安全转义',async({page,open,dialog,submit})=>{
 await open('project')
 const r=await submit({input:dialog().locator('#name'),button:by(dialog(),'保存'),value:markup,path:'pm/projects/save',key:q=>q.name,mode:'accept'})
 await expect(page.getByRole('main').getByRole('link',{name:markup,exact:true})).toBeVisible()
 await expect(page.locator('[data-pm-e2e-marker]')).toHaveCount(0)
 return {...r,observed:'名称原文呈现，没有 HTML 元素'}
})
for(const [section,label] of [['issue-types','事项类型搜索'],['members','成员搜索'],['fields/task','字段搜索']]){
 for(const len of [79,80,81]){
  add('search-'+section.replace('/','-')+'-'+len,label,'搜索关键词最长80字符',async({page,requests})=>{
   await page.goto(root+'/settings/'+section)
   const input=page.getByLabel(section==='fields/task'?'搜索字段':'搜索配置',{exact:true})
   await input.waitFor()
   const before=requests.length
   await input.fill('a'.repeat(len))
   if(len>80){
    await expect(page.getByText('搜索词不能超过 80 个字符',{exact:true})).toBeVisible()
    if(section==='members')assert(!requests.slice(before).some(r=>r.path.endsWith('/members/page')&&String(r.body.keyword).length>80))
   }else{
    await expect(page.getByText('搜索词不能超过 80 个字符',{exact:true})).toHaveCount(0)
    await expect(input).toHaveValue('a'.repeat(len))
   }
   return {outcome:'PASS',observed:len>80?'显示超长提示':'接受边界长度',inputLength:len}
  })
 }
}
for(const [id,path,label] of [['project','/pm/projects','搜索'],['work-item',root+'/items/task','搜索工作项'],['global-fields','/pm/global/fields','搜索名称'],['global-statuses','/pm/global/statuses','搜索名称']]){
 add('search-'+id+'-large',id+' 搜索','未发现明确长度限制；观察 256 字符',async({page})=>{
  await page.goto(path)
  const input=page.getByLabel(label,{exact:true})
  await input.fill('a'.repeat(256));await input.press('Enter')
  return {outcome:'OBSERVE',observed:'搜索框接受长度 '+(await input.inputValue()).length,inputLength:256}
 })
}

formCase('project-code','tab-newline','\t\n','reject','纯空白（tab 与换行）',null,'请填写编码')
formCase('project-name','tab-newline','\t\n','reject','纯空白（tab 与换行）',null,'请填写名称')
formCase('project-name','rtl','مرحبا 中文 😀','accept','RTL、中文与 emoji 保留')
formCase('create-title','tab-newline','\t\n','reject','纯空白（tab 与换行）',null,'请输入标题')
formCase('create-title','rtl','שלום 中文 😀','accept','多语言/RTL 正常保留')
formCase('project-name','sql-like-literal',"O'Reilly ' OR 'a'='a", 'accept','SQL 样式字符串应当作为普通值提交；数据库另测')
formCase('global-fields-name','emoji-utf16','😀'.repeat(21),'limit','maxlength 使用 UTF-16，与 Java String.length 一致',40,'名称不能超过')
add('project-error-recovery','项目表单错误恢复','并发提示、校验样式、aria-invalid、修正后正常提交',async({page,open,dialog,calls})=>{
 await open('project')
 const d=dialog(), code=d.locator('#code'), name=d.locator('#name'),save=by(d,'保存')
 await code.clear();await name.clear()
 await save.click()
 await expect(d.getByText('请填写编码',{exact:true})).toBeVisible()
 await expect(d.getByText('请填写名称',{exact:true})).toBeVisible()
 assert.equal(calls.length,0)
 const aria=await code.getAttribute('aria-invalid')
 await code.fill('OK')
 await expect(d.getByText('请填写编码',{exact:true})).toHaveCount(0)
 await code.clear()
 await save.click()
 await expect(d.getByText('请填写编码',{exact:true})).toBeVisible()
 await code.fill('OK'); await name.fill('合法名称')
 await expect(d.getByText('请填写名称',{exact:true})).toHaveCount(0)
 await save.click()
 await expect.poll(()=>calls.length).toBe(1)
 await expect(d).toBeHidden()
 return {outcome:aria==='true'?'PASS':'GAP',observed:'双错误提示、清除/恢复、有效提交均正常；aria-invalid='+aria}
})
add('project-focus-placeholder-tab','项目表单输入状态','可交互、placeholder、Tab 顺序与焦点样式',async({page,open,dialog})=>{
 await open('project')
 const d=dialog(),code=d.locator('#code'),name=d.locator('#name'),desc=d.locator('#description')
 await expect(code).toBeEditable();await expect(name).toBeEditable()
 await code.clear();await expect(code).toHaveAttribute('placeholder','例如 PO')
 await code.focus();await expect(code).toBeFocused()
 const focus=await code.evaluate(el=>({outline:getComputedStyle(el).outlineStyle,shadow:getComputedStyle(el).boxShadow,border:getComputedStyle(el).borderColor}))
 await code.pressSequentially('AB');await expect(code).toHaveValue('AB')
 await code.press('Tab');await expect(name).toBeFocused()
 await name.press('Tab');await expect(desc).toBeFocused()
 return {outcome:'PASS',observed:'真实键入、Tab 顺序和聚焦检查通过',focus}
})
add('project-singleline-paste','项目名称输入行为','粘贴换行：单行输入不可保留 CR/LF',async({page,open,dialog})=>{
 await open('project')
 const name=dialog().locator('#name')
 await name.clear();await name.focus()
 await page.keyboard.insertText('第一行\n第二行\r第三行')
 const actual=await name.inputValue()
 assert(!/[\r\n]/.test(actual))
 return {outcome:'PASS',observed:'单行已移除换行，保留文本',actual}
})
add('description-undo-redo-multiline','工作项描述','多行输入、选择、撤销重做',async({page,open,dialog})=>{
 await open('create')
 const input=dialog().getByLabel('描述',{exact:true})
 await input.focus();await page.keyboard.insertText('第一行\n第二行😀')
 await expect(input).toHaveValue('第一行\n第二行😀')
 await by(dialog(),'撤销').click()
 await expect(input).toHaveValue('')
 await by(dialog(),'重做').click()
 await expect(input).toHaveValue('第一行\n第二行😀')
 return {outcome:'PASS',observed:'换行与 emoji 保留，撤销/重做成功'}
})
add('global-name-paste-limit','全局字段名称','真实键入超过 maxlength，不应继续增加',async({page,open,dialog})=>{
 await open('fields')
 const input=dialog().locator('#global-name')
 await input.clear();await input.pressSequentially('a'.repeat(41),{delay:2})
 await expect(input).toHaveValue('a'.repeat(40))
 await input.selectText();await page.keyboard.insertText('中'.repeat(41))
 await expect(input).toHaveValue('中'.repeat(40))
 return {outcome:'PASS',observed:'逐字符输入及插入长文本均截断到 40'}
})
add('global-readonly','全局字典详情','只读不能编辑且没有保存按钮',async({page})=>{
 await page.goto('/pm/global/fields')
 await page.getByRole('button',{name:'全局只读样例'}).click()
 const d=page.getByRole('dialog'),input=d.locator('#global-name')
 await expect(input).not.toBeEditable()
 await expect(input).toHaveAttribute('readonly','')
 await expect(d.getByRole('combobox')).toBeDisabled()
 await input.focus();await input.pressSequentially('abc')
 await expect(input).toHaveValue('全局只读样例')
 await expect(by(d,'保存')).toHaveCount(0)
 return {outcome:'PASS',observed:'readonly 不接受键入，类型禁用且无保存按钮'}
})
add('field-required-linkage','自定义字段配置','必填联动：强制新建显示，禁用取消显示',async({page,open,dialog})=>{
 await open('field')
 const d=dialog(),required=d.getByRole('checkbox',{name:'必填',exact:true}),visible=d.getByRole('checkbox',{name:'新建时显示',exact:true})
 await expect(visible).toBeChecked()
 await required.check();await expect(visible).toBeDisabled();await expect(visible).toBeChecked()
 await required.uncheck();await expect(visible).toBeEnabled()
 return {outcome:'PASS',observed:'必填与显示配置联动通过'}
})
add('global-select-linkage','全局字段','类型联动：TEXT 无选项，SELECT 必填，去重并提交',async({page,open,dialog,calls})=>{
 await open('fields')
 const d=dialog()
 await expect(d.locator('#global-options')).toHaveCount(0)
 await d.getByRole('combobox').click();await page.getByRole('option',{name:'单选列表',exact:true}).click()
 await expect(d.locator('#global-options')).toBeVisible()
 await by(d,'保存').click()
 await expect(d.getByRole('alert')).toContainText('不重复')
 assert.equal(calls.length,0)
 await d.locator('#global-options').fill('通过\n退回');await by(d,'保存').click()
 await expect.poll(()=>calls.length).toBe(1)
 assert.deepEqual(calls[0].body.options,['通过','退回'])
 return {outcome:'PASS',observed:'空选项拦截；合法选项数组正确'}
})
add('field-duplicate','字段编码去重','已存在字段编码/名称拒绝',async({page,open,dialog,calls})=>{
 await open('field');const d=dialog()
 await d.locator('[name="fieldKey"]').fill('acceptance')
 await by(d,'添加').click()
 await expect(d.getByRole('alert')).toContainText('已存在')
 assert.equal(calls.length,0)
 return {outcome:'PASS',observed:'重复编码显示错误、未发送请求'}
})
add('project-duplicate-recovery','项目编码去重','服务端重复响应后保留输入，修正再提交',async({page,open,dialog,calls})=>{
 await open('project');const d=dialog(),code=d.locator('#code')
 await code.fill('E2E')
 await by(d,'保存').click()
 await expect(page.getByText('模拟后端：项目编码已存在',{exact:true})).toBeVisible()
 await expect(code).toHaveValue('E2E')
 await code.fill('E2E2');await by(d,'保存').click()
 await expect(d).toBeHidden();assert.equal(calls.length,2)
 return {outcome:'PASS',observed:'模拟重复响应后修正成功；不是后端真实去重测试'}
})
add('project-rapid-submit','项目表单重复提交','快速重复点击只产生一次提交',async({page,open,dialog,calls})=>{
 await open('project');const d=dialog(),save=by(d,'保存')
 await save.dblclick({delay:10})
 await expect(d).toBeHidden()
 assert.equal(calls.length,1)
 return {outcome:'PASS',observed:'双击仅发出一个 API 请求'}
})
add('number-native-validation','数值自定义字段','number 控件实际 badInput/stepMismatch，未配置 min/max 不虚构限制',async({page,open,dialog,calls})=>{
 await open('create')
 const input=dialog().getByLabel('预计工时',{exact:true})
 await expect(input).toHaveAttribute('type','number')
 await input.pressSequentially('abc')
 await expect(input).toHaveValue('')
 await input.fill('1.5')
 const validity=await input.evaluate(el=>({stepMismatch:el.validity.stepMismatch,badInput:el.validity.badInput,min:el.min,max:el.max,step:el.step}))
 await by(dialog(),'新建').click()
 await expect.poll(()=>calls.length).toBe(1)
 return {outcome:validity.stepMismatch?'GAP':'OBSERVE',observed:validity.stepMismatch?'浏览器判定步长不匹配，但应用仍提交':'未定义业务范围；非数字输入被 number 控件过滤',validity,submitted:calls[0].body.customFields?.effort}
})
add('date-native-validation','日期自定义字段','日期控件与 ISO 提交',async({page,open,dialog,calls})=>{
 await open('create')
 const input=dialog().getByLabel('计划日期',{exact:true})
 await expect(input).toHaveAttribute('type','date')
 await input.fill('2026-12-31')
 await by(dialog(),'新建').click()
 await expect.poll(()=>calls.length).toBe(1)
 assert.equal(calls[0].body.customFields.plan_date,'2026-12-31')
 return {outcome:'PASS',observed:'日期输入与提交 ISO 值一致'}
})
add('description-script-inert','Markdown 安全','本地无害脚本标记不得执行或插入 DOM',async({page,open,dialog})=>{
 await open('create')
 const payload='<script data-pm-e2e-marker="1">window.__pmE2EExecuted=true</script>'
 await dialog().getByLabel('描述',{exact:true}).fill(payload)
 await by(dialog(),'预览').click()
 await expect(dialog().getByText(payload,{exact:true}).filter({visible:true})).toBeVisible()
 await expect(page.locator('[data-pm-e2e-marker]')).toHaveCount(0)
 assert.equal(await page.evaluate(()=>window.__pmE2EExecuted),undefined)
 return {outcome:'PASS',observed:'脚本按纯文本渲染，标记未执行'}
})


add('extra-field-default-blur','字段默认值','输入阶段不提交，blur 后一次提交及回显',async({page,calls})=>{
 await page.goto(root+'/settings/fields/task')
 const input=page.getByLabel('验收说明 · 默认值',{exact:true})
 await input.fill('失焦保存')
 assert.equal(calls.length,0)
 await input.press('Tab')
 await expect.poll(()=>calls.length).toBe(1)
 assert.deepEqual(calls[0].body,{projectId:'1',typeCode:'task',fieldKey:'acceptance',value:'失焦保存'})
 await expect(input).toHaveValue('失焦保存')
 return {outcome:'PASS',observed:'input 阶段无请求，blur 保存和回显均正确'}
})
add('extra-search-submit-only','工作项搜索','连续键入不发请求，Enter 只提交一次',async({page,requests})=>{
 await page.goto(root+'/items/task')
 await page.getByText(item.title,{exact:true}).waitFor()
 const listCalls=()=>requests.filter(r=>r.path==='pm/work-items/page')
 await expect(page.getByRole('main').getByRole('table')).not.toHaveAttribute('aria-busy','true')
 const before=listCalls().length
 const input=page.getByLabel('搜索工作项',{exact:true})
 await input.pressSequentially('验收',{delay:20})
 assert.equal(listCalls().length,before)
 await input.press('Enter')
 await expect.poll(()=>listCalls().length).toBe(before+1)
 assert(JSON.stringify(listCalls().at(-1).body).includes('验收'))
 return {outcome:'PASS',observed:'连续输入不请求，提交仅发送一次正确搜索参数'}
})
formCase('field-key','zero-width','abc\u200b','reject','字段编码白名单禁止零宽字符',null,'编码须以小写字母开头')

try{
 const selected=cases.filter(c=>!process.env.PM_CASE||c.id.includes(process.env.PM_CASE))
 assert(selected.length,'没有匹配的 PM_CASE')
 for(let round=1;round<=repeat;round++)for(const c of selected)await run(c,round)
}finally{await browser.close()}
const counts=Object.fromEntries(['PASS','GAP','OBSERVE','ERROR'].map(k=>[k,results.filter(r=>r.outcome===k).length]))
await mkdir(output,{recursive:true})
await writeFile(output+'/report.json',JSON.stringify({counts,applicability:[["1 必填/空白","覆盖","空/空格/tab/换行；双错误提示、错误恢复、aria-invalid"],["2 格式","部分覆盖","字段编码正则、项目编号建议规则、日期；当前 PM 没有专用邮箱/手机号/身份证/密码/邮编/UUID/银行卡掩码字段"],["3 数值","部分覆盖","NUMBER 原生输入、步长状态与提交观察；未定义业务 min/max/step，不杜撰阈值"],["4 状态","覆盖","焦点与 Tab、placeholder、disabled/readonly；密码可见切换不适用"],["5 输入行为","部分覆盖","真实逐字符输入、超长插入文本、多行、emoji、RTL、撤销重做及去重；真实系统输入法合成、剪贴板权限路径未测"],["6 触发时机","覆盖部分","输入后错误清除、提交校验、提交按钮禁用、字段默认值 blur；未全面验证所有字段防抖"],["7 提交持久化","前后端分开","Mock 捕获 payload 与前端回显；真实接口及 MySQL 由 PmInputValidationTest 测试"],["8 恢复","覆盖部分","多提示、修正、模拟重复响应、双击；工作项搜索连续键入与提交检查；其他控件防抖未全面覆盖"],["9 安全","覆盖部分","安全文本标记、无害脚本未执行、SQL 样式文本及真实 DB 字面值持久化；敏感词无已定义规则"],["10 联动","覆盖","字段必填/显示、全局字段类型/选项；密码/验证码不适用，起止时间未发现对应双输入"]],results},null,2))
console.log('RESULT',counts,'report:',output+'/report.json')
if(counts.GAP||counts.ERROR)process.exitCode=1
