// Run from frontend with node e2e/login.mjs. No credentials or backend required.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const origin = server.resolvedUrls.local[0]
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  })
  page.setDefaultTimeout(8000)
  const account = page.locator('#username')
  const password = page.locator('#password')
  const submit = page.locator('button[type=submit]')
  const alert = page.getByRole('alert')
  const requests = []
  let respond
  await page.route('**/api/user/auth/login', async (route) => {
    requests.push(route.request().postDataJSON())
    await respond(route)
  })
  const shot = async (state) => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: 'test-results/login/01-login-' + state + '.png', animations: 'disabled' })
  }
  async function layout() {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/login')
    await account.waitFor()
    await shot('default')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.reload()
    await account.waitFor()
    assert(await page.locator('html.dark').count())
    await shot('dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.reload()
    await page.setViewportSize({ width: 390, height: 844 })
    await account.waitFor()
    assert(await page.locator('aside').isHidden())
    await shot('mobile')
    await page.setViewportSize({ width: 1440, height: 900 })
    assert.equal((await account.boundingBox()).width, 360)
    assert.equal((await page.locator('aside').boundingBox()).width, 384)
  }
  async function validate() {
    await shot('empty')
    await submit.click()
    assert.equal(await alert.innerText(), '请输入账号')
    assert(await account.evaluate((el) => el === document.activeElement))
    await shot('invalid')
    await account.fill('研发协作组'.repeat(21))
    await submit.click()
    assert.match(await alert.innerText(), /100/)
    await shot('long')
    await account.fill('a'.repeat(100))
    await password.fill('  ')
    await submit.click()
    assert.equal(await alert.innerText(), '请输入密码')
    assert(await password.evaluate((el) => el === document.activeElement))
    assert.equal(requests.length, 0)
  }
  async function controls() {
    await account.fill('lin.xiaoyu')
    await password.fill('DemoOnly86')
    await page.getByLabel('显示密码').click()
    assert.equal(await password.getAttribute('type'), 'text')
    await shot('visible')
    await page.getByLabel('隐藏密码').click()
    assert.equal(await password.getAttribute('type'), 'password')
    for (const name of ['登录帮助', '忘记密码？']) {
      const trigger = page.getByRole('button', { name })
      await trigger.click()
      await page.getByRole('dialog').waitFor()
      if (name === '登录帮助') {
        assert(
          await page
            .locator('[data-slot="dialog-overlay"]')
            .evaluate((el) => el.classList.contains('bg-foreground/26')),
        )
        await shot('help')
        await page.keyboard.press('Escape')
      } else await page.getByText('知道了').click()
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      assert.equal(await page.locator('[data-slot="dialog-overlay"]').count(), 0)
      await page.waitForFunction((text) => document.activeElement.textContent === text, name)
    }
    assert.equal(await password.inputValue(), 'DemoOnly86')
    assert.equal(requests.length, 0)
  }
  async function authenticate() {
    await account.fill(' lin.xiaoyu ')
    await password.fill(' DemoOnly86 ')
    for (const [status, msg, state] of [
      [401, '账号或密码错误，请重试', 'error'],
      [403, '账号已停用，请联系管理员', 'forbidden'],
    ]) {
      let release
      const pending = new Promise((resolve) => {
        release = resolve
      })
      respond = async (route) => {
        await pending
        await route.fulfill({ status, json: { msg } })
      }
      const count = requests.length
      await password.press('Enter')
      await page.getByText('登录中…').waitFor()
      assert(await submit.isDisabled())
      await page.locator('form').evaluate((form) => form.requestSubmit())
      await shot('loading')
      release()
      await page.getByText(msg).waitFor()
      assert.equal(requests.length, count + 1)
      assert.deepEqual(requests.at(-1), { username: 'lin.xiaoyu', password: ' DemoOnly86 ' })
      await shot(state)
      await password.press('End')
      await password.press('Space')
      assert.equal(await alert.innerText(), '')
      await password.press('Backspace')
    }
  }
  async function redirect() {
    respond = (route) => route.fulfill({ json: { code: 0, data: { token: 'fixture' } } })
    for (const [next, target] of [
      ['/pm/projects?tab=1', '/pm/projects?tab=1'],
      ['//example.org', '/workbench'],
    ]) {
      await page.goto('/login?next=' + encodeURIComponent(next))
      await page.route(new URL(target, origin).href, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<main>登录成功</main>' }),
      )
      await account.fill('lin.xiaoyu')
      await password.fill('DemoOnly86')
      await submit.click()
      await page.waitForURL(new URL(target, origin).href)
      assert.equal(await page.evaluate(() => localStorage.getItem('devops.session')), 'fixture')
      await page.evaluate(() => localStorage.clear())
    }
  }
  for (const check of [layout, validate, controls, authenticate, redirect]) {
    await check()
    console.log(check.name, 'passed')
  }
} finally {
  await browser?.close()
  await server.close()
}
