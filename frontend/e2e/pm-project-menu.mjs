// 项目内菜单回归：cd frontend && node e2e/pm-project-menu.mjs
// PM_BASE_URL、PM_REPEAT、PM_HEADED、CHROMIUM_PATH 和 pm-projects.mjs 一致。
// 测试真实 Vite 前端，API 全部在独立浏览器上下文拦截，不修改真实项目。
import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const base = new URL(process.env.PM_BASE_URL || 'http://localhost:5173').origin
const repeat = Number(process.env.PM_REPEAT || 1)
assert(Number.isInteger(repeat) && repeat > 0, 'PM_REPEAT 必须为正整数')
const output = 'test-results/pm-project-menu/' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + process.pid
const root = '/pm/projects/1'
const project = { id: '1', tenantId: '1', code: 'E2E', name: '验收项目', description: '仅用于测试' }
const user = { id: '1', username: 'e2e', displayName: '验收管理员', role: 'admin', tenantId: '1', tenantName: '验收租户' }
const types = [
  ['requirement', '需求'], ['task', '任务'], ['bug', '缺陷'], ['iteration', '迭代'], ['test_case', '测试用例'],
  ['custom', '自定义事项'], ['disabled', '停用事项'],
].map(([code, name], i) => ({ code, name, id: String(i+1), enabled: code === 'disabled' ? 0 : 1, builtIn: i < 5 ? 1 : 0, workItemCount: code === 'disabled' ? 0 : 1, sortOrder: i+1 }))
const enabled = types.filter(t => t.enabled)
const rows = enabled.map((t,i) => ({ id: String(100+i), itemKey: 'E2E-'+(i+1), itemNo:i+1, projectId:'1', typeCode:t.code,
  title: t.name+'验收工作项', status:'open', priority:'medium', assigneeId:'1', version:1, updateTime:'2026-12-26T12:00:00' }))
const fields = [
  { id:'1', fieldKey:'title', fieldName:'标题', fieldType:'TEXT', requiredFlag:1, systemFlag:1, showInCreate:true, showInList:true, searchable:true },
  { id:'2', fieldKey:'description', fieldName:'描述', fieldType:'TEXTAREA', systemFlag:1, showInCreate:false, showInList:false },
  { id:'3', projectId:'1', fieldKey:'acceptance', fieldName:'验收说明', fieldType:'TEXT', systemFlag:0, showInCreate:true },
]
const statuses = [
  { statusCode:'open', statusName:'待处理', isInitial:1, sortOrder:1, transitions:[{ id:'t1', toStatus:'in_progress', name:'开始处理' }] },
  { statusCode:'in_progress', statusName:'进行中', sortOrder:2, transitions:[] },
  { statusCode:'done', statusName:'已完成', isFinal:1, sortOrder:3, transitions:[] },
]
const members = [
  { userId:'1', displayName:'验收管理员', username:'e2e', tenantRole:'tenant_admin', status:1 },
  { userId:'2', displayName:'验收成员', username:'member', tenantRole:'member', status:1 },
]
const globals = { fields:[{id:'1',name:'全局验收字段',type:'TEXT',description:'测试字段',author:'验收管理员',system:false,refs:0,options:[]}],
  statuses:[{id:'2',name:'全局验收状态',type:'TODO',description:'测试状态',author:'验收管理员',system:false,refs:0,options:[]}] }
const listing = (records, q = {}) => ({ records, total:records.length, current:q.pageNo||1,size:q.pageSize||10,pages:Math.max(1,Math.ceil(records.length/(q.pageSize||10))) })
const results = []
const launch = { headless: process.env.PM_HEADED !== '1' }
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {...launch,executablePath:process.env.CHROMIUM_PATH} : {...launch,channel:process.env.PM_BROWSER_CHANNEL||'chrome'})
const menu = page => page.locator('[data-slot="sidebar-content"]')
const menuLink = (page,path) => menu(page).locator('a').filter({has:page.locator('span')}).and(menu(page).locator('a[href="'+path+'"],a[href^="'+path+'?"]'))
const visiblePath = async (page,path) => { await expect.poll(()=>new URL(page.url()).pathname).toBe(path) }
const active = async (page,path) => { await expect(menuLink(page,path)).toHaveAttribute('data-active','true') }
const main = page => page.getByRole('main')
const heading = (page,name) => main(page).getByRole('heading',{name,exact:true})

async function run(name, label, route, fn, round) {
  const dir = output+'/run-'+round+'/'+name
  await mkdir(dir,{recursive:true})
  const context = await browser.newContext({baseURL:base,locale:'zh-CN',viewport:{width:1440,height:900},serviceWorkers:'block'})
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  await context.tracing.start({screenshots:true,snapshots:true,sources:true})
  const errors=[], requests=[]
  const workflow=structuredClone(statuses), projectFields=structuredClone(fields)
  page.on('pageerror',e=>errors.push(e.message))
  await context.addInitScript(()=>{
    localStorage.setItem('devops.session','pm-menu-fixture')
    localStorage.setItem('hfwas.auth.tenantId','1')
    localStorage.setItem('hfwas.auth.tenantName','验收租户')
  })
  await context.route('**/*',async r=>{
    const req=r.request(), url=new URL(req.url())
    if(url.origin!==base) return r.abort()
    if(!url.pathname.startsWith('/api/')) return r.continue()
    const path=url.pathname.slice(5), q=req.postDataJSON()??{}
    requests.push({path,body:q})
    const ok=data=>r.fulfill({json:{code:0,data}})
    if(path==='user/auth/me') return ok(user)
    if(path==='user/auth/my-tenants') return ok([{id:'1',name:'验收租户'}])
    if(path==='user/users/options') return ok([user])
    if(path==='pm/projects/page') return ok(listing([project],q))
    if(path==='pm/projects/1') return ok(project)
    if(path==='pm/projects/1/overview') return ok({
      ...project, creatorName:user.displayName, createTime:'2026-12-27T03:00:00Z',
      status:'active', announcement:'', writable:true, activities:[],
      metrics:{requirement:{count:0,overdue:0},bug:{count:1,overdue:0},task:{count:1,overdue:0}},
    })
    if(path==='pm/projects/1/access-context') return ok({projectId:'1',projectName:project.name,tenantId:'1'})
    if(path==='pm/projects/issue-types/list') return ok(types)
    if(path==='pm/automation/meta') return ok({writable:true,currentUserId:'1',types:[],users:[]})
    if(path==='pm/automation/rules/page') return ok({...listing([],q),writable:true})
    if(path==='pm/work-items/page') return ok(listing(rows.filter(x=>!q.typeCode||q.typeCode===x.typeCode),q))
    if(['pm/fields/definitions/list','pm/fields/definitions/catalog'].includes(path)) return ok(projectFields)
    if(path==='pm/status/workflow/options') return ok(workflow)
    if(path==='pm/status/workflow/get') return ok({statuses:workflow})
    if(path==='pm/status/workflow/toggle'){
      const from=workflow.find(s=>s.statusCode===q.fromStatus)
      const transition=from?.transitions.find(s=>s.toStatus===q.toStatus)
      if(transition) transition.paused=!q.enabled
      else from?.transitions.push({id:'t2',toStatus:q.toStatus,paused:!q.enabled})
      return ok(null)
    }
    if(path==='user/tenants/1/members/page') return ok(listing(members.filter(x=>!q.keyword||x.displayName.includes(q.keyword)||x.username.includes(q.keyword)),q))
    if(path==='pm/global/fields/list') return ok(globals.fields)
    if(path==='pm/global/statuses/list') return ok(globals.statuses)
    if(path==='pm/board/counts') return ok({open:rows.filter(x=>x.typeCode===q.typeCode).length,in_progress:0,done:0})
    if(path==='pm/board/column') return ok({records:rows.filter(x=>x.typeCode===q.query.typeCode&&x.status===q.status),hasMore:false})
    if(path==='pm/work-items/comments/counts') return ok({})
    // 所有未列出的 API 都隔离，不转发到后台。
    return ok([])
  })
  const shot = state => page.screenshot({path:dir+'/'+state+'.png',animations:'disabled',caret:'hide'})
  async function enter() {
    await page.goto('/pm/projects')
    await main(page).getByRole('link',{name:project.name,exact:true}).click()
    await visiblePath(page,root+'/overview')
    await active(page,root+'/overview')
    await expect(heading(page,'概览')).toBeVisible()
    await expect(main(page)).toContainText(project.name)
    await clickMenu(root+'/items/all')
    await expect(menuLink(page,root+'/items/custom')).toBeVisible()
    await expect(main(page).getByText(rows[0].title,{exact:true})).toBeVisible()
    await expect(main(page).getByRole('table')).not.toHaveAttribute('aria-busy','true')
  }
  async function clickMenu(path) {
    await menuLink(page,path).click()
    await visiblePath(page,path)
    await active(page,path)
  }
  async function openTypeConfig(type, section) {
    await clickMenu(root+'/settings/issue-types')
    const row=main(page).getByRole('row').filter({has:page.getByText(type.code,{exact:true})})
    await row.getByRole('link',{name:section==='fields'?'字段配置':'工作流',exact:true}).click()
    await visiblePath(page,root+'/settings/'+section+'/'+type.code)
    await expect(heading(page,type.name)).toBeVisible()
    await expect(main(page).getByRole('navigation',{name:'事项类型配置'}).getByRole('link',{name:section==='fields'?'字段':'工作流',exact:true})).toHaveAttribute('aria-current','page')
    await active(page,root+'/settings/issue-types')
  }
  try{
    await enter()
    await fn({page,shot,clickMenu,openTypeConfig,requests})
    assert.deepEqual(errors,[],'页面 JS 异常')
    await shot('default')
    await context.tracing.stop()
    results.push({round,name,label,route,status:'PASS',artifacts:dir})
    console.log('PASS',round,name,label)
  }catch(e){
    console.error('FAIL',round,name,String(e))
    await page.screenshot({path:dir+'/failure.png'}).catch(()=>{})
    await context.tracing.stop({path:dir+'/trace.zip'}).catch(()=>{})
    results.push({round,name,label,route,status:'FAIL',error:String(e),artifacts:dir})
  }finally{await context.close()}
}

const cases = [
  ['00-menu-inventory','项目菜单完整性',root+'/items/all',async({page,clickMenu,shot})=>{
    const actual=await menu(page).locator('a').evaluateAll(links=>links.map(a=>new URL(a.href).pathname).sort())
    const expected=['/pm/projects',root+'/overview',root+'/items/all',...enabled.map(t=>root+'/items/'+t.code),root+'/settings/issue-types',root+'/settings/members',root+'/settings/automation','/pm/global/fields','/pm/global/statuses'].sort()
    assert.deepEqual(actual,expected,'侧栏新增或缺漏菜单，请同步维护测试')
    await expect(menuLink(page,root+'/items/disabled')).toHaveCount(0)
    await expect(menuLink(page,root+'/items/all')).toContainText(String(enabled.length))
    await clickMenu(root+'/overview')
    await expect(main(page)).toContainText(project.name)
    await expect(menuLink(page,root+'/items/all')).toHaveAttribute('data-active','false')
    await shot('overview')
    await clickMenu(root+'/items/all')
    await expect(main(page).getByRole('table')).toBeVisible()
  }],
  ['01-return-projects','全部项目','/pm/projects',async({page})=>{
    await menuLink(page,'/pm/projects').click()
    await visiblePath(page,'/pm/projects')
    await expect(heading(page,'项目')).toBeVisible()
    await expect(main(page).getByRole('link',{name:project.name})).toBeVisible()
  }],
  ...[{code:'all',name:'全部工作项'},...enabled].map(t=>['items-'+t.code,t.name,root+'/items/'+t.code,async({page,clickMenu,requests})=>{
    await clickMenu(root+'/items/'+t.code)
    const expected=t.code==='all'?rows:rows.filter(x=>x.typeCode===t.code)
    for(const item of expected) await expect(main(page).getByText(item.title,{exact:true})).toBeVisible()
    await expect(main(page).getByRole('table')).not.toHaveAttribute('aria-busy','true')
    for(const item of rows.filter(x=>!expected.includes(x))) await expect(main(page).getByText(item.title,{exact:true})).toHaveCount(0)
    assert(requests.some(r=>r.path==='pm/work-items/page'&&String(r.body.projectId)==='1'&&(t.code==='all'?r.body.typeCode==null:r.body.typeCode===t.code)))
    await expect(main(page).getByRole('button',{name:'过滤器',exact:true})).toBeVisible()
  }]),
  ['settings-types','事项类型',root+'/settings/issue-types',async({page,clickMenu,shot})=>{
    await clickMenu(root+'/settings/issue-types')
    await expect(heading(page,'事项类型')).toBeVisible()
    for(const t of types) await expect(main(page).getByText(t.code,{exact:true})).toBeVisible()
    await expect(main(page).getByRole('link',{name:'字段配置'})).toHaveCount(types.length)
    await expect(main(page).getByRole('link',{name:'工作流'})).toHaveCount(types.length)
    await shot('all-types')
    await page.getByLabel('搜索配置').fill('custom')
    await expect(main(page).getByText('custom',{exact:true})).toBeVisible()
    await expect(main(page).getByRole('link',{name:'工作流'})).toHaveCount(1)
  }],
  ...types.flatMap(t=>[
    ['fields-'+t.code,t.name+' / 字段配置',root+'/settings/fields/'+t.code,async({page,openTypeConfig,shot})=>{
      await openTypeConfig(t,'fields')
      await expect(page.getByRole('switch',{name:'标题 · 是否必填'})).toBeDisabled()
      await expect(main(page).getByText('验收说明',{exact:true})).toBeVisible()
      await shot('all-fields')
      const search=page.getByLabel('搜索字段')
      await search.fill('acceptance')
      await expect(main(page).getByText('验收说明',{exact:true})).toBeVisible()
      await expect(main(page).getByText('标题',{exact:true})).toHaveCount(0)
      await search.clear()
      await page.getByRole('link',{name:'返回事项类型'}).click()
      await visiblePath(page,root+'/settings/issue-types')
      await expect(heading(page,'事项类型')).toBeVisible()
      await openTypeConfig(t,'fields')
      await expect(page.getByRole('switch',{name:'标题 · 是否必填'})).toBeVisible()
    }],
    ['workflow-'+t.code,t.name+' / 工作流',root+'/settings/workflow/'+t.code,async({page,openTypeConfig,shot,requests})=>{
      await openTypeConfig(t,'workflow')
      const matrix=page.getByRole('table',{name:'状态流转矩阵'})
      await expect(matrix).toBeVisible()
      await expect(matrix.getByRole('switch')).toHaveCount(6)
      const toggle=matrix.getByRole('switch',{name:'待处理 → 进行中'})
      await expect(toggle).toBeChecked()
      await shot('enabled')
      await toggle.click()
      await expect(toggle).not.toBeChecked()
      assert(requests.some(r=>r.path==='pm/status/workflow/toggle'&&r.body.typeCode===t.code&&r.body.enabled===false))
      await shot('paused')
      await toggle.click()
      await expect(toggle).toBeChecked()
      const tab=main(page).getByRole('navigation',{name:'事项类型配置'}).getByRole('link',{name:'字段',exact:true})
      await tab.click()
      await visiblePath(page,root+'/settings/fields/'+t.code)
      await expect(page.getByRole('switch',{name:'标题 · 是否必填'})).toBeVisible()
      await main(page).getByRole('navigation',{name:'事项类型配置'}).getByRole('link',{name:'工作流',exact:true}).click()
      await visiblePath(page,root+'/settings/workflow/'+t.code)
      await expect(matrix).toBeVisible()
    }],
  ]),
  ['settings-automation','自动化规则',root+'/settings/automation',async({page,clickMenu,shot})=>{
    await clickMenu(root+'/settings/automation');await expect(heading(page,'自动化规则')).toBeVisible();await expect(main(page).getByText('暂无自动化规则')).toBeVisible();await shot('automation-empty')
  }],
  ['settings-members','成员与权限',root+'/settings/members',async({page,clickMenu,shot})=>{
    await clickMenu(root+'/settings/members')
    await expect(heading(page,'成员与权限')).toBeVisible()
    await expect(main(page).getByText('验收成员',{exact:true})).toBeVisible()
    await expect(main(page).getByText('租户管理员',{exact:true})).toBeVisible()
    await shot('members')
    await page.getByLabel('搜索配置').fill('member')
    await expect(main(page).getByText('验收管理员',{exact:true})).toHaveCount(0)
    await expect(main(page).getByText('验收成员',{exact:true})).toBeVisible()
  }],
  ...['fields','statuses'].map(kind=>{
    const label=kind==='fields'?'字段':'状态'
    return ['global-'+kind,'全局设置 / '+label+'管理','/pm/global/'+kind,async({page,clickMenu,shot})=>{
      await clickMenu('/pm/global/'+kind)
      await expect(heading(page,'工作项'+label)).toBeVisible()
      await expect(main(page).getByRole('button',{name:'全局验收'+label})).toBeVisible()
      await shot('catalog')
      await main(page).getByRole('button',{name:'全局验收'+label}).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await shot('detail')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toBeHidden()
    }]
  }),
  ...enabled.map(t=>['board-'+t.code,t.name+' / 看板（路由补充）',root+'/board/'+t.code,async({page})=>{
    await page.goto(root+'/board/'+t.code)
    await visiblePath(page,root+'/board/'+t.code)
    await expect(heading(page,'验收项目 · 看板')).toBeVisible()
    await expect(main(page).getByText(t.name+'验收工作项',{exact:true})).toBeVisible()
    await expect(main(page).getByText('空列',{exact:true})).toHaveCount(2)
  }]),
]
try{
  for(let round=1;round<=repeat;round++) for(const [name,label,path,fn] of cases) await run(name,label,path,fn,round)
}finally{await browser.close()}
const failures=results.filter(r=>r.status==='FAIL')
await writeFile(output+'/report.json',JSON.stringify({total:results.length,passed:results.length-failures.length,failed:failures.length,results},null,2))
console.log('RESULT',results.length-failures.length,'passed;',failures.length,'failed; report:',output+'/report.json')
if(failures.length) process.exitCode=1
