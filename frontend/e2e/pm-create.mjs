// Run from frontend: node e2e/pm-create.mjs
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import dayjs from 'dayjs'

const output = 'test-results/pm-create'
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
    'pm/projects/issue-types/list': [{ code: 'task', name: '任务', enabled: 1, workItemCount: rows.length }],
    'pm/status/workflow/options': statuses,
    'pm/status/workflow/get': { statuses },
    'pm/projects/1/batch-action-configs': [{ actionCode: 'DELETE', enabled: true, maxItems: 100 }],
  }
  const saved = []
  statuses[0].isInitial = true
  const fields = [
    ['title','标题','TEXT'], ['description','描述','MARKDOWN'], ['parent_id','父事项','NUMBER'],
    ['assignee_id','负责人','USER'], ['priority','优先级','PRIORITY'], ['status','状态','STATUS'],
    ['sprint_id','迭代','NUMBER'], ['module_id','功能模块','MODULE'], ['reporter_id','报告人','USER'],
    ['end_time','截止时间','DATETIME'], ['tags','标签','TEXT'],
  ].map(([fieldKey,fieldName,fieldType]) => ({ fieldKey, fieldName, fieldType, systemFlag: fieldKey !== 'tags', showInCreate: true }))
  let state = 'default'
  let failSave = false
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
    if (path === 'pm/fields/definitions/list') {
      if (state === 'loading') await pending
      if (['error', 'permission'].includes(state)) return route.fulfill({ status: state === 'error' ? 500 : 403,
        json: { code: state === 'error' ? 500 : 20002, msg: '查询失败' } })
      data = state === 'dense' ? fields.concat(Array.from({length:24}, (_, i) =>
        ({ fieldKey: 'group'+i, fieldName: '验收组 '+i, fieldType: 'TEXT', showInCreate: true }))) : fields
    }
    if (path === 'pm/work-items/save') {
      saved.push(req.postDataJSON())
      if (failSave) return route.fulfill({ json: { code: 500, msg: '保存失败' } })
      data = 123
    }
    if (path === 'pm/work-items/page') {
      const query = req.postDataJSON()
      const offset = (query.pageNo - 1) * query.pageSize
      const source = state === 'empty' ? [] : rows
      const records = source.slice(offset, offset + query.pageSize)
      data = { records, current: query.pageNo, total: source.length, size: query.pageSize }
    }
    return route.fulfill({ json: { code: 0, data } })
  })
  const open = async (params = '') => {
    await page.goto(base + '/pm/projects/1/items/task?' + params)
    if (state === 'default' || state === 'long') await page.getByText('DEVOPS-2417').first().waitFor()
  }
  const button = name => page.getByRole('button', { name, exact: true })
  const shot = async name => {
    await page.waitForTimeout(250)
    await page.screenshot({ path: output + '/create-' + name + '.png', animations: 'disabled', caret: 'hide' })
    console.log(name)
  }
  const dialog = page.getByRole('dialog').first()
  const title = dialog.getByLabel('标题', { exact: true })
  const desc = dialog.getByLabel('描述', { exact: true })
  const submit = dialog.getByRole('button', { name: '新建', exact: true })
  const start = async () => {
    await open()
    await button('新建').first().click()
    await title.waitFor()
  }
  await start()
  await shot('default')
  expect((await dialog.boundingBox()).width).toBe(1152)
  await title.fill('  ')
  await submit.click()
  await expect(dialog.getByRole('alert')).toHaveText('请输入标题')
  await shot('invalid')
  await button('取消').click()
  await shot('discard')
  await button('继续编辑').click()
  await title.fill('验证新建')
  await desc.fill('验收')
  await desc.selectText()
  await button('加粗').click()
  await expect(desc).toHaveValue('**验收**')
  await button('父项').click()
  await page.getByRole('button', { name: /DEVOPS-2417/ }).last().click()
  await dialog.getByRole('checkbox').click()
  await submit.click()
  await expect(title).toHaveValue('')
  await expect(desc).toHaveValue('')
  expect(saved[0]).toMatchObject({ title:'验证新建', description:'**验收**', parentId:'1', typeCode:'task' })
  await expect(button('父项')).toContainText('DEVOPS-2417')
  await title.fill('第二条')
  await dialog.getByRole('checkbox').click()
  failSave = true
  await submit.click()
  await expect.poll(() => saved.length).toBe(2)
  await expect(submit).toBeEnabled()
  await expect(title).toHaveValue('第二条')
  expect(saved[1].parentId).toBe('1')
  failSave = false
  await submit.click()
  await expect(dialog).toBeHidden()
  state = 'empty'
  await open()
  await button('新建工作项').click()
  await title.waitFor()
  await shot('empty')
  await title.fill('优化跨项目工作项搜索体验'.repeat(8))
  await desc.fill('验收时检查不同权限下的搜索结果。\n'.repeat(60))
  await shot('long')
  state = 'dense'
  await start()
  await shot('dense')
  state = 'default'
  await start()
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await shot('dark')
  await page.setViewportSize({width:390,height:740})
  await expect(submit).toBeInViewport()
  await shot('mobile')
  await page.setViewportSize({width:1440,height:900})
  for (state of ['loading','error','permission']) {
    await page.goto(base + '/pm/projects/1/items/all')
    await button('新建').first().click()
    await expect(dialog.getByRole('alert')).toContainText({loading:'正在加载',error:'加载失败',permission:'权限'}[state])
    await expect(submit).toHaveCount(0)
    await shot(state)
    if (state === 'loading') release()
    if (state === 'error') {
      state = 'default'
      await button('重试').click()
      await title.waitFor()
    }
  }
  expect(errors).toEqual([])
} finally {
  await browser?.close()
  await server.close()
}
