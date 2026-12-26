import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import { pathToFileURL } from 'node:url'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser.close())

async function setup(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 500, height: 440 }, reducedMotion: 'reduce', ...options })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{margin:0}liquid-glass-stage{display:block;padding:20px;height:400px;color:white}</style>
    <liquid-glass-stage>
      <liquid-search label="查找照片" layers-after="0" style="width:100%"></liquid-search>
      <button style="position:absolute;bottom:8px;left:20px">Outside</button>
    </liquid-glass-stage>`)
  await page.evaluate(() => {
    window.search = document.querySelector('liquid-search')
    window.queries = []
    window.picks = []
    search.addEventListener('liquid-pick', e => picks.push([e.detail.layer.value, e.detail.item.value]))
    search.layers = [
      { value: 'land', label: '山景', items: [
        { value: 'rock', label: '白石', keywords: ['雪', 'peak'] },
        { value: 'snow', label: '雪山', description: '日暮' },
        { value: 'ice', label: '雪线', disabled: true },
        { value: 'fog', label: '雾山', keywords: ['mist'] },
      ] },
      { value: 'water', label: '湖泊', items: [
        { value: 'snow', label: '湖上雪' }, { value: 'lake', label: 'Lac Léman' },
      ] },
      { value: 'notes', label: '手记', search(query, signal) {
        return new Promise((resolve, reject) => queries.push({ query, signal, resolve, reject }))
      } },
    ]
  })
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  assert.ok(await page.evaluate(() => !!customElements.get('liquid-search')), 'the search element is registered')
  const input = page.getByRole('combobox', { name: '查找照片' })
  const rows = page.getByRole('option')
  return { page, input, rows, host: page.locator('liquid-search') }
}

test('the IME owns preedit and Enter, then the committed Chinese query runs once', async t => {
  const { page, input, rows } = await setup(t)
  const session = await page.context().newCDPSession(page)
  await input.focus()
  await session.send('Input.imeSetComposition', { text: 'xue', selectionStart: 3, selectionEnd: 3 })
  assert.equal(await page.evaluate(() => queries.length), 0)
  assert.equal(await rows.count(), 0)
  assert.equal(await input.evaluate(el => el.dispatchEvent(new KeyboardEvent('keydown',
    { key: 'Enter', isComposing: true, cancelable: true, bubbles: true }))), true)
  await session.send('Input.insertText', { text: '雪' })
  assert.deepEqual(await page.evaluate(() => queries.map(q => q.query)), ['雪'])
  assert.equal(await rows.count(), 4)
  assert.deepEqual(await page.evaluate(() => picks), [])
  assert.equal(await input.inputValue(), '雪')
})

test('replacement, clearing, dismissal and removal cancel providers, including late responses', async t => {
  const { page, input, rows, host } = await setup(t)
  await input.fill('one')
  await input.fill('two')
  assert.equal(await page.evaluate(() => queries[0].signal.aborted), true)
  assert.equal(await page.getByRole('listbox').getAttribute('aria-busy'), 'true')
  await page.evaluate(() => {
    queries[1].resolve([{ value: 'ok', label: '远端照片' }, { value: 'ok', label: '重复' }])
    queries[0].resolve([{ value: 'old', label: '旧照片' }])
  })
  assert.equal(await rows.count(), 1)
  assert.match(await rows.innerText(), /远端照片/)
  await input.fill('three')
  assert.equal(await rows.count(), 0)
  await page.getByRole('button', { name: 'Clear' }).click()
  assert.equal(await input.inputValue(), '')
  assert.equal(await page.evaluate(() => queries[2].signal.aborted), true)
  await input.fill('four')
  await page.getByText('Outside').click()
  assert.equal(await input.getAttribute('aria-expanded'), 'false')
  assert.equal(await page.evaluate(() => queries[3].signal.aborted), true)
  await input.focus()
  await host.evaluate(el => el.remove())
  assert.equal(await page.evaluate(() => queries[4].signal.aborted), true)
  await page.evaluate(() => {
    for (const q of queries) q.resolve([{ value: 'stale', label: '迟到' }])
    document.body.append(search)
  })
  assert.equal(await rows.count(), 0)
  assert.equal(await input.inputValue(), 'four')
})

test('one highlight follows pointer and keys, skips disabled rows and survives an async reorder', async t => {
  const { page, input, rows } = await setup(t)
  await input.fill('雪')
  const active = page.getByRole('option', { selected: true })
  assert.match(await active.innerText(), /雪山/)
  assert.equal(await input.getAttribute('aria-activedescendant'), await active.getAttribute('id'))
  await input.press('ArrowDown')
  assert.match(await active.innerText(), /湖上雪/)
  await page.evaluate(() => queries[0].resolve([{ value: 'n', label: '雪夜' }]))
  assert.equal(await rows.count(), 5)
  assert.match(await active.innerText(), /湖上雪/)
  await rows.last().hover()
  assert.match(await active.innerText(), /白石/)
  await page.keyboard.press('ArrowUp')
  assert.match(await active.innerText(), /湖上雪/)
  assert.equal(await active.count(), 1)
  assert.equal(await input.evaluate(el => el.matches(':focus')), true)
  await page.keyboard.press('Enter')
  assert.deepEqual(await page.evaluate(() => picks), [['water', 'snow']])
  assert.equal(await input.getAttribute('aria-expanded'), 'false')
  assert.equal(await input.getAttribute('aria-activedescendant'), null)
  assert.equal(await input.inputValue(), '雪')
})

test('completion honours the caret and modifiers, Escape and Backspace release the filter', async t => {
  const { page, input, host } = await setup(t)
  await input.fill('雪')
  const hint = page.locator('[part=completion]')
  assert.equal(await hint.innerText(), '山')
  await input.press('Home')
  await input.press('ArrowRight')
  assert.equal(await input.inputValue(), '雪')
  await input.press('ArrowRight')
  assert.equal(await input.inputValue(), '雪山')
  await input.press('Escape')
  assert.equal(await input.inputValue(), '')
  await input.fill('lac le')
  await input.press('Tab')
  assert.equal(await input.inputValue(), 'Lac Léman')
  assert.equal(await input.evaluate(el => el.matches(':focus')), true)
  assert.deepEqual(await page.evaluate(() => picks), [])
  await input.press('Escape')
  await page.getByRole('button', { name: '湖泊', exact: true }).click()
  assert.equal(await host.evaluate(el => el.layer), 'water')
  assert.equal(await page.getByRole('option').count(), 2)
  await input.fill('湖')
  await input.press('Escape')
  assert.equal(await host.evaluate(el => el.layer), 'water')
  await input.press('Backspace')
  assert.equal(await host.evaluate(el => el.layer), null)
  assert.equal(await input.getAttribute('aria-expanded'), 'false')
})

async function paint(page) {
  await page.evaluate(() => {
    const stage = search.parentElement
    const source = document.createElement('canvas')
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#183050'
    ctx.fillRect(0, 0, source.width, source.height)
    stage.source = source
    const gl = stage.shadowRoot.querySelector('canvas').getContext('webgl2')
    const draw = gl.drawArrays.bind(gl)
    window.draws = 0
    gl.drawArrays = (...args) => { window.draws++; draw(...args) }
    window.frame = () => new Promise(requestAnimationFrame)
    window.body = search.shadowRoot.querySelector('[part=body]')
  })
  await page.waitForSelector('liquid-search[data-painted]')
}

async function settle(page) {
  const idle = await page.evaluate(async () => {
    let idle = 0
    for (let i = 0; i < 120 && idle < 10; i++) {
      const last = draws
      await frame()
      idle = last === draws ? idle + 1 : 0
    }
    return idle
  })
  assert.equal(idle, 10)
}

test('the field buds in sequence, melts into one reversible results surface and stops painting', async t => {
  const { page, input, host } = await setup(t, { reducedMotion: 'no-preference' })
  await paint(page)
  const box = await host.boundingBox()
  const frames = await page.evaluate(async () => {
    search.focus()
    const samples = []
    for (let i = 0; i < 60; i++) {
      await frame()
      const icons = [...search.shadowRoot.querySelectorAll('[part=drop]')].map(el => +getComputedStyle(el).opacity)
      samples.push({ width: body.offsetWidth, icons })
      if (icons.at(-1) === 1 && search.hasAttribute('data-apart')) break
    }
    return samples
  })
  assert.ok(frames.some(f => f.width > box.width - 168 && f.width < box.width))
  assert.ok(frames.some(f => f.icons[0] > f.icons[2]))
  await settle(page)
  assert.equal(await page.evaluate(() => body.offsetWidth), box.width - 168)
  const image = PNG.sync.read(await page.screenshot())
  const red = x => image.data[((box.y + 1) * image.width + box.x + x) * 4]
  for (let i = 0; i < 3; i++) {
    const right = box.width - 56 * i
    assert.ok(red(right - 24) > red(right - 52) + 8, 'rim above each separated droplet')
  }
  const heights = await page.evaluate(async () => {
    search.value = '雪'
    await frame()
    const first = body.offsetHeight
    for (let i = 0; i < 40 && body.offsetHeight < 90; i++) await frame()
    const opened = body.offsetHeight
    search.close()
    await frame()
    const closing = body.offsetHeight
    search.show()
    await frame()
    return [first, opened, closing, body.offsetHeight]
  })
  assert.equal(heights[0], 48)
  assert.ok(heights.slice(1).every(h => h > 48 && h < 335), String(heights))
  await settle(page)
  assert.equal(await page.evaluate(() => body.offsetHeight), await page.evaluate(() =>
    48 + search.shadowRoot.querySelector('[part=panel]').offsetHeight))
  assert.equal(await page.evaluate(() => body.offsetWidth), box.width)
  await input.press('Escape')
  await settle(page)
  assert.equal(await page.evaluate(() => body.offsetHeight), 48)
  assert.equal(await page.locator('canvas').count(), 1)
})

test('reduced motion snaps, narrow RTL fields keep room, and a tap commits only once', async t => {
  const { page, input, rows, host } = await setup(t, { hasTouch: true, viewport: { width: 320, height: 440 } })
  await paint(page)
  await host.evaluate(el => { el.dir = 'rtl' })
  await input.tap()
  await page.waitForSelector('liquid-search[data-apart]')
  const drops = page.getByRole('button').and(page.locator('[part=drop]'))
  assert.equal(await drops.count(), 2)
  assert.equal((await drops.last().boundingBox()).x, 20)
  assert.equal(await page.evaluate(async () => { await frame(); return body.offsetWidth }), 168)
  await drops.last().tap()
  assert.equal(await host.evaluate(el => el.layer), 'water')
  assert.equal(await page.evaluate(async () => { await frame(); return body.offsetHeight }), 167)
  await rows.last().tap()
  assert.deepEqual(await page.evaluate(() => picks), [['water', 'lake']])
  await host.evaluate(el => { el.show(); el.disabled = true })
  assert.equal(await rows.count(), 0)
  assert.equal(await input.isDisabled(), true)
  assert.equal(await page.evaluate(async () => { await frame(); return body.offsetHeight }), 48)
})

test('error and empty states stay distinct, chips scope results and long lists scroll to the active row', async t => {
  const { page, input, rows, host } = await setup(t)
  await input.fill('abc')
  const status = page.getByRole('status')
  await page.evaluate(() => queries[0].reject(new Error()))
  assert.equal(await status.innerText(), 'Search unavailable')
  await input.fill('xx')
  await page.evaluate(() => queries[1].resolve([]))
  assert.equal(await status.innerText(), 'No results')
  await input.fill('雪')
  await page.getByRole('button', { name: '山景' }).click()
  assert.equal(await host.evaluate(el => el.layer), 'land')
  assert.equal(await page.evaluate(() => queries[2].signal.aborted), true)
  assert.equal(await rows.count(), 3)
  await rows.nth(1).click({ force: true })
  assert.deepEqual(await page.evaluate(() => picks), [])
  await host.evaluate(el => {
    el.setAttribute('limit', '20')
    el.layers = [{ value: 'land', label: '山景', items: Array.from({ length: 70 }, (_, i) =>
      ({ label: '雪' + i, value: String(i) })) }]
  })
  assert.equal(await rows.count(), 20)
  await input.press('ArrowUp')
  assert.ok(await page.getByRole('listbox').evaluate(el => el.scrollTop > 0))
  await input.press('Enter')
  assert.deepEqual(await page.evaluate(() => picks), [['land', '19']])
})

async function album(t, fallback = false) {
  const page = await browser.newPage({
    viewport: fallback ? { width: 320, height: 568 } : { width: 900, height: 660 },
    isMobile: fallback, hasTouch: fallback, reducedMotion: 'no-preference',
  })
  t.after(() => page.close())
  page.setDefaultTimeout(6000)
  if (fallback) await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  await page.goto(pathToFileURL('offline/step-19.html').href)
  return page
}

test('offline album opens a keyboard match with a reversible sweep and restores the query', async t => {
  const page = await album(t)
  const input = page.getByRole('combobox')
  const detail = page.locator('#detail')
  await page.waitForSelector('liquid-search[data-painted]')
  await input.fill('晨')
  await input.press('Tab')
  assert.equal(await input.inputValue(), '晨雾山丘')
  const cancelled = await page.evaluate(() => {
    const el = document.querySelector('liquid-search')
    el.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    const leaving = document.querySelector('#album').inert
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    return leaving && !document.querySelector('#album').inert
  })
  assert.equal(cancelled, true)
  await page.keyboard.press('Enter')
  await detail.waitFor()
  assert.equal(await detail.getByRole('heading').innerText(), '晨雾山丘')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'back')
  await page.keyboard.press('Escape')
  await detail.waitFor({ state: 'hidden' })
  assert.equal(await input.inputValue(), '晨雾山丘')
  assert.equal(await input.evaluate(el => el.matches(':focus')), true)
  assert.equal(await input.getAttribute('aria-expanded'), 'true')
})

test('offline album works with touch, asynchronous notes and no WebGL2', async t => {
  const page = await album(t, true)
  const input = page.getByRole('combobox')
  await input.fill('极光')
  const notes = page.getByRole('button', { name: '手记', exact: true })
  await notes.tap()
  await page.getByRole('option').first().tap()
  assert.equal(await page.locator('#detail').getByRole('heading').innerText(), '极光之夜')
  await page.getByRole('button', { name: '返回相册' }).tap()
  assert.equal(await input.inputValue(), '极光')
  assert.equal(await page.locator('liquid-search').evaluate(el => el.layer), 'notes')
  await page.getByRole('button', { name: '清空搜索' }).tap()
  await notes.tap()
  assert.equal(await input.getAttribute('aria-expanded'), 'false')
  await page.locator('.photos button').nth(1).tap()
  await page.getByRole('button', { name: '返回相册' }).tap()
  assert.equal(await page.locator('.photos button').nth(1).evaluate(el => el.matches(':focus')), true)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
})

test('a hover followed by focus keeps the drops out, and only overflowing prompts move', async t => {
  const { page, input, host } = await setup(t, { reducedMotion: 'no-preference' })
  await host.evaluate(el => {
    el.style.width = '300px'
    el.setAttribute('placeholder', '搜索照片或手记')
  })
  await input.hover()
  await page.waitForSelector('liquid-search[data-apart]')
  assert.ok(await host.evaluate(el => {
    el.focus()
    return el.hasAttribute('data-apart')
  }), 'focus must not restart the split timer')
  const flowing = () => search.shadowRoot.querySelector('.prompt').getAnimations({ subtree: true })
    .some(a => a.effect.getTiming().iterations === Infinity)
  await page.waitForFunction(flowing)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await page.evaluate(flowing), false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await host.evaluate(el => { el.style.width = '460px' })
  await page.waitForFunction(() => !search.shadowRoot.querySelector('.prompt').getAnimations({ subtree: true }).length)
  await input.fill('雪')
  assert.equal(await page.getByRole('button', { name: 'Clear' }).count(), 1)
  assert.equal(await page.evaluate(flowing), false)
})

test('an arriving provider preserves the pointer target and a keyboard-focused category', async t => {
  const { page, input, rows } = await setup(t)
  await input.fill('雪')
  const option = await rows.first().boundingBox()
  await page.mouse.move(option.x + 12, option.y + 12)
  await page.mouse.down()
  await page.evaluate(() => queries[0].resolve([{ value: 'extra', label: '更多' }]))
  await page.mouse.up()
  assert.deepEqual(await page.evaluate(() => picks), [['land', 'snow']])
  await input.fill('山')
  await input.fill('雪')
  const button = page.getByRole('button', { name: '湖泊', exact: true })
  await button.focus()
  await page.evaluate(() => queries.at(-1).resolve([{ value: 'extra', label: '更多' }]))
  assert.equal(await button.evaluate(el => el.matches(':focus')), true)
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => search.layer), 'water')
  assert.equal(await input.evaluate(el => el.matches(':focus')), true)
})
