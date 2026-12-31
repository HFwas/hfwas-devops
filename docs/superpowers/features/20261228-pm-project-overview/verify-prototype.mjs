// node docs/superpowers/features/20261228-pm-project-overview/verify-prototype.mjs
// PM_CAPTURE=0 runs the same checks without writing the frozen boards.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../../../frontend/package.json', import.meta.url))
const { chromium, expect } = require('@playwright/test')
const dir = new URL('../../../product/06-prototype/pm/', import.meta.url)
const spec = JSON.parse(await readFile(new URL('prototype-spec.json', dir), 'utf8'))
const { shots } = spec.projectOverview
const { hash, states } = spec.pages.find(p => p.id === 'P15')
assert.deepEqual(shots.map(s => s.name.split('-P15-')[1]), states)
const base = new URL('index.html', dir).href
const browser = await chromium.launch(process.env.CHROMIUM_PATH
  ? { executablePath: process.env.CHROMIUM_PATH }
  : { channel: process.env.PM_BROWSER_CHANNEL || 'chrome' })

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'zh-CN',
  })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => {
    if (/^https?:/.test(req.url())) errors.push('原型发出网络请求 ' + req.url())
  })
  const overview = page.locator('.po-page')
  const dialog = page.locator('dialog[open]')
  const button = name => page.getByRole('button', { name, exact: true })
  const actor = overview.getByLabel('动态成员')
  const scope = overview.getByLabel('动态范围')
  const status = overview.getByLabel('项目状态')
  const itemLinks = overview.locator('a[href*="detail="]')

  async function open(query = '') {
    // Each board starts with a new document, including the in-memory sample data.
    await page.goto('about:blank')
    await page.goto(base + hash + '?capture=1' + (query ? '&' + query : ''))
    await expect(overview).toBeVisible()
    await expect(dialog).toHaveCount(query.includes('overlay=') ? 1 : 0)
    await page.evaluate(() => document.fonts.ready)
  }

  async function checkWidth() {
    for (const selector of ['.main', '.po-page']) {
      const overflow = await page.locator(selector).evaluate(el => el.scrollWidth - el.clientWidth)
      assert.ok(overflow <= 1, `${page.url()}  ${selector} 横向溢出 ${overflow}px`)
    }
  }

  for (const { name, query } of shots) {
    await open(query)
    await checkWidth()
    const params = new URLSearchParams(query)
    switch (params.get('state')) {
      case 'empty':
        for (const text of ['暂无描述', '暂无公告', /暂无(?:项目)?动态/, /暂无(?:租户)?成员/]) {
          await expect(overview).toContainText(text)
        }
        break
      case 'loading':
        await expect(overview).toContainText('正在加载项目概览')
        break
      case 'error':
      case 'network':
        await expect(overview).toContainText(params.get('state') === 'network' ? '网络连接失败' : '加载失败')
        await expect(overview.getByText('重试', { exact: true })).toBeVisible()
        break
      case 'permission':
        await expect(overview).toContainText('无权查看')
        await expect(overview).not.toContainText('租户内可见')
        await expect(page.locator('.app')).not.toContainText('云原生交付平台')
        await expect(page.locator('.sidebar .count')).toHaveCount(0)
        break
      case 'readonly':
        await expect(overview).toContainText('无权查看租户成员')
        for (const name of ['编辑概览', '编辑公告', '邀请']) await expect(button(name)).toHaveCount(0)
        break
      case 'dense':
        await expect(button('加载更多')).toBeVisible()
        break
      case 'invalid':
        await expect(dialog).toContainText(/必填|不能为空|请输入|请填写/)
        break
    }
    if (params.has('actor')) {
      await expect(actor).toHaveValue(params.get('actor'))
      await expect(scope).toHaveValue(params.get('scope'))
      await expect(itemLinks).toHaveCount(0)
    }
    if (params.has('theme')) await expect(page.locator('html')).toHaveClass(/dark/)
    if (process.env.PM_CAPTURE !== '0') {
      const path = fileURLToPath(new URL('shots/' + name + '.png', dir))
      await page.screenshot({ path, animations: 'disabled', caret: 'hide' })
    }
    console.log('PASS', name)
  }

  await page.goto(base + '#/overview')
  await page.locator('.main a[data-go^="#/project-overview"]').first().click()
  await expect(overview).toBeVisible()
  await expect(page.locator('.sidebar .nav-item.active')).toHaveText('概览')
  await expect(status).toHaveValue('active')
  await button('收藏项目').click()
  await expect(overview.getByRole('button', { name: /取消收藏/ }).or(overview.locator('[aria-pressed="true"]')).first()).toBeVisible()
  await status.selectOption('planned')
  await expect(status).toHaveValue('planned')
  await button('编辑概览').click()
  const projectName = dialog.getByLabel('项目名称')
  await projectName.fill('')
  await button('保存').click()
  await expect(dialog).toBeVisible()
  await projectName.fill('迭代计划验收')
  await button('保存').click()
  await expect(dialog).toHaveCount(0)
  await expect(overview).toContainText('迭代计划验收')

  await button('编辑公告').click()
  const announcement = '周三验收 <交付平台>'
  await dialog.getByLabel('公告内容').fill(announcement)
  await button('保存').click()
  await expect(overview).toContainText(announcement)
  await button('编辑公告').click()
  await button('清空公告').click()
  await expect(button('确认清空')).toBeVisible()
  await button('确认清空').click()
  await expect(overview).toContainText('暂无公告')
  await expect(overview).not.toContainText(announcement)

  await button('邀请').click()
  await expect(dialog).toContainText('租户')
  await dialog.getByLabel('搜索成员').fill('林晓雨')
  await dialog.getByText('林晓雨', { exact: false }).first().click()
  await button('确认加入').click()
  await expect(dialog).toHaveCount(0)
  await expect(overview).toContainText('林晓雨')
  await button('编辑概览').click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await open('state=dense')
  const before = await overview.innerText()
  await button('加载更多').click()
  await expect.poll(async () => (await overview.innerText()).length).toBeGreaterThan(before.length)
  await open()
  await expect(itemLinks.first()).toBeVisible()
  await actor.selectOption('1')
  await scope.selectOption('project')
  await expect(scope).toHaveValue('project')
  await expect(actor).toHaveValue('1')
  await expect(itemLinks).toHaveCount(0)
  await expect(overview).not.toContainText('暂无动态')

  for (const [link, target] of [
    [itemLinks.first(), /#\/workbench\?.*detail=\d+/],
    [overview.getByText('查看更多', { exact: true }), /#\/workbench(?:\?|$)/],
    [overview.locator('a[href^="#/settings/members"]'), /#\/settings\/members/],
  ]) {
    await open()
    await link.click()
    await expect(page).toHaveURL(target)
    await expect(overview).toHaveCount(0)
  }
  await page.locator('.sidebar a[href^="#/project-overview"]').click()
  await expect(overview).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 900 })
  await open('state=long')
  await checkWidth()
  assert.deepEqual(errors, [])
  console.log('PASS P15 导航、编辑、收藏、公告、邀请、动态筛选与加载、1280 长文本')
} finally {
  await browser.close()
}
