import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser.close())

const carousel = `<liquid-carousel id="album" orientation="vertical" index="1" style="height:420px;--slide-size:220px">
  <button>Lake</button><button>Hills</button><button>Snow</button><button>Night</button>
</liquid-carousel>`
const tiles = `<liquid-accordion multiple variant="tiles" id="notes" value="a b">
  <liquid-accordion-item value="a"><span slot="label">First</span><a href="#more">Link</a></liquid-accordion-item>
  <liquid-accordion-item value="b"><span slot="label">Second</span>Details</liquid-accordion-item>
  <liquid-accordion-item value="c"><span slot="label">Third</span>More</liquid-accordion-item>
</liquid-accordion>`
const question = `<button id="ask">Ask</button><liquid-dialog aria-label="Remove?" id="question">
  <button data-close="confirm">Remove</button><button data-close>Cancel</button></liquid-dialog>`

async function setup(t, html, reducedMotion = 'reduce', hasTouch = true) {
  const page = await browser.newPage({ viewport: { width: 500, height: 700 }, reducedMotion, hasTouch })
  t.after(() => page.close())
  page.setDefaultTimeout(4000)
  await page.setContent(`<style>body{margin:0}liquid-carousel>button{width:100%;height:100%}</style>${html}`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    window.changes = []
    document.addEventListener('change', e => changes.push(e.target.index ?? e.target.values))
  })
  return page
}

const turn = (page, x, y, ctrlKey = false) => page.evaluate(([deltaX,deltaY,ctrlKey]) =>
  !album.shadowRoot.querySelector('[part=viewport]').dispatchEvent(new WheelEvent('wheel',
    { deltaX, deltaY, ctrlKey, cancelable: true })), [x,y,ctrlKey])

test('vertical slides centre on resize, tap neighbours and follow vertical keys even in RTL', async t => {
  const page = await setup(t, carousel)
  const host = page.locator('#album')
  const photo = host.locator(':scope > button').nth(1)
  const box = await photo.boundingBox()
  assert.equal(box.height, 220)
  assert.equal(box.y, 100)
  await host.evaluate(el => { el.dir = 'rtl'; el.style.height = '480px' })
  await page.waitForFunction(() => Math.abs(album.children[1].getBoundingClientRect().top - 130) < 1)
  await photo.press('ArrowRight')
  await photo.press('ArrowDown')
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Snow')
  await page.touchscreen.tap(250, 65)
  assert.deepEqual(await page.evaluate(() => changes), [2, 1])
  await host.evaluate(el => { el.orientation = 'horizontal' })
  await host.press('ArrowRight')
  assert.equal(await page.evaluate(() => album.index), 0)
})

test('a touch swipe follows the finger, cancels cleanly and settles once on release', async t => {
  const page = await setup(t, carousel)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 250, y }] : [] })
  for (const end of ['touchCancel', 'touchEnd']) {
    await touch('touchStart', 280)
    await touch('touchMove', 190)
    await touch('touchMove', 120)
    assert.ok(await page.evaluate(() => album.children[1].getBoundingClientRect().top < 0))
    await touch(end)
    if (end === 'touchCancel') assert.equal(await page.evaluate(() => album.index), 1)
  }
  assert.deepEqual(await page.evaluate(() => changes), [2])
})

test('trackpad follows pixels, ignores momentum tails, zoom and cross-axis input, releases the ends', async t => {
  const page = await setup(t, carousel)
  assert.equal(await turn(page, 40, 2), false)
  assert.equal(await turn(page, 0, 30, true), false)
  assert.equal(await turn(page, 0, 16), true)
  assert.ok(await page.evaluate(() => album.children[1].getBoundingClientRect().top < 92))
  for (const dy of [32, 22, 19, 11, 7, 1]) await turn(page, 0, dy)
  await page.waitForFunction(() => album.index === 2)
  await page.evaluate(() => { album.index = 3 })
  assert.equal(await turn(page, 0, 30), false)
  await page.evaluate(() => { album.orientation = 'horizontal'; album.dir = 'rtl' })
  assert.equal(await turn(page, 0, 100), false)
  assert.equal(await turn(page, 100, 0), true)
  assert.deepEqual(await page.evaluate(() => changes), [2, 2])
})

test('progress pauses in place and finishes one page per interval, including the last page', async t => {
  const page = await setup(t, carousel.replace('index="1"', 'index="3" interval="5000"'), 'no-preference')
  await page.getByRole('button', { name: '播放' }).click()
  await page.waitForFunction(() => album.progress > 0)
  const progress = await page.evaluate(() => {
    const bar = album.shadowRoot.querySelector('[aria-current] [part=progress]')
    bar.getAnimations()[0].currentTime = 2300
    album.pause()
    return album.progress
  })
  assert.ok(Math.abs(progress - .46) < .01)
  await page.evaluate(() => {
    album.play()
    album.shadowRoot.querySelector('[aria-current] [part=progress]').getAnimations()[0].finish()
  })
  await page.waitForFunction(() => album.index === 0)
  assert.deepEqual(await page.evaluate(() => changes), [0])
  await page.evaluate(() => { album.pause(); album.index = 2 })
  assert.deepEqual(await page.evaluate(() => [album.playing, album.progress]), [false, 0])
})

test('carousel rail controls light on hover, spring back on press, and morph playback icons', async t => {
  const page = await setup(t, carousel.replace('index="1"', 'index="1" interval="5000"'), 'no-preference', false)
  const previous = page.getByRole('button', { name:'上一张' })
  await previous.hover()
  await page.waitForFunction(() => {
    const control = album.shadowRoot.querySelector('[part=steps] button')
    return Number(getComputedStyle(control, '::before').opacity) > .98
  })
  assert.match(await previous.evaluate(el => getComputedStyle(el).transitionTimingFunction), /1\.16/)

  const bounds = await previous.boundingBox()
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.down()
  await page.waitForFunction(() => Number(album.shadowRoot.querySelector('[part=steps] button').scale ||
    getComputedStyle(album.shadowRoot.querySelector('[part=steps] button')).scale) < .98)
  await page.mouse.up()
  await page.waitForFunction(() => getComputedStyle(album.shadowRoot.querySelector('[part=steps] button')).scale === 'none')

  await page.evaluate(() => album.next())
  await page.waitForFunction(() => album.shadowRoot.querySelector('#pages [aria-current]')
    .getBoundingClientRect().height > 39)
  await page.locator('liquid-carousel').locator('#pages button').first().click()
  await page.waitForFunction(() => album.index === 0)

  const play = page.locator('liquid-carousel').locator('[part=play]')
  await play.click()
  assert.equal(await play.getAttribute('aria-label'), '暂停')
  await page.waitForFunction(() => Number(getComputedStyle(album.shadowRoot.querySelector('[data-icon=pause]')).opacity) > .98)
  await play.click()
  assert.equal(await play.getAttribute('aria-label'), '播放')
  await page.waitForFunction(() => Number(getComputedStyle(album.shadowRoot.querySelector('[data-icon=play]')).opacity) > .98)
})

test('multiple tiles keep their headers, share closed edges and close only the focused item on Escape', async t => {
  const page = await setup(t, tiles)
  assert.deepEqual(await page.evaluate(() => notes.values), ['a', 'b'])
  await page.getByRole('link').press('Escape')
  assert.equal(await page.getByRole('button', { name: 'First' }).evaluate(el => el.matches(':focus')), true)
  await page.getByRole('button', { name: 'Second' }).click()
  const geometry = () => page.evaluate(() => Array.from(notes.children, el => {
    const r = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    return [r.top, r.bottom, style.borderTopLeftRadius, style.borderBottomLeftRadius]
  }))
  const [a,b,c] = await geometry()
  assert.equal(a[1], b[0])
  assert.equal(b[1], c[0])
  assert.deepEqual(b.slice(2), ['0px','0px'])
  await page.getByRole('button', { name: 'Second' }).click()
  const open = await geometry()
  assert.ok(open[1][0] > open[0][1] && open[2][0] > open[1][1])
  assert.deepEqual(await page.evaluate(() => changes), [['b'], [], ['b']])
  await page.evaluate(() => { notes.values = ['c', 'a', 'b']; notes.children[1].hidden = true })
  assert.deepEqual(await page.evaluate(() => notes.values), ['a', 'c'])
  await page.evaluate(() => { notes.multiple = false; notes.variant = 'pills' })
  assert.equal(await page.locator('[data-open]').count(), 1)
})

test('confirmation starts on Cancel, ignores the backdrop, resolves once and returns focus', async t => {
  const page = await setup(t, question)
  await page.locator('#ask').focus()
  const start = () => page.evaluate(() => {
    const result = question.confirm()
    window.answer = result
    return result === question.confirm()
  })
  assert.equal(await start(), true)
  const dialog = page.getByRole('alertdialog', { name: 'Remove?' })
  assert.equal(await dialog.evaluate(el => el.matches(':modal')), true)
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel')
  await page.mouse.click(2, 2)
  assert.ok(await dialog.isVisible())
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => answer), false)
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ask')
  await start()
  await page.getByText('Remove', { exact:true }).click()
  assert.equal(await page.evaluate(() => answer), true)
  await start()
  await page.evaluate(() => question.remove())
  assert.equal(await page.evaluate(() => answer), false)
})

test('a playing attribute supplies a default clock, suspends on focus and respects reduced motion', async t => {
  const page = await setup(t, carousel.replace('index="1"', 'index="1" playing'), 'no-preference')
  await page.waitForFunction(() => album.progress > 0)
  assert.equal(await page.evaluate(() => album.interval), 5000)
  await page.getByRole('button', { name:'Hills' }).focus()
  const state = () => page.evaluate(() => album.shadowRoot.querySelector('[aria-current] [part=progress]')
    .getAnimations()[0].playState)
  assert.equal(await state(), 'paused')
  await page.locator('body').evaluate(() => document.activeElement.blur())
  assert.equal(await state(), 'running')
  await page.emulateMedia({ reducedMotion:'reduce' })
  await page.waitForFunction(() => !album.playing)
  await page.evaluate(() => { album.interval = 0 })
  assert.equal(await page.locator('[part=play]').isVisible(), false)
})

test('a new confirmation during a regular dismissal waits for an explicit answer', async t => {
  const page = await setup(t, question, 'no-preference')
  await page.evaluate(() => {
    question.show()
    question.close()
    window.result = question.confirm()
  })
  await page.getByRole('button', {name:'Remove'}).click()
  assert.equal(await page.evaluate(() => result), true)
  assert.equal(await page.evaluate(() => question.shadowRoot.querySelector('dialog').open), false)
})

async function openAlbum(t, webgl) {
  const page = await browser.newPage({ viewport: { width:390, height:844 }, hasTouch:true, reducedMotion:'reduce' })
  t.after(() => page.close())
  page.setDefaultTimeout(9000)
  if (!webgl) await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args)
    }
  })
  await page.goto(new URL('../offline/step-24.html', import.meta.url).href)
  return page
}

test('offline album paints both rails on the same stage, returns from a photo and keeps buttons in view', async t => {
  const page = await openAlbum(t, true)
  const host = page.locator('liquid-carousel')
  await host.locator('[part=steps][data-painted]').waitFor()
  assert.equal(await host.locator('[part=controls][data-painted]').count(), 1)
  assert.equal(await page.locator('liquid-glass-stage').evaluate(el => el.shadowRoot.querySelectorAll('canvas').length), 1)
  for (const [width,height] of [[390,844],[320,568],[568,320],[844,390]]) {
    await page.setViewportSize({width,height})
    assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]),
      [width,height])
    const button = await page.locator('#remove').boundingBox()
    assert.ok(button.y + button.height <= height - 60)
  }
  await page.getByRole('button', {name:'下一张'}).tap()
  await page.getByRole('button', {name:'极光之夜'}).tap()
  await page.locator('#back').tap()
  assert.equal(await page.evaluate(() => document.activeElement.querySelector('img')?.alt), '极光之夜')
  assert.equal(await page.locator('#index').textContent(), '03')
  await page.getByRole('button', {name:'画面色彩'}).tap()
  assert.equal(await page.locator('#palette i').count(), 6)
  assert.equal(await page.locator('liquid-accordion-item[data-open]').count(), 2)
})

test('without WebGL the album supports cancellation, removal down to empty and full restoration', async t => {
  const page = await openAlbum(t, false)
  const remove = page.locator('#remove')
  await remove.tap()
  await page.getByText('取消', {exact:true}).tap()
  assert.equal(await page.locator('#total').textContent(), '04')
  for (let i = 3; i >= 0; i--) {
    await remove.tap()
    await page.locator('[data-close=confirm]').tap()
    await page.waitForFunction(n => document.querySelector('liquid-carousel').children.length === n, i)
    assert.equal(await page.locator('#total').textContent(), '0' + i)
  }
  await page.locator('#recover').tap()
  assert.equal(await page.locator('#total').textContent(), '04')
  assert.equal(await page.locator('h1').textContent(), 'Braies')
  assert.equal(await page.locator('liquid-carousel [part=steps][data-painted]').count(), 0)
})
