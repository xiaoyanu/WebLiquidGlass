import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(async () => browser.close())

const fields = `<form id="login">
  <label for="name">账号</label>
  <liquid-input size="lg" clear-label="清除账号">
    <span slot="start">@</span><input id="name" name="user" required autocomplete="username">
    <span slot="end">.com</span>
  </liquid-input>
  <liquid-input show-label="显示密码" hide-label="隐藏密码">
    <input id="pass" name="password" type="password" minlength="6" required>
  </liquid-input>
  <button type="submit">提交</button><button type="reset">重置</button>
</form>`

async function setup(t, html = fields, options = {}) {
  const page = await browser.newPage({ viewport: { width: 480, height: 360 }, reducedMotion: 'reduce', ...options })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  if (!html) return page
  await page.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{margin:0}liquid-glass-stage{height:340px;display:grid;place-items:center;color:white}
    form{display:grid;gap:6px}button{width:max-content}</style>
    <liquid-glass-stage>${html}</liquid-glass-stage>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  assert.ok(await page.evaluate(() => !!customElements.get('liquid-input')), 'input registered')
  await page.evaluate(() => {
    window.submissions = []
    document.addEventListener('submit', e => {
      e.preventDefault()
      submissions.push([...new FormData(e.target)])
    })
  })
  return page
}

const focus = page => page.evaluate(() => document.activeElement.id)
const button = (page, name) => page.getByRole('button', { name, exact: true })

test('labels and adornments focus the native input, Enter validates and submits each name once', async t => {
  const page = await setup(t)
  for (const target of ['label', '[slot=start]', '[slot=end]']) {
    await page.locator('#pass').focus()
    await page.locator(target).click()
    assert.equal(await focus(page), 'name')
  }
  await page.keyboard.press('Enter')
  assert.deepEqual(await page.evaluate(() => submissions), [])
  await page.getByLabel('账号', { exact: true }).fill('雪山')
  await page.locator('#pass').fill('short')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('#pass').evaluate(input => input.validity.tooShort), true)
  await page.keyboard.insertText('er')
  await page.keyboard.press('Enter')
  assert.deepEqual(await page.evaluate(() => submissions), [[['user', '雪山'], ['password', 'shorter']]])
  await button(page, '重置').click()
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.deepEqual(await page.locator('liquid-input').evaluateAll(items => items.map(el => el.value)), ['', ''])
  assert.equal(await button(page, '清除账号').count(), 0)
})

test('Chinese IME preedit survives the clear action and commits without an extra edit or submit', async t => {
  const page = await setup(t)
  const cdp = await page.context().newCDPSession(page)
  await page.locator('#name').focus()
  await page.evaluate(() => {
    window.edits = []
    for (const type of ['compositionstart', 'compositionend', 'input'])
      document.addEventListener(type, e => edits.push([type, e.data]))
  })
  await cdp.send('Input.imeSetComposition', { text: 'xue', selectionStart: 3, selectionEnd: 3 })
  await page.locator('liquid-input').first().evaluate(el => el.clear())
  assert.equal(await page.locator('#name').inputValue(), 'xue')
  await cdp.send('Input.insertText', { text: '雪' })
  assert.equal(await page.locator('#name').inputValue(), '雪')
  assert.deepEqual(await page.evaluate(() => edits.filter(([type]) => type === 'input')), [['input', 'xue'], ['input', '雪']])
  assert.deepEqual(await page.evaluate(() => [edits.at(-1), submissions]), [['compositionend', '雪'], []])
  assert.equal(await button(page, '清除账号').count(), 1)
})

test('clear is cancelable and emits one native input and change pair before returning focus', async t => {
  const page = await setup(t)
  const name = page.locator('#name')
  await name.fill('林')
  await name.evaluate(el => {
    window.events = []
    el.addEventListener('beforeinput', e => e.preventDefault(), { once: true })
    for (const type of ['beforeinput', 'input', 'change'])
      el.addEventListener(type, e => events.push([e.type, e.target.value]))
  })
  await button(page, '清除账号').click()
  assert.equal(await name.inputValue(), '林')
  await button(page, '清除账号').click()
  assert.equal(await focus(page), 'name')
  await page.locator('#pass').focus()
  assert.deepEqual(await page.evaluate(() => events), [
    ['beforeinput', '林'], ['beforeinput', '林'], ['input', ''], ['change', ''],
  ])
  assert.equal(await button(page, '清除账号').count(), 0)
})

test('password reveal keeps the selection, never reflects the password and respects canceled resets', async t => {
  const page = await setup(t)
  const pass = page.locator('#pass')
  await pass.fill('sample')
  await pass.evaluate(input => input.setSelectionRange(1, 4, 'backward'))
  await button(page, '显示密码').click()
  assert.deepEqual(await pass.evaluate(input => [input.type, input.selectionStart, input.selectionEnd,
    input.selectionDirection, input.parentElement.outerHTML.includes(input.value)]), ['text', 1, 4, 'backward', false])
  assert.equal(await focus(page), 'pass')
  assert.equal(await button(page, '隐藏密码').count(), 1)
  await page.evaluate(() => {
    document.addEventListener('reset', e => e.preventDefault(), { once: true })
    document.querySelector('form').reset()
  })
  assert.equal(await pass.getAttribute('type'), 'text')
  await button(page, '重置').click()
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.equal(await pass.getAttribute('type'), 'password')
  assert.equal(await pass.inputValue(), '')
  assert.deepEqual(await page.evaluate(() => submissions), [])
})

test('external forms, default values, disabled fieldsets and replacement inputs update the controls', async t => {
  const page = await setup(t, `<form id="external"></form><fieldset><liquid-input>
    <input form="external" name="q" value="initial"></liquid-input></fieldset>`)
  const host = page.locator('liquid-input')
  const clear = button(page, 'Clear')
  assert.equal(await clear.count(), 1)
  await host.evaluate(el => { el.value = 'next'; el.input.readOnly = true })
  assert.equal(await clear.count(), 0)
  await host.evaluate(el => { el.input.readOnly = false; el.parentElement.disabled = true })
  assert.equal(await clear.count(), 0)
  await host.evaluate(el => { el.parentElement.disabled = false; el.input.form.reset() })
  assert.equal(await clear.count(), 1)
  assert.equal(await host.evaluate(el => el.value), 'initial')
  await host.evaluate(el => { el.innerHTML = '<input type="password" value="example">'; el.setAttribute('no-clear', '') })
  assert.equal(await clear.count(), 0)
  await button(page, 'Show password').press('Space')
  assert.equal(await host.evaluate(el => el.input.type), 'text')
  assert.equal(await host.evaluate(el => {
    const input = el.input
    el.remove()
    return input.type
  }), 'password')
})

test('validation feedback can replay without replacing author transforms and respects reduced motion', async t => {
  const page = await setup(t, fields, { reducedMotion: 'no-preference' })
  const field = page.locator('liquid-input').first()
  const result = await field.evaluate(el => {
    el.style.transform = 'translateY(3px)'
    el.input.checkValidity()
    const animation = el.getAnimations()[0]
    animation.finish()
    el.input.checkValidity()
    return [animation.effect.composite, el.getAnimations().length, el.style.transform]
  })
  assert.deepEqual(result, ['add', 1, 'translateY(3px)'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await field.evaluate(el => {
    el.getAnimations().forEach(a => a.finish())
    el.input.checkValidity()
    return el.getAnimations().length
  }), 0)
})

test('assigning before the input is inserted stays silent and keyboard clearing keeps the native field focused', async t => {
  const page = await setup(t, '<liquid-input size="sm"></liquid-input>')
  const host = page.locator('liquid-input')
  await host.evaluate(el => {
    el.addEventListener('input', () => document.title += 'i')
    el.value = '初雪'
    el.innerHTML = '<input id="late" value="默认">'
  })
  assert.equal(await page.locator('input').inputValue(), '初雪')
  assert.equal(await page.title(), '')
  await page.locator('input').press('Tab')
  assert.equal(await button(page, 'Clear').evaluate(el => el.matches(':focus-visible')), true)
  await page.keyboard.press('Enter')
  assert.equal(await focus(page), 'late')
  assert.equal(await page.title(), 'i')
  assert.equal(await page.locator('input').inputValue(), '')
})

test('the real glass and text split, reverse and come to rest on the same stage, including RTL', async t => {
  const page = await setup(t, '<liquid-input size="lg"><input></liquid-input>', { reducedMotion: 'no-preference' })
  const host = page.locator('liquid-input')
  await host.evaluate(el => {
    const stage = el.closest('liquid-glass-stage')
    const source = document.createElement('canvas')
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#183050'
    ctx.fillRect(0, 0, source.width, source.height)
    stage.source = source
    const gl = stage.shadowRoot.querySelector('canvas').getContext('webgl2')
    const draw = gl.drawArrays.bind(gl)
    window.draws = 0
    gl.drawArrays = (...args) => { window.draws++; draw(...args) }
  })
  await page.waitForSelector('liquid-input[data-painted]')
  const box = await host.boundingBox()
  const width = await page.locator('input').evaluate(el => el.offsetWidth)
  const sample = async () => {
    const { data, width } = PNG.sync.read(await page.screenshot())
    return (x, y) => data[(Math.floor(box.y + y) * width + Math.floor(box.x + x)) * 4]
  }
  const before = await sample()
  const mid = await host.evaluate(async el => {
    const frame = () => new Promise(requestAnimationFrame)
    const widths = []
    for (const value of ['a', '', 'b']) {
      el.value = value
      await frame()
      widths.push(el.input.getBoundingClientRect().width)
    }
    return widths
  })
  assert.ok(mid.every(n => n > width - 60 && n < width), String(mid))
  const settle = () => page.evaluate(async () => {
    let idle = 0
    for (let i = 0; i < 100 && idle < 8; i++) {
      const count = draws
      await new Promise(requestAnimationFrame)
      idle = count === draws ? idle + 1 : 0
    }
    return idle
  })
  assert.equal(await settle(), 8)
  const filled = await sample()
  assert.equal(await page.locator('input').evaluate(el => el.offsetWidth), width - 60)
  assert.ok(filled(box.width - 24, 1) > before(box.width - 24, 24) + 8, 'clear droplet rim')
  assert.ok(filled(box.width - 54, 1) < before(box.width - 54, 1) - 8, 'separated caps')
  await host.evaluate(el => { el.dir = 'rtl' })
  assert.equal((await button(page, 'Clear').boundingBox()).x, box.x)
  assert.ok((await sample())(24, 1) > 32, 'RTL droplet rim')
  await button(page, 'Clear').click()
  assert.equal(await settle(), 8)
  assert.equal(await page.locator('input').evaluate(el => el.offsetWidth), width)
  assert.equal(await page.locator('canvas').count(), 1)
})

test('the separated input and clear button keep the full gap between their round caps', async t => {
  const page = await setup(t, `<liquid-input size="lg" tint="#ffffff" tint-opacity="1"
    outer-shadow="0"><input value="x"></liquid-input>`, { deviceScaleFactor: 2 })
  const host = page.locator('liquid-input')
  await host.evaluate(el => {
    const source = document.createElement('canvas')
    source.getContext('2d').fillRect(0, 0, source.width, source.height)
    el.parentElement.source = source
  })
  await page.waitForSelector('liquid-input[data-painted]')
  for (const dir of ['ltr', 'rtl']) {
    await host.evaluate((el, dir) => { el.dir = dir }, dir)
    const { data, width, height } = PNG.sync.read(await host.screenshot())
    // At 2x the 48px button and the input leave 24 dark pixels between them.
    const start = dir === 'rtl' ? 96 : width - 120
    const red = x => data[4 * (width * (height / 2) + x)]
    assert.ok(red(start - 1) > 200 && red(start + 24) > 200, 'both rims meet their layout bounds')
    for (let x = start; x < start + 24; x++)
      assert.ok(red(x) < 20, `${dir} glass protrudes into the gap at x=${x}`)
  }
})

test('the invisible clear control cannot intercept a password press while the glass starts splitting', async t => {
  const page = await setup(t, '<liquid-input><input type="password"></liquid-input>', { reducedMotion: 'no-preference' })
  const host = page.locator('liquid-input')
  await host.evaluate(el => {
    el.parentElement.source = document.createElement('canvas')
  })
  await page.waitForSelector('liquid-input[data-painted]')
  const target = await host.evaluate(el => {
    el.value = 'example'
    const rect = el.shadowRoot.querySelector('[part=reveal]').getBoundingClientRect()
    return el.shadowRoot.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2).getAttribute('part')
  })
  assert.equal(target, 'reveal')
})

test('offline login handles errors, local submit and reset on a narrow touch screen without WebGL', async t => {
  const page = await setup(t, null, { isMobile: true, hasTouch: true, viewport: { width: 320, height: 620 } })
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  const url = pathToFileURL('offline/step-18.html').href
  await page.goto(url)
  await button(page, '登录').tap()
  assert.equal(await focus(page), 'account')
  assert.equal(await page.locator('input[aria-invalid=true]').count(), 2)
  await page.locator('#account').fill('雪山')
  await page.locator('#password').fill('sample')
  await button(page, '显示密码').tap()
  assert.equal(await page.locator('#password').getAttribute('type'), 'text')
  await page.keyboard.press('Enter')
  await button(page, '返回登录').waitFor()
  assert.equal(page.url(), url)
  assert.equal(await page.locator('#password').inputValue(), '')
  assert.equal(await page.locator('#password').getAttribute('type'), 'password')
  await button(page, '返回登录').tap()
  await page.locator('#account').fill('山')
  await button(page, '重置').tap()
  assert.equal(await page.locator('#account').inputValue(), '')
  assert.equal(await page.locator('input[aria-invalid=true]').count(), 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
})
