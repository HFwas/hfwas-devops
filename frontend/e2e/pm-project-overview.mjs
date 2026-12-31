// cd frontend && node e2e/pm-project-overview.mjs
// pm-project-overview-v1. All APIs are stubbed in an isolated Chrome context.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'

const output = 'test-results/pm-project-overview'
const spec = JSON.parse(await readFile(new URL('../../docs/product/06-prototype/pm/prototype-spec.json', import.meta.url)))
const root = '/pm/projects/1'
const overview = root + '/overview'
const people = ['陈思远', '林小满', '周贺', '王悦', '许星河', '林晓雨', '方蕾'].map((displayName, i) => ({
  id: String(i + 1), displayName, username: 'demo' + (i + 1),
}))
const member = ({ id, ...user }) => ({ ...user, userId: id, status: 1, tenantRole: id === '1' ? 'tenant_admin' : 'member' })
const types = [
  ['requirement', '需求', 24], ['task', '任务', 52], ['bug', '缺陷', 18], ['iteration', '迭代', 6],
  ['test_case', '测试用例', 14], ['story', '用户故事', 9], ['tech_debt', '技术债', 5],
].map(([code, name, workItemCount], i) => ({ code, name, workItemCount, enabled: 1, builtIn: Number(i < 5) }))
const items = [
  ['bug', '流水线执行超时后日志面板不自动重连，需手动刷新页面'],
  ['requirement', '支持 Helm values 多环境差异化覆盖与预览 diff'],
  ['task', '收敛本地编排文件到 deploy/ 并更新安装文档'],
  ['bug', '租户切换到「测试环境」后项目列表仍显示上一租户数据'],
].map(([typeCode, title], i) => ({
  id: String(i + 1), projectId: '1', itemKey: 'DEVOPS-' + (2417 - i), typeCode, title,
  status: 'in_progress', priority: 'high', version: '1',
}))
const events = [
  [1, '16:42', '更新了项目概览'], [2, '15:18', '创建了', 2], [3, '14:06', '更新了状态', 3],
  [1, '11:30', '更新了项目公告'], [4, '09:46', '创建了', 1], [1, '18:05', '更新了项目状态'],
  [2, '16:12', '更新了优先级', 4], [3, '10:36', '创建了', 3],
]
function event(_, i) {
  const [who, time, summary, itemId] = events[i % events.length]
  const item = items[itemId - 1]
  const day = 28 - Math.floor((i + 3) / 8)
  const createTime = new Date('2026-12-' + day + 'T' + time + ':00+08:00').toISOString()
  return {
    id: (item ? 'item-' : 'project-') + (101 - i), actorId: String(who), actorName: people[who - 1].displayName,
    createTime, summary, itemId: item?.id ?? null, itemKey: item?.itemKey ?? null, itemTitle: item?.title ?? null,
  }
}

function fixture(state) {
  const empty = state === 'empty', dense = state === 'dense', long = state === 'long'
  const metric = (count, overdue) => ({ count: empty ? 0 : dense ? count + 12000 : count, overdue: empty ? 0 : overdue })
  const project = {
    id: '1', tenantId: '1', code: 'DEVOPS', name: '云原生交付平台' + (long ? '多集群持续交付与可观测性建设'.repeat(7) : ''),
    description: empty ? null : '统一管理应用构建、环境部署与发布审批。'.repeat(long ? 14 : 1),
    creatorName: '陈思远', createTime: '2026-10-19T01:00:00Z', status: empty ? 'planned' : 'active',
    announcement: long ? '本周五发布窗口调整至下午四点，请提前完成回归测试。'.repeat(15)
      : state === 'clear' ? '本周五下午四点发布，请提前完成回归测试。' : '',
    writable: state !== 'readonly',
    metrics: { requirement: metric(8, 1), bug: metric(3, 0), task: metric(16, 2) },
    activities: Array.from({ length: empty ? 0 : dense ? 100 : events.length }, event),
  }
  const user = { ...people[0], role: state === 'readonly' ? 'user' : 'admin', tenantId: '1', tenantName: '研发中心' }
  const members = empty ? [] : people.slice(0, 5).map(member)
  return { project, user, state, members, updates: [], invites: [], queries: [], memberReads: 0 }
}

let model
const errors = []
async function mock(route) {
  const req = route.request()
  const { pathname, searchParams, origin } = new URL(req.url())
  if (origin !== base) return route.abort()
  if (!pathname.startsWith('/api/')) return route.continue()
  const path = pathname.slice(4)
  const body = req.postDataJSON() ?? {}
  const ok = data => route.fulfill({ json: { code: 0, data, msg: '成功' } })
  const fail = (msg, code = 10002, status = 200) => route.fulfill({ status, json: { code, msg, data: null } })
  const { state, project, user, members } = model
  const listing = records => ok({
    records: records.slice(0, body.pageSize), total: records.length, current: 1, size: body.pageSize, pages: 1,
  })
  if (path === '/user/auth/me') return ok(user)
  if (path === '/user/auth/my-tenants') return ok([{ id: user.tenantId, name: user.tenantName }])
  if (path === '/user/users/options') return ok(people)
  if (state === 'permission' && path.startsWith('/pm/')) return fail('无权查看该项目', 20002, 403)
  if (path === root) {
    const { id, name, code, tenantId, description } = project
    return ok({ id, name, code, tenantId, description })
  }
  if (path === '/pm/projects/issue-types/list') return ok(types)
  if (path === overview && req.method() === 'GET') {
    if (state === 'error') return fail('查询项目失败')
    if (state === 'network') return route.abort()
    if (state === 'loading') await model.pending
    return ok(project)
  }
  if (path === overview && req.method() === 'POST') {
    model.updates.push(body)
    if (model.saveError) return fail('资料未保存，请重新提交')
    Object.assign(project, body)
    return ok(null)
  }
  if (path === '/user/tenants/1/members/page') {
    model.memberReads++
    if (state === 'member-error') return fail('成员加载失败')
    return listing(members)
  }
  if (path === '/user/tenants/1/members/available') {
    const keyword = searchParams.get('keyword') || ''
    model.queries.push(keyword)
    if (model.searchError) return fail('成员加载失败')
    return ok(people.slice(5).filter(p => p.displayName.includes(keyword) && !members.some(m => m.userId === p.id)))
  }
  if (path === '/user/tenants/1/members/add') {
    model.invites.push(body)
    const candidate = people.find(p => p.id === body.userIds?.[0])
    if (!candidate) return fail('请选择成员')
    members.unshift(member(candidate))
    return ok(null)
  }
  if (path === '/pm/work-items/page') return listing(items.filter(i => !body.typeCode || i.typeCode === body.typeCode))
  if (/^\/pm\/work-items\/\d+$/.test(path)) return ok(items.find(item => item.id === path.split('/').at(-1)))
  if (path.endsWith('/allowed')) return ok({ transitions: [] })
  if (path.endsWith('/comments/count')) return ok(0)
  if (path.endsWith('/comments/counts')) return ok({})
  if (path.endsWith('/activities/page')) return listing([])
  if (path.startsWith('/pm/projects/') && path.endsWith('/overview')) errors.push('意外请求 ' + path)
  // 仅为已有工作项列表、详情与设置的辅助字典返回空数据，绝不转发到后端。
  return ok([])
}

const server = process.env.PM_BASE_URL ? null : await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await server?.listen()
const base = server ? 'http://127.0.0.1:' + server.httpServer.address().port : new URL(process.env.PM_BASE_URL).origin
let browser, page, main, dialog
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const combo = (name, scope = main) => scope.getByRole('combobox', { name, exact: true })
const details = () => main.locator('a[href*="detail="]')
async function select(label, option, scope = main) {
  await combo(label, scope).click()
  await page.getByRole('option', { name: option, exact: true }).click()
  await expect(combo(label, scope)).toContainText(option)
}
async function open(state = 'default') {
  model = fixture(state)
  if (state === 'loading') model.pending = new Promise(resolve => { model.release = resolve })
  await page.goto(overview)
  await expect(main.getByRole('heading', { name: '概览', exact: true })).toBeVisible()
  if (['loading', 'network', 'error', 'permission'].includes(state)) return
  await expect(main).toContainText(model.project.name)
  if (state !== 'member-error') {
    const text = state === 'readonly' ? '无权查看租户成员' : state === 'empty' ? '暂无成员' : '许星河'
    await expect(main).toContainText(text)
  }
}
async function checkWidth() {
  const overflows = await page.evaluate(() => Array.from(document.querySelectorAll('html,main,[data-slot="card"]'))
    .filter(el => el.scrollWidth - el.clientWidth > 1).map(el => el.outerHTML.slice(0, 120)))
  assert.deepEqual(overflows, [], '出现横向溢出')
}
async function clearPrompt() {
  await button('编辑公告').click()
  await button('清空公告', dialog).click()
  const alert = page.getByRole('alertdialog')
  await expect(alert).toContainText('清空')
  return alert
}

async function boards() {
  for (const { name } of spec.projectOverview.shots) {
    const state = name.split('-P15-')[1]
    await open(state)
    if (state === 'default') {
      await expect(main).toContainText('创建于 2026-10-19')
      await expect(main).toContainText('16:42')
      await expect(main).toContainText('2026-12-28 星期一')
      await expect(main).toContainText('2026-12-27 星期日')
      for (const label of ['进行中需求', '活动缺陷', '未完成任务', '逾期 2']) await expect(main).toContainText(label)
    } else if (state === 'empty') {
      for (const text of ['暂无动态', '暂无描述', '暂无公告', '查看工作项']) await expect(main).toContainText(text)
      await expect(details()).toHaveCount(0)
    } else if (state === 'loading') {
      await expect(main).toContainText('正在加载项目概览')
    } else if (state === 'error' || state === 'network') {
      await expect(main).toContainText(state === 'network' ? '网络连接失败' : '项目概览加载失败')
      await expect(button('重试')).toBeVisible()
    } else if (state === 'permission') {
      await expect(main).toContainText('无权查看该项目')
      await expect(page.locator('body')).not.toContainText(model.project.name)
      await expect(main.locator('a[href="/pm/projects"]')).toBeVisible()
      assert.equal(model.memberReads, 0)
    } else if (state === 'readonly') {
      for (const edit of ['编辑概览', '编辑公告', '邀请']) await expect(button(edit)).toHaveCount(0)
      await expect(combo('项目状态')).toHaveCount(0)
      assert.equal(model.memberReads, 0)
    } else if (state === 'dense') {
      await expect(button('加载更多')).toBeVisible()
      await expect(main).toContainText('12016')
    } else if (state === 'long') {
      await expect(main).toContainText(model.project.announcement)
    } else if (state === 'dark') {
      await button('切换主题').click()
      await expect(page.locator('html')).toHaveClass(/dark/)
    } else if (state === 'edit' || state === 'invalid') {
      await button('编辑概览').click()
      await expect(dialog.getByLabel('项目名称')).toHaveValue(model.project.name)
      if (state === 'invalid') {
        await dialog.getByLabel('项目名称').fill('')
        await button('保存', dialog).click()
        await expect(dialog).toContainText('请填写项目名称')
        assert.equal(model.updates.length, 0)
      }
    } else if (state === 'announcement') {
      await button('编辑公告').click()
      await expect(dialog.getByLabel('公告内容')).toHaveValue('')
    } else if (state === 'clear') {
      await clearPrompt()
    } else if (state === 'invite') {
      await button('邀请').click()
      await expect(dialog.getByRole('radio')).toHaveCount(2)
    } else if (state === 'filtered') {
      await select('动态成员', '陈思远')
      await select('动态范围', '项目')
      await expect(details()).toHaveCount(0)
      await expect(main).toContainText('更新了项目状态')
    } else throw new Error('未覆盖画板 ' + name)
    await checkWidth()
    const image = await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled', caret: 'hide' })
    assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [2880, 1800])
    console.log('PASS', name)
    if (state === 'loading') model.release()
    if (state === 'error' || state === 'network') {
      model.state = 'default'
      await button('重试').click()
    }
    if (['error', 'network', 'loading'].includes(state)) await expect(main).toContainText(model.project.name)
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  await open('long')
  await checkWidth()
  await page.setViewportSize({ width: 1440, height: 900 })
  await open('member-error')
  await expect(button('重试')).toBeVisible()
  await expect(main).toContainText('更新了项目概览')
  model.state = 'default'
  await button('重试').click()
  await expect(main).toContainText('许星河')
  await page.goto('/pm/projects/invalid/overview')
  await expect(main).toContainText('项目地址无效')
  assert.deepEqual(errors, [])
  console.log('PASS UI2 画板、失败重试、成员局部故障、无效项目、1280 长文本')
}

async function editAndInvite() {
  await open()
  await button('收藏项目').click()
  await expect(button('取消收藏')).toBeVisible()
  model.user = { ...model.user, ...people[1] }
  await page.reload()
  await expect(button('收藏项目')).toBeVisible()
  model.user = { ...model.user, ...people[0] }
  await page.reload()
  await expect(button('取消收藏')).toBeVisible()
  await select('项目状态', '未开始')
  assert.deepEqual(model.updates, [{ status: 'planned' }])
  await button('编辑概览').click()
  const name = dialog.getByLabel('项目名称')
  await name.fill('   ')
  await button('保存', dialog).click()
  await expect(dialog).toContainText('请填写项目名称')
  assert.equal(model.updates.length, 1)
  const patch = { name: '跨集群交付', status: 'completed', description: '按计划完成发布。' }
  await name.fill(patch.name)
  await select('项目状态', '已完成', dialog)
  await dialog.getByLabel('项目描述').fill(patch.description)
  model.saveError = true
  await button('保存', dialog).click()
  await expect(page.locator('body')).toContainText('资料未保存，请重新提交')
  await expect(name).toHaveValue(patch.name)
  assert.deepEqual(model.updates.at(-1), patch)
  model.saveError = false
  await button('保存', dialog).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('[data-slot="breadcrumb"]')).toContainText(patch.name)
  await expect(main).toContainText(patch.description)
  await expect(combo('项目状态')).toContainText('已完成')

  const announcement = '回归时间 <周五下午四点>'
  await button('编辑公告').click()
  await dialog.getByLabel('公告内容').fill(announcement)
  await button('保存', dialog).click()
  await expect(main).toContainText(announcement)
  assert.deepEqual(model.updates.at(-1), { announcement })
  await page.reload()
  await expect(main).toContainText(patch.name)
  await expect(main).toContainText(announcement)
  const prompt = await clearPrompt()
  await button('取消', prompt).click()
  await expect(dialog.getByLabel('公告内容')).toHaveValue(announcement)
  assert.equal(model.updates.length, 4)
  await button('清空公告', dialog).click()
  await button('确认清空', prompt).click()
  await expect(main).toContainText('暂无公告')
  assert.deepEqual(model.updates.at(-1), { announcement: '' })

  model.searchError = true
  await button('邀请').click()
  await expect(dialog).toContainText('租户')
  await expect(button('确认加入', dialog)).toBeDisabled()
  await expect(button('成员加载失败，重试', dialog)).toBeVisible()
  model.searchError = false
  await button('成员加载失败，重试', dialog).click()
  await expect(dialog.getByRole('radio')).toHaveCount(2)
  await dialog.getByLabel('搜索成员').fill('没有此账号')
  await expect(dialog).toContainText('暂无可选成员')
  await dialog.getByLabel('搜索成员').fill('林晓雨')
  await expect(dialog.getByRole('radio')).toHaveCount(1)
  await dialog.getByRole('radio', { name: /林晓雨/ }).click()
  assert.equal(model.queries.at(-1), '林晓雨')
  await button('确认加入', dialog).click()
  await expect(dialog).toBeHidden()
  await expect(main).toContainText('林晓雨')
  assert.deepEqual(model.invites, [{ userIds: ['6'], tenantRole: 'member' }])
  assert.deepEqual(errors, [])
  console.log('PASS UI3 收藏、状态、编辑与重试、公告、清空确认、租户邀请')
}

async function activities() {
  await open('dense')
  const linksFor = count => model.project.activities.slice(0, count).filter(a => a.itemId).length
  await expect(details()).toHaveCount(linksFor(10))
  await button('加载更多').click()
  await expect(details()).toHaveCount(linksFor(20))
  await select('动态成员', '林小满')
  await select('动态范围', '项目')
  await expect(main).toContainText('没有匹配的动态')
  await button('重置筛选').click()
  await expect(details()).toHaveCount(linksFor(10))
  await select('动态范围', '工作项')
  await expect(details()).toHaveCount(10)
  await expect(main).not.toContainText('更新了项目概览')
  await details().first().click()
  await expect(page).toHaveURL(base + root + '/items/all?detail=2')
  await expect(dialog.locator('h1')).toContainText(items[1].title)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  for (const path of ['/items/all', '/items/requirement', '/items/bug', '/items/task', '/settings/members']) {
    await page.locator('[data-slot="sidebar-content"] a[href="' + overview + '"]').click()
    const link = main.locator('a[href="' + root + path + '"]')
    await link.click()
    await expect(page).toHaveURL(base + root + path)
    await expect(main.getByRole('table')).toBeVisible()
  }
  assert.deepEqual(errors, [])
  console.log('PASS UI4 动态分批、组合筛选、重置、工作项弹窗、统计及成员导航')
}

try {
  await mkdir(output, { recursive: true })
  browser = await chromium.launch(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: process.env.PM_BROWSER_CHANNEL || 'chrome' })
  page = await browser.newPage({
    baseURL: base, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', serviceWorkers: 'block',
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2,
  })
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(8000)
  await page.addInitScript(() => {
    localStorage.setItem('devops.session', 'pm-overview-fixture')
    localStorage.setItem('hfwas.auth.tenantId', '1')
    localStorage.setItem('hfwas.auth.tenantName', '研发中心')
    localStorage.setItem('hfwas.console.theme', 'light')
  })
  await page.route('**/*', mock)
  main = page.getByRole('main')
  dialog = page.getByRole('dialog')
  await boards()
  await editAndInvite()
  await activities()
} catch (error) {
  if (page) await page.screenshot({ path: output + '/failure.png' }).catch(() => {})
  throw error
} finally {
  model?.release?.()
  await browser?.close()
  await server?.close()
}
