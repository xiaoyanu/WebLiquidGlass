import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser?.close())

async function fixture(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 400, height: 260 }, ...options })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  await page.setContent('<style>body{margin:0}#scene{height:260px}#lens{position:absolute;left:80px;top:50px;width:240px;height:160px}</style>' +
    '<liquid-glass-stage id="scene"><section id="a"><liquid-glass id="lens" strength="0" thickness="25" radius="32"></liquid-glass></section><section id="b" hidden></section></liquid-glass-stage>')
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    const source = document.createElement('canvas')
    source.width = 400
    source.height = 260
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#222'
    ctx.fillRect(0, 0, 400, 260)
    ctx.fillStyle = '#f20'
    ctx.fillRect(0, 0, 80, 260)
    scene.source = source
    const canvas = scene.shadowRoot.querySelector('canvas')
    const gl = canvas.getContext('webgl2')
    window.draws = 0
    window.uploads = 0
    for (const [method, count] of [['drawArrays', 'draws'], ['texImage2D', 'uploads']]) {
      const original = gl[method].bind(gl)
      gl[method] = (...args) => { window[count]++; return original(...args) }
    }
    Object.assign(window, { source, ctx, canvas, gl })
  })
  await page.waitForFunction(() => draws > 0)
  return page
}

const capture = async page => {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return PNG.sync.read(await page.screenshot())
}
function pixel(image, x, y) {
  const offset = (image.width * y + x) * 4
  return [...image.data.subarray(offset, offset + 3)]
}

test('reflection samples the facing edge only, preserves the centre and reuses the texture', async t => {
  const page = await fixture(t)
  const before = await capture(page)
  const uploads = await page.evaluate(() => window.uploads)
  await page.evaluate(() => lens.setAttribute('reflection', '1'))
  const after = await capture(page)
  assert.ok(pixel(after, 84, 130)[0] > pixel(before, 84, 130)[0] + 40)
  for (const x of [70, 200, 316]) assert.deepEqual(pixel(after, x, 130), pixel(before, x, 130))
  await page.evaluate(() => lens.setAttribute('reflection', 'bad'))
  assert.deepEqual((await capture(page)).data, before.data)
  assert.equal(await page.evaluate(() => window.uploads), uploads)
})

test('a local press bends the underlying photo at the contact, releases and idles', async t => {
  const page = await fixture(t)
  await page.evaluate(() => {
    for (let i = 80; i < 320; i += 8) {
      ctx.fillStyle = '#efefef'
      ctx.fillRect(i, 50, 4, 160)
    }
    scene.invalidate()
    lens.setAttribute('pressure', '1')
  })
  const before = await capture(page)
  await page.mouse.move(144, 130)
  await page.mouse.down()
  const changed = (image, start) => Array.from({ length: 56 }, (_, i) =>
    Math.abs(pixel(image, start + i, 130)[0] - pixel(before, start + i, 130)[0])).reduce((a, b) => a + b, 0)
  const pressed = await capture(page)
  assert.ok(changed(pressed, 116) > 500)
  assert.ok(changed(pressed, 228) < 40)
  await page.mouse.move(255, 130)
  const moved = await capture(page)
  assert.ok(changed(moved, 228) > 500)
  assert.ok(changed(moved, 116) < 40)
  await page.mouse.up()
  await page.waitForFunction(() => scene.renderCount > 1)
  await page.waitForTimeout(400)
  const rest = await capture(page)
  assert.deepEqual(rest.data, before.data)
  const counts = () => page.evaluate(() => [draws, scene.renderCount, gl.getError()])
  const settled = await counts()
  await capture(page)
  assert.deepEqual(await counts(), settled)
})

for (const direction of ['left', 'right', 'top', 'bottom']) {
  test(direction + ' sweep clips on its travel axis and honours the chosen duration', async t => {
    const page = await fixture(t)
    const result = await page.evaluate(async direction => {
      const controller = new AbortController()
      scene.style.width = '399.75px'
      scene.style.height = '259.75px'
      scene.sweepTo(source, { from: a, to: b, signal: controller.signal, duration: 640, direction })
      const animation = await new Promise((resolve, reject) => {
        const tick = () => {
          if (a.hidden) return reject(new Error('subpixel layout ended the sweep early'))
          const motion = canvas.getAnimations().find(a => a.id === 'liquid-sweep')
          if (motion) resolve(motion)
          else requestAnimationFrame(tick)
        }
        tick()
      })
      animation.pause()
      animation.currentTime = 320
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const style = canvas.style.clipPath
      const duration = animation.effect.getTiming().duration
      controller.abort()
      return [style, duration, a.hidden, b.hidden, canvas.style.clipPath]
    }, direction)
    const expected = { left: 'inset(0px 199.875px 0px 0px)', right: 'inset(0px 0px 0px 199.875px)',
      top: 'inset(0px 0px 129.875px)', bottom: 'inset(129.875px 0px 0px)' }
    assert.deepEqual(result, [expected[direction], 640, false, true, ''])
  })
}

const demo = new URL('../offline/step-27.html', import.meta.url).href

test('offline lab keeps touch navigation and tint controls available without WebGL2', async t => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args)
    }
  })
  await page.goto(demo)
  const nav = page.locator('#photos button')
  await nav.nth(2).tap()
  assert.equal(await page.locator('#title').textContent(), '晨雾山谷')
  assert.equal(await nav.nth(2).getAttribute('aria-pressed'), 'true')
  assert.match(await page.locator('#report').textContent(), /WebGL2 不可用/)
  await page.locator('#tint').press('End')
  assert.equal(await page.locator('.pair:visible .sample').getAttribute('tint-opacity'), '0.85')
  await page.locator('#play').tap()
  assert.equal(await page.locator('#title').textContent(), '极光之夜')
  assert.equal(await page.locator('#renders').innerText(), '—')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
})

test('offline lab compares the same crop, cancels a turn, resets and measures an idle stage', async t => {
  const page = await browser.newPage({ viewport: { width: 920, height: 650 } })
  t.after(() => page.close())
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(demo)
  await page.waitForFunction(() => !document.querySelector('#play').disabled && scene.renderCount > 0)
  const sample = page.locator('.pair:visible .sample')
  const baseline = page.locator('.pair:visible .base')
  const ratio = async lens => Number((await lens.locator('small').innerText()).split(' ')[1])
  const ref = await ratio(baseline)
  await page.locator('#swap').click()
  await page.locator('#tint').fill('8')
  assert.equal(await ratio(sample), ref)
  await page.locator('#tint').fill('75')
  assert.ok(await ratio(sample) > ref)
  await page.locator('[data-side=bottom]').click()
  await page.locator('#duration').fill('900')
  await page.evaluate(() => {
    document.querySelector('#play').click()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  })
  assert.match(await page.locator('#report').innerText(), /取消/)
  assert.equal(await page.locator('#title').innerText(), '布莱埃斯湖')
  await page.locator('#reset').click()
  assert.equal(await sample.getAttribute('pressure'), '0.85')
  assert.equal(await sample.getAttribute('tint-opacity'), '0.32')
  assert.equal(await page.locator('#duration').inputValue(), '360')
  assert.equal(await page.locator('[data-side=left]').getAttribute('aria-pressed'), 'true')
  await page.locator('#play').click()
  await page.waitForFunction(() => document.querySelector('#idle').textContent === '0 次')
  assert.ok(parseInt(await page.locator('#time').innerText()) >= 680)
  assert.ok(parseInt(await page.locator('#renders').innerText()) > 1)
  await page.locator('#duration').fill('0')
  await page.locator('#play').click()
  await page.waitForFunction(() => document.querySelector('#report').textContent.includes('直接切换'))
  assert.equal(await page.locator('#title').innerText(), '晨雾山谷')
  assert.deepEqual(errors, [])
})

test('reduced motion suppresses pressure and skips the sweep, including on merged lenses', async t => {
  const page = await fixture(t, { reducedMotion: 'reduce' })
  await page.evaluate(() => {
    lens.setAttribute('pressure', '1')
    lens.setAttribute('merge-distance', '16')
    lens.insertAdjacentHTML('afterend', '<liquid-glass merge-distance="16" style="position:absolute;left:328px;top:60px;width:64px;height:130px"></liquid-glass>')
    ctx.fillStyle = 'white'
    ctx.fillRect(192, 0, 8, 260)
    scene.invalidate()
  })
  const before = await capture(page)
  await page.mouse.move(182, 124)
  await page.mouse.down()
  assert.deepEqual((await capture(page)).data, before.data)
  await page.mouse.up()
  assert.deepEqual(await page.evaluate(() => {
    scene.sweepTo(source, { from: a, to: b, direction: 'bottom', duration: 500 })
    return [a.hidden, b.hidden, canvas.getAnimations().length]
  }), [true, false, 0])
})

test('merged lenses retain separate reflection weights and cancel local pressure', async t => {
  const page = await fixture(t)
  await page.evaluate(() => {
    lens.setAttribute('merge-distance', '16')
    lens.setAttribute('pressure', '1')
    lens.insertAdjacentHTML('beforebegin', '<liquid-glass merge-distance="16" style="position:absolute;left:328px;top:60px;width:64px;height:130px"></liquid-glass>')
    ctx.fillStyle = 'white'
    ctx.fillRect(192, 0, 8, 260)
    scene.invalidate()
  })
  const before = await capture(page)
  await page.evaluate(() => lens.setAttribute('reflection', '1'))
  const reflected = await capture(page)
  assert.ok(pixel(reflected, 84, 130)[0] > pixel(before, 84, 130)[0] + 40)
  await page.mouse.move(182, 124)
  await page.mouse.down()
  const pressed = await capture(page)
  assert.notDeepEqual(pixel(pressed, 191, 130), pixel(reflected, 191, 130))
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.waitForTimeout(400)
  assert.deepEqual((await capture(page)).data, reflected.data)
  assert.equal(await page.evaluate(() => gl.getError()), 0)
})
