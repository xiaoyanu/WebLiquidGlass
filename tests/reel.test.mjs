import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser.close())

async function setup(t, markup, reducedMotion = 'reduce') {
  const page = await browser.newPage({ viewport: { width: 680, height: 520 }, reducedMotion, hasTouch: true })
  t.after(() => page.close())
  page.setDefaultTimeout(4500)
  await page.setContent(`<html lang="zh-CN"><style>body{margin:0}liquid-glass-stage{height:100vh}
    #picker{display:block;width:480px;margin:0 auto}</style><liquid-glass-stage>
    <form id="owner"><fieldset>${markup}</fieldset></form></liquid-glass-stage></html>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    window.edits = []
    for (const type of ['input', 'change']) document.addEventListener(type, e => edits.push([type, e.target.value, e.composed]))
  })
  assert.ok(await page.evaluate(() => !!picker.shadowRoot), 'picker upgraded')
  return page
}

const data = page => page.evaluate(() => [...new FormData(owner)])
const value = page => page.evaluate(() => picker.value)
const field = (page, key) => page.locator('[data-field=' + key + ']')
const date = '<liquid-date-reel id="picker" name="at" value="2028-01-31T23:55" minute-step="5"></liquid-date-reel>'
const wheel = `<liquid-wheel id="picker" aria-label="底片" name="photo" value="b">
  <liquid-option value="a">湖泊</liquid-option><liquid-option disabled value="off">不可用</liquid-option>
  <liquid-option value="b">山谷</liquid-option><liquid-option value="c">极光</liquid-option>
  <liquid-option value="d">日落</liquid-option></liquid-wheel>`

test('date columns clamp leap days, wrap minutes and submit one local ISO value per edit', async t => {
  const page = await setup(t, date)
  assert.equal(await page.getByRole('spinbutton').count(), 5)
  await field(page, 'month').press('ArrowUp')
  assert.equal(await value(page), '2028-02-29T23:55')
  assert.equal(await field(page, 'day').getAttribute('aria-valuemax'), '29')
  await field(page, 'year').press('ArrowDown')
  assert.equal(await value(page), '2027-02-28T23:55')
  await field(page, 'minute').press('ArrowUp')
  assert.deepEqual(await data(page), [['at', '2027-02-28T23:00']])
  assert.deepEqual(await page.evaluate(() => edits.slice(-2)), [
    ['input', '2027-02-28T23:00', true], ['change', '2027-02-28T23:00', true],
  ])
  await page.evaluate(() => { picker.value = '2028-02-15T18:20'; owner.reset() })
  assert.equal(await value(page), '2028-01-31T23:55')
  assert.equal(await page.evaluate(() => edits.length), 6)
})

test('bounds limit the valid hours and minutes of each endpoint and react to changes', async t => {
  const page = await setup(t, date.replace('name=', 'min="2028-02-27T10:02" max="2028-02-29T12:42" name='))
  assert.equal(await value(page), '2028-02-27T10:05')
  await field(page, 'day').press('End')
  await field(page, 'hour').press('End')
  await field(page, 'minute').press('End')
  assert.equal(await value(page), '2028-02-29T12:40')
  await page.evaluate(() => { picker.max = '2028-02-28T08:35' })
  assert.deepEqual(await data(page), [['at', '2028-02-28T08:35']])
  await page.evaluate(() => { picker.mode = 'date' })
  assert.equal(await page.getByRole('spinbutton').count(), 3)
  assert.equal(await value(page), '2028-02-28')
})

test('time-only 12 hour display keeps midnight and noon distinct, respects readonly and disabled', async t => {
  const page = await setup(t, '<liquid-date-reel id="picker" mode="time" hour-cycle="12" name="at" value="00:30"></liquid-date-reel>')
  assert.equal(await field(page, 'hour').getAttribute('aria-valuetext'), '12')
  await field(page, 'period').press('End')
  assert.equal(await value(page), '12:30')
  await field(page, 'hour').press('3')
  assert.equal(await value(page), '15:30')
  await field(page, 'hour').press('Home')
  await page.evaluate(() => { picker.readOnly = true })
  await field(page, 'minute').press('Home')
  assert.deepEqual(await data(page), [['at', '12:30']])
  await page.evaluate(() => { document.querySelector('fieldset').disabled = true })
  assert.deepEqual(await data(page), [])
  assert.equal(await field(page, 'hour').getAttribute('tabindex'), '-1')
  await page.evaluate(() => { document.querySelector('fieldset').disabled = false; picker.readOnly = false; picker.hourCycle = 24 })
  assert.equal(await page.getByRole('spinbutton').count(), 2)
  await field(page, 'hour').press('ArrowRight')
  assert.equal(await field(page, 'minute').evaluate(el => el.matches(':focus')), true)
})

test('a standalone wheel skips disabled entries, follows live options and restores its initial form value', async t => {
  const page = await setup(t, wheel)
  const spin = page.getByRole('spinbutton', { name: '底片' })
  await spin.press('ArrowDown')
  assert.equal(await value(page), 'a')
  await spin.press('ArrowDown')
  assert.equal(await value(page), 'a')
  await page.evaluate(() => { picker.loop = true })
  await spin.press('ArrowDown')
  assert.equal(await value(page), 'd')
  await page.evaluate(() => { picker.lastElementChild.remove() })
  assert.equal(await value(page), 'a')
  await page.evaluate(() => owner.reset())
  assert.deepEqual(await data(page), [['photo', 'b']])
  assert.equal(await spin.getAttribute('aria-valuetext'), '山谷')
  await page.evaluate(() => { picker.replaceChildren() })
  assert.deepEqual(await data(page), [])
})

test('tap and mouse wheel turn the nearest row while browser zoom is untouched', async t => {
  const page = await setup(t, wheel)
  const spin = page.getByRole('spinbutton')
  const {x, y, height} = await spin.boundingBox()
  await page.mouse.click(x + 45, y + height / 2 + 40)
  assert.equal(await value(page), 'c')
  await page.mouse.wheel(0, -100)
  await page.waitForFunction(() => picker.value === 'b')
  assert.ok(await spin.evaluate(el => el.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, ctrlKey: true, cancelable: true }))))
  assert.equal(await page.evaluate(() => edits.length), 4)
})

test('drag tracks the finger, coasts, snaps once, and a cancelled drag cannot change the form', async t => {
  const page = await setup(t, date.replace('23:55','12:20'), 'no-preference')
  const hour = field(page, 'hour')
  const {x,y,height} = await hour.boundingBox()
  const mid = y + height / 2
  await page.mouse.move(x + 15, mid + 40)
  await page.mouse.down()
  await page.mouse.move(x + 15, mid - 40, { steps: 3 })
  const active = await hour.locator('[data-center]').textContent()
  assert.equal(active, '14')
  await page.mouse.up()
  await page.waitForFunction(() => edits.length === 2)
  assert.ok(Number((await value(page)).slice(11,13)) > 14)
  await page.mouse.move(x+15,mid)
  await page.mouse.down()
  await page.mouse.move(x+15,mid+65)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.waitForFunction(() => !picker.shadowRoot.querySelector('[data-moving]'))
  assert.equal(await page.evaluate(() => edits.length), 2)
  assert.equal(await hour.locator('[data-center]').textContent(), (await value(page)).slice(11,13))
})

test('finite ends resist overscroll and reset invalidates an in-flight fling', async t => {
  const page = await setup(t, wheel.replace('value="b"', 'value="a"'), 'no-preference')
  const spin = page.getByRole('spinbutton')
  const {x,y,height} = await spin.boundingBox()
  const mid = y+height/2
  await page.mouse.move(x+42,mid)
  await page.mouse.down()
  await page.mouse.move(x+42,mid+105)
  const top = await spin.getByText('湖泊', {exact:true}).boundingBox()
  const travel = top.y + top.height/2 - mid
  assert.ok(travel > 8 && travel < 75)
  await page.mouse.up()
  await page.waitForFunction(() => !picker.shadowRoot.querySelector('[data-moving]'))
  assert.equal(await value(page), 'a')
  await page.mouse.move(x+42,mid+60)
  await page.mouse.down()
  await page.mouse.move(x+42,mid-55)
  await page.mouse.up()
  await page.evaluate(() => owner.reset())
  assert.equal(await spin.getAttribute('data-moving'), null)
  assert.equal(await value(page), 'a')
  assert.deepEqual(await page.evaluate(() => edits), [])
})

test('settle commits a pending wheel turn once, before a synchronous form submission', async t => {
  const page = await setup(t, date, 'no-preference')
  const result = await page.evaluate(() => {
    const minute = picker.shadowRoot.querySelector('[data-field=minute]')
    minute.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }))
    const start = minute.querySelector('[data-center]').textContent
    minute.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }))
    picker.settle()
    picker.settle()
    return [start, new FormData(owner).get('at'), edits.length, minute.hasAttribute('data-moving')]
  })
  assert.deepEqual(result, ['55', '2028-01-31T23:45', 2, false])
})

test('presets supersede unfinished turns while independent user turns settle together', async t => {
  const page = await setup(t, date, 'no-preference')
  const result = await page.evaluate(() => {
    const turn = field => picker.shadowRoot.querySelector('[data-field=' + field + ']')
      .dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }))
    turn('minute')
    picker.value = '2028-01-30T23:55'
    picker.settle()
    const preset = [picker.value, edits.length]
    turn('hour')
    turn('minute')
    picker.settle()
    return [preset, new FormData(owner).get('at'), edits.length]
  })
  assert.deepEqual(result, [['2028-01-30T23:55', 0], '2028-01-30T22:50', 4])
})

test('touch cancellation restores the centre row and touch release commits just once', async t => {
  const page = await setup(t, date)
  const cdp = await page.context().newCDPSession(page)
  const minute = field(page, 'minute')
  const { x, y, width, height } = await minute.boundingBox()
  const touch = (type, dy) => cdp.send('Input.dispatchTouchEvent', { type,
    touchPoints: dy === undefined ? [] : [{ x: x + width / 2, y: y + height / 2 + dy }] })
  for (const end of ['touchCancel', 'touchEnd']) {
    await touch('touchStart', 24)
    await touch('touchMove', -16)
    assert.equal(await minute.locator('[data-center]').textContent(), '00')
    await touch(end)
    if (end === 'touchCancel') {
      assert.equal(await minute.locator('[data-center]').textContent(), '55')
      assert.deepEqual(await page.evaluate(() => edits), [])
    }
  }
  assert.deepEqual(await data(page), [['at', '2028-01-31T23:00']])
  assert.equal(await page.evaluate(() => edits.length), 2)
})

test('civil dates, date-only limits, typed digits, RTL and empty minute ranges', async t => {
  const page = await setup(t, '<liquid-date-reel id="picker" name="d" mode="date" value="2000-02-29" dir="rtl"></liquid-date-reel>')
  const year = field(page, 'year')
  for (const key of '2100') await year.press(key)
  assert.equal(await value(page), '2100-02-28')
  await year.press('ArrowLeft')
  assert.equal(await field(page, 'month').evaluate(el => el.matches(':focus')), true)
  await page.evaluate(() => { picker.mode = 'time'; picker.minuteStep = 15; picker.min = '23:55' })
  assert.deepEqual(await data(page), [])
  await page.evaluate(() => { picker.min = '09:05'; picker.max = '09:55'; picker.value = '08:45' })
  assert.deepEqual(await data(page), [['d', '09:15']])
  await field(page, 'minute').press('End')
  assert.equal(await value(page), '09:45')
})

test('the offline planner uses one WebGL stage, supports touch and resets both form fields', async t => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  page.setDefaultTimeout(8500)
  await page.goto(new URL('../offline/step-23.html', import.meta.url).href)
  const picker = page.locator('liquid-date-reel')
  await picker.locator('[part=band][data-painted]').waitFor()
  assert.equal(await page.locator('liquid-glass-stage canvas').count(), 1)
  assert.equal(await page.locator('[part=band][data-painted]').count(), 2)
  const initial = await picker.evaluate(el => el.value)
  await page.locator('[data-preset=end]').tap()
  const place = page.locator('liquid-wheel [part=column]')
  const { x, y, width, height } = await place.boundingBox()
  await page.touchscreen.tap(x + width/2, y + .69*height)
  await page.locator('#confirm').tap()
  assert.equal(await page.locator('h1').textContent(), 'Aurora')
  assert.match(await page.locator('#message').textContent(), /已在本页确认.*极光之夜/)
  assert.match(await picker.evaluate(el => el.value), /T18:00$/)
  await page.locator('#reset').tap()
  assert.equal(await picker.evaluate(el => el.value), initial)
  assert.equal(await page.locator('h1').textContent(), 'Braies')
  for (const [width, height] of [[320,568],[568,320],[844,390],[390,700]]) {
    await page.setViewportSize({width,height})
    assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]), [width,height])
    assert.ok(await picker.locator('[data-center]').evaluateAll(cells => cells.every(el => el.scrollWidth <= el.clientWidth)))
    const confirm = await page.locator('#confirm').boundingBox()
    assert.ok(confirm.y + confirm.height <= height - 60, 'keep the confirmation clear of the viewer toolbar')
  }
  await page.evaluate(() => { document.querySelector('liquid-glass-stage').source = null })
  await picker.locator('[part=band][data-painted]').waitFor({ state: 'detached' })
  await field(page, 'minute').press('ArrowUp')
  assert.notEqual(await picker.evaluate(el => el.value), initial)
})
