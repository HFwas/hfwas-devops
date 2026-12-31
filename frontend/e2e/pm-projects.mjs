// PM 项目列表回归：cd frontend && node e2e/pm-projects.mjs
// PM_BASE_URL=http://localhost:5173 PM_REPEAT=3 PM_HEADED=1 可覆盖默认值。
// 只访问已启动的真实前端；所有 /api 请求在独立浏览器上下文中拦截，不读写业务库。
import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const base = new URL(process.env.PM_BASE_URL || 'http://localhost:5173').origin
const repeat = Number(process.env.PM_REPEAT || 1)
assert(Number.isInteger(repeat) && repeat > 0, 'PM_REPEAT 必须为正整数')
const output = 'test-results/pm-projects/' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + process.pid
const seed = Array.from({ length: 23 }, (_, i) => ({
  id: String(i + 1), code: 'E2E' + String(i + 1).padStart(2, '0'),
  name: '验收项目 ' + String(i + 1).padStart(2, '0'),
  description: i === 0 ? '用于回归验证' : '', tenantId: '1',
}))
const user = { id: '1', username: 'e2e', displayName: '验收用户', role: 'admin', tenantId: '1', tenantName: '验收租户' }
const launch = { headless: process.env.PM_HEADED !== '1' }
const browser = await chromium.launch(process.env.CHROMIUM_PATH
  ? { ...launch, executablePath: process.env.CHROMIUM_PATH }
  : { ...launch, channel: process.env.PM_BROWSER_CHANNEL || 'chrome' })
const target = '/pm/projects'
const errors = []
let passed = 0

async function run(name, fn, round) {
  const dir = output + '/run-' + round + '/' + name
  await mkdir(dir, { recursive: true })
  const context = await browser.newContext({ baseURL: base, locale: 'zh-CN', viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  await context.tracing.start({ screenshots: true, snapshots: true, sources: true })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const pageErrors = []
  page.on('pageerror', e => pageErrors.push(e.message))
  try {
    let projects = structuredClone(seed)
    let mode = 'normal', saveMode = 'normal', deleteMode = 'normal'
    let release
    let gate = Promise.resolve()
    const calls = { list: [], save: [], delete: [] }
    // 无凭据：虚拟登录会话只存在于该上下文；未知 API 一律 mock，防止请求泄漏。
    await context.addInitScript(() => {
      localStorage.setItem('devops.session', 'pm-e2e-fixture')
      localStorage.setItem('hfwas.auth.tenantId', '1')
      localStorage.setItem('hfwas.auth.tenantName', '验收租户')
    })
    await context.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== base) return route.abort()
      if (!url.pathname.startsWith('/api/')) return route.continue()
      const path = url.pathname.slice(5)
      const ok = data => route.fulfill({ json: { code: 0, data } })
      const fail = (msg, status = 500) => route.fulfill({ status, json: { code: status, msg } })
      if (path === 'user/auth/me') return ok(user)
      if (path === 'user/auth/my-tenants') return ok([{ id: '1', name: '验收租户' }])
      if (path === 'pm/projects/page') {
        const query = request.postDataJSON()
        calls.list.push(query)
        if (mode === 'loading') await gate
        if (mode === 'error') return fail('列表模拟失败')
        if (mode === 'forbidden') return fail('无权限', 403)
        const keyword = query.keyword || ''
        const source = projects.filter(p => p.name.includes(keyword) || p.code.includes(keyword))
        const start = (query.pageNo - 1) * query.pageSize
        return ok({ records: source.slice(start, start + query.pageSize), current: query.pageNo, size: query.pageSize, total: source.length, pages: Math.ceil(source.length / query.pageSize) })
      }
      if (path === 'pm/projects/save') {
        const payload = request.postDataJSON()
        calls.save.push(payload)
        if (saveMode === 'error') return fail('模拟保存失败')
        const id = '9001'
        projects.unshift({ ...payload, id, tenantId: '1' })
        return ok(id)
      }
      if (path === 'pm/projects/delete') {
        const id = url.searchParams.get('id')
        calls.delete.push(id)
        if (deleteMode === 'error') return fail('模拟删除失败')
        projects = projects.filter(p => p.id !== id)
        return ok(null)
      }
      const match = path.match(/^pm\/projects\/(\d+)(\/access-context|\/overview)?$/)
      if (match) {
        const p = projects.find(p => p.id === match[1])
        if (match[2] === '/overview') return ok({
          ...p, creatorName: user.displayName, createTime: '2026-12-27T03:00:00Z',
          status: 'planned', announcement: '', writable: true, activities: [],
          metrics: { requirement: { count: 0, overdue: 0 }, bug: { count: 0, overdue: 0 }, task: { count: 0, overdue: 0 } },
        })
        return ok(match[2] ? { projectId: p?.id, projectName: p?.name, tenantId: '1' } : p)
      }
      if (path === 'user/tenants/1/members/page') return ok({ records: [], total: 0, current: 1, size: 5 })
      if (path === 'pm/work-items/page') return ok({ records: [], total: 0, current: 1, size: 10 })
      // 其余外壳读取使用空列表；未定义的写入不允许透传。
      return ok([])
    })
    const table = page.getByRole('table').first()
    const row = name => table.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) })
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const shot = state => page.screenshot({ path: dir + '/' + state + '.png', animations: 'disabled', caret: 'hide' })
    const open = async (query = '') => {
      await page.goto(target + query)
      await expect(page.getByRole('heading', { name: '项目', exact: true })).toBeVisible()
    }
    const ready = async () => {
      await open()
      await expect(table.getByRole('link', { name: seed[0].name })).toBeVisible()
      await expect(table).not.toHaveAttribute('aria-busy', 'true')
    }
    const create = async () => {
      await button('新建项目').first().click()
      await expect(dialog).toBeVisible()
    }
    const fill = async () => {
      await dialog.getByLabel('编码', { exact: true }).fill('E2E-NEW')
      await dialog.getByLabel('名称', { exact: true }).fill('自动化新建项目')
      await dialog.getByLabel('描述', { exact: true }).fill('重复执行不落库')
    }
    const deleteDialog = async (name) => {
      await button('删除项目 ' + name, row(name)).click()
      const alert = page.getByRole('alertdialog')
      await expect(alert).toContainText('删除后不可恢复')
      return alert
    }
    await fn({ page, table, row, button, dialog, shot, open, ready, create, fill, deleteDialog, calls,
      setProjects: v => { projects = v }, setMode: v => { mode = v },
      setSaveMode: v => { saveMode = v }, setDeleteMode: v => { deleteMode = v },
      startLoading: () => { mode = 'loading'; gate = new Promise(resolve => { release = resolve }) },
      releaseLoading: () => { mode = 'normal'; release?.() },
    })
    assert.deepEqual(pageErrors, [], '浏览器 JS 异常')
    await context.tracing.stop()
    passed++
    console.log('PASS', round, name)
  } catch (e) {
    errors.push({ round, name, message: String(e) })
    console.error('FAIL', round, name, e)
    await page.screenshot({ path: dir + '/failure.png' }).catch(() => {})
    await context.tracing.stop({ path: dir + '/trace.zip' }).catch(() => {})
  } finally { await context.close() }
}

const cases = [
  ['01-list-pagination', async ({ page, table, row, button, ready, shot, calls }) => {
    await ready()
    await expect(page.getByText('共 23 个项目', { exact: true })).toBeVisible()
    await expect(table.getByRole('columnheader')).toHaveText(['名称', '编码', '描述', '操作'])
    await expect(table.getByRole('link')).toHaveCount(10)
    await expect(row(seed[0].name)).toContainText('E2E01')
    await expect(row(seed[0].name)).toContainText('用于回归验证')
    await expect(button('上一页')).toBeDisabled()
    await shot('default')
    await button('下一页').click()
    await expect(row(seed[10].name)).toBeVisible()
    await expect(table.getByRole('link')).toHaveCount(10)
    await button('第 3 页').click()
    await expect(row(seed[20].name)).toBeVisible()
    await expect(table.getByRole('link')).toHaveCount(3)
    await expect(button('下一页')).toBeDisabled()
    await shot('last-page')
    assert(calls.list.some(q => q.pageNo === 3 && q.pageSize === 10))
    await button('上一页').click()
    await expect(row(seed[10].name)).toBeVisible()
  }],
  ['02-search', async ({ page, table, row, button, ready, shot, calls }) => {
    await ready()
    await button('下一页').click()
    await expect(row(seed[10].name)).toBeVisible()
    const search = page.getByRole('textbox', { name: '搜索', exact: true })
    await search.fill('E2E03')
    await search.press('Enter')
    await expect(page).toHaveURL(/keyword=E2E03/)
    await expect(table.getByRole('link')).toHaveCount(1)
    await expect(row(seed[2].name)).toBeVisible()
    assert(calls.list.some(q => q.keyword === 'E2E03' && q.pageNo === 1))
    await shot('matched')
    await search.fill('不存在的项目')
    await search.press('Enter')
    await expect(page.getByText('还没有项目。创建一个项目，开始管理事项和配置。')).toBeVisible()
    await expect(table.getByRole('link')).toHaveCount(0)
    await shot('no-results')
  }],
  ['03-create-validation-cancel', async ({ dialog, button, ready, create, fill, calls, shot }) => {
    await ready(); await create(); await shot('dialog')
    await button('保存', dialog).click()
    await expect(dialog.getByText('请填写编码')).toBeVisible()
    await expect(dialog.getByText('请填写名称')).toBeVisible()
    assert.equal(calls.save.length, 0)
    await shot('required')
    await fill(); await button('取消', dialog).click()
    await expect(dialog).toBeHidden()
    await create()
    await expect(dialog.getByLabel('编码', { exact: true })).toHaveValue('')
    await expect(dialog.getByLabel('名称', { exact: true })).toHaveValue('')
    assert.equal(calls.save.length, 0)
  }],
  ['04-create-failure-success', async ({ page, row, dialog, button, ready, create, fill, calls, setSaveMode, shot }) => {
    await ready(); await create(); await fill()
    setSaveMode('error')
    await button('保存', dialog).click()
    await expect(page.getByText('模拟保存失败', { exact: true })).toBeVisible()
    await expect(dialog.getByLabel('名称', { exact: true })).toHaveValue('自动化新建项目')
    await shot('save-error')
    setSaveMode('normal')
    await button('保存', dialog).click()
    await expect(dialog).toBeHidden()
    await expect(row('自动化新建项目')).toBeVisible()
    await expect(page.getByText('共 24 个项目', { exact: true })).toBeVisible()
    assert.deepEqual(calls.save.at(-1), { code: 'E2E-NEW', name: '自动化新建项目', description: '重复执行不落库' })
    assert.equal(calls.save.length, 2)
    await shot('created')
  }],
  ['05-delete-cancel-failure-success', async ({ page, row, button, ready, deleteDialog, calls, setDeleteMode, shot }) => {
    await ready()
    let alert = await deleteDialog(seed[0].name)
    await shot('confirm')
    await button('取消', alert).click()
    await expect(alert).toBeHidden()
    assert.equal(calls.delete.length, 0)
    await expect(row(seed[0].name)).toBeVisible()
    setDeleteMode('error')
    alert = await deleteDialog(seed[0].name)
    await button('删除', alert).click()
    await expect(page.getByText('模拟删除失败', { exact: true })).toBeVisible()
    await expect(row(seed[0].name)).toBeVisible()
    setDeleteMode('normal')
    alert = await deleteDialog(seed[0].name)
    await button('删除', alert).click()
    await expect(row(seed[0].name)).toHaveCount(0)
    await expect(page.getByText('共 22 个项目', { exact: true })).toBeVisible()
    assert.deepEqual(calls.delete, ['1', '1'])
    await shot('deleted')
  }],
  ['06-empty', async ({ page, table, button, dialog, setProjects, open, shot }) => {
    setProjects([])
    await open()
    await expect(page.getByText('共 0 个项目', { exact: true })).toBeVisible()
    await expect(table.getByText('还没有项目。创建一个项目，开始管理事项和配置。')).toBeVisible()
    await shot('empty')
    await button('新建项目', table).click()
    await expect(dialog).toBeVisible()
  }],
  ['07-loading', async ({ table, row, startLoading, releaseLoading, open, shot }) => {
    startLoading()
    try {
      await open()
      await expect(table).toHaveAttribute('aria-busy', 'true')
      await expect(table.getByRole('link')).toHaveCount(0)
      await shot('loading')
    } finally { releaseLoading() }
    await expect(row(seed[0].name)).toBeVisible()
    await expect(table).not.toHaveAttribute('aria-busy', 'true')
  }],
  ...['error', 'forbidden'].map(mode => ['08-' + mode, async ({ table, setMode, open, shot }) => {
    setMode(mode)
    await open()
    await expect(table.getByText('项目列表加载失败')).toBeVisible()
    await expect(table.getByRole('link')).toHaveCount(0)
    await shot(mode)
  }]),
  ['09-navigation', async ({ page, table, row, button, ready, shot }) => {
    for (const [project, entry] of [
      [seed[0], table.getByRole('link', { name: seed[0].name, exact: true })],
      [seed[1], button('进入', row(seed[1].name))],
    ]) {
      await ready()
      await entry.click()
      const path = target + '/' + project.id + '/overview'
      await expect.poll(() => new URL(page.url()).pathname).toBe(path)
      await expect(page.getByRole('main')).toContainText(project.name)
      const breadcrumbs = page.locator('[data-slot="breadcrumb"]')
      await expect(breadcrumbs).toContainText(project.name)
      await expect(breadcrumbs).toContainText('概览')
      await expect(page.locator('[data-slot="sidebar-content"] a[href="' + path + '"]')).toHaveAttribute('data-active', 'true')
    }
    await shot('entered')
  }],
  ['10-responsive', async ({ page, table, button, dialog, ready, shot }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await ready()
    await expect(table).toBeVisible()
    await expect(button('新建项目').first()).toBeInViewport()
    await shot('mobile')
    await button('新建项目').first().click()
    await expect(dialog.getByRole('button', { name: '保存' })).toBeInViewport()
    await shot('mobile-create')
  }],
]
try {
  for (let round = 1; round <= repeat; round++) {
    for (const [name, fn] of cases) await run(name, fn, round)
  }
} finally { await browser.close() }
console.log('RESULT', passed, 'passed;', errors.length, 'failed; artifacts:', output)
if (errors.length) process.exitCode = 1
