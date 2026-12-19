import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

async function setup(t, html, options = {}) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage(options)
  page.setDefaultTimeout(4000)
  await page.setContent(html)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    window.edits = []
    for (const type of ['input', 'change'])
      document.addEventListener(type, (e) => edits.push([type, e.target.name, e.composed]))
  })
  return page
}

const fields = `
  <liquid-switch name="play" checked></liquid-switch>
  <liquid-slider name="level" min="0" max="10" step="2" value="3"></liquid-slider>
  <liquid-segmented name="period" value="week">
    <liquid-segment value="day">Day</liquid-segment>
    <liquid-segment value="week">Week</liquid-segment>
  </liquid-segmented>`

const data = (page, selector = 'form') =>
  page.locator(selector).evaluate((form) => [...new FormData(form)])

const initial = [
  ['play', 'on'],
  ['level', '4'],
  ['period', 'week'],
]

test('native submit includes normalized values, external owners and repeated names, never tabs', async (t) => {
  const page = await setup(
    t,
    `<form id="settings">${fields}
    <liquid-slider></liquid-slider>
    <liquid-tab-bar name="page" value="a">
      <liquid-tab value="a">A</liquid-tab><liquid-tab value="b">B</liquid-tab>
    </liquid-tab-bar>
  </form>
  <liquid-switch form="settings" name="play" checked value="extra"></liquid-switch>
  <liquid-slider form="missing" name="other"></liquid-slider>`,
  )
  const submitted = await page.evaluate(() => {
    const form = document.querySelector('form')
    const external = document.querySelector('liquid-switch[form]')
    const tabs = document.querySelector('liquid-tab-bar')
    tabs.value = 'b'
    form.reset()
    let entries
    form.onsubmit = (event) => {
      event.preventDefault()
      entries = [...new FormData(form)]
    }
    form.requestSubmit()
    return [entries, external.form === form, form.elements.length, tabs.value]
  })
  assert.deepEqual(submitted, [[...initial, ['play', 'extra']], true, 5, 'b'])
  await page.evaluate(() => {
    const external = document.querySelector('liquid-switch[form]')
    external.name = 'autoplay'
    external.value = 'yes'
    document.querySelector('liquid-slider[form]').setAttribute('form', 'settings')
  })
  assert.deepEqual(await data(page), [...initial, ['autoplay', 'yes'], ['other', '50']])
})

test('assignment is silent and reset restores the original values after reconnecting', async (t) => {
  const page = await setup(t, `<form>${fields}</form>`)
  await page.evaluate(() => {
    const form = document.querySelector('form')
    form.querySelector('liquid-switch').checked = false
    form.querySelector('liquid-slider').value = 17
    form.querySelector('liquid-segmented').value = 'day'
    form.remove()
    document.body.append(form)
  })
  assert.deepEqual(await data(page), [
    ['level', '10'],
    ['period', 'day'],
  ])
  await page.evaluate(() => document.querySelector('form').reset())
  assert.deepEqual(await data(page), initial)
  assert.equal(await page.getByRole('switch').isChecked(), true)
  assert.equal(await page.getByRole('slider').getAttribute('aria-valuenow'), '4')
  assert.equal(await page.getByRole('radio', { name: 'Week' }).isChecked(), true)
  assert.deepEqual(await page.evaluate(() => edits), [])
})

test('disabled fieldsets block editing and submission without overwriting individual disabled flags', async (t) => {
  const page = await setup(t, `<form><fieldset disabled>${fields}</fieldset></form>`)
  assert.equal(await page.getByRole('switch').isDisabled(), true)
  assert.equal(await page.getByRole('slider').getAttribute('tabindex'), '-1')
  assert.equal(await page.getByRole('radio').first().getAttribute('aria-disabled'), 'true')
  await page.evaluate(() => {
    document.querySelector('liquid-switch').click()
    document
      .querySelector('liquid-slider')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }))
    document.querySelector('liquid-segment').click()
    document.querySelector('liquid-segmented').disabled = true
  })
  assert.deepEqual(await data(page), [])
  await page.evaluate(() => (document.querySelector('fieldset').disabled = false))
  assert.deepEqual(await data(page), initial.slice(0, 2))
  await page.evaluate(() => {
    document.querySelector('liquid-segmented').disabled = false
    document.querySelector('liquid-switch').disabled = true
    document.querySelector('liquid-slider').disabled = true
  })
  assert.deepEqual(await data(page), [['period', 'week']])
  assert.deepEqual(await page.evaluate(() => edits), [])
})

test('pre-upgrade properties, range changes and disabled options supply effective form values', async (t) => {
  const page = await setup(
    t,
    `<form>${fields}</form>
    <script>
      document.querySelector('liquid-switch').checked = false
      document.querySelector('liquid-slider').value = 8
      document.querySelector('liquid-segmented').name = 'when'
    </script>`,
  )
  assert.deepEqual(await data(page), [
    ['level', '8'],
    ['when', 'week'],
  ])
  await page.evaluate(() => {
    document.querySelector('liquid-slider').max = 5
    document.querySelector('[value=week]:is(liquid-segment)').disabled = true
  })
  assert.deepEqual(await data(page), [
    ['level', '4'],
    ['when', 'day'],
  ])
  await page.evaluate(() => (document.querySelector('liquid-segment').disabled = true))
  assert.deepEqual(await data(page), [['level', '4']])
  await page.evaluate(() => {
    document.querySelector('liquid-switch').checked = true
    document.querySelector('liquid-slider').max = 10
    document.querySelector('liquid-slider').value = 0
    document.querySelector('form').reset()
  })
  assert.deepEqual(await data(page), [['level', '8']])
})

test('reset during a live drag discards the gesture without a second input or a commit', async (t) => {
  const page = await setup(t, `<form>${fields}</form>`)
  const box = await page.getByRole('slider').boundingBox()
  await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2)
  await page.mouse.down()
  assert.deepEqual(await data(page), [
    ['play', 'on'],
    ['level', '10'],
    ['period', 'week'],
  ])
  await page.evaluate(() => document.querySelector('form').reset())
  await page.mouse.up()
  assert.deepEqual(await data(page), initial)
  assert.deepEqual(await page.evaluate(() => edits), [['input', 'level', true]])
})

test('a synchronous submission sees inserted, disabled, renamed and removed options immediately', async (t) => {
  const page = await setup(t, `<form>${fields}</form>`)
  const values = await page.evaluate(() => {
    const form = document.querySelector('form')
    const group = document.querySelector('liquid-segmented')
    const read = () => new FormData(form).get('period')
    group.lastElementChild.disabled = true
    const results = [read()]
    group.firstElementChild.value = 'today'
    results.push(read())
    group.firstElementChild.remove()
    results.push(read())
    group.insertAdjacentHTML('beforeend', '<liquid-segment value="year">Year</liquid-segment>')
    results.push(read())
    return results
  })
  assert.deepEqual(values, ['day', 'today', null, 'year'])
  assert.deepEqual(await page.evaluate(() => edits), [])
})

test('visible labels name the checkable buttons across their shadow roots', async (t) => {
  const page = await setup(
    t,
    `<label for="save">保存</label><liquid-checkbox id="save"></liquid-checkbox>
    <label>自动播放<liquid-switch></liquid-switch></label>`,
  )
  assert.equal(await page.getByRole('checkbox', { name: '保存' }).count(), 1)
  assert.equal(await page.getByRole('switch', { name: '自动播放' }).count(), 1)
})

test('checkbox submits only when checked and updates before input, including label and Space activation', async (t) => {
  const page = await setup(
    t,
    `<form id="settings"><label for="save">保存设置</label></form>
    <liquid-checkbox id="save" aria-label="保存设置" form="settings" name="save" checked></liquid-checkbox>`,
  )
  const box = page.getByRole('checkbox', { name: '保存设置' })
  assert.equal(await box.count(), 1)
  assert.deepEqual(await data(page), [['save', 'on']])
  await page.evaluate(() => {
    window.submitted = []
    document.oninput = (e) => submitted.push(new FormData(e.target.form).get('save'))
  })
  await box.press('Space')
  assert.equal(await box.isChecked(), false)
  assert.deepEqual(await data(page), [])
  await page.locator('#save').evaluate((el) => (el.value = 'yes'))
  await page.locator('label').click()
  assert.equal(await box.isChecked(), true)
  await box.click()
  assert.deepEqual(await page.evaluate(() => submitted), [null, 'yes', null])
  await page.evaluate(() => {
    const checkbox = document.querySelector('#save')
    checkbox.checked = true
    checkbox.disabled = true
    checkbox.click()
  })
  assert.equal(await box.isDisabled(), true)
  assert.deepEqual(await data(page), [])
  await page.evaluate(() => {
    const checkbox = document.querySelector('#save')
    checkbox.checked = false
    document.querySelector('form').reset()
    checkbox.disabled = false
  })
  assert.deepEqual(await data(page), [['save', 'yes']])
  assert.deepEqual(
    await page.evaluate(() => edits),
    Array(3)
      .fill([
        ['input', 'save', true],
        ['change', 'save', true],
      ])
      .flat(),
  )
})

const checkStage = `<style>body{margin:0} liquid-glass-stage{width:160px;height:120px;display:grid;place-items:center}
  liquid-checkbox{width:48px;height:48px}</style>
  <liquid-glass-stage dir="rtl"><form><liquid-checkbox name="photo" active-tint="#0080ff"
    aria-label="照片" spring="press"></liquid-checkbox></form></liquid-glass-stage>`

async function checkboxOnPanel(t, scale, attributes) {
  const page = await setup(
    t,
    `<style>body{margin:0} liquid-glass-stage,liquid-glass{width:50px;height:50px}
      liquid-glass{display:grid;place-items:center}</style>
     <liquid-glass-stage><liquid-glass tint="#000" tint-opacity="1" radius="0">
       <liquid-checkbox checked active-tint="#00f" ${attributes}></liquid-checkbox>
     </liquid-glass></liquid-glass-stage>`,
    { deviceScaleFactor: scale, reducedMotion: 'reduce' },
  )
  await page.locator('liquid-glass-stage').evaluate((el) => {
    const source = document.createElement('canvas')
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#00ff00'
    ctx.fillRect(0, 0, source.width, source.height)
    el.source = source
  })
  return page.locator('liquid-checkbox')
}

test('checkbox edges blend with the panel without exposing the green photo underneath', async (t) => {
  const box = await checkboxOnPanel(t, 1.5, 'highlight="0" inner-shadow="0"')
  const { data, width } = PNG.sync.read(await box.screenshot())
  const corner = []
  for (let y = 0; y < 10; y++) {
    for (let x = width - 10; x < width; x++) {
      const i = 4 * (y * width + x)
      assert.ok(data[i + 1] < 3, `green bleed at ${x},${y} in the upper right corner`)
      corner.push(data[i + 2])
    }
  }
  assert.ok(corner.some((b) => b > 15 && b < 190), 'the edge has partial blue coverage')
  assert.ok(corner.some((b) => b > 200), 'the checked surface stays blue')
})

test('default checkbox corners roll off gradually and an explicit radius still wins', async (t) => {
  const box = await checkboxOnPanel(t, 2, 'highlight="0" inner-shadow="0"')
  const top = async () => {
    const { data, width } = PNG.sync.read(await box.screenshot())
    return (x) => data[4 * (width / 2 + x) + 2]
  }
  const edge = await top()
  // At 2x the centre is 26 physical pixels from either side. A circular
  // 30% radius would leave the first ten pixels of this row perfectly flat.
  assert.ok(edge(0) > 175 && edge(0) > edge(8) + 20 && edge(8) > edge(11) + 20)
  await box.evaluate((el) => el.setAttribute('radius', '0'))
  assert.ok((await top())(24) > 175, 'a square corner reaches the end of the row')
})

test('the small checkbox retains a soft rim without a clipped white glint', async (t) => {
  const box = await checkboxOnPanel(t, 2, '')
  const { data, width } = PNG.sync.read(await box.screenshot())
  let glint = 0
  for (let y = 0; y < 14; y++)
    for (let x = 0; x < 14; x++) glint = Math.max(glint, data[4 * (y * width + x)])
  assert.ok(glint > 60 && glint < 200, `peak reflection on blue was ${glint}`)
})

test('checkbox draws a checked lens on the shared stage and touch cancellation stays silent', async (t) => {
  const page = await setup(t, checkStage, { hasTouch: true, reducedMotion: 'reduce' })
  const box = page.getByRole('checkbox')
  assert.equal(await box.count(), 1)
  const stage = page.locator('liquid-glass-stage')
  await stage.evaluate((el) => {
    const source = document.createElement('canvas')
    source.getContext('2d').fillRect(0, 0, source.width, source.height)
    el.source = source
  })
  assert.equal(await stage.locator('canvas').count(), 1)
  const pixels = async () => PNG.sync.read(await stage.screenshot()).data
  const off = await pixels()
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 80, y: 60 }],
  })
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  assert.deepEqual(await page.evaluate(() => edits), [])
  await box.tap()
  assert.deepEqual(await data(page), [['photo', 'on']])
  const on = await pixels()
  const center = 4 * (60 * 160 + 80)
  assert.ok(on[center + 2] - off[center + 2] > 100, 'blue active tint appears under the check')
  assert.ok(
    on.some((value, i) => i % 4 === 0 && value > 230 && off[i] < 100),
    'visible white check',
  )
  assert.deepEqual(await page.evaluate(() => edits), [
    ['input', 'photo', true],
    ['change', 'photo', true],
  ])
  assert.equal(await stage.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
})

test('checkbox press grows the glass but dragging away cancels the click', async (t) => {
  const page = await setup(t, checkStage)
  const host = page.locator('liquid-checkbox')
  assert.equal(await host.evaluate((el) => el.matches(':defined')), true)
  await page.mouse.move(80, 60)
  await page.mouse.down()
  await page.waitForFunction(
    () => document.querySelector('liquid-checkbox').getBoundingClientRect().width > 49,
  )
  await page.mouse.move(114, 60)
  await page.mouse.move(80, 60)
  await page.mouse.up()
  assert.deepEqual(await page.evaluate(() => edits), [])
  assert.deepEqual(await data(page), [])
})
