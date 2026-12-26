import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

async function mount(t, html, reducedMotion = 'reduce') {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 620, height: 440 }, reducedMotion })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  t.after(() => assert.deepEqual(errors, []))
  await page.setContent(`<style>body{margin:0}liquid-glass-stage {display:flex;align-items:center;
    justify-content:center;height:360px}button{font:inherit}</style>
    <liquid-glass-stage id="scene">${html}</liquid-glass-stage>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    const source = document.createElement('canvas')
    source.width = 620
    source.height = 360
    const ctx = source.getContext('2d')
    for (let x = 0; x < source.width; x += 8) {
      ctx.fillStyle = x % 16 ? '#10569c' : '#f8ac82'
      ctx.fillRect(x, 0, 8, 360)
    }
    scene.source = source
  })
  await page.waitForFunction(() => scene.renderCount > 0)
  return page
}

test('a dropdown stretches from the trigger, honors local tempo and maintains its check groups', async t => {
  const page = await mount(t, `<liquid-dropdown-menu id="menu" tempo="quick">
    <liquid-button slot="trigger">Options</liquid-button>
    <button role="menuitemcheckbox" data-keep-open>Grid</button>
    <button role="menuitemradio" data-group="mode" aria-checked="true">A</button>
    <button role="menuitemradio" data-group="mode" data-keep-open>B</button>
    <button role="menuitemradio" data-group="size" aria-checked="true">Large</button>
    </liquid-dropdown-menu>`, 'no-preference')
  const timing = await page.evaluate(() => {
    menu.show()
    const panel = menu.shadowRoot.getElementById('panel')
    const clock = panel.getAnimations()[0]
    const length = clock.effect.getTiming().duration
    const opening = length / clock.playbackRate
    const stretch = panel.hasAttribute('data-stretch')
    clock.currentTime = length * .5
    menu.close()
    const closing = -length / clock.playbackRate
    menu.show()
    return [stretch, Math.round(opening), Math.round(closing)]
  })
  assert.deepEqual(timing, [true, 250, 200])
  await page.getByRole('menuitemcheckbox').click()
  assert.equal(await page.getByRole('menuitemcheckbox').getAttribute('aria-checked'), 'true')
  await page.getByRole('menuitemradio', { name: 'B' }).click()
  assert.deepEqual(await page.getByRole('menuitemradio').evaluateAll(rows => rows.map(r => r.ariaChecked)),
    ['false', 'true', 'true'])
  await page.keyboard.press('Escape')
  await page.getByRole('menu').waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(() => document.activeElement.localName), 'liquid-button')
})

test('search filters by group or accent-insensitive text and commits only on activation', async t => {
  const page = await mount(t, `<form><liquid-select name="city" search="Find city" empty="Nothing">
    <liquid-option value="a">Paris</liquid-option>
    <liquid-option value="b" group="Canada">Montréal</liquid-option>
    <liquid-option value="c" disabled group="Canada">Toronto</liquid-option>
  </liquid-select></form>`)
  const city = () => page.evaluate(() => new FormData(document.querySelector('form')).get('city'))
  await page.getByRole('combobox').click()
  const search = page.getByRole('searchbox')
  await search.fill('other')
  await page.getByText('Nothing').waitFor()
  await search.press('Enter')
  assert.equal(await city(), 'a')
  await search.fill('canada')
  assert.equal(await page.getByRole('option').count(), 2)
  await search.fill('montreal')
  assert.equal(await page.getByRole('option').count(), 1)
  await search.press('Enter')
  assert.equal(await city(), 'b')
  await page.getByRole('combobox').click()
  assert.equal(await search.inputValue(), '')
  assert.equal(await page.getByRole('option').count(), 3)
})

test('custom lens follows external state without editing focus or ARIA', async t => {
  const page = await mount(t, `<liquid-lens id="lens">
    <button style="width:110px;height:50px;background:none;border:none" aria-pressed="true">One</button>
    <button style="width:110px;height:50px;background:none;border:none" aria-pressed="false">Two</button>
    </liquid-lens>`)
  const frames = async () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
  const picture = async () => { await frames(); return page.locator('#lens').screenshot() }
  const original = await picture()
  await page.evaluate(() => { lens.children[0].ariaPressed = 'false'; lens.children[1].ariaPressed = 'true' })
  const second = await picture()
  assert.ok(!original.equals(second))
  assert.equal(await page.evaluate(() => document.activeElement.localName), 'body')
  assert.deepEqual(await page.locator('#lens button').evaluateAll(items => items.map(i => i.ariaPressed)), ['false', 'true'])
})

test('swaps respect grapheme clusters and reveals measure content without duplicating its accessible label', async t => {
  const page = await mount(t, `<liquid-button><liquid-reveal id="label" keep>
    <span slot="icon">+</span>New task</liquid-reveal></liquid-button>
    <liquid-swap id="word">Hello</liquid-swap>`, 'no-preference')
  const durations = await page.evaluate(async () => {
    LiquidGlass.setGlassTempo('quick')
    word.textContent = '👍🏽好'
    await Promise.resolve()
    return word.shadowRoot.getAnimations().map(a => a.effect.getTiming().duration)
  })
  assert.deepEqual(durations, [250, 250])
  const before = await page.locator('#label').boundingBox()
  await page.evaluate(() => { label.shown = true })
  await page.waitForFunction(w => label.offsetWidth > w + 20, before.width)
  assert.equal(await page.getByRole('button', { name: /New task/ }).count(), 1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => { word.textContent = 'Ready' })
  assert.equal(await page.getByText('Ready', { exact: true }).count(), 1)
  assert.equal(await page.evaluate(() => word.shadowRoot.getAnimations().length), 0)
})

test('inline dialog stays within its frame and validation feedback clears on correction', async t => {
  const page = await mount(t, `<liquid-dialog id="pane" inline aria-label="Edit">
    <button slot="trigger">Edit</button>
    <liquid-input><input type="email"><span slot="error">Email required</span></liquid-input>
    </liquid-dialog>`)
  await page.getByRole('button').click()
  assert.equal(await page.getByRole('dialog').evaluate(d => d.matches(':modal')), false)
  const field = page.getByRole('textbox')
  await field.fill('wrong')
  assert.equal(await field.evaluate(i => i.checkValidity()), false)
  await page.getByRole('alert').waitFor()
  await field.fill('user@example.test')
  await page.getByRole('alert').waitFor({ state: 'hidden' })
  await field.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
})

test('page sweep waits for work, runs once, draws its wave and releases the overlay', async t => {
  const page = await mount(t, '<button>Start</button>', 'no-preference')
  const started = await page.evaluate(() => {
    window.failures = []
    window.addEventListener('liquid-sweep-error', e => failures.push(String(e.detail)))
    const options = { ...LiquidGlass.sweepFrom(document.querySelector('button'), 'center'),
      work: new Promise(resolve => window.finish = resolve),
      change: () => { document.title += 'x'; document.body.style.background = '#345' } }
    return [LiquidGlass.sweepPage(options), LiquidGlass.sweepPage(options), document.title]
  })
  assert.deepEqual(started, [true, false, ''])
  await page.evaluate(() => finish())
  await page.waitForFunction(() => document.title === 'x' && document.querySelector('body > canvas'))
  await page.waitForFunction(() => !document.querySelector('body > canvas'))
  assert.deepEqual(await page.evaluate(() => failures), [])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await page.evaluate(() => LiquidGlass.sweepPage({ change: () => document.title += 'x' })), false)
  assert.equal(await page.title(), 'x')
})

test('sized buttons and rails keep their geometry separate from checkable controls', async t => {
  const page = await mount(t, '<div><liquid-button icon-only>+</liquid-button><liquid-action-button>Save</liquid-action-button><liquid-slide-confirm no-hint mirror><b slot="icon">+</b>Slide</liquid-slide-confirm><liquid-switch size="xl"></liquid-switch><liquid-checkbox size="xl"></liquid-checkbox></div>')
  const metrics = await page.evaluate(() => {
    const [button, action, slide, toggle, box] = scene.querySelector('div').children
    const sizes = [null, 'sm', 'md', 'lg', 'xl'].map(size => {
      if (size) button.size = action.size = slide.size = size
      return [button.size, button.offsetWidth, button.offsetHeight, action.offsetHeight, slide.offsetHeight]
    })
    return [sizes, toggle.offsetHeight, box.offsetHeight, !!slide.shadowRoot.querySelector('[data-icon]')]
  })
  assert.deepEqual(metrics, [[['md',40,40,40,48], ['sm',32,32,32,40], ['md',40,40,40,48],
    ['lg',48,48,48,56], ['xl',64,64,64,96]], 28, 26, true])
})

test('cards inherit text colour over both light and dark backgrounds', async t => {
  const page = await mount(t, '<liquid-card id="first" radius="18" style="width:200px;height:120px">One</liquid-card><liquid-card id="second" style="width:200px;height:120px">Two</liquid-card>')
  await page.evaluate(() => {
    const bg = document.createElement('canvas')
    bg.width = 1800
    bg.height = 360
    const ctx = bg.getContext('2d')
    ctx.fillRect(0, 0, 900, 360)
    ctx.fillStyle = 'white'
    ctx.fillRect(900, 0, 900, 360)
    scene.source = bg
  })
  await page.waitForFunction(() => scene.renderCount > 1)
  assert.ok(await page.evaluate(() => [first, second].every(card =>
    getComputedStyle(card).color === getComputedStyle(scene).color)))
  assert.equal(await page.evaluate(() => getComputedStyle(first).borderTopLeftRadius), '18px')
})

test('dragging a custom lens activates only the destination and skips disabled items', async t => {
  const page = await mount(t, '<liquid-lens id="lens"><button aria-pressed="true">Source</button><button>Destination</button><button disabled>Disabled</button></liquid-lens>')
  await page.evaluate(() => {
    window.hits = []
    lens.addEventListener('click', e => hits.push(e.target.textContent))
  })
  for (const name of ['Destination', 'Disabled']) {
    await page.getByText('Source').hover()
    await page.mouse.down()
    await page.getByText(name).hover()
    await page.mouse.up()
  }
  assert.deepEqual(await page.evaluate(() => hits), ['Destination'])
  assert.equal(await page.evaluate(() => lens.firstElementChild.ariaPressed), 'true')
})
