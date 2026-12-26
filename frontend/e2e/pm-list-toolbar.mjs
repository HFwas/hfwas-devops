// Run from frontend: node e2e/pm-list-toolbar.mjs
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import dayjs from 'dayjs'

const output = 'test-results/pm-list-toolbar'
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
    'pm/projects/issue-types/list': [{ code: 'task', name: '研发任务', enabled: 1, workItemCount: rows.length }],
    'pm/status/workflow/options': statuses,
    'pm/status/workflow/get': { statuses },
    'pm/projects/1/batch-action-configs': [{ actionCode: 'DELETE', enabled: true, maxItems: 100 }],
  }
  let state = 'default'
  let spec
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
    if (path === 'pm/work-items/page') {
      if (state === 'loading') await pending
      if (['error', 'permission'].includes(state)) return route.fulfill({ status: state === 'error' ? 500 : 403,
        json: { code: state === 'error' ? 500 : 20002, message: '查询失败' } })
      const query = req.postDataJSON()
      if (query.pageSize !== 1) spec = query
      const offset = (query.pageNo - 1) * query.pageSize
      const source = state === 'empty' ? [] : rows
      const records = source.slice(offset, offset + query.pageSize)
      if (state === 'long') records[0] = { ...records[0], title: titles[0].repeat(5) }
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
    await page.screenshot({ path: output + '/list-' + name + '.png', animations: 'disabled', caret: 'hide' })
    console.log(name)
  }
  const menu = name => page.getByRole('menuitem', { name, exact: true }).click()
  const field = async (trigger, name) => {
    await page.getByLabel(trigger, { exact: true }).last().click()
    await page.getByRole('option', { name, exact: true }).click()
  }
  async function list() {
    await open('size=50')
    await shot('large')
    const positions = () => page.evaluate(() => ['thead th','thead th:nth-child(2)','tbody tr','[data-slot=pagination]']
      .map(selector => document.querySelector(selector).getBoundingClientRect().top))
    const before = await positions()
    await page.locator('table').evaluate(el => { el.parentElement.scrollTop = 450 })
    const after = await positions()
    console.log({ before, after })
    expect(after).toEqual([before[0], before[1], before[2] - 450, before[3]])
    expect(after[3]).toBeGreaterThan(790)
    expect(after[3]).toBeLessThan(870)
    await button('下一页').click()
    await page.getByText('DEVOPS-2367').first().waitFor()
    await page.locator('tbody [role=checkbox]').first().click()
    await button('筛选状态').click()
    await menu('进行中')
    await expect.poll(() => spec.pageNo).toBe(1)
    expect(page.url()).not.toContain('sel=')
    await button('筛选优先级').click()
    await menu('高')
    await expect.poll(() => spec.groups[0]?.conditions.length).toBe(2)
    await button('筛选状态').click()
    await menu('全部')
    await expect.poll(() => spec.groups[0]?.conditions.map(c => c.field)).toEqual(['priority'])
  }
  async function search() {
    await open()
    await shot('default')
    await button('筛选状态').click()
    await shot('column')
    await page.keyboard.press('Escape')
    await button('选择搜索字段').click()
    await shot('search')
    await page.keyboard.press('Escape')
    await button('下一页').click()
    await page.getByText('DEVOPS-2407').first().waitFor()
    await button('选择搜索字段').click()
    await menu('编号')
    await page.getByLabel('搜索工作项').fill('DEVOPS-2413')
    await page.waitForTimeout(450)
    expect(spec.pageNo).toBe(2)
    expect(spec.groups).toHaveLength(0)
    await page.getByLabel('搜索工作项').press('Enter')
    await expect.poll(() => spec.pageNo).toBe(1)
    await expect.poll(() => spec.groups[0]?.conditions).toEqual([{field:'item_no',operator:'EQ',value:2413}])
    await button('清空搜索').click()
    await expect.poll(() => spec.groups.length).toBe(0)
  }
  async function values() {
    await open()
    await button('过滤器').click()
    await button('添加条件').click()
    await button('添加条件').click()
    await field('条件字段','截止时间')
    await field('操作符','早于')
    await button('过滤').click()
    await page.locator('section[aria-label=过滤器] [role=alert]').waitFor()
    await shot('invalid')
    await button('取消').click()
    await expect(button('添加条件')).toHaveCount(0)
    await button('过滤器').click()
    await button('添加条件').click()
    await button('添加条件').click()
    await field('条件字段','负责人')
    await button('添加条件').click()
    await field('条件字段','截止时间')
    await button('选择状态').click()
    const input = page.getByLabel('搜索选项')
    await input.fill('不存在')
    await page.getByText('没有匹配的选项').waitFor()
    await input.fill('')
    await button('进行中').click()
    await shot('values')
    await button('待办').click()
    await button('确定').click()
    await button('选择负责人').click()
    await input.fill('陈')
    await button('陈思远').click()
    await field('操作符','在区间')
    await button('选择截止时间').click()
    await shot('calendar')
    const month = dayjs().startOf('month')
    await button('下个月').click()
    await button(month.add(1, 'month').format('YYYY-MM-DD')).click()
    await button('上个月').click()
    await button(month.format('YYYY-MM-DD')).click()
    await page.getByText(/预计匹配/).waitFor()
    await shot('filter')
    await button('过滤').click()
    await expect.poll(() => spec.groups[0]?.conditions.length).toBe(3)
    expect(spec.groups[0].logic).toBe('AND')
    expect(spec.groups[0].conditions[2].value).toEqual([month.format('YYYY-MM-DD 00:00:00'),month.add(1,'month').format('YYYY-MM-DD 23:59:59')])
    await button('筛选状态').click()
    await menu('已完成')
    await expect.poll(() => spec.groups[0]?.conditions.length).toBe(4)
  }
  async function screens() {
    await open()
    await page.locator('tbody [role=checkbox]').first().click()
    await page.locator('tbody [role=checkbox]').nth(1).click()
    await page.getByRole('toolbar', { name: '批量操作' }).getByText('删除').click()
    await page.getByText('删除 2 个工作项？').waitFor()
    await shot('delete')
    await page.keyboard.press('Escape')
    await open()
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await shot('dark')
    for (state of ['long','loading','empty','error','permission']) {
      await open()
      if (state === 'loading') await page.locator('[aria-busy=true]').first().waitFor()
      if (state === 'empty') await page.getByText('没有匹配的工作项').waitFor()
      if (state === 'error') await page.locator('[data-slot=list-page-shell] [data-slot=error-state]').getByText('重试').waitFor()
      if (state === 'permission') await page.getByText('无权访问').first().waitFor()
      await shot(state)
      if (state === 'loading') release()
    }
  }
  await list()
  await search()
  await values()
  await screens()
  expect(errors).toEqual([])
} finally {
  await browser?.close()
  await server.close()
}
