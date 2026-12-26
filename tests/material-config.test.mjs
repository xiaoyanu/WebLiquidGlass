import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

test('public material API is safe to initialize on the server', async () => {
  const { configure, reset, defineLiquidGlass } = await import('liquid-glass-elements')
  defineLiquidGlass({ blurRadius: 4 })
  configure({ strength: 0 })
  reset()
  assert.equal(globalThis.customElements, undefined)
})

test('material inheritance renders the same pixels as explicit attributes, including zero and removal', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    LiquidGlass.defineLiquidGlass({ blurRadius: 6, strength: 13 })
    const bg = document.createElement('canvas')
    bg.width = 360
    bg.height = 104
    const ctx = bg.getContext('2d')
    for (let x = 0; x < bg.width; x += 4) {
      ctx.fillStyle = x % 8 ? '#105094' : '#fa9020'
      ctx.fillRect(x, 0, 4, bg.height)
    }
    for (const id of ['a', 'b']) {
      const stage = document.createElement('liquid-glass-stage')
      stage.id = id
      stage.style.cssText = 'display:flex;justify-content:space-evenly;align-items:center;width:360px;height:104px'
      stage.innerHTML = '<liquid-glass style="width:114px;height:68px"></liquid-glass><liquid-button>Save</liquid-button><liquid-switch></liquid-switch>'
      stage.source = bg
      document.body.append(stage)
    }
  })
  await page.waitForFunction(() => ['a', 'b'].every(id => document.getElementById(id).renderCount))
  const capture = async (id = 'a') => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    return page.locator('#' + id).screenshot()
  }
  const shared = await capture()
  assert.ok(shared.equals(await capture('b')))
  await page.evaluate(() => {
    document.querySelector('#a').setAttribute('blur-radius', '3')
    document.querySelector('#a liquid-button').setAttribute('blur-radius', '0')
  })
  const local = await capture()
  assert.ok(!local.equals(shared))
  assert.ok(shared.equals(await capture('b')), 'another stage is unaffected')
  await page.evaluate(() => {
    LiquidGlass.reset()
    for (const el of document.querySelector('#b').children) {
      el.setAttribute('blur-radius', el.localName === 'liquid-button' ? '0' : '3')
      el.setAttribute('strength', '13')
    }
  })
  assert.ok(local.equals(await capture('b')), 'scene and global overrides match explicit attributes')
  const withoutGlobal = await capture()
  await page.evaluate(() => {
    LiquidGlass.configure({ strength: 13 })
    LiquidGlass.configure({ blurRadius: 6 })
  })
  assert.ok(local.equals(await capture()), 'updates merge and local overrides survive')
  await page.evaluate(() => document.querySelector('#a liquid-button').removeAttribute('blur-radius'))
  assert.ok(!local.equals(await capture()), 'removing zero restores the stage value')
  await page.evaluate(() => document.querySelector('#a').removeAttribute('blur-radius'))
  assert.ok(shared.equals(await capture()))
  await page.evaluate(() => {
    const stage = document.querySelector('#a')
    stage.remove()
    LiquidGlass.configure({ strength: null, blurRadius: null })
    document.body.append(stage)
  })
  const builtin = await capture()
  assert.ok(!builtin.equals(shared))
  assert.ok(!builtin.equals(withoutGlobal))
  await page.evaluate(() => LiquidGlass.configure({ tint: '#3ca', tintOpacity: .55, highlight: 0 }))
  const colored = await capture()
  assert.ok(!colored.equals(builtin))
  await assert.rejects(page.evaluate(() => LiquidGlass.configure({ tint: '#fff', strength: NaN })), /strength/)
  assert.ok(colored.equals(await capture()), 'invalid patches apply nothing')
  await page.evaluate(() => LiquidGlass.reset())
  assert.ok(builtin.equals(await capture()))
  await page.evaluate(() => {
    const toggle = document.querySelector('#a liquid-switch')
    if (toggle.knobBounce !== 0) throw new Error('unexpected default bounce')
    toggle.setAttribute('rest-frost', '1')
  })
  assert.ok(builtin.equals(await capture()), 'the default knob is white')
  await page.evaluate(() => {
    document.querySelector('#a liquid-switch').removeAttribute('rest-frost')
    LiquidGlass.configure({ restFrost: 0.32 })
  })
  const translucent = await capture()
  assert.ok(!translucent.equals(builtin), 'global frost can make the knob translucent')
  await page.evaluate(() => document.querySelector('#a').setAttribute('rest-frost', '1'))
  assert.ok(builtin.equals(await capture()), 'the stage overrides global frost')
  assert.deepEqual(errors, [])
})

test('bare controls render their built-in glass and restore it after overrides are cleared', async t => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.setContent(`<liquid-glass-stage style="display:grid;place-items:center;width:480px;height:300px">
    <liquid-tab-bar><liquid-tab value="a">A</liquid-tab><liquid-tab value="b">B</liquid-tab></liquid-tab-bar>
    <liquid-input><input placeholder="Email"></liquid-input>
    <liquid-search></liquid-search>
  </liquid-glass-stage>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  const stage = page.locator('liquid-glass-stage')
  await stage.evaluate(el => {
    const bg = document.createElement('canvas')
    bg.width = 480
    bg.height = 300
    const ctx = bg.getContext('2d')
    ctx.fillStyle = '#ececef'
    ctx.fillRect(0, 0, 480, 300)
    ctx.fillStyle = '#9296ac'
    for (let x = 0; x < 480; x += 18) ctx.fillRect(x, 0, 1, 300)
    el.source = bg
  })
  await page.waitForFunction(() => document.querySelector('liquid-glass-stage').renderCount > 0)
  const capture = async () => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    return stage.screenshot()
  }
  const builtin = await capture()
  await stage.evaluate(el => {
    for (const item of el.children) {
      const select = item.matches('liquid-tab-bar')
      const attrs = { tint: '#fff', 'tint-opacity': select ? 0 : .14, 'blur-radius': select ? 0 : .6, highlight: 1,
        strength: select ? 20 : 15, thickness: select ? 15 : 13,
        'inner-shadow': select ? .26 : .18, 'outer-shadow': .11 }
      if (select) attrs['rest-frost'] = .1
      for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value)
    }
    LiquidGlass.configure({ tint: '#000', tintOpacity: .7, blurRadius: 0 })
  })
  assert.ok(builtin.equals(await capture()), 'element overrides match the unconfigured component')
  await stage.evaluate(el => {
    for (const item of el.children) {
      for (const name of ['tint', 'tint-opacity', 'blur-radius']) item.removeAttribute(name)
    }
  })
  assert.ok(!builtin.equals(await capture()), 'global tint and zero blur take effect')
  await stage.evaluate(el => {
    el.setAttribute('tint', '#fff')
    el.setAttribute('tint-opacity', '.14')
    el.setAttribute('blur-radius', '.6')
    el.querySelector('liquid-tab-bar').setAttribute('tint-opacity', '0')
    el.querySelector('liquid-tab-bar').setAttribute('blur-radius', '0')
  })
  assert.ok(builtin.equals(await capture()), 'stage overrides global values')
  await stage.evaluate(el => {
    LiquidGlass.reset()
    for (const name of ['tint', 'tint-opacity', 'blur-radius']) el.removeAttribute(name)
    el.querySelector('liquid-tab-bar').setAttribute('tint-opacity', '0')
    el.querySelector('liquid-tab-bar').setAttribute('blur-radius', '0')
  })
  assert.ok(builtin.equals(await capture()), 'removal restores the built-in tint and blur')
})

test('input and search share a focus cue independent of the text colour', async t => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.setContent('<liquid-input><input></liquid-input><liquid-search></liquid-search>')
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  const fields = page.locator('liquid-input .field, liquid-search .body')
  const read = el => {
    const { boxShadow, outlineStyle, outlineWidth } = getComputedStyle(el)
    const glow = el.getRootNode().querySelector('.glow')
    const { backgroundColor, filter, opacity } = getComputedStyle(glow, '::before')
    return { boxShadow, outlineStyle, outlineWidth, backgroundColor, filter, opacity,
      visible: glow.checkVisibility(), animations: glow.getAnimations({ subtree: true }).length }
  }
  let cue
  for (const [i, selector] of ['body > liquid-input .field', 'liquid-search .body'].entries()) {
    const field = page.locator(selector)
    const input = page.locator('input').nth(i)
    await input.click()
    const actual = await field.evaluate(read)
    assert.equal(actual.outlineStyle, 'none')
    assert.equal(actual.boxShadow, 'none', 'no tight shadow on the glass rim')
    assert.ok(actual.visible)
    assert.equal(actual.backgroundColor, 'rgb(100, 186, 255)')
    assert.equal(actual.filter, 'blur(40px)')
    assert.ok(+actual.opacity > 0 && +actual.opacity < .4)
    assert.equal(actual.animations, 0, 'reduced motion keeps the glow still')
    assert.equal(await page.locator('.glow:visible').count(), 1, 'search suppresses its nested glow')
    if (i) assert.deepEqual(actual, cue)
    cue = actual
    await page.evaluate(() => { document.body.style.color = 'white' })
    assert.deepEqual(await field.evaluate(read), actual)
    await page.evaluate(() => document.body.style.setProperty('--input-focus', 'rebeccapurple'))
    assert.equal((await field.evaluate(read)).backgroundColor, 'rgb(102, 51, 153)')
    await input.blur()
    assert.equal((await field.evaluate(read)).visible, false)
    await page.evaluate(() => { document.body.removeAttribute('style') })
  }
  await page.locator('body > liquid-input input').evaluate(el => {
    el.setAttribute('aria-invalid', 'true')
    el.focus()
  })
  assert.match((await fields.first().evaluate(read)).boxShadow, /255, 136, 125/)
  assert.equal((await fields.first().evaluate(read)).visible, false)
  await page.emulateMedia({ forcedColors: 'active' })
  await page.locator('liquid-search input').focus()
  const forced = await page.locator('liquid-search .body').evaluate(read)
  assert.equal(forced.outlineWidth, '2px')
  assert.equal(forced.visible, false)
})

test('the focus light breathes and drifts only while editing', async t => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'no-preference' })
  await page.setContent('<liquid-input><input></liquid-input><liquid-search></liquid-search>')
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  for (const selector of ['body > liquid-input', 'liquid-search']) {
    const host = page.locator(selector)
    const input = host.locator('input')
    await input.focus()
    const glow = host.locator('.glow:visible')
    const [low, high] = await glow.evaluate(el => {
      const motion = el.getAnimations({ subtree: true }).find(a => a.animationName === 'breathe')
      if (motion.playState !== 'running') throw new Error('Expected a running focus animation')
      return [0, 4000].map(time => {
        motion.currentTime = time
        const style = getComputedStyle(el, '::before')
        return { opacity: +style.opacity, transform: style.transform }
      })
    })
    assert.ok(low.opacity > 0 && low.opacity < high.opacity && high.opacity < .4)
    assert.notEqual(low.transform, high.transform)
    await input.blur()
    await glow.waitFor({ state: 'hidden', timeout: 2000 })
    assert.equal(await host.evaluate(el =>
      el.shadowRoot.querySelector('.glow').getAnimations({ subtree: true }).length), 0)
  }
})
