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

test('Step 28 covers every public component and keeps the selection rails transparent on the light grid', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(new URL('../offline/step-28.html', import.meta.url).href)
  const scene = page.locator('#basic .scene')
  const visit = async (key) => {
    await page.locator('aside a[href="#' + key + '"]').evaluate((a) => a.click())
    await page.waitForFunction(() => document.querySelector('#basic .scene')?.renderCount > 0)
  }
  const declarations = await readFile(new URL('../src/react.ts', import.meta.url), 'utf8')
  const tags = Array.from(declarations.matchAll(/'(liquid-[a-z-]+)':/g), (m) => m[1])
  const links = await page
    .locator('aside a:not([href="#config"])')
    .evaluateAll((as) => as.map((a) => a.hash.slice(1)))
  assert.equal(links.length, tags.length)
  for (const key of links) {
    await visit(key)
    const tag =
      key === 'stage' ? 'liquid-glass-stage' : 'liquid-' + key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
    assert.ok(tags.includes(tag), tag)
    if (key !== 'stage') assert.ok(await scene.locator(tag).count(), key)
    const code = await page.locator('#basic pre').textContent()
    assert.ok(code.includes('<' + tag), key)
    assert.ok(await page.locator('article tbody tr').count(), key)
    if (key === 'option')
      assert.equal(await scene.locator('liquid-select button span').first().textContent(), '待发布')
    if (key === 'wheel') assert.equal(await scene.locator('liquid-wheel').evaluate((el) => el.value), '15')
    if (key === 'accordionItem') assert.ok(await scene.locator('liquid-accordion-item[data-open]').count())
    if (key === 'input') await scene.locator('input').fill('test@example.com')
    if (key === 'buttonGroup') {
      const items = scene.locator('liquid-button-group > button')
      assert.equal(await items.count(), 3)
      await items.nth(1).click()
      assert.deepEqual(await items.evaluateAll(bs => bs.map(b => [b.ariaPressed, b.tabIndex])),
        [['false', -1], ['true', 0], ['false', -1]])
      await page.waitForFunction(() => getComputedStyle(document.querySelector('liquid-button-group > [aria-pressed=true]')).boxShadow !== 'none')
    }
    if (key === 'toaster') assert.equal(await scene.locator('liquid-toast[open]').count(), 1)
    if (!['segmented', 'segment', 'tabBar', 'tab'].includes(key)) continue
    assert.doesNotMatch(code, / (tint|tint-opacity|blur-radius|rest-frost|strength|thickness|highlight|inner-shadow|outer-shadow)=/)
    const control = scene.locator('liquid-segmented,liquid-tab-bar')
    await page.waitForFunction(() => document.querySelector('#basic .scene > [data-painted]'))
    const pixels = await control.screenshot()
    // Sample the actual WebGL output. A dark rail averages about 180 on this grid.
    const brightness = await page.evaluate(async (base64) => {
      const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + base64)).blob())
      const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')
      ctx.drawImage(img, 0, 0)
      const { data } = ctx.getImageData(0, 0, img.width, img.height)
      let total = 0
      for (let i = 0; i < data.length; i += 4) total += data[i + 1]
      return total / (img.width * img.height)
    }, pixels.toString('base64'))
    assert.ok(brightness > 215 && brightness < 250, key + ' brightness ' + brightness)
    const previous = await control.evaluate((el) => el.value)
    await control
      .locator('liquid-segment,liquid-tab')
      .nth(previous === 'month' ? 0 : 1)
      .click()
    assert.notEqual(await control.evaluate((el) => el.value), previous)
    await page.locator('#frost').press('ArrowRight')
    assert.equal(await scene.getAttribute('rest-frost'), '0.47')
    assert.match(await page.locator('#basic pre').textContent(), /rest-frost="0.47"/)
    await page.locator('#basic .reset').click()
    assert.equal(await scene.getAttribute('rest-frost'), null)
    assert.doesNotMatch(await page.locator('#basic pre').textContent(), /rest-frost=/)
  }
  await page.setViewportSize({ width: 320, height: 850 })
  for (const key of ['segmented', 'tabBar', 'accordion', 'buttonGroup', 'dateReel', 'toaster']) {
    await visit(key)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320, key)
    assert.ok(await scene.evaluate((el) => el.scrollWidth <= el.clientWidth), key)
  }
  assert.deepEqual(errors, [])
})
