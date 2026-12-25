import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser?.close())

async function fixture(t, kind = 'tab', options = {}) {
  const page = await browser.newPage({ viewport: { width: 480, height: 390 }, ...options })
  t.after(() => page.close())
  page.setDefaultTimeout(7000)
  const tag = kind === 'tab' ? 'liquid-tab-bar' : 'liquid-segmented'
  const items = ['A', 'B', 'Longer label'].map((label, i) =>
    '<liquid-' + kind + ' value="' + i + '" aria-controls="p' + i + '">' + label + '</liquid-' + kind + '>').join('')
  await page.setContent('<style>body{margin:0}liquid-glass-stage{height:340px}#bar{display:block;width:458px;height:60px;font:16px/1.3 Arial}</style>' +
    '<liquid-glass-stage><form><' + tag + ' id="bar" name="scene" panels indicator="content" value="0" ' +
    'active-tint="#ff0000" rest-frost="1" tint="#000000" tint-opacity="1">' + items + '</' + tag + '>' +
    '<section id="p0"><button>Read</button></section><section id="p1">B</section><section id="p2" hidden>C</section></form></liquid-glass-stage>')
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    window.log = []
    for (const type of ['input', 'change']) bar.addEventListener(type, () => log.push([type, bar.value]))
  })
  return page
}
const visible = page => page.locator('section').evaluateAll(nodes => nodes.filter(node => !node.hidden).map(node => node.id))

const demo = new URL('../offline/step-26.html', import.meta.url).href

test('the lifted tab retains CSS icon strokes and releases the label on WebGL context loss', async t => {
  const page = await fixture(t)
  await page.addStyleTag({ content: '#bar{margin-top:40px;color:white} svg{width:24px;height:20px;fill:none;stroke:currentColor;stroke-width:5}' })
  await page.evaluate(() => {
    bar.firstElementChild.insertAdjacentHTML('afterbegin', '<svg slot="icon" viewBox="0 0 24 20"><path d="M2 10H22"/></svg>')
    const stage = document.querySelector('liquid-glass-stage')
    const canvas = document.createElement('canvas')
    canvas.getContext('2d').fillRect(0, 0, 300, 150)
    stage.source = canvas
    window.gl = stage.shadowRoot.querySelector('canvas').getContext('webgl2')
    window.label = bar.firstElementChild.shadowRoot.querySelector('span')
  })
  await page.locator('#bar[data-painted]').waitFor()
  await page.mouse.move(79, 70)
  await page.mouse.down()
  await page.waitForFunction(() => label.style.clipPath && label.style.transform.includes('scale(1)'))
  const image = PNG.sync.read(await page.screenshot({ clip: { x: 69, y: 49, width: 20, height: 15 } }))
  const white = image.data.filter((v, i) => i % 4 === 0 && v > 195 && image.data[i + 1] > 195 && image.data[i + 2] > 195).length
  await page.evaluate(() => gl.getExtension('WEBGL_lose_context').loseContext())
  await page.waitForFunction(() => !bar.hasAttribute('data-painted'))
  await page.mouse.up()
  assert.equal(await page.evaluate(() => label.style.clipPath), '')
  assert.ok(white > 36, 'the lens should show the light stroke inside the icon')
  await page.keyboard.press('End')
  assert.deepEqual(await visible(page), ['p2'])
})

test('programmatic selection follows focus in a shadow root and keeps history app-owned', async t => {
  const page = await fixture(t)
  const result = await page.evaluate(() => {
    const root = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'open' })
    root.innerHTML = document.querySelector('form').innerHTML
    const group = root.getElementById('bar')
    group.firstElementChild.focus()
    const before = history.length
    group.value = '2'
    return [root.activeElement?.value, root.getElementById('p0').hidden, p0.hidden, history.length - before]
  })
  assert.deepEqual(result, ['2', true, false, 0])
})

test('offline atlas restores photos, modes and focus without duplicating history', async t => {
  const page = await browser.newPage({ viewport: { width: 960, height: 650 } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(demo)
  await page.locator('#places[data-painted]').waitFor()
  const count = await page.evaluate(() => history.length)
  await page.locator('#tab-peaks').click()
  await page.getByRole('radio', { name: '色谱' }).click()
  const peaks = await page.locator('#colors li').allTextContents()
  assert.equal(peaks.length, 5)
  await page.getByRole('radio', { name: '色谱' }).click()
  await page.locator('#next').click()
  assert.equal(page.url(), demo + '#/hills/colors')
  assert.notDeepEqual(await page.locator('#colors li').allTextContents(), peaks)
  const state = () => page.evaluate(() => [places.value, mode.value, document.activeElement.closest('[id]')?.id, history.length])
  await page.goBack()
  await page.waitForFunction(() => places.value === 'peaks')
  assert.deepEqual(await state(), ['peaks', 'colors', 'mode', count + 3])
  assert.deepEqual(await page.locator('#colors li').allTextContents(), peaks)
  await page.goBack()
  await page.waitForFunction(() => mode.value === 'overview')
  assert.deepEqual(await state(), ['peaks', 'overview', 'tab-peaks', count + 3])
  await page.goForward()
  await page.waitForFunction(() => mode.value === 'colors')
  assert.deepEqual(await state(), ['peaks', 'colors', 'mode', count + 3])
  await page.goForward()
  await page.waitForFunction(() => places.value === 'hills')
  assert.deepEqual(await state(), ['hills', 'colors', 'next', count + 3])
  await page.reload()
  assert.deepEqual(await visible(page), ['hills'])
  assert.equal(await page.locator('#colors').isVisible(), true)
  assert.deepEqual(errors, [])
})

test('touch navigation and deep links work without WebGL2 or animation', async t => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true,
    hasTouch: true, reducedMotion: 'reduce' })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args)
    }
  })
  await page.goto(demo + '#/aurora/notes')
  assert.deepEqual(await visible(page), ['aurora'])
  assert.equal(await page.locator('#notes').isVisible(), true)
  await page.locator('#tab-lake').tap()
  await page.getByRole('radio', { name: '色谱' }).tap()
  assert.deepEqual(await visible(page), ['lake'])
  assert.equal(await page.locator('#colors li').count(), 5)
  assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth, document.getAnimations().length,
    getComputedStyle(document.querySelector('#tab-lake')).backgroundColor, places.hasAttribute('data-painted')]),
    [320, 0, 'rgba(255, 255, 255, 0.52)', false])
  await page.goto(demo + '#/bad/bad')
  await page.waitForFunction(() => places.value === 'lake' && mode.value === 'overview')
})

for (const kind of ['tab', 'segment']) {
  test(kind + ' panels follow keyboard choices, external edits and option changes', async t => {
    const page = await fixture(t, kind)
    assert.deepEqual(await visible(page), ['p0'])
    await page.evaluate(() => { bar.children[1].disabled = true; bar.dir = 'rtl'; bar.firstElementChild.focus() })
    await page.keyboard.press('ArrowLeft')
    assert.deepEqual(await visible(page), ['p2'])
    assert.deepEqual(await page.evaluate(() => [document.activeElement.value, log.splice(0)]), ['2', [['input', '2'], ['change', '2']]])
    await page.keyboard.press('Home')
    await page.evaluate(() => { log.length = 0; p0.firstElementChild.focus(); bar.value = '2' })
    assert.deepEqual(await page.evaluate(() => [document.activeElement.value, log.length]), ['2', 0])
    await page.evaluate(() => { bar.lastElementChild.disabled = true })
    assert.deepEqual(await visible(page), ['p0'])
    await page.evaluate(() => { bar.firstElementChild.disabled = true })
    assert.deepEqual(await visible(page), [])
    await page.evaluate(() => { bar.panels = false })
    assert.deepEqual(await visible(page), ['p0', 'p1'])
  })

  test(kind + ' drag previews without changing content or emitting input until release', async t => {
    const page = await fixture(t, kind)
    await page.mouse.move(77, 30)
    await page.mouse.down()
    await page.mouse.move(230, 30)
    assert.equal(await page.evaluate(() => bar.value), '0')
    assert.deepEqual(await visible(page), ['p0'])
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual(await page.evaluate(() => [bar.value, log]), ['0', []])
    await page.mouse.move(77, 30)
    await page.mouse.down()
    await page.mouse.move(230, 30)
    await page.mouse.move(385, 30)
    await page.mouse.up()
    assert.deepEqual(await visible(page), ['p2'])
    assert.deepEqual(await page.evaluate(() => log), [['input', '2'], ['change', '2']])
    assert.deepEqual(await page.evaluate(() => [...new FormData(document.forms[0])]), kind === 'tab' ? [] : [['scene', '2']])
    await page.evaluate(() => document.forms[0].reset())
    assert.deepEqual(await visible(page), kind === 'tab' ? ['p2'] : ['p0'])
  })
}

test('binding handles late targets and releases old panels when removed', async t => {
  const page = await fixture(t)
  await page.evaluate(() => {
    bar.children[1].setAttribute('aria-controls', 'late')
    bar.lastElementChild.setAttribute('aria-controls', 'bar')
    document.body.insertAdjacentHTML('beforeend', '<section id="late">Late</section>')
  })
  assert.deepEqual(await visible(page), ['p0', 'p1'])
  assert.equal(await page.locator('#bar').isVisible(), true)
  await page.evaluate(() => bar.remove())
  assert.deepEqual(await visible(page), ['p0', 'p1', 'late'])
})

for (const kind of ['tab', 'segment']) {
  test(kind + ' lens follows label size and orientation without shrinking the hit area', async t => {
    const page = await fixture(t, kind, { reducedMotion: 'reduce' })
    await page.evaluate(() => {
      const texture = document.createElement('canvas')
      texture.getContext('2d').fillRect(0, 0, texture.width, texture.height)
      document.querySelector('liquid-glass-stage').source = texture
    })
    await page.locator('#bar[data-painted]').waitFor()
    const extent = async (vertical = false) => {
      const image = PNG.sync.read(await page.locator('#bar').screenshot())
      const hits = []
      for (let i = 0; i < (vertical ? image.height : image.width); i++) {
        const pos = 4 * (vertical ? i * image.width + 45 : 30 * image.width + i)
        if (image.data[pos] > 170 && image.data[pos + 1] < 80) hits.push(i)
      }
      return [hits.at(-1) - hits[0] + 1, (hits.at(-1) + hits[0]) / 2]
    }
    const [short, center] = await extent()
    assert.ok(short > 38 && short < 70 && Math.abs(center - 79) < 2)
    await page.evaluate(() => { bar.firstElementChild.firstChild.data = 'Much longer' })
    const [long] = await extent()
    assert.ok(long > short + 40 && long < 150)
    await page.mouse.click(311, 30)
    assert.equal(await page.evaluate(() => bar.value), '2')
    await page.evaluate(() => { bar.dir = 'rtl' })
    assert.ok(Math.abs((await extent())[1] - 79) < 2)
    await page.evaluate(() => { bar.orientation = 'vertical'; bar.style.cssText = 'width:90px;height:308px' })
    const [height, y] = await extent(true)
    assert.ok(height >= 40 && height < 80 && Math.abs(y - 254) < 2)
    await page.evaluate(() => { bar.indicator = 'cell' })
    assert.ok((await extent(true))[0] > 94)
  })
}
