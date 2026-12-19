import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const accordion = `<liquid-accordion>
  <liquid-accordion-item value="lake"><span slot="label">湖泊</span>
    <a href="#lake">查看湖泊</a><p>湖面映出远处的山脊。</p>
  </liquid-accordion-item>
  <liquid-accordion-item value="hill" disabled><span slot="label">山丘</span>雾</liquid-accordion-item>
  <liquid-accordion-item value="ridge"><span slot="label">山脊</span>日落</liquid-accordion-item>
</liquid-accordion>`
const carousel = `<liquid-carousel aria-label="照片" index="1">
  <div>湖泊</div><div>山丘</div><div>山脊</div>
</liquid-carousel>`

async function setup(t, html, options = {}) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 760 }, reducedMotion: 'reduce', ...options })
  page.setDefaultTimeout(5000)
  if (html) {
    await page.setContent(`<style>liquid-carousel > div {height:160px}</style>${html}`)
    await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
    await page.evaluate(() => {
      window.changes = []
      document.addEventListener('change', e => changes.push(e.target.value ?? e.target.index))
    })
  }
  return page
}

test('accordion keeps one card open, skips disabled pills and returns focus on Escape', async t => {
  const page = await setup(t, accordion)
  const group = page.locator('liquid-accordion')
  const lake = page.getByRole('button', { name: '湖泊' })
  const ridge = page.getByRole('button', { name: '山脊' })
  assert.equal(await lake.count(), 1)
  assert.equal(await lake.getAttribute('aria-expanded'), 'false')
  assert.equal(await page.getByRole('link').count(), 0)
  await lake.press('ArrowDown')
  assert.ok(await ridge.evaluate(el => el.matches(':focus')))
  await ridge.press('Enter')
  assert.equal(await group.evaluate(el => el.value), 'ridge')
  await lake.click()
  assert.equal(await ridge.getAttribute('aria-expanded'), 'false')
  assert.equal(await lake.getAttribute('aria-expanded'), 'true')
  await page.getByRole('link').press('Escape')
  assert.ok(await lake.evaluate(el => el.matches(':focus')))
  assert.equal(await group.evaluate(el => el.value), '')
  await group.evaluate(el => (el.value = 'lake'))
  assert.equal(await page.getByRole('region', { name: '湖泊' }).count(), 1)
  assert.deepEqual(await page.evaluate(() => changes), ['ridge', 'lake', ''])
  await group.locator('[value=lake]').evaluate(el => el.remove())
  assert.equal(await group.evaluate(el => el.value), '')
})

test('carousel centers a neighbour, clamps updates, follows RTL and reflows after removal', async t => {
  const page = await setup(t, carousel)
  const host = page.locator('liquid-carousel')
  assert.equal(await host.evaluate(el => el.index), 1)
  const centered = () => host.evaluate(el => {
    const mid = node => {
      const box = node.getBoundingClientRect()
      return box.x + box.width / 2
    }
    return Math.abs(mid(el) - mid(el.children[el.index])) < 1
  })
  assert.ok(await centered())
  await host.press('ArrowRight')
  assert.equal(await host.evaluate(el => el.index), 2)
  assert.ok(await centered())
  await host.evaluate(el => (el.dir = 'rtl'))
  await host.press('ArrowRight')
  assert.equal(await host.evaluate(el => el.index), 1)
  await page.getByRole('button', { name: '第 1 张' }).click()
  assert.ok(await centered())
  await host.evaluate(el => (el.index = 30))
  assert.equal(await host.evaluate(el => el.index), 2)
  await host.evaluate(el => el.lastElementChild.remove())
  await page.setViewportSize({ width: 320, height: 580 })
  await page.waitForFunction(() => {
    const el = document.querySelector('liquid-carousel')
    const slide = el.lastElementChild.getBoundingClientRect()
    return el.index === 1 && Math.abs(slide.x + slide.width / 2 - innerWidth / 2) < 1
  })
  assert.ok(await centered())
  assert.deepEqual(await page.evaluate(() => changes), [2, 1, 0])
})

test('carousel drags continuously, cancels without a change and commits once on release', async t => {
  const page = await setup(t, carousel)
  const host = page.locator('liquid-carousel')
  const { x, y, width } = await host.boundingBox()
  const current = host.locator(':scope > div').nth(1)
  const start = await current.boundingBox()
  const middle = x + width / 2
  await page.mouse.move(middle, y + 60)
  await page.mouse.down()
  await page.mouse.move(middle - 105, y + 60, { steps: 5 })
  const moving = await current.boundingBox()
  assert.ok(moving.x < start.x - 60 && moving.width < start.width)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await current.boundingBox(), start)
  assert.deepEqual(await page.evaluate(() => changes), [])
  await page.mouse.move(middle, y + 55)
  await page.mouse.down()
  await page.mouse.move(middle - 145, y + 56, { steps: 5 })
  await page.mouse.up()
  assert.equal(await host.evaluate(el => el.index), 2)
  assert.deepEqual(await page.evaluate(() => changes), [2])
})

test('Step 14 keeps keyboard activation on the focused photo and handles its arrow keys', async t => {
  const page = await setup(t, '', { reducedMotion: 'reduce' })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  const firstSelected = host.locator('button.photo').nth(1)
  await firstSelected.focus()
  await firstSelected.press('ArrowRight')
  assert.equal(await host.evaluate(el => el.index), 2)
  await host.locator('button.photo').nth(2).focus()
  await host.locator('button.photo').nth(2).press('ArrowLeft')
  assert.equal(await host.evaluate(el => el.index), 1)
  await firstSelected.focus()
  await firstSelected.press('Enter')
  assert.equal(await page.locator('#detail').isHidden(), false)
  assert.equal(await host.evaluate(el => el.index), 1)
})

test('Step 14 selects a neighbouring photo before opening its detail view', async t => {
  const page = await setup(t, '', { reducedMotion: 'reduce' })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  const neighbour = host.locator('button.photo').nth(2)
  const clickPhoto = locator => locator.evaluate(el => {
    const box = el.getBoundingClientRect()
    el.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      composed: true,
      detail: 1,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }))
  })
  await clickPhoto(neighbour)
  assert.equal(await host.evaluate(el => el.index), 2)
  assert.equal(await page.locator('#detail').isHidden(), true)
  await clickPhoto(neighbour)
  assert.equal(await page.locator('#detail').isHidden(), false)
})

test('Step 14 cancels touch swipes without opening details and commits the next slide cleanly', async t => {
  const page = await setup(t, '', {
    reducedMotion: 'reduce',
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 740 },
  })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  const viewport = await host.locator('[part=viewport]').boundingBox()
  const original = await host.evaluate(el => el.index)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: x === undefined ? [] : [{ x, y: viewport.y + 75, id: 1 }],
  })
  await touch('touchStart', 285)
  for (const x of [245, 208, 140]) await touch('touchMove', x)
  await touch('touchCancel')
  assert.equal(await host.evaluate(el => el.index), original)
  assert.equal(await page.locator('#detail').isHidden(), true)
  await touch('touchStart', 285)
  for (const x of [245, 208, 140, 93, 70, 69]) await touch('touchMove', x)
  await touch('touchEnd')
  assert.equal(await host.evaluate(el => el.index), original + 1)
  assert.equal(await page.locator('#detail').isHidden(), true)
  assert.equal(await page.locator('button.photo:focus-visible').count(), 0)
})

test('Step 14 exposes each photo title once and downloads the original JPEG', async t => {
  const page = await setup(t, '', { reducedMotion: 'reduce' })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  assert.equal(await page.getByRole('button', { name: '日暮群峰', exact: true }).count(), 1)
  const photo = page.locator('button.photo').nth(1)
  await photo.click()
  await page.getByRole('button', { name: '照片信息' }).click()
  const downloadLink = page.getByRole('link', { name: /下载原图/ })
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    downloadLink.click(),
  ])
  assert.equal(download.suggestedFilename(), '日暮群峰.jpg')
  const stream = await download.createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  const data = Buffer.concat(chunks)
  assert.ok(data.length > 1000)
  assert.deepEqual([...data.subarray(0, 2)], [0xff, 0xd8])
  assert.deepEqual([...data.subarray(-2)], [0xff, 0xd9])
})

test('the stage follows a reversing accordion morph and paints the carousel controls', async t => {
  const page = await setup(t, `<liquid-glass-stage>${accordion}${carousel}</liquid-glass-stage>`,
    { reducedMotion: 'no-preference' })
  const stage = page.locator('liquid-glass-stage')
  await stage.evaluate(el => {
    const canvas = document.createElement('canvas')
    const pen = canvas.getContext('2d')
    pen.fillStyle = '#638dba'
    pen.fillRect(0, 0, canvas.width, canvas.height)
    el.source = canvas
  })
  const item = page.locator('liquid-accordion-item').first()
  assert.equal(await item.evaluate(el => !!el.shadowRoot), true)
  await item.locator('button').click()
  await page.waitForFunction(() => {
    const item = document.querySelector('liquid-accordion-item')
    return item.offsetWidth > 145 && item.offsetHeight > 60
  })
  await item.locator('button').press('Escape')
  await page.waitForFunction(() => document.querySelector('liquid-accordion-item').offsetHeight === 56)
  assert.ok((await item.boundingBox()).width < 145)
  assert.equal(await item.getAttribute('data-painted'), '')
  assert.equal(await page.locator('liquid-carousel [part=controls]').getAttribute('data-painted'), '')
  assert.equal(await stage.locator('canvas').count(), 1)
  await stage.evaluate(el => (el.source = null))
  await page.waitForFunction(() => !document.querySelector('liquid-accordion-item').hasAttribute('data-painted'))
  await page.getByRole('button', { name: '第 3 张' }).click()
  assert.equal(await page.locator('liquid-carousel').evaluate(el => el.index), 2)
})

test('Step 14 offline swipes a photo, opens its details and returns to the same slide', async t => {
  const page = await setup(t, '', { isMobile: true, hasTouch: true, viewport: { width: 360, height: 740 } })
  const failures = []
  page.on('pageerror', e => failures.push(e.message))
  page.on('requestfailed', req => failures.push(req.url().slice(0, 60)))
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  await host.locator('[part=controls][data-painted]').waitFor()
  const index = await host.evaluate(el => el.index)
  const box = await host.locator('[part=viewport]').boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: x ? [{ x, y: box.y + 75, id: 1 }] : [],
  })
  await touch('touchStart', 285)
  for (const x of [245, 208, 140, 93, 70, 69]) await touch('touchMove', x)
  await touch('touchEnd')
  assert.equal(await host.evaluate(el => el.index), index + 1)
  const selected = host.locator('button.photo').nth(index + 1)
  await selected.tap()
  await page.getByRole('button', { name: '照片信息' }).tap()
  const info = page.getByRole('region', { name: '照片信息' })
  assert.equal(await info.count(), 1)
  assert.match(await page.locator('#size').innerText(), /\d+ × \d+/)
  await page.keyboard.press('Escape')
  assert.equal(await info.count(), 0)
  await page.keyboard.press('Escape')
  assert.equal(await host.evaluate(el => el.index), index + 1)
  assert.ok(await selected.evaluate(el => el === document.activeElement))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
  assert.deepEqual(failures, [])
})

test('Step 14 clears the carousel glass after a normal-motion forward transition', async t => {
  const page = await setup(t, '', {
    reducedMotion: 'no-preference',
    isMobile: false,
    viewport: { width: 900, height: 760 },
  })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  const controls = host.locator('[part=controls]')
  await host.locator('[part=controls][data-painted]').waitFor()
  await host.locator('button.photo').nth(1).click()
  await page.locator('#detail:not([hidden])').waitFor()
  await page.waitForTimeout(700)
  assert.equal(await controls.getAttribute('data-painted'), null)
  await page.locator('#back').evaluate(el => el.click())
  await page.locator('#gallery:not([hidden])').waitFor()
  await page.waitForTimeout(700)
  assert.equal(await page.locator('#detail liquid-accordion-item').first().getAttribute('data-painted'), null)
})

test('Step 14 accepts a quick return after the detail view appears', async t => {
  const page = await setup(t, '', {
    reducedMotion: 'no-preference',
    isMobile: false,
    viewport: { width: 900, height: 760 },
  })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  await host.locator('[part=controls][data-painted]').waitFor()
  await host.locator('button.photo').nth(1).click()
  assert.equal(await page.locator('#gallery').evaluate(el => el.inert), true)
  await page.waitForFunction(() => {
    const detail = document.querySelector('#detail')
    if (detail?.hidden) return false
    document.querySelector('#back').click()
    return true
  }, undefined, { polling: 'raf' })
  assert.equal(await page.locator('#detail').evaluate(el => el.inert), true)
  await page.waitForTimeout(900)
  assert.equal(await page.locator('#gallery').isHidden(), false)
  assert.equal(await page.locator('#detail').isHidden(), true)
})

test('Step 14 accepts Escape during a transition and restores the selected photo focus', async t => {
  const page = await setup(t, '', {
    reducedMotion: 'no-preference',
    isMobile: false,
    viewport: { width: 900, height: 760 },
  })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  const selected = host.locator('button.photo').nth(1)
  await host.locator('[part=controls][data-painted]').waitFor()
  await selected.click()
  await page.waitForFunction(() => {
    const detail = document.querySelector('#detail')
    if (detail?.hidden) return false
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return true
  }, undefined, { polling: 'raf' })
  await page.waitForTimeout(900)
  assert.equal(await page.locator('#gallery').isHidden(), false)
  assert.equal(await page.locator('#detail').isHidden(), true)
  assert.ok(await selected.evaluate(el => el === document.activeElement))
})

test('Step 14 animates a return even after the hidden carousel loses its painted marker', async t => {
  const page = await setup(t, '', {
    reducedMotion: 'no-preference',
    isMobile: false,
    viewport: { width: 900, height: 760 },
  })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  await host.locator('[part=controls][data-painted]').waitFor()
  await host.locator('button.photo').nth(1).click()
  await page.locator('#detail:not([hidden])').waitFor()
  await page.waitForTimeout(700)
  assert.equal(await host.locator('[part=controls]').getAttribute('data-painted'), null)
  assert.ok(await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return document.querySelector('#detail').getAnimations().length > 0
  }))
  await page.waitForTimeout(900)
  assert.equal(await page.locator('#gallery').isHidden(), false)
})

test('Step 14 completes a transition when the viewport changes or reduced motion is enabled', async t => {
  const page = await setup(t, '', {
    reducedMotion: 'no-preference',
    isMobile: false,
    viewport: { width: 900, height: 760 },
  })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const host = page.locator('liquid-carousel')
  await host.locator('[part=controls][data-painted]').waitFor()
  await host.locator('button.photo').nth(1).click()
  await page.waitForTimeout(140)
  await page.setViewportSize({ width: 720, height: 760 })
  await page.waitForFunction(() => !document.querySelector('#detail').hidden)
  assert.equal(await page.locator('#back').evaluate(el => el === document.activeElement), true)
  await page.getByRole('button', { name: '返回影集' }).click()
  await page.waitForTimeout(140)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => !document.querySelector('#gallery').hidden)
  assert.ok(await page.locator('button.photo').nth(1).evaluate(el => el === document.activeElement))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await host.locator('[part=controls][data-painted]').waitFor()
  await page.locator('button.photo').nth(1).click()
  await page.waitForTimeout(140)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => !document.querySelector('#detail').hidden)
  assert.ok(await page.locator('#back').evaluate(el => el === document.activeElement))
})

test('Step 14 falls back to the native view without WebGL2 and keeps focus recovery', async t => {
  const page = await setup(t, '', {
    reducedMotion: 'no-preference',
    isMobile: false,
    viewport: { width: 900, height: 760 },
  })
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      if (name === 'webgl2') return null
      return getContext.call(this, name, ...args)
    }
  })
  await page.goto(new URL('../offline/step-14.html', import.meta.url).href)
  const selected = page.locator('button.photo').nth(1)
  await selected.click()
  assert.equal(await page.locator('#detail').isHidden(), false)
  assert.equal(await page.locator('#back').evaluate(el => el === document.activeElement), true)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#gallery').isHidden(), false)
  assert.ok(await selected.evaluate(el => el === document.activeElement))
})

test('Step 14 accordion reverse settles at the closed geometry without residual motion', async t => {
  const page = await setup(t, `<liquid-glass-stage>${accordion}</liquid-glass-stage>`, {
    reducedMotion: 'no-preference',
  })
  await page.locator('liquid-glass-stage').evaluate(el => {
    const canvas = document.createElement('canvas')
    canvas.width = 390
    canvas.height = 760
    canvas.getContext('2d').fillStyle = '#638dba'
    canvas.getContext('2d').fillRect(0, 0, canvas.width, canvas.height)
    el.source = canvas
  })
  const item = page.locator('liquid-accordion-item').first()
  await item.locator('button').click()
  await page.waitForFunction(() => document.querySelector('liquid-accordion-item').offsetHeight > 60)
  await page.waitForTimeout(90)
  await item.locator('button').press('Escape')
  await page.waitForFunction(() => {
    const item = document.querySelector('liquid-accordion-item')
    return item.offsetHeight === 56 && item.getAnimations().length === 0
  })
  assert.equal(await item.evaluate(el => el.shadowRoot.querySelector('#content').inert), true)
  assert.ok((await item.boundingBox()).width < 145)
  assert.equal(await item.getAttribute('data-painted'), '')
})
