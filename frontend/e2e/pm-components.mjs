// Run from frontend with node e2e/pm-components.mjs. Only the local Vite application is exercised.
import { mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'

const output = 'test-results/pm-components'
const statuses = ['待办', '进行中', '待验证', '已完成'].map((statusName, i) => ({
  statusName, statusCode: ['todo', 'in_progress', 'review', 'done'][i],
  isFinal: Number(i === 3), sortOrder: i, transitions: [],
}))
statuses[0].transitions.push({ id: 'start', name: '开始处理', toStatus: 'in_progress' })
const people = ['陈思远', '林小满', '周贺', '王悦'].map((displayName, i) => ({
  id: String(i + 1), displayName, username: 'demo' + i,
}))
const rows = [
  '流水线执行超时后日志面板不自动重连，需手动刷新页面',
  '支持 Helm values 多环境差异化覆盖与预览 diff',
  '收敛本地编排文件并更新安装文档',
  '租户切换后项目列表仍显示上一租户数据',
  '工作项列表支持保存视图与自定义列',
  '补充状态流转与版本冲突回归测试',
  '为滚动发布增加健康检查超时提示',
  '统一审批详情中的人员信息展示',
  '构建日志增加关键字过滤',
  '核对历史工作项与导出数据一致性',
].map((title, i) => ({
  title, id: String(i + 1), itemKey: 'DEVOPS-' + (2417 - i), projectId: '1', typeCode: 'task',
  status: statuses[[1, 0, 2][i % 3]].statusCode, priority: ['critical', 'high', 'medium', 'low'][i % 4],
  version: 1, assigneeId: i === 6 ? null : people[i % 4].id, reporterId: '2',
  description: '## 问题现象\n流水线执行超时后，日志面板停止更新。\n## 验收条件\n恢复连接时保留搜索条件和滚动位置。',
  endTime: '2026-12-18T18:00:00', updateTime: '2026-12-14T09:00:00',
}))
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
let browser
try {
  await mkdir(output, { recursive: true })
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const base = 'http://127.0.0.1:' + server.httpServer.address().port
  const desktop = { width: 1440, height: 900 }
  const page = await browser.newPage({ viewport: desktop, deviceScaleFactor: 2, locale: 'zh-CN' })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  let state = 'normal'
  let release
  const pending = new Promise(resolve => { release = resolve })
  await page.route('**/*', async route => {
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    if (origin !== base) return route.abort()
    if (pathname === '/src/shared/keycloak/index.ts') {
      return route.fulfill({ contentType: 'text/javascript', body: `
        export const getToken=()=>'sample',getKeycloak=()=>({token:'sample'}),
          initKeycloak=async()=>true,isAuthenticated=()=>true,login=()=>{},logout=()=>{},appRedirectUri=()=>''
      ` })
    }
    if (!pathname.startsWith('/api/')) return route.continue()
    const path = pathname.slice(5)
    const fixtures = {
      'user/auth/me': { ...people[0], role: 'admin', tenantId: '1' },
      'user/auth/my-tenants': [{ id: '1', name: '研发中心' }],
      'user/users/options': people,
      'pm/projects/1': { id: '1', projectKey: 'DEVOPS', name: '云原生交付平台', tenantId: '1' },
      'pm/projects/issue-types/list': [{ code: 'task', name: '研发任务', enabled: 1, workItemCount: rows.length }],
      'pm/status/workflow/options': statuses,
      'pm/status/workflow/get': { statuses },
      'pm/work-items/1': rows[0],
      'pm/work-items/1/activities/page': { records: [], total: 0 },
      'pm/work-items/1/comments/count': 0,
      'pm/board/counts': { todo: 3, in_progress: 4, review: 3 },
    }
    let data = fixtures[path] ?? []
    if (path === 'pm/board/column') {
      const { status } = req.postDataJSON()
      const records = rows.filter(row => row.status === status).map(
        ({ endTime, description, reporterId, ...card }) => card,
      )
      data = { records, hasMore: false }
    }
    if (path === 'pm/work-items/page') {
      if (state === 'loading') await pending
      if (state === 'error' || state === 'permission') {
        return route.fulfill({ status: state === 'error' ? 500 : 403,
          json: { code: state === 'error' ? 500 : 20002, message: '查询失败' } })
      }
      const records = state === 'empty' ? [] : rows
      data = { records, current: 1, total: records.length, size: 10 }
    }
    return route.fulfill({ json: { code: 0, data } })
  })
  const open = path => page.goto(base + '/pm/projects/1/' + path)
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: output + '/' + name + '.png', scale: 'css', animations: 'disabled', caret: 'hide' })
    console.log('Captured', name)
  }
  state = 'loading'
  await open('items/task')
  await page.locator('[aria-busy=true]').first().waitFor()
  await shot('loading')
  release()
  state = 'normal'
  await page.getByText(rows[0].title).first().waitFor()
  await expect(page.locator('tbody')).toContainText('林小满')
  const typeName = page.locator('tbody').getByText('研发任务', { exact: true }).first()
  expect(await typeName.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await shot('list')
  await page.getByText(rows[0].title).first().click()
  const heading = page.locator('[role=dialog] h1')
  await expect(heading).toHaveText(rows[0].title)
  await expect(page.locator('[role=dialog]')).toContainText('研发任务')
  await shot('detail')
  await page.getByRole('button', { name: '状态', exact: true }).click()
  const current = page.getByRole('menuitem').filter({ hasText: '当前' })
  await expect(current).toHaveText(/^进行中\s*当前$/)
  await expect(page.getByRole('menu')).toContainText('工作流不允许')
  await shot('status-menu')
  await page.keyboard.press('Escape')
  await page.getByRole('menu').waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 390, height: 844 })
  expect((await heading.boundingBox()).width).toBeGreaterThan(270)
  await shot('detail-mobile')
  await page.setViewportSize({ width: 1024, height: 768 })
  await open('items/task?cols=itemKey,type_code,title,status,priority,assignee_id,end_time,storyPoints,risk,description,update_time')
  await page.getByRole('columnheader', { name: '更新时间' }).waitFor()
  const link = page.getByRole('link', { name: rows[0].title })
  await link.waitFor()
  expect((await link.boundingBox()).width).toBeGreaterThan(200)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await shot('list-wide-columns')
  await page.setViewportSize(desktop)
  await open('board/task')
  await page.getByText('空列').waitFor()
  await expect(page.locator('section a')).toHaveCount(rows.length)
  await shot('board')
  await page.evaluate(() => localStorage.setItem('hfwas.console.theme', 'dark'))
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.locator('section a')).toHaveCount(rows.length)
  await shot('board-dark')
  await page.evaluate(() => localStorage.setItem('hfwas.console.theme', 'light'))
  await open('settings/workflow/task')
  await page.getByText('开始处理').waitFor()
  await shot('workflow')
  for (const [mode, label] of [['empty', '没有匹配的工作项'], ['error', '加载失败'], ['permission', '无权访问']]) {
    state = mode
    await open('items/task')
    await page.getByText(label, { exact: false }).first().waitFor()
    if (mode !== 'empty') await expect(page.getByText('共 0 条')).toHaveCount(0)
    await shot(mode)
  }
  await page.route(base + '/examples', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><div id="root"></div><script type="module" src="/e2e/support/pm-component-examples.tsx"></script></html>',
  }))
  await page.setViewportSize({ width: 960, height: 800 })
  await page.goto(base + '/examples')
  const examples = page.getByRole('main')
  await expect(examples.locator('section')).toHaveCount(8)
  await page.evaluate(() => document.fonts.ready)
  for (const theme of ['light', 'dark']) {
    await page.evaluate(mode => document.documentElement.className = mode, theme)
    await examples.screenshot({ path: output + '/components-' + theme + '.png', animations: 'disabled' })
  }
  for (const id of ['2417', '2418']) {
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(examples).toHaveAttribute('data-location', '/pm/projects/1/items/task?detail=' + id)
  }
  expect(errors).toEqual([])
} finally {
  await browser?.close()
  await server.close()
}
