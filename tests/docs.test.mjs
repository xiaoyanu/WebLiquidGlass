import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

test('Step 28 uses liquid sliders, cascades edits and exports a runnable example', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1360, height: 940 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(new URL('../offline/step-28.html', import.meta.url).href)
  const find = (selector) => page.locator(selector)
  const waitForPaint = () =>
    page.waitForFunction(
      () =>
        document.querySelector('.scene') &&
        [...document.querySelectorAll('liquid-glass-stage')].every((s) => s.renderCount > 0),
    )
  await waitForPaint()
  assert.equal(await find('input[type=range]').count(), 0)
  assert.equal(await find('.params liquid-slider[data-painted]').count(), 4)
  const slider = find('#p0')
  const layer = (i) => find('[data-layer="' + i + '"]').click()
  const source = () => find('#basic pre').textContent()
  const scene = find('#basic .scene')
  const button = find('#basic liquid-button')
  const initial = await scene.evaluate((s) => s.renderCount)
  await slider.press('ArrowRight')
  assert.match(await source(), /blurRadius: 0\.1/)
  await page.waitForFunction((n) => document.querySelector('.scene').renderCount > n, initial)
  const box = await find('#p1').boundingBox()
  const move = (fraction) =>
    page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2, { steps: 4 })
  await move(0.22)
  await page.mouse.down()
  await move(0.48)
  const middle = await find('#p1').evaluate((s) => s.value)
  await move(0.76)
  const end = await find('#p1').evaluate((s) => s.value)
  assert.ok(end > middle && middle > 9)
  await page.mouse.up()
  assert.ok((await source()).includes('strength: ' + end))
  await layer(1)
  await slider.press('ArrowRight')
  assert.equal(await scene.getAttribute('blur-radius'), '0.2')
  await layer(2)
  await slider.press('Home')
  assert.equal(await button.getAttribute('blur-radius'), '0')
  assert.equal(await find('#basic liquid-switch').evaluate((s) => s.knobBounce), 0)
  for (const language of ['Vue', 'React', 'Next.js', 'HTML']) {
    await find('#basic .codeHead').getByText(language, { exact: true }).click()
    assert.match(await source(), /blur-radius="0"/)
    assert.match(await source(), /blurRadius: 0\.1/)
    if (language === 'Next.js') assert.match(await source(), /use client/)
  }
  const dir = await mkdtemp(join(tmpdir(), 'glass-docs-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const [download] = await Promise.all([page.waitForEvent('download'), find('#basic .save').click()])
  const file = join(dir, 'example.html')
  await download.saveAs(file)
  const bundle = await readFile(new URL('../dist/liquid-glass.iife.js', import.meta.url), 'base64')
  assert.ok((await readFile(file, 'utf8')).includes(bundle))
  const standalone = await browser.newPage()
  await standalone.goto(pathToFileURL(file).href)
  await standalone.waitForFunction(
    () => document.querySelector('liquid-glass-stage')?.renderCount > 0,
    null,
    { timeout: 10000 },
  )
  await standalone.close()
  await find('.clear').first().click()
  assert.equal(await button.getAttribute('blur-radius'), null)
  assert.equal(await slider.evaluate((s) => s.value), 0.2)
  await layer(1)
  await find('.clear').first().click()
  assert.equal(await slider.evaluate((s) => s.value), 0.1)
  await find('.clearAll').click()
  assert.doesNotMatch(await source(), /LiquidGlass\.configure/)
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    for (const [name, attr] of Object.entries({
      slider: 'ticks',
      switch: 'knob-bounce',
      button: 'tint-opacity',
      glass: 'strength',
    })) {
      await find('.quick a[href="#' + name + '"]').click()
      await waitForPaint()
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
      await find('#custom .toggle').click()
      const control = find('#tuning')
      const old = await control.evaluate((s) => s.value)
      await control.press('ArrowRight')
      const value = await control.evaluate((s) => s.value)
      assert.ok(value > old)
      assert.equal(await find('#custom .scene liquid-' + name).getAttribute(attr), String(value))
      assert.ok((await find('#custom pre').textContent()).includes(attr + '="' + value + '"'))
      await find('#custom .reset').click()
      assert.equal(await control.evaluate((s) => s.value), old)
    }
    await find('.links a[href="#config"]').click()
    await waitForPaint()
  }
  assert.deepEqual(errors, [])
})
