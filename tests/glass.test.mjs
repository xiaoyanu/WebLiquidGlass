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
test('a source canvas bitmap resize invalidates its texture without a manual call', async (t) => {
  const { stage, page } = await fixture(t)
  await settle(stage)
  await stage.evaluate((el) => {
    const gl = el.shadowRoot.querySelector('canvas').getContext('webgl2')
    window.uploads = 0
    const upload = gl.texImage2D.bind(gl)
    gl.texImage2D = (...args) => {
      window.uploads++
      return upload(...args)
    }
  })
  await stage.evaluate((el) => {
    const source = el.source
    source.width = 240
    source.height = 150
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#d63b4a'
    ctx.fillRect(0, 0, source.width, source.height)
  })
  const refreshed = await capture(stage)
  assert.deepEqual([...refreshed.data.slice(0, 3)], [214, 59, 74])
  assert.ok(await page.evaluate(() => window.uploads > 0))
})
test('a playing video delivers new frames without a manual invalidate', async (t) => {
  const { stage, page } = await fixture(t)
  await page.locator('liquid-glass').evaluate((el) => el.setAttribute('blur-radius', '3'))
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
  const center = 4 * (100 * next.width + 120)
  assert.deepEqual([...next.data.slice(center, center + 3)], [0, 255, 0])
  assert.ok(
    a.data[1] < 200 && next.data[1] > 245 && next.data[2] < 10,
    'green video frame replaces teal',
  )
})

test('blur filters both axes inside the SDF even without refraction and leaves DOM sharp', async (t) => {
  const { stage, glass } = await fixture(t)
  await stage.evaluate((el) => {
    // Red and green steps cross inside the lens. Blue is constant to catch a white veil.
    const ctx = el.source.getContext('2d')
    ctx.fillStyle = '#000040'
    ctx.fillRect(0, 0, 480, 300)
    ctx.fillStyle = '#ff0040'
    ctx.fillRect(112, 0, 368, 300)
    ctx.fillStyle = '#00ff40'
    ctx.fillRect(0, 96, 112, 204)
    ctx.fillStyle = '#ffff40'
    ctx.fillRect(112, 96, 368, 204)
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 42, 480, 2)
    const lens = el.querySelector('liquid-glass')
    lens.setAttribute('strength', '0')
    lens.querySelector('button').style.cssText = 'background:white;border:none;color:black'
    el.invalidate()
  })
  const sharp = await capture(stage)
  await glass.evaluate((el) => el.setAttribute('blur-radius', '4'))
  const soft = await capture(stage)
  const pixel = (x, y, channel) => soft.data[4 * (y * soft.width + x) + channel]
  // A step 1 and 2 standard deviations from its edge retains ~16% and ~2%.
  for (const [offset, low, high] of [
    [0, 105, 125],
    [4, 26, 45],
    [8, 1, 10],
  ]) {
    const red = pixel(111 - offset, 95, 0)
    const green = pixel(111, 95 - offset, 1)
    assert.ok(red >= low && red <= high, 'horizontal Gaussian response: ' + red)
    assert.ok(green >= low && green <= high, 'vertical Gaussian response: ' + green)
    assert.equal(pixel(111, 95, 2), 64)
  }
  assert.ok(delta(sharp, soft, 0, 0, 40, 300) < 1, 'outside stays sharp')
  assert.ok(delta(sharp, soft, 40, 40, 10, 10) < 1, 'rounded corners stay sharp')
  assert.ok(delta(sharp, soft, 143, 132, 34, 16) < 1, 'button glyphs stay sharp')
  await glass.evaluate((el) => el.setAttribute('blur-radius', '0'))
  assert.equal(delta(sharp, await capture(stage), 0, 0, 480, 300), 0)
})

test('blur shares two offscreen passes, reuses them on drag and frees unused buffers', async (t) => {
  const { stage, glass, page } = await fixture(t)
  const sharp = await capture(stage)
  await stage.evaluate((el) => {
    const gl = el.shadowRoot.querySelector('canvas').getContext('webgl2')
    const draw = gl.drawArrays.bind(gl)
    window.passes = []
    gl.drawArrays = (...args) => {
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING)
      if (target) window.passes.push(target)
      draw(...args)
    }
    const first = el.querySelector('liquid-glass')
    first.setAttribute('blur-radius', '3')
    const other = first.cloneNode(false)
    other.style.cssText = 'left:300px;width:160px'
    first.after(other)
  })
  const passes = () => page.evaluate(() => window.passes.length)
  const both = await capture(stage)
  assert.equal(await passes(), 2)
  assert.ok(delta(both, sharp, 345, 108, 50, 75) > 25)
  await glass.first().evaluate((el) => el.setAttribute('dispersion', '5'))
  const dispersed = await capture(stage)
  assert.ok(delta(dispersed, both, 40, 90, 16, 100) > 5)
  assert.equal(delta(dispersed, both, 300, 40, 160, 200), 0)
  assert.equal(await passes(), 2, 'changing dispersion should reuse the blurred background')
  await glass.first().evaluate((el) => {
    el.setAttribute('highlight', '1')
    el.setAttribute('light-angle', '270')
    el.setAttribute('outer-shadow', '0.55')
  })
  const lit = await capture(stage)
  assert.ok(delta(lit, dispersed, 40, 90, 2, 100) > 20)
  assert.equal(await passes(), 2, 'lighting reuses the blurred background')
  await glass.first().evaluate((el) => {
    el.removeAttribute('highlight')
    el.removeAttribute('outer-shadow')
    el.removeAttribute('light-angle')
  })
  assert.ok((await capture(stage)).data.equals(dispersed.data), 'material off restores step three')
  await glass.first().evaluate((el) => {
    el.style.left = '12px'
    el.setAttribute('radius', '8')
  })
  const moved = await capture(stage)
  assert.equal(await passes(), 2)
  await glass.last().evaluate((el) => el.setAttribute('blur-radius', '12'))
  const mixed = await capture(stage)
  assert.ok(delta(mixed, both, 345, 108, 50, 75) > 10)
  assert.ok(delta(mixed, moved, 90, 90, 35, 80) < 1)
  assert.equal(await passes(), 4)
  await glass.last().evaluate((el) => el.setAttribute('blur-radius', '13'))
  await settle(stage)
  assert.equal(await passes(), 6)
  assert.ok(
    await page.evaluate(() => window.passes[3] === window.passes[5]),
    'adjusting the slider should reuse the existing render target',
  )
  await stage.evaluate((el) => {
    el.source.getContext('2d').fillStyle = '#949f42'
    el.source.getContext('2d').fillRect(0, 0, 480, 300)
    el.invalidate()
  })
  const fresh = await capture(stage)
  for (const x of [110, 384]) {
    const i = 4 * (120 * fresh.width + x)
    assert.deepEqual([...fresh.data.slice(i, i + 3)], [148, 159, 66])
  }
  assert.equal(await passes(), 10)
  await glass.evaluateAll((elements) => elements.forEach((el) => el.remove()))
  await settle(stage)
  assert.equal(
    await stage.evaluate((el) => {
      const gl = el.shadowRoot.querySelector('canvas').getContext('webgl2')
      return window.passes.some((target) => gl.isFramebuffer(target))
    }),
    false,
  )
})

async function materialFixture(t) {
  const { stage, glass } = await fixture(t)
  await stage.evaluate((el) => {
    const ctx = el.source.getContext('2d')
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, 480, 300)
    el.querySelector('liquid-glass').setAttribute('strength', '0')
    el.invalidate()
  })
  const render = async (attrs) => {
    await glass.evaluate((el, values) => {
      for (const [name, value] of Object.entries(values)) el.setAttribute(name, value)
    }, attrs)
    const shot = await capture(stage)
    return (x, y, channel = 0) => shot.data[(y * shot.width + x) * 4 + channel]
  }
  return render
}

test('light rotation moves highlights and inner shadows without whitening the centre', async (t) => {
  const render = await materialFixture(t)
  const top = await render({ 'light-angle': 0, highlight: 1 })
  assert.ok(top(160, 40) > 210 && top(160, 40) > top(160, 239) + 25)
  assert.equal(top(160, 38), 128)
  assert.equal(top(42, 42), 128)
  assert.equal(top(160, 95), 128)
  const bottom = await render({ 'light-angle': 180 })
  assert.ok(bottom(160, 239) > bottom(160, 40) + 25)
  const inner = await render({ highlight: 0, 'inner-shadow': 0.8, 'light-angle': 90 })
  assert.ok(inner(44, 130) < inner(275, 130) - 12)
  assert.equal(inner(38, 130), 128)
  assert.equal(inner(100, 130), 128)
  const reversed = await render({ 'light-angle': 270 })
  assert.ok(reversed(275, 130) < reversed(44, 130) - 12)
})

test('outer shadows fall away from the light, outside the rounded mask, and fade out', async (t) => {
  const render = await materialFixture(t)
  const top = await render({ 'light-angle': 0, 'outer-shadow': 0.8 })
  assert.ok(top(160, 247) < top(160, 32) - 16)
  assert.ok(top(160, 247) < top(160, 260))
  assert.equal(top(160, 235), 128)
  assert.equal(top(160, 299), 128)
  const bottom = await render({ 'light-angle': 180 })
  assert.ok(bottom(160, 32) < bottom(160, 247) - 16)
  const clear = await render({ 'outer-shadow': 0 })
  assert.equal(clear(160, 32), 128)
})

test('tint mixes only inside the lens and can be removed independently', async (t) => {
  const render = await materialFixture(t)
  const warm = await render({ tint: '#ff4000', 'tint-opacity': 0.5 })
  assert.ok(Math.abs(warm(110, 120) - 192) <= 1)
  assert.ok(Math.abs(warm(110, 120, 1) - 96) <= 1)
  assert.ok(Math.abs(warm(110, 120, 2) - 64) <= 1)
  assert.equal(warm(42, 42), 128)
  assert.equal(warm(39, 140), 128)
  const blue = await render({ tint: '#00f', 'tint-opacity': 1 })
  assert.equal(blue(110, 120, 2), 255)
  assert.equal(blue(110, 120), 0)
  const invalid = await render({ tint: 'invalid' })
  assert.equal(invalid(110, 120), 128)
  const clear = await render({ tint: '#f00', 'tint-opacity': 0 })
  assert.equal(clear(110, 120), 128)
})

test('dispersion follows the rim normal on all sides and fades to a neutral centre', async (t) => {
  const { stage, glass } = await fixture(t)
  await stage.evaluate((el) => {
    // Neutral ramps increase from left to right and top to bottom.
    const ctx = el.source.getContext('2d')
    ctx.fillStyle = '#666'
    ctx.fillRect(0, 0, 480, 300)
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = 'rgb(' + [5 * i, 5 * i, 5 * i].join(',') + ')'
      for (const x of [40, 232]) ctx.fillRect(x + i, 20, 1, 260)
      for (const y of [40, 192]) ctx.fillRect(100, y + i, 120, 1)
    }
    el.invalidate()
  })
  const original = await capture(stage)
  const set = (value) => glass.evaluate((el, n) => el.setAttribute('dispersion', n), value)
  await set('6')
  const separated = await capture(stage)
  const rgb = (shot, x, y) => {
    const i = 4 * (y * shot.width + x)
    return shot.data.slice(i, i + 3)
  }
  for (const [x, y, direction] of [
    [44, 140, 1],
    [275, 140, -1],
    [160, 44, 1],
    [160, 235, -1],
    [58, 58, 1],
  ]) {
    const [r, g, b] = rgb(separated, x, y)
    assert.equal(g, rgb(original, x, y)[1], 'green anchors the original ray')
    assert.ok((b - g) * direction > 3 && (g - r) * direction > 3, 'channel order at ' + x + ',' + y)
  }
  for (const [x, y] of [
    [38, 140],
    [42, 42],
    [100, 120],
    [160, 140],
  ]) {
    assert.deepEqual(rgb(separated, x, y), rgb(original, x, y))
  }
  const spread = (shot, x) => {
    const [r, , b] = rgb(shot, x, 140)
    return b - r
  }
  assert.ok(spread(separated, 44) > spread(separated, 60))
  await set('2.5')
  const subtle = await capture(stage)
  assert.ok(spread(subtle, 44) > 0 && spread(subtle, 44) < spread(separated, 44))
  await set('0')
  assert.deepEqual((await capture(stage)).data, original.data)
  await glass.evaluate((el) => el.setAttribute('strength', '0'))
  const flat = await capture(stage)
  await set('12')
  assert.deepEqual((await capture(stage)).data, flat.data)
})

test('blur respects cover cropping, stage resize, and CSS pixels at different DPRs', async (t) => {
  const { stage, glass } = await fixture(t, 2)
  await stage.evaluate((el) => {
    // A 1200x600 image in a 480x300 stage crops 120 source pixels from each side.
    const source = document.createElement('canvas')
    source.width = 1200
    source.height = 600
    const ctx = source.getContext('2d')
    ctx.fillStyle = 'black'
    ctx.fillRect(0, 0, 1200, 600)
    ctx.fillStyle = 'white'
    ctx.fillRect(400, 0, 800, 600)
    el.source = source
  })
  await glass.evaluate((el) => {
    el.setAttribute('blur-radius', '6')
    el.setAttribute('thickness', '0')
  })
  async function checkEdge(x) {
    const shot = await capture(stage)
    const value = (offset) => shot.data[4 * (180 * shot.width + 2 * (x + offset))]
    assert.ok(value(0) > 110 && value(0) < 150, 'cover crop edge centred at ' + x)
    assert.ok(value(-6) > 25 && value(-6) < 58, 'one CSS sigma on dark side')
    assert.ok(value(6) > 195 && value(6) < 235, 'one CSS sigma on light side')
  }
  await checkEdge(140)
  await stage.evaluate((el) => el.setAttribute('dpr', '1'))
  await checkEdge(140)
  await stage.evaluate((el) => {
    el.style.width = '400px'
  })
  await checkEdge(100)
})
test('drag springs align the DOM and WebGL lens, overshoot on release, and settle idle', async (t) => {
  const { page, glass, stage } = await fixture(t)
  await glass.evaluate((el) => {
    el.setAttribute('spring', 'drag')
    el.setAttribute('press-scale', '0.94')
    el.setAttribute('blur-radius', '3')
    el.style.transform = 'translateX(5px)'
  })
  await settle(stage)
  const start = await glass.boundingBox()
  await stage.evaluate((el) => {
    const gl = el.shadowRoot.querySelector('canvas').getContext('webgl2')
    const original = gl.drawArrays.bind(gl)
    const lens = el.querySelector('liquid-glass')
    window.springFrames = []
    window.buffers = 0
    gl.drawArrays = (...args) => {
      if (gl.getParameter(gl.FRAMEBUFFER_BINDING)) window.buffers++
      else {
        const program = gl.getParameter(gl.CURRENT_PROGRAM)
        if (!gl.getUniform(program, gl.getUniformLocation(program, 'backdrop'))) {
          const rect = gl.getUniform(program, gl.getUniformLocation(program, 'rect'))
          const box = lens.getBoundingClientRect()
          window.springFrames.push([rect[0], rect[2], box.x, box.width])
        }
      }
      original(...args)
    }
  })
  await page.mouse.move(90, 90)
  await page.mouse.down()
  await page.waitForFunction(
    () => document.querySelector('liquid-glass').getBoundingClientRect().width < 234,
    null,
    { timeout: 2000 },
  )
  await page.mouse.move(220, 110)
  await page.waitForFunction(
    () => document.querySelector('liquid-glass').getBoundingClientRect().x > 172,
    null,
    { timeout: 2000 },
  )
  await page.waitForFunction(
    () => window.springFrames.length > 0 && Math.abs(window.springFrames.at(-1)[0] - 182.2) < 0.2,
    null,
    { timeout: 2500 },
  )
  await page.mouse.up()
  await page.waitForFunction(
    () => !document.querySelector('liquid-glass').getAnimations().length,
    null,
    { timeout: 3000 },
  )
  await settle(stage)
  const frames = await page.evaluate(() => window.springFrames)
  assert.ok(
    frames.some(([x]) => x < 40),
    'return crosses its rest position',
  )
  assert.ok(
    frames.some(([x, w]) => x > start.x + 25 && w > start.width * 0.95),
    'horizontal movement stretches the pressed lens',
  )
  assert.ok(
    frames.every(([x, w, left, width]) => Math.abs(x - left) < 0.05 && Math.abs(w - width) < 0.05),
  )
  assert.deepEqual(await glass.boundingBox(), start)
  assert.equal(await glass.evaluate((el) => el.style.transform), 'translateX(5px)')
  assert.equal(await page.evaluate(() => window.buffers), 0)
  await settle(stage)
  assert.equal(await page.evaluate(() => window.springFrames.length), frames.length)
})

test('a flick released between paints carries momentum and a new drag can interrupt it', async (t) => {
  const { page, glass, stage } = await fixture(t)
  await glass.evaluate((el) => {
    el.setAttribute('spring', 'drag')
    el.setAttribute('press-scale', '1')
    el.setAttribute('spring-stretch', '0')
    el.onpointerdown = (e) => {
      window.pointer = e.pointerId
    }
  })
  const original = await glass.boundingBox()
  await page.mouse.move(90, 90)
  await page.mouse.down()
  await settle(stage)
  await glass.evaluate((el) => {
    for (const type of ['pointermove', 'pointerup']) {
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          clientX: 230,
          clientY: 90,
          pointerId: window.pointer,
        }),
      )
    }
  })
  await page.waitForFunction(
    () => document.querySelector('liquid-glass').getBoundingClientRect().x > 50,
    null,
    { timeout: 1200 },
  )
  await page.mouse.up()
  await page.mouse.move(135, 115)
  await page.mouse.down()
  await page.mouse.move(225, 115)
  await page.waitForFunction(
    () => document.querySelector('liquid-glass').getBoundingClientRect().x > 115,
    null,
    { timeout: 2000 },
  )
  await page.mouse.up()
  await page.waitForFunction(
    () => !document.querySelector('liquid-glass').getAnimations().length,
    null,
    { timeout: 3000 },
  )
  assert.deepEqual(await glass.boundingBox(), original)
})
test('springs respect nested controls, reduced motion, cancellation and removal', async (t) => {
  const { page, glass, stage } = await fixture(t)
  await glass.evaluate((el) => {
    el.setAttribute('spring', 'drag')
    el.tabIndex = 0
    el.insertAdjacentHTML(
      'beforeend',
      '<liquid-switch spring="press" aria-label="Test switch"></liquid-switch>',
    )
  })
  const initial = await glass.boundingBox()
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: 'OK' }).count(), 1)
  await page.getByRole('switch').focus()
  const track = await page.locator('liquid-switch').boundingBox()
  await page.keyboard.down('Space')
  await settle(stage)
  assert.deepEqual(await page.locator('liquid-switch').boundingBox(), track)
  assert.deepEqual(await glass.boundingBox(), initial)
  await page.keyboard.up('Space')
  assert.equal(await page.locator('liquid-switch').getAttribute('checked'), '')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.mouse.move(90, 90)
  await page.mouse.down()
  await page.mouse.move(190, 90)
  await settle(stage)
  assert.equal((await glass.boundingBox()).x, initial.x + 100)
  assert.equal((await glass.boundingBox()).width, initial.width)
  await page.mouse.up()
  await settle(stage)
  assert.deepEqual(await glass.boundingBox(), initial)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await glass.focus()
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(
    () => document.querySelector('liquid-glass').getBoundingClientRect().x > 50,
    null,
    { timeout: 2000 },
  )
  await glass.evaluate((el) => el.removeAttribute('spring'))
  await page.keyboard.up('ArrowRight')
  await settle(stage)
  assert.deepEqual(await glass.boundingBox(), initial)
  await glass.evaluate((el) => el.setAttribute('spring', 'drag'))
  await page.mouse.move(90, 90)
  await page.mouse.down()
  await settle(stage)
  assert.ok((await glass.boundingBox()).width < initial.width)
  await glass.evaluate((el) => {
    window.removed = el
    el.remove()
  })
  await settle(stage)
  assert.equal(await page.evaluate(() => window.removed.getAnimations().length), 0)
  await page.mouse.up()
})

async function mergeFixture(t, scale = 1) {
  const { stage, glass, page } = await fixture(t, scale)
  await glass.evaluate((el) => {
    const ctx = el.parentElement.source.getContext('2d')
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, 480, 300)
    el.parentElement.invalidate()
    el.replaceChildren()
    el.style.cssText = 'width:120px;height:120px;left:80px;top:90px'
    el.setAttribute('radius', '60')
    el.setAttribute('strength', '0')
    el.setAttribute('tint', '#ff0000')
    el.setAttribute('tint-opacity', '1')
    el.setAttribute('merge-distance', '48')
    const other = el.cloneNode(false)
    other.style.left = '224px'
    other.setAttribute('tint', '#0000ff')
    el.after(other)
  })
  const read = async () => {
    const image = await capture(stage)
    return (x, y) => {
      const idx = 4 * (Math.floor(y * scale) * image.width + Math.floor(x * scale))
      return [...image.data.slice(idx, idx + 3)]
    }
  }
  return { stage, glass, page, read }
}

test('button press lifts, tracks light across a merged rim and cancels a pull without stealing taps', async (t) => {
  const { stage, page } = await fixture(t)
  await stage.evaluate((el) => {
    const ctx = el.source.getContext('2d')
    ctx.fillStyle = '#102030'
    ctx.fillRect(0, 0, 480, 300)
    el.invalidate()
    el.innerHTML =
      '<liquid-button aria-label="Test" spring="press" merge-distance="16" style="position:absolute;left:80px;top:100px;width:144px;height:52px"></liquid-button><liquid-button merge-distance="16" style="position:absolute;left:232px;top:100px;width:52px;height:52px"></liquid-button>'
    el.addEventListener('click', () => (document.title += '!'))
  })
  const button = page.locator('liquid-button').first()
  const start = await button.boundingBox()
  const idle = await capture(stage)
  const val = (img, x, y) => img.data[(y * img.width + x) * 4]
  assert.ok(val(idle, 152, 126) <= 18, 'no white fill at rest')
  await page.mouse.move(108, 126)
  const hover = await capture(stage)
  assert.ok(val(hover, 108, 126) > val(hover, 196, 126), 'subtle hover is localized')
  await page.mouse.down()
  await page.waitForTimeout(310)
  const left = await capture(stage)
  const held = await button.boundingBox()
  assert.ok(delta(idle, left, 90, 106, 38, 38) > 3, 'press swells the glass')
  assert.ok(held.height > start.height + 2, 'press expands the button')
  assert.ok(val(left, 108, 126) > val(left, 196, 126) + 5, 'light follows the contact point')
  await page.mouse.move(209, 126, { steps: 5 })
  await page.waitForTimeout(280)
  const right = await capture(stage)
  assert.ok(val(right, 209, 126) > val(right, 112, 126) + 5, 'light moves to the right')
  await page.mouse.move(377, 126)
  await page.waitForTimeout(260)
  const pulled = await button.boundingBox()
  const offset = pulled.x + pulled.width / 2 - 152
  assert.ok(offset > 8 && offset < 40, 'bounded displacement')
  assert.ok(pulled.width > held.width + 3 && pulled.height < held.height, 'directional stretch')
  await page.mouse.move(160, 126)
  await page.mouse.up()
  assert.equal(await page.title(), '')
  await page.waitForFunction(() => {
    const box = document.querySelector('liquid-button').getBoundingClientRect()
    return Math.abs(box.x + box.width / 2 - 152) < .01 && Math.abs(box.width - 149.76) < .01
  })
  await page.mouse.down()
  await page.mouse.move(377, 126)
  await page.mouse.up()
  assert.equal(await page.title(), '')
  await page.waitForFunction(
    () => !document.querySelector('liquid-button').getAnimations().length,
    null,
    { timeout: 2500 },
  )
  assert.deepEqual(await button.boundingBox(), start)
  await page.mouse.move(160, 126)
  await page.mouse.down()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await page.title(), '')
  await button.click()
  await page.keyboard.press('Space')
  assert.equal(await page.title(), '!!')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.mouse.move(120, 126)
  await page.mouse.down()
  await page.mouse.move(185, 126)
  await settle(stage)
  assert.deepEqual(await button.boundingBox(), start)
  await page.mouse.up()
  assert.equal(await page.title(), '!!')
})

test('button hover springs in and out, hands off to one target and keeps the native click', async (t) => {
  const { stage, page } = await fixture(t)
  page.setDefaultTimeout(5000)
  await stage.evaluate((el) => {
    el.innerHTML = '<liquid-button id="left" spring="press" style="position:absolute;left:70px;top:105px;width:120px;height:52px"></liquid-button>' +
      '<liquid-button id="right" spring="press" style="position:absolute;left:225px;top:105px;width:120px;height:52px"></liquid-button>'
    document.querySelector('#right').onclick = () => document.title += '!'
  })
  const left = page.locator('#left')
  const right = page.locator('#right')
  const originalLeft = await left.boundingBox()
  const originalRight = await right.boundingBox()
  await page.mouse.move(originalLeft.x + originalLeft.width / 2, originalLeft.y + originalLeft.height / 2)
  await page.waitForFunction(() => document.querySelector('#left').getBoundingClientRect().height > 52.9)
  const entered = await left.boundingBox()
  assert.ok(entered.width > originalLeft.width + 3, 'the hover grows the glass on its first axis')
  assert.ok(entered.height > originalLeft.height + 2, 'the hover lifts the glass on its second axis')

  await page.mouse.move(originalRight.x + originalRight.width / 2, originalRight.y + originalRight.height / 2)
  await page.waitForFunction(() => document.querySelector('#right').getBoundingClientRect().height > 52.9)
  assert.ok((await left.boundingBox()).width < entered.width, 'the previous hover starts its spring home')
  assert.ok((await right.boundingBox()).width > originalRight.width + 3)
  await page.waitForFunction(() => {
    const old = document.querySelector('#left').getBoundingClientRect()
    return Math.abs(old.width - 120) < .01 && Math.abs(old.height - 52) < .01
  })

  await page.mouse.move(2, 2)
  await page.waitForFunction(() => {
    const left = document.querySelector('#left').getBoundingClientRect()
    const right = document.querySelector('#right').getBoundingClientRect()
    return left.width === 120 && left.height === 52 && right.width === 120 && right.height === 52
  })
  await right.click()
  assert.equal(await page.title(), '!')
  await page.mouse.move(2, 2)
  await page.waitForFunction(() => !document.querySelector('#right').getAnimations().length)
  assert.deepEqual(await right.boundingBox(), originalRight)
})

test('a stationary mouse keeps the settled hover through click and keyboard release until it leaves', async (t) => {
  const { stage, page } = await fixture(t)
  await stage.evaluate(el => {
    el.innerHTML = '<liquid-button spring="press" style="position:absolute;left:80px;top:100px;width:150px;height:50px">Save</liquid-button>'
    el.addEventListener('click', () => document.title += '!')
  })
  await settle(stage)
  const button = page.locator('liquid-button')
  const base = await button.boundingBox()
  const start = new Date(2026, 11, 22)
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 1000))
  await page.mouse.move(155, 125)
  await page.clock.runFor(96)
  const early = await button.boundingBox()
  assert.ok(early.width / base.width > early.height / base.height, 'width leads height on entry')
  await page.clock.runFor(2000)
  const hover = await button.boundingBox()
  assert.ok(Math.abs(hover.width - 156) < 0.01 && Math.abs(hover.height - 52) < 0.01,
    'the button stays lifted after its springs have settled')
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame
    window.requests = 0
    window.requestAnimationFrame = callback => {
      window.requests++
      return raf(callback)
    }
  })
  await page.clock.runFor(200)
  assert.equal(await page.evaluate(() => window.requests), 0, 'a settled hover needs no frames')
  await page.mouse.down()
  await page.clock.runFor(400)
  assert.ok((await button.boundingBox()).height > hover.height + 1)
  await page.mouse.up()
  await page.clock.runFor(1000)
  assert.deepEqual(await button.boundingBox(), hover, 'release settles back to hover')
  await page.keyboard.press('Space')
  await page.clock.runFor(1000)
  assert.deepEqual(await button.boundingBox(), hover, 'keyboard activation keeps the mouse hover')
  assert.equal(await page.title(), '!!')
  await page.mouse.move(4, 4)
  await page.clock.runFor(2000)
  assert.deepEqual(await button.boundingBox(), base)
  assert.equal(await button.evaluate(el => el.getAnimations().length), 0)
})

test('leaving during hover reverses cleanly and one button alone receives the hover', async (t) => {
  const { stage, page } = await fixture(t)
  await stage.evaluate(el => {
    el.innerHTML = '<liquid-button spring="press" style="position:absolute;left:80px;top:100px;width:150px;height:50px"></liquid-button>' +
      '<liquid-button spring="press" style="position:absolute;left:280px;top:100px;width:120px;height:50px"></liquid-button>'
  })
  await settle(stage)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const first = page.locator('liquid-button').first()
  const second = page.locator('liquid-button').last()
  const base = await Promise.all([first.boundingBox(), second.boundingBox()])
  await page.mouse.move(150, 125)
  await page.waitForFunction(() => document.querySelector('liquid-button').getBoundingClientRect().height > 51.9)
  await page.mouse.move(5, 5)
  await page.clock.install({ time: new Date(2026, 11, 22) })
  await page.clock.pauseAt(new Date(2026, 11, 22, 0, 0, 1))
  await page.clock.runFor(80)
  assert.ok((await first.boundingBox()).height < 52, 'leave reverses the current trajectory')
  await page.clock.runFor(2000)
  assert.deepEqual(await first.boundingBox(), base[0])
  await page.mouse.move(350, 125)
  await page.clock.runFor(96)
  const raised = await second.boundingBox()
  assert.ok(raised.width > base[1].width + 2)
  assert.deepEqual(await first.boundingBox(), base[0], 'the previous button does not retain hover')
  await page.clock.runFor(2000)
  await page.mouse.move(5, 5)
  await page.clock.runFor(2000)
  assert.deepEqual(await second.boundingBox(), base[1])
})

test('the hover-scale setting respects reduced motion and disabled buttons stay at rest', async (t) => {
  const { stage, page } = await fixture(t)
  page.setDefaultTimeout(5000)
  await stage.evaluate((el) => {
    el.innerHTML = '<liquid-button spring="press" hover-scale="1.1" style="position:absolute;left:90px;top:104px;width:140px;height:52px"></liquid-button>' +
      '<liquid-button spring="press" disabled style="position:absolute;left:270px;top:104px;width:140px;height:52px"></liquid-button>'
  })
  const active = page.locator('liquid-button').first()
  const disabled = page.locator('liquid-button').last()
  const initial = await active.boundingBox()
  const still = await disabled.boundingBox()
  await page.mouse.move(initial.x + initial.width / 2, initial.y + initial.height / 2)
  await page.waitForFunction(() => document.querySelector('liquid-button').getBoundingClientRect().width > 145.5)
  assert.ok((await active.boundingBox()).width > initial.width + 5.5, 'an author can tune the optical hover scale')
  await page.mouse.move(still.x + still.width / 2, still.y + still.height / 2)
  await page.waitForFunction(() => {
    const rect = document.querySelector('liquid-button').getBoundingClientRect()
    return Math.abs(rect.width - 140) < .01 && Math.abs(rect.height - 52) < .01
  })
  assert.deepEqual(await disabled.boundingBox(), still)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.mouse.move(initial.x + 15, initial.y + 15)
  await page.waitForFunction(() => {
    const rect = document.querySelector('liquid-button').getBoundingClientRect()
    return Math.abs(rect.width - 140) < .01 && Math.abs(rect.height - 52) < .01
  })
  assert.deepEqual(await active.boundingBox(), initial)
})

test('a tuned hover never adds more than six CSS pixels on either axis', async (t) => {
  const { stage, page } = await fixture(t)
  await stage.evaluate(el => {
    el.innerHTML = '<liquid-button spring="press" hover-scale="1.12" style="position:absolute;left:80px;top:100px;width:150px;height:50px"></liquid-button>'
  })
  await settle(stage)
  const button = page.locator('liquid-button')
  const rest = await button.boundingBox()
  await page.mouse.move(rest.x + rest.width / 2, rest.y + rest.height / 2)
  await page.waitForFunction(() => document.querySelector('liquid-button').getBoundingClientRect().height > 51)
  const lifted = await button.boundingBox()
  assert.ok(lifted.width > rest.width + 5.5, 'the width reaches its six-pixel swell limit')
  assert.ok(lifted.width <= rest.width + 6.01)
  assert.ok(lifted.height <= rest.height + 6.01)
})

test('a single button highlights the pressed side even without deformation', async (t) => {
  const { stage, page } = await fixture(t)
  await stage.evaluate((el) => {
    const ctx = el.source.getContext('2d')
    ctx.fillStyle = '#071523'
    ctx.fillRect(0, 0, 480, 300)
    el.invalidate()
    el.innerHTML =
      '<liquid-button spring="press" press-scale="1" style="position:absolute;left:88px;top:90px;width:140px;height:52px"></liquid-button>'
  })
  const stageBox = await stage.boundingBox()
  const point = async (x, y) => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.waitForTimeout(230)
    const frame = await capture(stage)
    await page.mouse.up()
    return frame
  }
  const left = await point(stageBox.x + 96, stageBox.y + 116)
  const right = await point(stageBox.x + 217, stageBox.y + 116)
  assert.ok(delta(left, right, 93, 102, 132, 30) > 0.7, 'highlight must follow the pressed finger')
})

test('the held switch responds to scale, contact, and shadow independently', async (t) => {
  const { stage, page } = await fixture(t)
  await stage.evaluate((el) => {
    el.innerHTML = `<liquid-switch checked spring="press" press-scale="1" outer-shadow="0"
      style="position:absolute;left:130px;top:100px;width:128px;height:56px"></liquid-switch>`
  })
  const toggle = page.locator('liquid-switch')
  await page.mouse.move(214, 112)
  await page.mouse.down()
  await page.waitForTimeout(1100)
  const compact = await capture(stage)
  await toggle.evaluate((el) => el.setAttribute('press-scale', '1.5'))
  const lifted = await capture(stage)
  assert.ok(delta(compact, lifted, 190, 92, 44, 10) > 4, 'lift extends beyond the track')
  await page.mouse.move(214, 145)
  const glint = await capture(stage)
  assert.ok(delta(lifted, glint, 196, 155, 36, 10) > 2, 'light follows vertical contact')
  await toggle.evaluate((el) => el.setAttribute('outer-shadow', '1'))
  assert.ok(delta(glint, await capture(stage), 196, 165, 36, 6) > 2, 'thumb casts a shadow')
  await page.mouse.up()
})

test('switch thumb composites onto the track and lifts without shrinking the track', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  for (const dpr of [1, 2]) {
    const page = await browser.newPage({
      deviceScaleFactor: dpr,
      viewport: { width: 240, height: 120 },
    })
    await page.setContent(
      '<style>body{margin:0}liquid-glass-stage{height:120px}liquid-switch{position:absolute;left:56px;top:32px;width:128px;height:56px}</style><liquid-glass-stage><liquid-switch checked spring="press" aria-label="Play"></liquid-switch></liquid-glass-stage>',
    )
    await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
    const stage = page.locator('liquid-glass-stage'),
      toggle = page.locator('liquid-switch')
    await stage.evaluate((el) => {
      const bg = document.createElement('canvas')
      bg.width = 240
      bg.height = 120
      bg.getContext('2d').fillRect(0, 0, 240, 120)
      el.source = bg
    })
    const at = (png, x, y, c) =>
      png.data[4 * (Math.floor(y * dpr) * png.width + Math.floor(x * dpr)) + c]
    const rgb = (png, x) => [0, 1, 2].map(c => at(png, x, 60, c))
    const lowBlue = (png) => {
      let min = 255
      for (let y = 36 * dpr; y < 84 * dpr; y++)
        for (let x = 90 * dpr; x < 181 * dpr; x++) {
          if (Math.hypot(Math.max(0, x / dpr - 156), y / dpr - 60) < 25)
            min = Math.min(min, png.data[4 * (y * png.width + x) + 2])
        }
      return min
    }
    const initial = await capture(stage)
    const origin = await toggle.boundingBox()
    assert.ok(
      lowBlue(initial) > 210,
      'blue under the thumb must not leak black: ' + lowBlue(initial),
    )
    assert.deepEqual(rgb(initial, 76), [50, 145, 255], 'blue track when on')
    assert.deepEqual(rgb(initial, 142), [255, 255, 255], 'white thumb when on')
    assert.ok(at(initial, 115, 60, 0) > 245, 'wide white capsule at rest')
    await page.mouse.move(145, 60)
    await page.mouse.down()
    await page.waitForTimeout(480)
    const down = await capture(stage)
    assert.deepEqual(await toggle.boundingBox(), origin)
    assert.ok(at(down, 140, 60, 0) < 160, 'press reveals the track through glass')
    assert.ok(at(down, 138, 24, 1) > 10, 'thumb grows beyond the track')
    await page.mouse.move(101, 60, { steps: 4 })
    await page.mouse.up()
    await page.waitForTimeout(850)
    const off = await capture(stage)
    assert.deepEqual(rgb(off, 98), [255, 255, 255], 'white thumb when off')
    assert.deepEqual(rgb(off, 155), [198, 197, 201], 'grey track when off')
    assert.equal(await toggle.getAttribute('checked'), null)
    await page.close()
  }
})

test('smooth union bridges a gap, mixes rim materials and separates on drag at either DPR', async (t) => {
  for (const scale of [1, 2]) {
    const { stage, glass, read } = await mergeFixture(t, scale)
    const merged = await read()
    const mid = merged(212, 150)
    assert.ok(mid[1] < 3 && Math.abs(mid[0] - mid[2]) < 10, 'bridge has both tints: ' + mid)
    assert.deepEqual(merged(140, 150), [255, 0, 0])
    assert.deepEqual(merged(284, 150), [0, 0, 255])
    assert.deepEqual(merged(212, 100), [128, 128, 128])
    assert.equal(merged(212, 120)[1], 0, 'curved neck')
    await glass.last().evaluate((el) => (el.style.left = '266px'))
    const split = await read()
    assert.deepEqual(split(233, 150), [128, 128, 128])
    await glass.last().evaluate((el) => {
      el.style.left = '224px'
      el.setAttribute('merge-group', 'independent')
    })
    assert.deepEqual((await read())(212, 150), [128, 128, 128])
    await glass.first().evaluate((el) => el.setAttribute('merge-group', 'independent'))
    assert.equal((await read())(212, 150)[1], 0)
    await glass.last().evaluate((el) => el.setAttribute('merge-distance', '0'))
    assert.deepEqual((await read())(212, 150), [128, 128, 128])
    assert.equal(await stage.locator('canvas').count(), 1)
  }
})

test('a chain of three glass lenses has one outer contour, no internal shadows, and releases GPU data', async (t) => {
  const { stage, glass, read, page } = await mergeFixture(t)
  await stage.evaluate((el) => {
    const gl = el.shadowRoot.querySelector('canvas').getContext('webgl2')
    const [first, second] = el.querySelectorAll('liquid-glass')
    first.style.left = '40px'
    second.style.left = '168px'
    const third = second.cloneNode(false)
    third.style.left = '296px'
    second.after(third)
    for (const lens of el.querySelectorAll('liquid-glass')) {
      lens.setAttribute('tint-opacity', '0')
      lens.setAttribute('highlight', '1')
      lens.setAttribute('outer-shadow', '0.8')
      lens.setAttribute('inner-shadow', '0.7')
      lens.setAttribute('light-angle', '0')
      lens.setAttribute('merge-distance', '80')
    }
    window.gl = gl
  })
  const chain = await read()
  for (const x of [159, 164, 168, 287, 292, 296])
    assert.ok(Math.abs(chain(x, 150)[0] - 128) < 3, 'no doubled rim or shadow at ' + x)
  const profile = Array.from({ length: 240 }, (_, i) => chain(100, 30 + i)[0])
  const top = profile.findIndex((v) => v > 200)
  assert.ok(top > 0 && top < 60, 'smooth union extends the lit contour above the original edge')
  assert.ok(
    profile[profile.length - 1 - top + 5] < 115,
    'shadow lies beyond the new bottom contour',
  )
  await stage.evaluate((el) => {
    const gl = window.gl
    gl.activeTexture(gl.TEXTURE2)
    window.table = gl.getParameter(gl.TEXTURE_BINDING_2D)
    gl.activeTexture(gl.TEXTURE1)
  })
  assert.equal(await page.evaluate(() => window.gl.isTexture(window.table)), true)
  await glass.nth(1).evaluate((el) => el.remove())
  const split = await read()
  assert.ok(split(164, 150)[0] < 120, 'outside edge casts shadow again')
  await glass.evaluateAll((els) => els.forEach((el) => el.remove()))
  assert.deepEqual((await read())(164, 150), [128, 128, 128])
  assert.equal(await page.evaluate(() => window.gl.isTexture(window.table)), false)
  assert.equal(await page.evaluate(() => window.gl.getError()), 0)
})
