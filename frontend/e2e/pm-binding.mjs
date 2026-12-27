// Run from frontend with node e2e/pm-binding.mjs
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const base = 'http://127.0.0.1:' + server.httpServer.address().port
let browser
try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' })
  await exercise('fields', '字段', 'P08')
  await exercise('statuses', '状态', 'P09')
} finally {
  await browser?.close()
  await server.close()
}

async function exercise(kind, label, id) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'zh-CN' })
  page.setDefaultTimeout(5500)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const field = kind === 'fields'
  const names = field ? ['影响范围','验收说明','上线窗口'] : ['待评审','开发中','待验证','待发布']
  const rows = names.map((name,i) => ({
    name, id:String(i+1), type:field?['SELECT','TEXTAREA','DATE'][i]:i?'IN_PROGRESS':'TODO',
    description: (field?['评估变更影响','记录验收标准','计划上线日期']:['等待产品评审','正在开发','等待测试回归','等待发布窗口'])[i],
    options: field && !i?['单个服务','多个服务']:[],
  }))
  let bound = false
  const fields = ['标题','描述','负责人','优先级','计划开始时间','计划完成时间','预计工时','实际工时'].map((fieldName,i)=>({
    fieldName,fieldKey:['title','description','assignee','priority','start','end','estimate','actual'][i],
    fieldType:['TEXT','TEXTAREA','USER','SELECT','DATE','DATE','NUMBER','NUMBER'][i],showInCreate:true,
    systemFlag:1,requiredFlag:i?0:1,showInList:i<5,searchable:i<4,
  }))
  const states = ['todo','in_progress','review','done','closed'].map((statusCode,i,all)=>({
    statusCode,statusName:['待处理','进行中','评审中','已完成','已关闭'][i],isInitial:+!i,isFinal:+(i>2),
    transitions:i<4?[{toStatus:all[i+1]}]:[],
  }))
  let state = 'default'
  let release
  const pending = new Promise(resolve => { release = resolve })
  const url = '/api/pm/project-bindings/'+kind+'/'
  await page.route('**/*', async route => {
    const req = route.request()
    const { pathname, origin } = new URL(req.url())
    if (origin !== base) return route.abort()
    if (pathname === '/src/shared/session.ts') return route.fulfill({ contentType: 'text/javascript',
      body: "export const getToken=()=>'sample',isAuthenticated=()=>true,redirectToLogin=()=>{},clearSession=()=>{},saveToken=()=>{}" })
    if (!pathname.startsWith('/api/')) return route.continue()
    let data = []
    if (pathname.endsWith('/auth/me')) data = { id:'1', username:'admin', role:'admin', displayName:'陈思远', tenantId:'1' }
    if (pathname.endsWith('/auth/my-tenants')) data = [{ id:'1',name:'研发中心' }]
    if (pathname.endsWith('/projects/1')) data = {id:'1',name:'智能研发平台',code:'DEV'}
    if (pathname.endsWith('/issue-types/list')) data = [{code:'task',name:'任务'}]
    if (pathname.endsWith('/definitions/list')) data = bound?[...fields,{
      fieldName:names[0],fieldKey:'global_1',fieldType:'SELECT',showInCreate:true,config:{globalType:'SELECT'},
    }]:fields
    if (pathname.endsWith('/workflow/get')) {
      data = {statuses:structuredClone(states)}
      if (bound) {
        data.statuses[1].transitions.push({id:'global_1:in',toStatus:'global_1'})
        data.statuses.push({statusCode:'global_1',statusName:names[0],transitions:[{id:'global_1:out:TODO',toStatus:'review'}]})
      }
    }
    const fail = (code,msg,status=200) => route.fulfill({status,json:{code,msg,data:null,success:false}})
    if (pathname === url+'list') {
      if (state==='loading') await pending
      if (state==='error') return fail(10001,'读取失败')
      if (state==='permission') return fail(11002,'拒绝访问',403)
      data = state==='empty'?[]:structuredClone(rows)
      if (state==='dense') for(let i=0;i<80;i++) data.push({...rows[0],id:String(10+i),name:'扩展定义'+i})
      if (state==='long') data[0].name='超长自定义名称'.repeat(5)
      if (bound) data[0].unavailable='已绑定'
    }
    if (pathname===url+'bind'||pathname===url+'unbind') {
      const body=req.postDataJSON()
      expect(body).toMatchObject({projectId:'1',typeCode:'task',definitionId:'1'})
      if (!field && !bound) expect(body).toMatchObject({fromStatus:'in_progress',toStatus:'review'})
      if (state==='blocked') return fail(10002,'已有工作项使用该'+label)
      bound = pathname===url+'bind'
      data=null
    }
    return route.fulfill({json:{code:0,success:true,data}})
  })
  const button = name=>page.getByRole('button',{name,exact:true})
  const open = button('绑定全局'+label)
  const unbind = button('解除绑定'+names[0])
  const radio = page.getByRole('radio').first()
  const shot = async key=>{
    await page.waitForTimeout(300)
    await page.screenshot({path:'test-results/pm-binding/'+id+'-binding-'+key+'.png'})
  }
  await page.goto(base+'/pm/projects/1/settings/'+(field?'fields':'workflow')+'/task')
  await open.waitFor()
  await shot('default')
  for (const key of ['picker','empty','loading','error','permission','invalid','dense','long','dark']) {
    state=key
    await page.evaluate(dark=>document.documentElement.classList.toggle('dark',dark),key==='dark')
    await open.click()
    const text={empty:'暂无自定义',loading:'正在加载全局',error:'读取全局定义失败',permission:'当前项目只读'}[key]
    if(text) await page.getByText(text,{exact:false}).waitFor()
    else await radio.waitFor()
    if(key==='invalid'){
      await button('确认绑定').click()
      await page.getByText('请选择一个全局'+label).waitFor()
    }
    await shot(key)
    if(key==='loading') release()
    if(key==='error'){
      state='picker'
      await button('重试').click()
      await radio.waitFor()
    }
    await button('取消').click()
    await page.getByRole('dialog').waitFor({state:'hidden'})
  }
  await page.evaluate(()=>document.documentElement.classList.remove('dark'))
  await open.click()
  await page.getByLabel('搜索全局定义').fill(names[0])
  await expect(page.getByRole('radio')).toHaveCount(1)
  await radio.click()
  await button('确认绑定').click()
  await unbind.waitFor()
  await shot('bound')
  await open.click()
  await expect(radio).toBeDisabled()
  await button('取消').click()
  await unbind.click()
  await shot('unbind')
  state='blocked'
  await button('确认解除').click()
  await page.getByText('已有工作项使用该'+label).waitFor()
  await expect(button('确认解除')).toBeDisabled()
  await shot('blocked')
  await button('取消').click()
  state='default'
  await unbind.click()
  await button('确认解除').click()
  await expect(unbind).toHaveCount(0)
  expect(bound).toBe(false)
  expect(errors).toEqual([])
  await page.close()
  console.log(id,'13 states passed')
}
