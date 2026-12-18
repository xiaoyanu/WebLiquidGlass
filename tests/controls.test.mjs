import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

async function setup(t, html) {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.setContent(html)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  return page
}

test('glass button works with keyboard and suppresses disabled clicks', async (t) => {
  const page = await setup(t, '<liquid-button onclick="this.textContent=123">保存</liquid-button>')
  const button = page.getByRole('button', { name: '保存' })
  assert.equal(await button.count(), 1)
  await button.press('Enter')
  assert.equal(await page.locator('liquid-button').textContent(), '123')
  await page.locator('liquid-button').evaluate((el) => {
    el.disabled = true
    el.textContent = '保存'
    el.click()
  })
  assert.equal(await button.isDisabled(), true)
})

test('switch synchronizes checked, accessibility and bubbling change events', async (t) => {
  const page = await setup(t, '<liquid-switch checked aria-label="通知"></liquid-switch>')
  const toggle = page.getByRole('switch', { name: '通知' })
  assert.equal(await toggle.count(), 1)
  assert.equal(await toggle.isChecked(), true)
  await page.evaluate(() =>
    document.addEventListener('change', (event) => (document.title += event.target.checked)),
  )
  await toggle.press('Space')
  assert.equal(await toggle.isChecked(), false)
  await page.locator('liquid-switch').evaluate((el) => el.click())
  assert.equal(await toggle.isChecked(), true)
  assert.equal(await page.title(), 'falsetrue')
  await page.locator('liquid-switch').evaluate((el) => {
    el.checked = false
    el.disabled = true
    el.click()
  })
  assert.equal(await toggle.isDisabled(), true)
  assert.equal(await toggle.isChecked(), false)
  assert.equal(await page.title(), 'falsetrue')
})

test('icon and busy buttons keep their size, name and explicit disabled state', async (t) => {
  const page = await setup(
    t,
    '<liquid-button icon-only aria-label="收藏" aria-pressed="false" onclick="document.title+=1">♡</liquid-button>',
  )
  const host = page.locator('liquid-button'),
    button = page.getByRole('button', { name: '收藏' })
  const original = await host.boundingBox()
  assert.equal(original.width, original.height)
  await host.evaluate((el) => {
    el.loading = true
    el.click()
  })
  assert.equal(await button.getAttribute('aria-busy'), 'true')
  assert.equal(await button.isDisabled(), true)
  assert.deepEqual(await host.boundingBox(), original)
  assert.equal(await page.title(), '')
  await host.evaluate((el) => {
    el.disabled = true
    el.loading = false
    el.click()
  })
  assert.equal(await button.isDisabled(), true)
  await host.evaluate((el) => {
    el.disabled = false
    el.setAttribute('aria-pressed', 'true')
  })
  assert.equal(await button.getAttribute('aria-pressed'), 'true')
  await button.press('Space')
  assert.equal(await page.title(), '1')
})

test('a switch drag commits exactly once, ignores a short return and supports RTL and cancellation', async (t) => {
  const page = await setup(
    t,
    '<liquid-switch style="margin:60px;width:80px;height:40px" aria-label="开关"></liquid-switch>',
  )
  const host = page.locator('liquid-switch'),
    toggle = page.getByRole('switch')
  await page.evaluate(() => {
    for (const type of ['input', 'change'])
      document.addEventListener(type, (e) => (document.title += type + Number(e.target.checked)))
  })
  const { x, y } = await host.boundingBox()
  const drag = async (a, b) => {
    await page.mouse.move(x + a, y + 20)
    await page.mouse.down()
    await page.mouse.move(x + b, y + 20, { steps: 4 })
  }
  await drag(20, 30)
  await page.mouse.up()
  assert.equal(await page.title(), '')
  await drag(20, 95)
  await page.mouse.up()
  assert.equal(await page.title(), 'input1change1')
  await drag(60, 10)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await toggle.isChecked(), true)
  await host.evaluate((el) => (el.dir = 'rtl'))
  await drag(20, 60)
  await page.mouse.up()
  assert.equal(await page.title(), 'input1change1input0change0')
  await toggle.click()
  assert.equal(await toggle.isChecked(), true)
})

test('early property assignments survive custom element registration', async (t) => {
  const page = await setup(t, `
    <liquid-switch></liquid-switch><liquid-button>保存</liquid-button>
    <script>
      document.querySelector('liquid-switch').checked = true
      document.querySelector('liquid-switch').flick = true
      document.querySelector('liquid-button').loading = true
    </script>`)
  const toggle = page.getByRole('switch')
  assert.equal(await toggle.isChecked(), true)
  assert.equal(await page.locator('liquid-switch').getAttribute('flick'), '')
  assert.equal(await page.getByRole('button').isDisabled(), true)
  await toggle.click()
  assert.equal(await page.locator('liquid-switch').evaluate((el) => el.checked), false)
})

test('a switch flick uses recent velocity, respects RTL and expires while held', async (t) => {
  const page = await setup(t, '<liquid-switch flick style="margin:60px"></liquid-switch>')
  const host = page.locator('liquid-switch')
  const { x, y } = await host.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  // Give the browser exact sample times so the test is independent of GPU and CI speed.
  let time = Date.now() / 1000
  for (const rtl of [false, true]) {
    const point = (type, offset, ms) =>
      cdp.send('Input.dispatchMouseEvent', {
        type,
        x: x + (rtl ? 42 - offset : 22 + offset),
        y: y + 14,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
        timestamp: time + ms / 1000,
      })
    for (const duration of [140, 75, 55]) {
      await host.evaluate((el, rtl) => {
        el.dir = rtl ? 'rtl' : 'ltr'
        el.checked = false
      }, rtl)
      await point('mousePressed', 0, 0)
      await point('mouseMoved', 7, 20)
      await point('mouseReleased', 7, duration)
      assert.equal(await host.evaluate((el) => el.checked), duration === 55)
      time += 0.2
    }
    await point('mousePressed', 20, 0)
    await point('mouseMoved', 14, 20)
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await point('mouseReleased', 14, 30)
    assert.equal(await host.evaluate((el) => el.checked), true)
    time += 0.2
  }
})

test('switch commits the release coordinate, including a last-moment reversal in RTL', async (t) => {
  const page = await setup(t, '<liquid-switch style="margin:60px"></liquid-switch>')
  const host = page.locator('liquid-switch')
  const { x, y } = await host.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  await page.evaluate(() => {
    for (const type of ['input', 'change'])
      document.addEventListener(type, () => (document.title += type))
  })
  for (const rtl of [false, true]) {
    const point = (type, offset) =>
      cdp.send('Input.dispatchMouseEvent', {
        type, x: x + (rtl ? 42 - offset : 22 + offset), y: y + 14, button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
      })
    for (const [move, up] of [[6, 17], [17, 6]]) {
      await host.evaluate((el, rtl) => {
        el.dir = rtl ? 'rtl' : 'ltr'
        el.checked = false
        document.title = ''
      }, rtl)
      await point('mousePressed', 0)
      await point('mouseMoved', move)
      await point('mouseReleased', up)
      assert.equal(await host.evaluate((el) => el.checked), up > 10)
      assert.equal(await page.title(), up > 10 ? 'inputchange' : '')
    }
  }
})
