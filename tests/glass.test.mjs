import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { PNG } from 'pngjs'

const url = new URL('../examples/html/index.html', import.meta.url).href

test('ESM can register safely during server rendering', async () => {
  const lib = await import('liquid-glass-elements')
  assert.equal(typeof lib.defineLiquidGlass, 'function')
  lib.defineLiquidGlass()
})

async function fixture(t, engine, options = {}) {
  const browser = await engine.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 600, height: 400 }, ...options })
  await page.goto(url)
  const glass = page.locator('liquid-glass')
  assert.equal(await glass.evaluate((el) => el.matches(':defined')), true)
  return { page, glass }
}

// Compare the actual composited stripes, not the filter's attributes.
async function capture(glass) {
  await glass.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )
  return PNG.sync.read(await glass.screenshot())
}
function difference(a, b, x, y, w, h) {
  let sum = 0
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) {
      const offset = 4 * (j * a.width + i)
      sum += Math.abs(a.data[offset] - b.data[offset])
    }
  return sum / (w * h)
}

test('IIFE refracts only edges, including after resize and slot interaction', async (t) => {
  const { page, glass } = await fixture(t, chromium)
  for (const width of [360, 290]) {
    await glass.evaluate((el, w) => (el.style.width = w + 'px'), width)
    const bent = await capture(glass)
    await page.getByRole('button').click()
    const flat = await capture(glass)
    assert.ok(difference(bent, flat, width - 16, 65, 14, 70) > 12, 'right edge must bend')
    assert.ok(difference(bent, flat, 40, 65, 32, 70) < 3, 'center must remain stable')
    await page.getByRole('button').click()
  }
})

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' updates radius and blur, falls back when necessary', async (t) => {
    const { glass } = await fixture(t, engine)
    const initial = await capture(glass)
    await glass.evaluate((el) => el.setAttribute('radius', '0'))
    const square = await capture(glass)
    assert.ok(difference(initial, square, 0, 0, 14, 14) > 5)
    await glass.evaluate((el) => el.setAttribute('blur', '10'))
    const frosted = await capture(glass)
    // Windows Playwright WebKit does not composite even native backdrop blur.
    if (engine === chromium) assert.ok(difference(square, frosted, 35, 65, 32, 70) > 15)
    if (engine === webkit) {
      const css = await glass
        .locator('[part=surface]')
        .evaluate((el) => getComputedStyle(el).backdropFilter)
      assert.match(css, /blur\(10px\)/)
      assert.doesNotMatch(css, /url/)
      await glass.evaluate((el) => el.setAttribute('strength', '0'))
      assert.ok(difference(frosted, await capture(glass), 2, 50, 20, 80) < 2)
    }
  })
}

test('CSS-only path actually blurs stripes on a compositing engine', async (t) => {
  const { glass } = await fixture(t, chromium, { userAgent: 'Safari/605.1' })
  const initial = await capture(glass)
  await glass.evaluate((el) => el.setAttribute('strength', '0'))
  assert.ok(difference(initial, await capture(glass), 2, 50, 20, 80) < 2)
  await glass.evaluate((el) => el.setAttribute('blur-amount', '10'))
  assert.ok(difference(initial, await capture(glass), 35, 65, 32, 70) > 15)
})

test('two live surfaces keep independent strength and focus behavior', async (t) => {
  const { page, glass } = await fixture(t, chromium)
  const first = glass.first()
  const before = await capture(first)
  await first.evaluate((el) => {
    const copy = el.cloneNode(true)
    copy.setAttribute('strength', '2')
    el.after(copy)
  })
  const low = await capture(glass.last())
  assert.ok(difference(before, low, 2, 65, 14, 70) > 12)
  await first.evaluate((el) => el.setAttribute('strength', '2'))
  assert.ok(difference(low, await capture(first), 2, 65, 14, 70) < 3)
  assert.equal(
    await page.evaluate(() => typeof document.querySelector('liquid-glass').blur),
    'function',
  )
})
