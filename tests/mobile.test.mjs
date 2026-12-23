import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser?.close())

const demo = new URL('../offline/step-25.html', import.meta.url).href
const closeTo = (actual, expected, delta = 1) => assert.ok(Math.abs(actual - expected) <= delta,
  'Expected ' + actual + ' to be within ' + delta + ' of ' + expected)

async function fixture(t, markup, options = {}) {
  const page = await browser.newPage({ viewport: { width: 480, height: 760 }, ...options })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style>' + markup)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  return page
}

const handle = '[part=handle]'
const trigger = '[part=trigger]'

test('sheet follows a touch immediately, restores a cancelled drag and snaps after release', async t => {
  const page = await fixture(t, '<liquid-sheet snap="peek" style="--sheet-peek:140px;--sheet-half:380px;--sheet-full:700px">' +
    '<div style="height:800px">Scrollable content</div></liquid-sheet>', { hasTouch: true, isMobile: true })
  const sheet = page.locator('liquid-sheet')
  const grip = sheet.locator(handle)
  const start = await grip.boundingBox()
  const x = Math.round(start.x + start.width / 2), y = Math.round(start.y + start.height / 2)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, dy) => cdp.send('Input.dispatchTouchEvent', { type,
    touchPoints: dy === undefined ? [] : [{ x, y: y + dy, id: 1 }] })
  await touch('touchStart', 0)
  await touch('touchMove', -90)
  closeTo((await sheet.boundingBox()).height, 230)
  await touch('touchCancel')
  await page.waitForFunction(() => document.querySelector('liquid-sheet').offsetHeight === 140 &&
    !document.querySelector('liquid-sheet').style.getPropertyValue('--drag-height'))
  await touch('touchStart', 0)
  await touch('touchMove', -175)
  closeTo((await sheet.boundingBox()).height, 315)
  await touch('touchEnd')
  assert.equal(await sheet.getAttribute('snap'), 'half')
  await page.waitForFunction(() => document.querySelector('liquid-sheet').offsetHeight === 380)
  assert.equal(await grip.getAttribute('aria-valuenow'), '2')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await grip.press('End')
  closeTo((await sheet.boundingBox()).height, 700)
  await grip.press('Home')
  closeTo((await sheet.boundingBox()).height, 140)
})

test('Dock grows from fixed layout centres and makes room on both sides', async t => {
  const page = await fixture(t, '<liquid-dock style="margin:80px 38px"><button>A</button><button>B</button>' +
    '<button disabled>C</button><button>D</button><button>E</button></liquid-dock>')
  const dock = page.locator('liquid-dock')
  const buttons = dock.locator('button')
  const geometry = () => buttons.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()))
  const base = await geometry()
  const { x, y, width, height } = base[2]
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.waitForTimeout(220)
  const expanded = await geometry()
  assert.ok(expanded[2].width > width * 1.35)
  assert.ok(expanded[1].left < base[1].left - 5)
  assert.ok(expanded[3].right > base[3].right + 5)
  assert.ok(expanded.every((rect, index) => index === 0 || rect.left > expanded[index - 1].right + 3))
  await page.mouse.move(x + width / 2 + .25, y + height / 2 - 1)
  closeTo((await geometry())[2].width, expanded[2].width)
  await page.mouse.move(1, 1)
  await page.waitForFunction(() => !document.querySelector('liquid-dock').shadowRoot.getAnimations().length)
  closeTo((await geometry())[2].width, width)
  await buttons.nth(1).press('ArrowRight')
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'D')
})

test('FAB actions open and close from the trigger and restore keyboard focus', async t => {
  const page = await fixture(t, '<button id="outside">Outside</button><liquid-fab style="margin:170px 100px">' +
    '<button slot="action">Save</button><button slot="action">Route</button><button slot="action">Done</button></liquid-fab>')
  const fab = page.locator('liquid-fab')
  const button = fab.locator(trigger)
  const actions = fab.locator('[part=action]')
  const middle = actions.nth(1)
  const origin = await button.boundingBox()
  const home = origin.y + origin.height / 2
  await button.press('Enter')
  assert.equal(await button.getAttribute('aria-expanded'), 'true')
  await middle.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
  const end = await middle.boundingBox()
  assert.ok(home - (end.y + end.height / 2) >= 60)
  await button.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Save')
  const retreat = await middle.evaluate(el => {
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }))
    const motion = el.getAnimations().find(a => a.transitionProperty === 'transform')
    if (!motion) return null
    motion.pause()
    motion.currentTime = 170
    const box = el.getBoundingClientRect()
    motion.play()
    return box.y + box.height / 2
  })
  assert.ok(retreat > end.y + end.height / 2 && retreat < home)
  assert.equal(await button.getAttribute('aria-expanded'), 'false')
  assert.equal(await button.evaluate(el => el === el.getRootNode().activeElement), true)
  await button.press('Enter')
  await middle.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
  closeTo((await middle.boundingBox()).y, end.y)
  await page.locator('#outside').click()
  await middle.waitFor({ state: 'hidden' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button.press('Enter')
  assert.equal(await middle.evaluate(el => el.getAnimations().length), 0)
  await fab.getByRole('button', { name: 'Save' }).press('Enter')
  assert.equal(await fab.getAttribute('open'), null)
})

test('offline phone and desktop layouts render on one WebGL2 context', async t => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    window.glCanvases = new Set()
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      if (kind === 'webgl2') window.glCanvases.add(this)
      return getContext.call(this, kind, ...args)
    }
  })
  await page.goto(demo)
  const fab = page.locator('liquid-fab[data-painted]')
  const sheet = page.locator('liquid-sheet[data-painted]')
  await page.locator('liquid-dock [part=rail][data-painted]').waitFor()
  await fab.waitFor()
  for (const [width, height] of [[1366, 900], [390, 844], [320, 568], [568, 320]]) {
    await page.setViewportSize({ width, height })
    await fab.locator(trigger).click()
    await fab.evaluate(el => Promise.all(el.shadowRoot.getAnimations().map(animation => animation.finished)))
    assert.ok(await fab.evaluate(el => [...el.shadowRoot.querySelectorAll('[part=action]')].every(action => {
      const { left, right, top, bottom } = action.getBoundingClientRect()
      return left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight
    })))
    assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth,
      document.documentElement.scrollHeight, window.glCanvases.size]), [width, height, 1])
    await fab.getByRole('button', { name: '打开路线面板' }).click()
    await sheet.waitFor()
    await sheet.evaluate(el => el.getAnimations().at(-1)?.finished)
    closeTo((await sheet.boundingBox()).height, Math.min(164, height * .51))
    await sheet.getByRole('button', { name: '半开' }).click()
    closeTo((await sheet.boundingBox()).height, height * .55)
    await sheet.getByRole('button', { name: '关闭路线面板' }).click()
  }
  assert.deepEqual(errors, [])
})

test('sheet reverses from its current frame and FAB press stays circular', async t => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  t.after(() => page.close())
  await page.goto(demo)
  const show = page.locator('#show')
  const sheet = page.locator('#sheet')
  await show.evaluate(el => el.click())
  const opening = await sheet.evaluate(el => {
    const animation = el.getAnimations().at(-1)
    animation.pause()
    animation.currentTime = 140
    return { opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform }
  })
  const closingStart = await sheet.evaluate(el => {
    const before = { opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform }
    el.ownerDocument.querySelector('#show').click()
    const animation = el.getAnimations().at(-1)
    animation.pause()
    animation.currentTime = 0
    return { ...before, opacity: getComputedStyle(el).opacity,
      transform: getComputedStyle(el).transform, duration: animation.effect.getTiming().duration }
  })
  assert.equal(closingStart.duration, 230)
  closeTo(Number(closingStart.opacity), Number(opening.opacity), .015)
  assert.equal(closingStart.transform, opening.transform)
  const reversed = await sheet.evaluate(el => {
    const closing = el.getAnimations().at(-1)
    closing.currentTime = 90
    const closingFrame = { opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform }
    el.ownerDocument.querySelector('#show').click()
    const animation = el.getAnimations().at(-1)
    animation.pause()
    animation.currentTime = 0
    const openingFrame = { opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform }
    return { closingFrame, openingFrame, duration: animation.effect.getTiming().duration }
  })
  assert.equal(reversed.duration, 360)
  closeTo(Number(reversed.openingFrame.opacity), Number(reversed.closingFrame.opacity), .015)
  assert.equal(reversed.openingFrame.transform, reversed.closingFrame.transform)
  await sheet.evaluate(el => { const animation = el.getAnimations().at(-1); animation.play(); return animation.finished })
  assert.equal(await sheet.evaluate(el => el.hidden), false)
  await show.evaluate(el => el.click())
  await page.waitForFunction(() => document.querySelector('#sheet').hidden)

  const action = page.locator('liquid-fab [slot=action]').first()
  await page.locator('liquid-fab [part=trigger]').click()
  await action.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
  const actionStyle = await action.evaluate(el => ({ background: getComputedStyle(el).backgroundColor,
    radius: getComputedStyle(el).borderTopLeftRadius,
    activeRule: el.closest('liquid-fab').shadowRoot.querySelector('style').textContent.includes('::slotted([slot=action]:active) {background:transparent}') }))
  assert.equal(actionStyle.background, 'rgba(0, 0, 0, 0)')
  assert.equal(actionStyle.radius, '50%')
  assert.equal(actionStyle.activeRule, true)
})
