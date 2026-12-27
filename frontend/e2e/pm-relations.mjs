// Run from frontend: node e2e/pm-relations.mjs
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import dayjs from 'dayjs'

const output = 'test-results/pm-relations'
const statuses = ['todo', 'in_progress', 'blocked', 'review', 'done'].map((statusCode, i) => ({
  statusCode, statusName: ['待办', '进行中', '已阻塞', '待验证', '已完成'][i], sortOrder: i,
}))
const users = ['陈思远', '林小满', '周贺', '王悦'].map((displayName, i) => ({
  displayName, username: 'demo' + i, id: String(i + 1),
}))
const titles = ['流水线执行超时后日志面板不自动重连，需手动刷新页面', '支持 Helm values 多环境差异化覆盖与预览 diff',
  '收敛本地编排文件并更新安装文档', '租户切换后项目列表仍显示上一租户数据', '工作项列表支持组合过滤与自定义列',
  '补充状态流转与版本冲突回归测试', '为滚动发布增加健康检查超时提示', '统一审批详情中的人员信息展示',
  '构建日志增加关键字过滤', '核对历史工作项与导出数据一致性']
const rows = Array.from({ length: 128 }, (_, i) => ({
  id: String(i + 1), itemKey: 'DEVOPS-' + (2417 - i), projectId: '1', typeCode: 'task',
  title: titles[i % 10] + (i < 10 ? '' : '（样例 ' + i + '）'),
  status: statuses[(i + 1) % 5].statusCode, priority: ['high', 'medium', 'low'][i % 3],
  assigneeId: users[i % 4].id, endTime: '2026-12-28T18:00:00', customFields: { storyPoints: i + 1 },
}))
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
let browser
try {
  await mkdir(output, { recursive: true })
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' })
  const base = 'http://127.0.0.1:' + server.httpServer.address().port
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'zh-CN' })
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const fixtures = {
    'user/auth/me': { ...users[0], role: 'admin', tenantId: '1' },
    'user/auth/my-tenants': [{ id: '1', name: '研发中心' }],
    'user/users/options': users,
    'pm/projects/1': { id: '1', projectKey: 'DEVOPS', name: '云原生交付平台', tenantId: '1' },
    'pm/projects/issue-types/list': Object.entries({
      task:'任务', requirement:'需求', story:'用户故事', tech_debt:'技术债', bug:'缺陷', iteration:'迭代',
    }).map(([code,name]) => ({code,name,enabled:1,workItemCount:rows.filter(row=>row.typeCode===code).length})),
    'pm/status/workflow/options': statuses,
    'pm/status/workflow/get': { statuses },
    'pm/projects/1/batch-action-configs': [{ actionCode: 'DELETE', enabled: true, maxItems: 100 }],
  }
  let state = 'default'
  let patch
  let release
  const pending = new Promise(resolve => { release = resolve })
  await page.route('**/*', async route => {
    const req = route.request()
    const { pathname, origin } = new URL(req.url())
    if (origin !== base) return route.abort()
    if (pathname === '/src/shared/session.ts') return route.fulfill({ contentType: 'text/javascript',
      body: "export const getToken=()=>'sample',isAuthenticated=()=>true,redirectToLogin=()=>{},clearSession=()=>{},saveToken=()=>{}" })
    if (!pathname.startsWith('/api/')) return route.continue()
    const path = pathname.slice(5)
    let data = fixtures[path] ?? []
    const fail = code => route.fulfill({json:{code,msg:'查询失败'}})
    if (path === 'pm/work-items/page') {
      const q = req.postDataJSON()
      const related = q.conditions?.some(c=>c.field==='parent_id' && c.operator==='EQ' && c.value==='5')
      if (related && state === 'loading') await pending
      if (related && state === 'error') return fail(500)
      if ((related && state === 'permission') || (!related && state === 'readonly')) return fail(20002)
      const source = related ? children.slice(0,state==='empty'?0:state==='dense'?14:4) : rows
      data = {records:source.slice((q.pageNo-1)*q.pageSize,q.pageNo*q.pageSize),total:source.length,current:q.pageNo,size:q.pageSize}
    }
    if (path === 'pm/work-items/13/fields') {
      patch = {...req.postDataJSON(), method:req.method()}
      child.parentId = patch.value
      data = {item:child}
    }
    if (/^pm\/work-items\/\d+$/.test(path)) {
      const id = path.split('/').at(-1)
      if (state==='missing' && id!=='13') return fail(20002)
      data = id==='5' ? {...parent,title:state==='long'?parent.title.repeat(5):parent.title}
        : id==='2'?sprint:children.find(row=>row.id===id) ?? rows.find(row=>row.id===id)
    }
    if (path.endsWith('/comments/count')) data=0
    if (path.endsWith('/allowed')) data={transitions:[]}
    return route.fulfill({json:{code:0,data}})
  })
  const sprint={...rows[1],typeCode:'iteration',title:'十月迭代 · 工作台体验优化'}
  const parent={...rows[4],typeCode:'requirement',title:'工作项列表支持组合过滤与自定义列',sprintId:'2',description:'支持按角色保存列、搜索字段、筛选与排序。'}
  const children=rows.slice(12,26).map((r,i)=>({...r,parentId:'5',sprintId:'2',version:'1',
    title:['统一各模块列表页的分页与空态组件','作为项目管理员，我希望按角色共享视图，减少重复筛选','重构查询引擎的条件拼接，移除重复的 SQL 分支','工作项详情页刷新后返回列表丢失筛选条件'][i]||r.title,
    typeCode:['task','story','tech_debt','bug'][i]||'task'}))
  const child=children[0]
  const dialog=page.getByRole('dialog'), card=page.getByRole('region',{name:'关联子工作项'})
  const button=name=>page.getByRole('button',{name,exact:true})
  const open=async(name,id=5)=>{
    state=name
    await page.goto(base+'/pm/projects/1/items/all?view=dev&page=2&detail='+id)
    await dialog.locator('h1').waitFor()
  }
  const shot=async name=>{
    await page.waitForTimeout(320)
    await page.screenshot({path:output+'/'+name+'.png',animations:'disabled',caret:'hide'})
    console.log(name)
  }
  const back=dialog.getByRole('link',{name:/DEVOPS-2413/})
  await open('parent')
  await expect(card.locator('tbody tr')).toHaveCount(4)
  await shot('parent')
  await card.getByRole('link').first().click()
  await expect(back).toContainText(parent.title)
  await expect(dialog.getByText(sprint.title,{exact:true})).toHaveCount(2)
  await shot('child')
  await back.click()
  await expect(card).toBeVisible()
  expect(page.url()).toContain('page=2')
  for(const [name,message] of Object.entries({empty:'暂无关联',loading:'正在加载子工作项',error:'加载失败',permission:'暂无权限'})){
    await open(name)
    await expect(card).toContainText(message)
    await shot(name)
    if(name==='loading'){release();await expect(card.locator('tbody tr')).toHaveCount(4)}
    if(name==='error'){state='default';await card.getByText('重试').click();await expect(card.locator('tbody tr')).toHaveCount(4)}
  }
  await open('missing',13)
  await expect(dialog).toContainText('父事项不可用')
  await expect(dialog).toContainText('迭代不可用')
  await expect(back).toHaveCount(0)
  await shot('missing')
  await open('dense')
  await shot('dense')
  await card.getByText('下一页').click()
  await expect(card).toContainText('第 2 / 3 页')
  await card.getByRole('link').first().click()
  await back.click()
  await expect(card).toContainText('第 2 / 3 页')
  await open('dark')
  await page.evaluate(()=>document.documentElement.classList.add('dark'))
  await shot('dark')
  await open('readonly',13)
  await expect(button('完整编辑')).toHaveCount(0)
  await expect(back).toBeVisible()
  await shot('readonly')
  await open('long',13)
  await expect(back).toContainText(parent.title.repeat(5))
  await shot('long')
  await open('edit',13)
  await button('完整编辑').click()
  await shot('edit')
  await dialog.getByLabel('标题',{exact:true}).fill('')
  await button('保存修改').click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await shot('invalid')
  await open('delete',13)
  await button('删除事项').click()
  await page.getByRole('alertdialog').waitFor()
  await shot('delete')
  await open('parent-edit',13)
  await button('编辑父事项').click()
  await button('无父事项').click()
  await expect.poll(()=>patch).toMatchObject({field:'parent_id',value:null})
  await expect(back).toHaveCount(0)
  await button('编辑父事项').click()
  await page.getByRole('button',{name:/DEVOPS-2413/}).click()
  await expect.poll(()=>patch).toMatchObject({field:'parent_id',value:'5'})
  await expect(back).toBeVisible()
  await button('编辑父事项').click()
  await page.getByRole('button',{name:/DEVOPS-2417/}).click()
  await expect.poll(()=>patch).toMatchObject({method:'PATCH',field:'parent_id',value:'1'})
  await expect(dialog.getByRole('link',{name:/DEVOPS-2417/})).toContainText(titles[0])
  expect(errors).toEqual([])
  console.log('PASS')
} finally {
  await browser?.close()
  await server.close()
}
