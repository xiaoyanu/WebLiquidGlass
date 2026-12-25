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
    toggle.setAttribute('rest-frost', '0.32')
  })
  assert.ok(builtin.equals(await capture()), 'the default knob is translucent')
  await page.evaluate(() => {
    document.querySelector('#a liquid-switch').removeAttribute('rest-frost')
    LiquidGlass.configure({ restFrost: 1 })
  })
  const opaque = await capture()
  assert.ok(!opaque.equals(builtin), 'global frost can restore the opaque knob')
  await page.evaluate(() => document.querySelector('#a').setAttribute('rest-frost', '0.32'))
  assert.ok(builtin.equals(await capture()), 'the stage overrides global frost')
  assert.deepEqual(errors, [])
})
