import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

test('the ESM entry is safe without a DOM', async () => {
  const lib = await import('liquid-glass-elements')
  lib.defineLiquidGlass()
})

async function fixture(t, scale = 1) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 500, height: 320 },
    deviceScaleFactor: scale,
  })
  await page.setContent(`<style>body{margin:0} liquid-glass-stage{width:480px;height:300px}
    liquid-glass { position:absolute; left:40px;top:40px;width:240px;height:200px;display:grid;place-items:center }
    </style><liquid-glass-stage><liquid-glass radius="48" thickness="32" strength="32">
    <button onclick="this.textContent='OK'">Test</button></liquid-glass></liquid-glass-stage>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  const stage = page.locator('liquid-glass-stage')
  assert.equal(
    await stage.evaluate((el) => el.matches(':defined')),
    true,
    'register the WebGL stage',
  )
  await stage.evaluate((el) => {
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 300
    const ctx = canvas.getContext('2d')
    for (let i = 0; i < 480; i += 8) {
      ctx.fillStyle = i % 16 ? '#dd00a0' : '#200080'
      ctx.fillRect(i, 0, 8, 300)
    }
    for (let y = 0; y < 300; y += 16) {
      ctx.fillStyle = '#00b060'
      ctx.fillRect(0, y, 480, 4)
    }
    el.source = canvas
  })
  return { stage, page, glass: page.locator('liquid-glass') }
}
async function settle(stage) {
  await stage.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )
}
async function capture(stage) {
  await settle(stage)
  return PNG.sync.read(await stage.screenshot())
}
function delta(a, b, x, y, w, h) {
  let sum = 0
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) {
      const p = 4 * (j * a.width + i)
      sum += Math.abs(a.data[p] - b.data[p]) + Math.abs(a.data[p + 1] - b.data[p + 1])
    }
  return sum / (w * h)
}
test('the lens bends both axes, respects its rounded corners and leaves HTML sharp', async (t) => {
  const { stage, glass, page } = await fixture(t)
  const initial = await capture(stage)
  await glass.evaluate((el) => el.setAttribute('strength', '0'))
  const flat = await capture(stage)
  assert.ok(delta(initial, flat, 42, 90, 24, 90) > 30)
  assert.ok(delta(initial, flat, 104, 41, 100, 25) > 20)
  assert.ok(delta(initial, flat, 40, 40, 10, 10) < 1)
  assert.ok(delta(initial, flat, 112, 103, 80, 75) < 1)
  await glass.evaluate((el) => {
    el.setAttribute('radius', '0')
    el.setAttribute('strength', '32')
  })
  const square = await capture(stage)
  assert.ok(delta(square, flat, 40, 40, 10, 10) > 20)
  await glass.evaluate((el) => el.setAttribute('thickness', '5'))
  assert.ok(delta(await capture(stage), flat, 50, 100, 16, 60) < 1)
  await page.getByRole('button').click()
  assert.equal(await page.getByRole('button').innerText(), 'OK')
})
test('independent lenses update on move, resize and removal with one shared WebGL2 canvas', async (t) => {
  const { stage, glass } = await fixture(t)
  const initial = await capture(stage)
  await glass.evaluate((el) => {
    const other = el.cloneNode(false)
    other.style.cssText = 'left:300px;width:140px'
    el.after(other)
  })
  const both = await capture(stage)
  assert.ok(delta(both, initial, 300, 90, 24, 80) > 30)
  assert.ok(delta(both, initial, 40, 90, 24, 80) < 1)
  assert.equal(await stage.locator('canvas').count(), 1)
  await glass.last().evaluate((el) => {
    el.style.left = '325px'
    el.style.width = '90px'
  })
  const moved = await capture(stage)
  assert.ok(delta(moved, initial, 300, 90, 24, 80) < 1)
  assert.ok(delta(moved, initial, 395, 90, 20, 80) > 20)
  await glass.last().evaluate((el) => el.remove())
  assert.ok(delta(await capture(stage), initial, 290, 60, 160, 140) < 1)
})
test('DPR is capped, static frames stay idle, canvas refresh and teardown work', async (t) => {
  const { stage, page } = await fixture(t, 3)
  await settle(stage)
  const canvas = stage.locator('canvas')
  assert.equal(await canvas.evaluate((el) => el.width), 960)
  await stage.evaluate((el) => el.setAttribute('dpr', '1'))
  await settle(stage)
  assert.equal(await canvas.evaluate((el) => el.width), 480)
  await canvas.evaluate((el) => {
    const gl = el.getContext('webgl2')
    window.gl = gl
    window.draws = 0
    const draw = gl.drawArrays.bind(gl)
    gl.drawArrays = (...args) => {
      window.draws++
      draw(...args)
    }
  })
  await settle(stage)
  assert.equal(await page.evaluate(() => window.draws), 0)
  await stage.evaluate((el) => {
    const ctx = el.source.getContext('2d')
    ctx.fillStyle = '#36ac56'
    ctx.fillRect(0, 0, 480, 300)
    el.invalidate()
    el.invalidate()
  })
  const refreshed = await capture(stage)
  assert.deepEqual([...refreshed.data.slice(0, 3)], [54, 172, 86])
  const draws = await page.evaluate(() => window.draws)
  assert.ok(draws > 0)
  await settle(stage)
  assert.equal(await page.evaluate(() => window.draws), draws)
  await stage.evaluate((el) => {
    window.saved = el
    el.remove()
  })
  assert.equal(await page.evaluate(() => window.gl.isContextLost()), true)
  await page.evaluate(() => document.body.append(window.saved))
  assert.deepEqual([...(await capture(stage)).data.slice(0, 3)], [54, 172, 86])
})
test('a playing video delivers new frames without a manual invalidate', async (t) => {
  const { stage, page } = await fixture(t)
  await stage.evaluate(async (el) => {
    const canvas = el.source
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = canvas.captureStream(0)
    const track = video.srcObject.getVideoTracks()[0]
    window.paint = () => {
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'lime'
      ctx.fillRect(0, 0, 480, 300)
      track.requestFrame()
    }
    track.requestFrame()
    canvas.getContext('2d').fillRect(0, 0, 480, 300)
    await video.play()
    el.source = video
  })
  const a = await capture(stage)
  await page.evaluate(() => window.paint())
  await page.waitForFunction(
    () =>
      document.querySelector('liquid-glass-stage').source.getVideoPlaybackQuality()
        .totalVideoFrames >= 2,
    null,
    { timeout: 3000 },
  )
  const next = await capture(stage)
  assert.ok(
    a.data[1] < 200 && next.data[1] > 245 && next.data[2] < 10,
    'green video frame replaces teal',
  )
})
