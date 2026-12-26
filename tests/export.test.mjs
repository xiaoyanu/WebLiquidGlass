import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import { readFile } from 'node:fs/promises'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser.close())

async function setup(t, content, options = {}) {
  const page = await browser.newPage({ viewport: { width: 440, height: 148 }, ...options })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  if (!content) return page
  await page.setContent(`<style>body{margin:0;color:white}liquid-glass-stage{height:148px;display:grid;place-items:center}
    /* Pixel probes below use a 48px action and a 360 × 56 rail centred at (220, 74). */
    liquid-action-button{width:200px;height:48px}
    liquid-slide-confirm{width:360px;height:56px}</style><liquid-glass-stage>${content}</liquid-glass-stage>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    const stage = document.querySelector('liquid-glass-stage')
    const source = document.createElement('canvas')
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#081020'
    ctx.fillRect(0, 0, source.width, source.height)
    stage.source = source
    const gl = stage.shadowRoot.querySelector('canvas').getContext('webgl2')
    const draw = gl.drawArrays.bind(gl)
    window.draws = 0
    gl.drawArrays = (...args) => { window.draws++; draw(...args) }
  })
  await page.waitForSelector('[data-painted]')
  await page.clock.install({ time: new Date('2026-12-22T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-22T01:00:02Z'))
  return page
}

const rail = `<liquid-slide-confirm tint="#c22b18" tint-opacity="1" active-tint="#007bff"
  highlight="0" inner-shadow="0" outer-shadow="0">导出</liquid-slide-confirm>`

async function pixels(page) {
  const { data, width } = PNG.sync.read(await page.screenshot())
  return (x, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)]
}

async function settled(page) {
  await page.clock.runFor(1400)
  const count = await page.evaluate(() => draws)
  await page.clock.runFor(240)
  assert.equal(await page.evaluate(() => draws), count, 'no extra draws at rest')
}

test('the thumb follows the pointer in one frame and its fill stays full height in both directions', async t => {
  const page = await setup(t, rail)
  const slide = page.getByRole('slider')
  const displayed = () => slide.locator('[part=thumb]').evaluate(el => el.getBoundingClientRect().left + 24)
  await page.mouse.move(68, 74)
  await page.mouse.down()
  await page.clock.runFor(320)
  await page.mouse.move(330, 74)
  await page.clock.runFor(16)
  const head = Math.round(await displayed())
  assert.equal(head, 330)
  let rgb = await pixels(page)
  assert.ok(rgb(head, 44)[0] > 120 && rgb(head, 103)[0] > 120, 'upper and lower edges lift locally')
  assert.ok(rgb(80, 44)[0] < 30, 'resting end stays flat')
  for (const x of [94, 150, 188, 265, 294]) {
    assert.ok(rgb(x, 52)[2] > 125 && rgb(x, 95)[2] > 125, 'no pinch at x=' + x)
  }
  await page.clock.runFor(48)
  assert.ok((await pixels(page))(188, 52)[2] > 125, 'no delayed deformation')
  await page.mouse.move(115, 74)
  await page.clock.runFor(16)
  rgb = await pixels(page)
  const reversed = Math.round(await displayed())
  assert.equal(reversed, 115)
  assert.ok(rgb(reversed - 12, 74)[2] > 125, 'blue still reaches the thumb')
  assert.ok(rgb(reversed + 38, 74)[2] < 90, 'no blue lobe ahead of the returning thumb')
  await page.mouse.up()
  await page.clock.runFor(96)
  assert.ok((await pixels(page))(Math.round(await displayed()) + 38, 74)[2] < 90, 'release follows the same edge')
  await settled(page)
  assert.equal(await slide.getAttribute('aria-valuenow'), '0')
  assert.ok((await pixels(page))(218, 60)[2] < 90)
})

test('a label edit while held never releases or moves the slider and only pointerup commits', async t => {
  const page = await setup(t, rail)
  const slide = page.getByRole('slider')
  await slide.evaluate(el => { el.action = () => { document.title += '!' } })
  await page.mouse.move(68, 74)
  await page.mouse.down()
  await page.mouse.move(390, 74)
  await slide.evaluate(el => el.setAttribute('success-label', '已开始下载'))
  assert.equal(await slide.getAttribute('aria-valuenow'), '1')
  await page.clock.runFor(300)
  assert.equal(await page.title(), '')
  await page.mouse.move(225, 74)
  await page.mouse.up()
  await settled(page)
  assert.equal(await page.title(), '')
})

test('a folded RTL thumb morphs into a coloured check and reopens before returning', async t => {
  const page = await setup(t, rail.replace(' tint=', ' dir="rtl" tint='))
  const slide = page.getByRole('slider')
  const path = () => slide.locator('[part=thumb] path').first().getAttribute('d')
  const arrow = await path()
  await slide.evaluate(el => { el.action = () => new Promise(resolve => { window.finish = resolve }) })
  await slide.press('End')
  await settled(page)
  assert.equal(await slide.getAttribute('aria-busy'), 'true')
  assert.ok((await pixels(page))(300, 60)[0] < 30)
  await page.evaluate(() => finish())
  await page.clock.runFor(80)
  const midway = await path()
  await settled(page)
  const check = await path()
  assert.notEqual(midway, arrow)
  assert.notEqual(midway, check)
  assert.notEqual(check, arrow)
  assert.ok((await pixels(page))(54, 74)[2] > 135, 'the completed disc retains the active colour')
  await slide.evaluate(el => el.reset())
  await page.clock.runFor(80)
  assert.ok((await slide.locator('[part=thumb]').boundingBox()).x < 48)
  await settled(page)
  assert.equal(await path(), arrow)
  assert.ok((await slide.locator('[part=thumb]').boundingBox()).x > 340)
})

test('reduced motion folds in one frame and leaves no trail or ripple', async t => {
  const page = await setup(t, rail, { reducedMotion: 'reduce' })
  await page.mouse.move(68, 74)
  await page.mouse.down()
  await page.mouse.move(350, 74)
  await page.mouse.move(160, 74)
  await page.clock.runFor(17)
  const rgb = await pixels(page)
  assert.ok(rgb(260, 74)[2] < 90 && rgb(160, 44)[0] < 30)
  await page.mouse.move(390, 74)
  await page.mouse.up()
  await page.clock.runFor(17)
  assert.ok((await pixels(page))(140, 74)[0] < 30, 'the rail is already folded')
  await settled(page)
})

test('the action glass and its label pulse together on success and expose a retry mark on failure', async t => {
  const page = await setup(t, '<liquid-action-button tint="#ea5031" tint-opacity="1">收藏</liquid-action-button>')
  const save = page.locator('liquid-action-button')
  const button = save.locator('button')
  const bounds = await save.boundingBox()
  await save.evaluate(el => { el.action = () => Promise.reject(Error('busy')); el.click() })
  await settled(page)
  assert.equal(await save.getAttribute('data-state'), 'error')
  assert.equal(await save.locator('[part=icon] .retry').isVisible(), true)
  await save.evaluate(el => { el.action = () => new Promise(resolve => { window.finish = resolve }); el.click() })
  await settled(page)
  assert.equal(await save.locator('[part=icon] .retry').isVisible(), false)
  await page.evaluate(() => finish())
  await page.clock.runFor(96)
  assert.ok((await button.boundingBox()).height > bounds.height + 2)
  assert.ok((await pixels(page))(185, 49)[0] > 60, 'glass also expands')
  await settled(page)
  assert.deepEqual(await save.boundingBox(), bounds)
  assert.deepEqual(await button.boundingBox(), bounds)
  assert.equal(await save.getAttribute('data-state'), 'success')
})

const offline = new URL('../offline/step-21.html', import.meta.url).href

async function demo(t, fallback = false) {
  const page = await setup(t, '', {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  })
  if (fallback) await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : context.call(this, type, ...args)
    }
    Object.defineProperty(window, 'localStorage', { get() { throw Error('blocked') } })
  })
  await page.goto(offline)
  await page.waitForSelector('liquid-slide-confirm:not([disabled])')
  return page
}

test('offline favourites persist by photo, removal survives reload, and a new selection cancels a save', async t => {
  const page = await demo(t)
  const save = page.locator('liquid-action-button')
  const saved = page.locator('nav [data-saved]')
  await save.tap()
  await saved.waitFor()
  await page.reload()
  await saved.waitFor()
  assert.equal(await save.getAttribute('aria-pressed'), 'true')
  await save.tap()
  await saved.waitFor({ state: 'detached' })
  await page.reload()
  assert.equal(await saved.count(), 0)
  await page.evaluate(() => {
    document.querySelector('liquid-action-button').click()
    const photos = document.querySelectorAll('nav button')
    photos[1].click()
    photos[0].click()
  })
  await page.waitForTimeout(650)
  assert.equal(await saved.count(), 0)
})

test('touch export waits for release and encodes the selected PNG dimensions', async t => {
  const page = await demo(t)
  const slide = page.getByRole('slider')
  await page.getByRole('combobox', { name: '文件格式' }).tap()
  await page.getByRole('option', { name: 'PNG' }).tap()
  await page.getByRole('combobox', { name: '输出尺寸' }).tap()
  await page.getByRole('option', { name: /1080/ }).tap()
  const { x, y, width, height } = await slide.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, offset) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: offset ? [{ x: x + offset, y: y + height / 2, id: 1 }] : [],
  })
  const files = []
  page.on('download', file => files.push(file))
  await touch('touchStart', 30)
  await touch('touchMove', width - 8)
  await touch('touchCancel')
  assert.equal(await slide.getAttribute('aria-valuenow'), '0')
  await page.waitForTimeout(100)
  await touch('touchStart', 30)
  await touch('touchMove', width - 8)
  assert.equal(await slide.getAttribute('data-state'), 'idle')
  const download = page.waitForEvent('download')
  await touch('touchEnd')
  const file = await download
  assert.match(file.suggestedFilename(), /1080.*\.png$/)
  const png = PNG.sync.read(await readFile(await file.path()))
  assert.deepEqual([png.width, png.height], [1080, 720])
  assert.equal(files.length, 1)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
})

test('changing the photo or the format discards unfinished exports, including after a round trip', async t => {
  const page = await demo(t)
  const files = []
  page.on('download', file => files.push(file))
  await page.evaluate(() => {
    const start = () => document.querySelector('liquid-slide-confirm').dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }))
    start()
    const format = document.querySelector('#format')
    format.value = 'png'
    format.dispatchEvent(new Event('change'))
    start()
    const photos = document.querySelectorAll('nav button')
    photos[1].click()
    photos[0].click()
  })
  await page.waitForTimeout(950)
  assert.deepEqual(files, [])
  assert.equal(await page.getByRole('slider').getAttribute('data-state'), 'idle')
})

test('without WebGL or storage, favourites stay on the page and End downloads the unmodified JPEG', async t => {
  const page = await demo(t, true)
  assert.equal(await page.locator('liquid-slide-confirm[data-painted]').count(), 0)
  await page.locator('liquid-action-button').tap()
  await page.locator('nav [data-saved]').waitFor()
  await page.getByText(/仅本页/).waitFor()
  const download = page.waitForEvent('download')
  await page.getByRole('slider').press('End')
  const file = await download
  assert.match(file.suggestedFilename(), /\.jpg$/)
  const jpeg = await readFile(new URL('../demo/1501785888041-af3ef285b470.jpg', import.meta.url))
  assert.ok(jpeg.equals(await readFile(await file.path())))
  assert.ok(await page.locator('liquid-slide-confirm .fallback').isVisible())
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
})

test('the full removal label fits on narrow screens without WebGL', async t => {
  const page = await demo(t, true)
  const save = page.locator('liquid-action-button')
  await save.tap()
  await page.locator('liquid-action-button[data-state=idle][aria-pressed=true]').waitFor()
  for (const width of [390, 320, 300]) {
    await page.setViewportSize({ width, height: 844 })
    const geometry = await page.evaluate(() => {
      const button = document.querySelector('liquid-action-button')
      const label = button.shadowRoot.querySelector('b.active')
      return { pageWidth: document.documentElement.scrollWidth, text: button.querySelector('span').textContent,
        clipped: label.scrollWidth - label.clientWidth }
    })
    assert.deepEqual(geometry, { pageWidth: width, text: '取消收藏', clipped: 0 })
  }
})
