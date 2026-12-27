// Run from frontend with node e2e/pm-global.mjs
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const base = 'http://127.0.0.1:' + server.httpServer.address().port
let browser
try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' })
  await exercise('fields', '字段', 'P11')
  await exercise('statuses', '状态', 'P12')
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
  const names = field ? ['标签','状态','预计工时','负责人','实际工时','迭代','参与者','计划完成时间','影响范围','验收说明','上线窗口']
    : ['待处理','进行中','已完成','已关闭','待评审','开发中','待验证','待发布']
  const types = field ? ['MULTI_SELECT','SELECT','DECIMAL','USER','DECIMAL','SELECT','MULTI_USER','DATE','SELECT','TEXTAREA','DATE']
    : ['TODO','IN_PROGRESS','DONE','DONE','TODO','IN_PROGRESS','IN_PROGRESS','IN_PROGRESS']
  const descriptions = field ? ['标记工作项的业务特征','由工作流控制','预计投入的小时数','当前处理人','实际投入的小时数','所属迭代','参与协作的成员','计划交付日期','评估变更影响','记录验收标准','计划上线日期']
    : ['等待分配或排期','已开始处理','已通过验收','工作项已关闭','等待产品评审','正在开发','等待测试回归','等待发布窗口']
  const fixed = field ? 8 : 4
  const rows = names.map((name,i) => ({
    id: String(i+1), name, type: types[i], description: descriptions[i], system: i<fixed, refs:i<fixed?7:i===fixed?2:0,
    author:i<fixed?'系统管理员':'林晓雨', date:i<fixed?null:'2026-12-18', options: i===0 && field ? ['性能优化','体验改进'] : i===fixed && field ? ['单个服务','多个服务'] : [],
  }))
  let state = 'default'
  let release
  const pending = new Promise(resolve => { release = resolve })
  const url = '/api/pm/global/'+kind+'/'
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
    if (pathname === url+'list') {
      if (state === 'loading') await pending
      if (state === 'permission') return route.fulfill({ status:403, json:{ code:11002,msg:'无权访问' } })
      if (state === 'error') return route.fulfill({ status:500, json:{ code:10001,msg:'加载失败' } })
      data = state === 'empty' ? [] : structuredClone(rows)
      if (state === 'long') data[fixed].name = '跨区域多租户交付平台生产环境上线前安全与合规评审'+label
      if (state === 'dense') for (let i=1;i<=80;i++) data.push({...rows.at(-1),id:'extra'+i,name:'交付批次 '+i})
    }
    if (pathname === url+'save') {
      const body = req.postDataJSON()
      if (!body.id) rows.unshift({...body, id:'999', refs:0, system:false, author:'陈思远',date:'2026-12-27'})
      else Object.assign(rows.find(r => r.id === body.id),body)
      data = body.id ?? '999'
    }
    if (pathname === url+'delete') rows.splice(rows.findIndex(r => r.id === req.postDataJSON().id),1)
    return route.fulfill({json:{code:0,data}})
  })
  const button = name => page.getByRole('button',{name,exact:true})
  const dialog = page.getByRole('dialog')
  const input = dialog.locator('#global-name')
  const shot = async name => {
    await page.waitForTimeout(280)
    await page.screenshot({ path:'test-results/pm-global/'+id+'-'+name+'.png', animations:'disabled',caret:'hide' })
    console.log(id,name)
  }
  async function open(mode) {
    state=mode
    await page.goto(base+'/pm/global/'+kind)
    await page.getByRole('heading',{name:'工作项'+label}).waitFor()
    await page.locator('a[href="/pm/global/'+kind+'"]').waitFor()
  }
  await open('default')
  await button(names[0]).waitFor()
  await shot('default')
  await expect(button('删除').first()).toBeDisabled()
  await button(names[0]).click()
  await expect(input).toHaveAttribute('readonly','')
  await shot('detail')
  await page.keyboard.press('Escape')
  await button('编辑').nth(1).click()
  await shot('edit')
  await button('取消').click()
  await button('删除').nth(1).click()
  await shot('delete')
  await button('取消').click()
  await button('新建'+label).click()
  await shot('new')
  await button('保存').click()
  await expect(dialog.getByRole('alert')).toHaveText('请输入'+label+'名称')
  await shot('invalid')
  await input.fill('交付检查')
  if (field) {
    await dialog.getByRole('combobox').click()
    await page.getByRole('option',{name:'单选列表'}).click()
    await button('保存').click()
    await expect(dialog.getByRole('alert')).toContainText('列表选项')
    await dialog.locator('#global-options').fill('审核\n通过')
  }
  await button('保存').click()
  await button('交付检查').waitFor()
  await button('编辑').first().click()
  await expect(dialog.getByRole('combobox')).toBeDisabled()
  await input.fill('交付复核')
  await button('保存').click()
  await button('交付复核').waitFor()
  const search = page.getByLabel('搜索名称')
  await search.fill('复核')
  await search.press('Enter')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await button('删除').click()
  await button('确认删除').click()
  await button('清空搜索').click()
  await expect(button('交付复核')).toHaveCount(0)
  await open('default')
  await button(names[0]).waitFor()
  await page.evaluate(()=>document.documentElement.classList.add('dark'))
  await shot('dark')
  for (const [mode,text] of [['empty','暂无工作项'+label],['long','跨区域多租户'],['dense','共 '+(names.length+80)+' 条'],['error','加载失败'],['permission','暂无权限'],['loading','正在加载']]) {
    await open(mode)
    await page.getByText(text).first().waitFor()
    await shot(mode)
    if (mode==='dense') {
      await button('下一页').click()
      await button('交付批次 3').waitFor()
    }
    if (mode==='error') {
      state='default'
      await button('重试').click()
      await button(names[0]).waitFor()
    }
    if (mode==='permission') await expect(button('新建'+label)).toHaveCount(0)
    if (mode==='loading') {
      release()
      await button(names[0]).waitFor()
    }
  }
  expect(errors).toEqual([])
  await page.close()
}
