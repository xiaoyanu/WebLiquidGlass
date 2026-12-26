import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import { pathToFileURL } from 'node:url'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser.close())

async function setup(t, content, options = {}) {
  const page = await browser.newPage({ viewport: { width: 420, height: 260 }, ...options })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  if (!content) return page
  await page.setContent(`<style>body{margin:0;font:20px system-ui;color:white}
    liquid-glass-stage{height:260px;display:block;padding:36px;box-sizing:border-box}
    liquid-badge{width:106px;height:30px;font:600 16px system-ui}
    liquid-slider{width:300px}</style>
    <liquid-glass-stage>${content}</liquid-glass-stage>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  return page
}

async function paint(page) {
  await page.evaluate(() => {
    const stage = document.querySelector('liquid-glass-stage')
    const source = document.createElement('canvas')
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#172237'
    ctx.fillRect(0, 0, source.width, source.height)
    stage.source = source
    const gl = stage.shadowRoot.querySelector('canvas').getContext('webgl2')
    const draw = gl.drawArrays.bind(gl)
    const upload = gl.texImage2D.bind(gl)
    window.frames = window.uploads = 0
    gl.drawArrays = (...args) => { frames++; draw(...args) }
    gl.texImage2D = (...args) => { if (args.at(-1) instanceof HTMLCanvasElement) uploads++; upload(...args) }
  })
}

async function clock(page) {
  await page.clock.install({ time: new Date('2026-12-22T01:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-22T01:00:02Z'))
}

test('counter announces one formatted value, preserves punctuation and handles non-Latin digits', async t => {
  const page = await setup(t, '<liquid-counter value="1234.5" locale="en-US" follow></liquid-counter>',
    { reducedMotion: 'reduce' })
  const counter = page.locator('liquid-counter')
  assert.equal(await counter.evaluate(el => el.value), 1234.5)
  assert.equal(await counter.evaluate(el => el.follow), true)
  assert.equal(await counter.evaluate(el => el.formatted), '1,234.5')
  await counter.evaluate(el => {
    el.format = { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    el.value = -1203
  })
  assert.equal(await counter.evaluate(el => el.formatted), '-1,203.00')
  assert.equal((await counter.ariaSnapshot()).match(/-1,203\.00/g)?.length, 1)
  await counter.evaluate(el => { el.setAttribute('locale', 'ar-EG'); el.value = 1.25 })
  assert.equal(await counter.evaluate(el => el.formatted), '١٫٢٥')
  assert.equal(await counter.locator('[part=digit]').count(), 3)
  assert.equal(await counter.evaluate(el => el.hasAttribute('data-rolling')), false)
})

test('counter fades both edges of a rolling digit and leaves its neighbour sharp', async t => {
  const page = await setup(t, '<liquid-counter value="93" follow style="font:700 40px system-ui;color:black"></liquid-counter>')
  await clock(page)
  const counter = page.locator('liquid-counter')
  const frame = async () => PNG.sync.read(await counter.screenshot())
  const before = await frame()
  await counter.evaluate(el => { el.value = 94 })
  // Sample the turning faces after the second column’s 90 ms stagger.
  await page.clock.runFor(144)
  const rolling = await frame()
  const { width, height } = rolling
  const split = Math.round(width / 2)
  const ink = y => {
    let peak = 0
    for (let x = split; x < width; x++)
      peak = Math.max(peak, 255 - rolling.data[(y * width + x) * 4])
    return peak
  }
  for (const edge of [0, height - 1]) {
    const inward = edge ? -1 : 1
    assert.ok(ink(edge) < 8, 'outer edge blends into the background')
    assert.ok(ink(edge + inward * 8) > 32, 'the turning digit remains visible inside the edge')
  }
  for (let y = 0; y < height; y++) {
    const start = y * width * 4
    assert.deepEqual(rolling.data.subarray(start, start + (split - 2) * 4),
      before.data.subarray(start, start + (split - 2) * 4))
  }
})

test('only changing places roll, follow reverses in flight and reduced motion settles immediately', async t => {
  const page = await setup(t, '<liquid-counter value="40" follow></liquid-counter>')
  const counter = page.locator('liquid-counter')
  await clock(page)
  const columns = counter.locator('[part=digit]')
  assert.equal(await columns.count(), 2)
  const picture = () => columns.last().evaluate(el => el.innerHTML)
  const first = await columns.first().evaluate(el => el.innerHTML)
  await counter.evaluate(el => { el.value = 48 })
  await page.clock.runFor(180)
  const rolling = await picture()
  assert.equal(await columns.first().evaluate(el => el.innerHTML), first)
  assert.match(rolling, /translateY/)
  assert.equal(await counter.evaluate(el => el.formatted), '48')
  await counter.evaluate(el => { el.value = 41 })
  assert.equal(await picture(), rolling, 'changing direction does not reset the drum')
  await page.clock.runFor(1400)
  assert.equal(await columns.last().innerText(), '1')
  assert.equal(await counter.evaluate(el => el.hasAttribute('data-rolling')), false)
  await counter.evaluate(el => { el.value = 99 })
  await page.clock.runFor(70)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.runFor(60)
  assert.deepEqual(await columns.allTextContents(), ['9', '9'])
  await counter.evaluate(el => { el.remove(); el.value = 100; document.body.append(el) })
  assert.equal(await counter.evaluate(el => el.formatted), '100')
})

test('badge refracts a cached text strip, refreshes after edits and stops when paused', async t => {
  const page = await setup(t, '<liquid-badge speed=".4">专注</liquid-badge>')
  const badge = page.locator('liquid-badge')
  assert.equal(await badge.evaluate(el => el.speed), .4)
  await paint(page)
  await page.waitForSelector('liquid-badge[data-painted]')
  await clock(page)
  const first = await badge.screenshot()
  const uploads = await page.evaluate(() => uploads)
  await page.clock.runFor(208)
  assert.notDeepEqual(await badge.screenshot(), first, 'letters slide through the rim')
  assert.equal(await page.evaluate(() => uploads), uploads)
  await badge.evaluate(el => { el.textContent = '暂停'; el.paused = true })
  await page.clock.runFor(80)
  assert.equal((await badge.ariaSnapshot()).match(/暂停/g)?.length, 1)
  assert.ok(await page.evaluate(() => uploads) > uploads)
  const count = await page.evaluate(() => frames)
  await page.clock.runFor(240)
  assert.equal(await page.evaluate(() => frames), count)
  assert.equal(await page.locator('canvas').count(), 1)
})

test('a badge has a readable animated fallback and centres one copy with reduced motion', async t => {
  const page = await setup(t, '<liquid-badge>播放中</liquid-badge>')
  const badge = page.locator('liquid-badge')
  assert.equal(await badge.evaluate(el => el.matches(':defined')), true)
  await page.waitForFunction(() => document.querySelector('liquid-badge').shadowRoot.getAnimations({ subtree: true }).length)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => !document.querySelector('liquid-badge').shadowRoot.getAnimations({ subtree: true }).length)
  assert.equal(await badge.locator('[part=still]').innerText(), '播放中')
  await badge.evaluate(el => { el.speed = 0; el.textContent = '结束' })
  assert.equal(await badge.locator('[part=still]').innerText(), '结束')
})

test('slider ticks and rolling value reflect the snapped form value without changing the step', async t => {
  const page = await setup(t, '<form><liquid-slider name="level" ticks="4" show-value min="-1" max="1" step=".125" value=".28" dir="rtl"></liquid-slider></form>')
  const slider = page.getByRole('slider')
  const value = slider.locator('liquid-counter')
  assert.deepEqual(await slider.evaluate(el => [el.ticks, el.showValue, el.value]), [4, true, .25])
  assert.equal(await slider.locator('[part=tick]').count(), 5)
  assert.equal(await value.evaluate(el => el.formatted), '0.25')
  const height = (await value.boundingBox()).height
  await slider.press('ArrowLeft')
  assert.equal(await value.evaluate(el => el.value), .375)
  assert.equal(await slider.evaluate(el => new FormData(el.form).get('level')), '0.375')
  assert.equal(await value.evaluate(el => el.follow), true)
  assert.equal((await value.boundingBox()).height, height)
  await slider.evaluate(el => { el.ticks = 1e6; el.form.reset() })
  assert.equal(await value.evaluate(el => el.formatted), '0.25')
  assert.equal(await slider.locator('[part=tick]').count(), 101)
  await slider.evaluate(el => { el.showValue = false; el.ticks = 0 })
  assert.equal(await value.count(), 0)
  assert.equal(await slider.locator('[part=tick]').count(), 0)
})

test('a switch rebounds across the resting point, with no overshoot at zero bounce', async t => {
  const page = await setup(t, '<liquid-switch spring="press" knob-bounce=".4"></liquid-switch>')
  const toggle = page.locator('liquid-switch')
  assert.equal(await toggle.evaluate(el => el.knobBounce), .4)
  await clock(page)
  await paint(page)
  await page.evaluate(() => {
    const gl = document.querySelector('liquid-glass-stage').shadowRoot.querySelector('canvas').getContext('webgl2')
    const uniform = gl.uniform4f.bind(gl)
    window.positions = []
    gl.uniform4f = (id, x, y, w, h) => {
      // The 64×28 rail stays fixed. Sample the centre, independent of press stretch.
      if (w >= 35 && h >= 22 && h <= 45 && w !== 64 && y > 20) positions.push(x + w / 2)
      uniform(id, x, y, w, h)
    }
  })
  await page.clock.runFor(32)
  await toggle.evaluate(el => { el.checked = true })
  await page.clock.runFor(1100)
  const positions = await page.evaluate(() => positions)
  assert.equal(positions.at(-1), 79)
  assert.ok(Math.max(...positions) > 79.9 && Math.max(...positions) <= 82)
  await toggle.evaluate(el => { window.positions = []; el.knobBounce = 0; el.checked = false })
  await page.clock.runFor(1000)
  assert.equal(await page.evaluate(() => Math.min(...positions)), 57)
  await toggle.evaluate(el => {
    window.positions = []
    el.removeAttribute('knob-bounce')
    el.checked = true
  })
  assert.equal(await toggle.evaluate(el => el.knobBounce), 0)
  await page.clock.runFor(1000)
  assert.equal(await page.evaluate(() => Math.max(...positions)), 79, 'no overshoot by default')
})

test('unchecking retracts the mark while the glass tint fades, and reverses mid-flight', async t => {
  const page = await setup(t, '<liquid-checkbox checked style="width:48px;height:48px" highlight="0"></liquid-checkbox>')
  const box = page.locator('liquid-checkbox')
  await clock(page)
  await paint(page)
  await page.clock.runFor(64)
  const bounds = await box.boundingBox()
  const sample = async () => {
    const { data, width } = PNG.sync.read(await page.screenshot({ clip: bounds }))
    return { blue: data[(width * 10 + 24) * 4 + 2], ink: data.filter((v, i) => i % 4 === 0 && v > 210).length }
  }
  const full = await sample()
  const click = () => page.mouse.click(bounds.x + 24, bounds.y + 24)
  await click()
  assert.equal(await box.evaluate(el => el.checked), false)
  await page.clock.runFor(80)
  const mid = await sample()
  assert.ok(mid.ink > 0 && mid.ink < full.ink)
  await click()
  await page.clock.runFor(96)
  const reversed = await sample()
  assert.ok(reversed.ink > mid.ink && reversed.blue > mid.blue)
  await click()
  await page.clock.runFor(650)
  const off = await sample()
  assert.equal(off.ink, 0)
  assert.ok(mid.blue > off.blue + 10 && mid.blue < full.blue - 10)
})

test('the fallback checkbox fades its fill as the SVG retracts', async t => {
  const page = await setup(t, '<liquid-checkbox checked></liquid-checkbox>')
  const box = page.locator('liquid-checkbox')
  const toggle = el => {
    const button = el.shadowRoot.querySelector('button')
    const before = getComputedStyle(button).backgroundColor
    el.click()
    const transitions = button.getAnimations({ subtree: true })
    for (const a of transitions) { a.pause(); a.currentTime = 110 }
    const mid = getComputedStyle(button).backgroundColor
    const offset = parseFloat(getComputedStyle(button.querySelector('svg')).strokeDashoffset)
    for (const a of transitions) a.finish()
    return { before, mid, offset, after: getComputedStyle(button).backgroundColor }
  }
  const { before, mid, offset, after } = await box.evaluate(toggle)
  assert.ok(before !== mid && mid !== after && offset > 0 && offset < 1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal((await box.evaluate(toggle)).mid, before)
})

test('the check is drawn through the lens once and falls back to SVG when the stage clears', async t => {
  const page = await setup(t, '<liquid-checkbox checked style="width:48px;height:48px" thickness="21" strength="0" highlight="0" inner-shadow="0"></liquid-checkbox>', { reducedMotion: 'reduce' })
  const box = page.locator('liquid-checkbox')
  await paint(page)
  await page.waitForSelector('liquid-checkbox[data-painted]')
  const visible = () => box.locator('svg').evaluate(el => getComputedStyle(el).visibility)
  assert.equal(await visible(), 'hidden')
  const mark = async () => {
    const { data } = PNG.sync.read(await box.screenshot())
    return data.filter((v, i) => i % 4 === 0 && v > 210).length
  }
  const flat = await mark()
  assert.ok(flat > 100)
  await box.evaluate(el => el.setAttribute('strength', '9'))
  assert.notEqual(await mark(), flat)
  await box.evaluate(el => { el.checked = false })
  assert.equal(await mark(), 0)
  await page.evaluate(() => { document.querySelector('liquid-glass-stage').source = null })
  await page.waitForSelector('liquid-checkbox:not([data-painted])')
  assert.equal(await visible(), 'visible')
})

test('the offline control centre connects time, brightness, playback and captions without WebGL2', async t => {
  const page = await setup(t, '', { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce', hasTouch: true })
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args)
    }
  })
  await page.goto(pathToFileURL('offline/step-20.html').href)
  const play = page.getByRole('switch', { name: '自动放映' })
  assert.equal(await play.isChecked(), false)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.getByRole('slider', { name: '画面亮度' }).press('Home')
  assert.equal(await page.locator('#brightness').evaluate(el => el.value), 40)
  await page.getByRole('slider', { name: '切换间隔' }).press('Home')
  await page.getByRole('checkbox', { name: '显示标题' }).tap()
  assert.equal(await page.locator('#caption').isVisible(), false)
  const title = await page.locator('h1').textContent()
  await clock(page)
  await play.tap()
  await page.clock.runFor(2100)
  assert.equal(await page.locator('#seconds').evaluate(el => el.value), 3)
  await page.clock.runFor(3100)
  assert.notEqual(await page.locator('h1').textContent(), title)
  await page.getByRole('button', { name: '重置设置' }).tap()
  assert.equal(await play.isChecked(), false)
  assert.equal(await page.locator('#caption').isVisible(), true)
  assert.equal(await page.locator('#seconds').evaluate(el => el.value), 15)
})

test('the control centre stops on its last photo and lets the switch restart the show', async t => {
  const page = await setup(t, '', { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  await page.goto(pathToFileURL('offline/step-20.html').href)
  await page.waitForSelector('liquid-glass[card][data-painted]')
  assert.equal(await page.locator('canvas').count(), 1)
  const play = page.getByRole('switch', { name: '自动放映' })
  await page.getByRole('checkbox', { name: '循环放映' }).click()
  await page.getByRole('slider', { name: '切换间隔' }).press('Home')
  await page.getByRole('button', { name: '上一张', exact: true }).click()
  const last = await page.locator('h1').textContent()
  await clock(page)
  await play.click()
  await page.clock.runFor(5100)
  assert.equal(await play.isChecked(), false)
  assert.equal(await page.locator('h1').textContent(), last)
  await play.click()
  assert.notEqual(await page.locator('h1').textContent(), last)
  assert.equal(await play.isChecked(), true)
})

test('a paused badge only paints its centred label, including when its accessible text is slotted', async t => {
  const page = await setup(t, '<liquid-badge paused tint="#000" tint-opacity="1" highlight="0" style="width:170px;height:23px;font-size:12px">LIVE</liquid-badge>', { deviceScaleFactor: 2 })
  const badge = page.locator('liquid-badge')
  await paint(page)
  await page.waitForSelector('liquid-badge[data-painted]')
  const { width, height, data } = PNG.sync.read(await badge.screenshot())
  for (let y = 6; y < height - 6; y++) {
    for (let x = 32; x < 96; x++) {
      assert.ok(data[4 * (width * y + x)] < 20, 'the accessible copy must not paint on the left edge')
    }
  }
  assert.equal((await badge.ariaSnapshot()).match(/LIVE/g)?.length, 1)
  for (const text of ['LIVE', '放映中']) {
    await badge.evaluate((el, value) => { el.textContent = value }, text)
    const { data } = PNG.sync.read(await badge.screenshot())
    const rows = []
    for (let y = 0; y < height; y++)
      for (let x = 100; x < width - 100; x++)
        if (data[(y * width + x) * 4] > 140) rows.push(y)
    const imbalance = Math.abs(rows[0] - (height - 1 - rows.at(-1))) / 2
    assert.ok(imbalance <= 2, `${text} padding differs by ${imbalance}px`)
  }
})

test('two badge strips share the stage without reuploading or running offscreen', async t => {
  const page = await setup(t, '<liquid-badge>A</liquid-badge><liquid-badge>B</liquid-badge>')
  await paint(page)
  await page.waitForSelector('liquid-badge[data-painted]')
  await page.waitForFunction(() => frames > 15)
  const count = await page.evaluate(() => uploads)
  await page.waitForFunction(start => frames > start + 15, await page.evaluate(() => frames))
  assert.equal(await page.evaluate(() => uploads), count)
  await page.locator('liquid-glass-stage').evaluate(el => { el.style.transform = 'translateY(300px)' })
  await page.evaluate(() => new Promise(resolve => {
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) return
      io.disconnect()
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    })
    io.observe(document.querySelector('liquid-badge'))
  }))
  const stopped = await page.evaluate(() => frames)
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  assert.equal(await page.evaluate(() => frames), stopped)
})

test('a round button samples the card beneath it and keeps a complete rim at fractional positions', async t => {
  for (const dpr of [1, 1.5, 2]) {
    const page = await setup(t, `<liquid-glass card tint="#24506c" tint-opacity="1" highlight="0" inner-shadow="0"
      style="width:210px;height:148px;display:grid;place-items:center">
      <liquid-button style="width:36px;height:36px;transform:translate(.25px,.45px)" icon-only
        aria-label="Reset" spring="press" highlight=".58" outer-shadow=".08"></liquid-button>
      </liquid-glass>`, { reducedMotion: 'reduce', deviceScaleFactor: dpr })
    await paint(page)
    await page.waitForSelector('liquid-glass[card][data-painted]')
    const button = page.locator('liquid-button')
    const before = await button.screenshot()
    await page.locator('liquid-glass-stage').evaluate(el => {
      const ctx = el.source.getContext('2d')
      ctx.fillStyle = '#f0fcff'
      ctx.fillRect(0, 0, 300, 150)
      el.invalidate()
    })
    const after = await button.screenshot()
    assert.ok(before.equals(after), 'an opaque card blocks the original photo, including at the rim')
    const { data, width, height } = PNG.sync.read(after)
    const center = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4
    assert.ok(data[center + 2] > 100, 'the default white glass tint keeps the composited centre light')
    // Check every sector, including the two sides perpendicular to the key light.
    const box = await button.boundingBox()
    const sectors = new Array(36).fill(0)
    for (let i = 0; i < width * height; i++) {
      const x = (i % width + .5) / dpr + Math.floor(box.x) - box.x - box.width / 2
      const y = (Math.floor(i / width) + .5) / dpr + Math.floor(box.y) - box.y - box.height / 2
      if (Math.abs(Math.hypot(x, y) - 18) > 1.7) continue
      const sector = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 1) * sectors.length) % sectors.length
      sectors[sector] = Math.max(sectors[sector], data[4 * i])
    }
    assert.ok(Math.min(...sectors) > 40, `rim at ${dpr}x: ${sectors}`)
  }
})
