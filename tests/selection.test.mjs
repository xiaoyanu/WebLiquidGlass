import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

async function setup(t, options = {}) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 480, height: 280 }, ...options })
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1"><style>
    body { margin:0 }
    liquid-glass-stage { width:480px; height:280px }
    liquid-glass { position:absolute; inset:20px 60px; padding:30px; }
    liquid-slider,liquid-segmented {display:block;width:300px;height:44px;margin:0 0 42px}
  </style>
  <liquid-glass-stage>
    <liquid-glass spring="drag" strength="0">
      <liquid-slider aria-label="音量" value="50"></liquid-slider>
      <liquid-segmented aria-label="时间" value="day">
        <liquid-segment value="day"><b>日</b></liquid-segment>
        <liquid-segment value="week">周</liquid-segment>
        <liquid-segment value="month">月</liquid-segment>
      </liquid-segmented>
    </liquid-glass>
  </liquid-glass-stage>`)
  for (let i = 0; i < 2; i++) await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    window.events = []
    for (const name of ['input', 'change'])
      document.addEventListener(name, (e) => events.push([name, e.target.value]))
  })
  return {
    page,
    slider: page.locator('liquid-slider'),
    group: page.locator('liquid-segmented'),
    events: () => page.evaluate(() => events.splice(0)),
  }
}

test('slider normalizes decimal steps, exposes its value and accepts keyboard changes in RTL', async (t) => {
  const { page, slider, events } = await setup(t)
  assert.equal(await page.getByRole('slider', { name: '音量' }).count(), 1)
  assert.equal(
    await slider.evaluate((el) => {
      el.min = -0.3
      el.max = 0.9
      el.step = 0.1
      el.value = 0.21
      return el.value
    }),
    0.2,
  )
  assert.equal(await slider.getAttribute('aria-valuenow'), '0.2')
  assert.deepEqual(await events(), [])
  await slider.press('ArrowRight')
  assert.deepEqual(await events(), [
    ['input', 0.3],
    ['change', 0.3],
  ])
  await slider.evaluate((el) => (el.dir = 'rtl'))
  await slider.press('ArrowRight')
  assert.equal(await slider.getAttribute('aria-valuenow'), '0.2')
  await slider.press('Home')
  assert.equal(await slider.getAttribute('aria-valuenow'), '-0.3')
  await slider.press('End')
  assert.equal(await slider.getAttribute('aria-valuenow'), '0.9')
  await slider.evaluate((el) => {
    el.disabled = true
    el.value = -2
  })
  await events()
  await page.mouse.click(100, 72)
  assert.equal(await slider.evaluate((el) => el.value), -0.3)
  assert.deepEqual(await events(), [])
})

test('track taps and captured drags commit once, cancel rolls back, parent glass stays still', async (t) => {
  const { page, slider, events } = await setup(t)
  assert.equal(await slider.evaluate((el) => el.value), 50)
  const glass = page.locator('liquid-glass')
  const origin = await glass.boundingBox()
  await page.mouse.move(240, 72)
  await page.mouse.down()
  await page.mouse.move(435, 100, { steps: 6 })
  assert.deepEqual(await glass.boundingBox(), origin)
  assert.equal(await slider.evaluate((el) => el.value), 100)
  assert.ok((await events()).every(([name]) => name === 'input'))
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await events(), [['input', 50]])
  await page.mouse.click(92, 72)
  assert.deepEqual(await events(), [
    ['input', 0],
    ['change', 0],
  ])
  await page.mouse.move(108, 72)
  await page.mouse.down()
  await page.mouse.move(435, 72, { steps: 7 })
  await page.mouse.up()
  const changes = (await events()).filter(([type]) => type === 'change')
  assert.deepEqual(changes, [['change', 100]])
  await slider.evaluate((el) => (el.dir = 'rtl'))
  await page.mouse.click(388, 72)
  assert.deepEqual(await events(), [
    ['input', 0],
    ['change', 0],
  ])
})

test('segmented radio group supports live scrubbing, cancellation, focus and disabled options', async (t) => {
  const { page, group, events } = await setup(t)
  assert.equal(await page.getByRole('radiogroup', { name: '时间' }).count(), 1)
  const day = page.getByRole('radio', { name: '日' })
  const week = page.getByRole('radio', { name: '周' })
  const month = page.getByRole('radio', { name: '月' })
  assert.equal(await day.isChecked(), true)
  await page.mouse.move(143, 158)
  await page.mouse.down()
  await page.mouse.move(335, 158, { steps: 8 })
  assert.deepEqual(await events(), [
    ['input', 'week'],
    ['input', 'month'],
  ])
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await events(), [['input', 'day']])
  await page.mouse.move(143, 158)
  await page.mouse.down()
  await page.mouse.move(331, 158, { steps: 5 })
  await page.mouse.up()
  assert.deepEqual(await events(), [
    ['input', 'week'],
    ['input', 'month'],
    ['change', 'month'],
  ])
  assert.equal(await month.isChecked(), true)
  await week.evaluate((el) => (el.disabled = true))
  await page.mouse.click(240, 158)
  assert.deepEqual(await events(), [])
  await month.press('ArrowLeft')
  assert.equal(await day.isChecked(), true)
  assert.equal(await day.evaluate((el) => el === document.activeElement), true)
  assert.deepEqual(await events(), [
    ['input', 'day'],
    ['change', 'day'],
  ])
  await group.evaluate((el) => (el.dir = 'rtl'))
  await day.press('ArrowLeft')
  assert.equal(await month.isChecked(), true)
  await month.evaluate((el) => el.remove())
  assert.equal(await day.getAttribute('tabindex'), '0')
  assert.equal(await group.evaluate((el) => el.value), 'day')
  await group.evaluate((el) => {
    el.insertAdjacentHTML('beforeend', '<liquid-segment value="year">年</liquid-segment>')
    el.value = 'year'
  })
  assert.equal(await page.getByRole('radio', { name: '年' }).isChecked(), true)
  await group.evaluate((el) => (el.disabled = true))
  await events()
  await day.evaluate((el) => el.click())
  assert.deepEqual(await events(), [])
  assert.equal(await group.evaluate((el) => el.value), 'year')
})

test('content sizing and vertical dragging follow the measured options', async (t) => {
  const { page, group, events } = await setup(t)
  const { capture, pixel } = await renderStage(page)
  await group.evaluate((el) => {
    el.setAttribute('sizing', 'content')
    el.setAttribute('active-color', '#ff0000')
    el.children[1].textContent = '最近的七个工作日'
    el.style.color = 'white'
    el.value = 'week'
  })
  const options = group.locator('liquid-segment')
  const first = await options.first().boundingBox()
  const second = await options.nth(1).boundingBox()
  assert.ok(second.width > first.width + 60)
  await page.waitForTimeout(950)
  const image = await capture()
  assert.ok(pixel(image, 175, 158)[0] > pixel(image, 107, 158)[0] + 18)
  assert.ok(
    image.data.some((red, i) => i % 4 === 0 && red > 150 && image.data[i + 1] < 80),
    'the selected label is visible in the active colour',
  )
  await page.mouse.click(second.x + 14, second.y + 15)
  assert.equal(await group.evaluate((el) => el.value), 'week')
  await group.evaluate((el) => {
    el.orientation = 'vertical'
    el.sizing = 'equal'
    el.dir = 'rtl'
    el.style.cssText = 'position:absolute;left:100px;top:0;width:160px;height:188px'
  })
  assert.equal(await group.getAttribute('aria-orientation'), 'vertical')
  const box = await group.boundingBox()
  await page.mouse.move(box.x + 80, box.y + 94)
  await page.mouse.down()
  await page.mouse.move(box.x + 80, box.y + 155, { steps: 4 })
  await page.mouse.up()
  assert.deepEqual(await events(), [
    ['input', 'month'],
    ['change', 'month'],
  ])
  await page.keyboard.press('ArrowUp')
  assert.equal(await group.evaluate((el) => el.value), 'week')
})

test('tab bar previews without changing panels and commits once on release', async (t) => {
  const { page, group, events, slider } = await setup(t)
  await group.evaluate((el) => {
    el.outerHTML = `<liquid-tab-bar aria-label="相册" style="display:block;width:300px">
      <liquid-tab value="photos"><span slot="icon" aria-hidden="true">P</span>图库</liquid-tab>
      <liquid-tab value="browse">发现</liquid-tab>
      <liquid-tab value="saved">收藏</liquid-tab>
    </liquid-tab-bar>`
  })
  const bar = page.getByRole('tablist', { name: '相册' })
  assert.equal(await bar.count(), 1)
  const tabs = page.getByRole('tab')
  const selected = () => page.getByRole('tab', { selected: true }).innerText()
  assert.equal(await tabs.count(), 3)
  const { capture } = await renderStage(page)
  const before = await capture()
  const box = await bar.boundingBox()
  const point = (offset) => page.mouse.move(box.x + offset, box.y + box.height / 2)
  await point(50)
  await page.mouse.down()
  await point(250)
  await page.waitForTimeout(250)
  assert.equal(await bar.evaluate((el) => el.value), 'photos')
  assert.deepEqual(await events(), [])
  assert.notDeepEqual((await capture()).data, before.data)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await events(), [])
  await point(50)
  await page.mouse.down()
  await point(150)
  await point(250)
  await page.mouse.up()
  assert.equal(await selected(), '收藏')
  assert.deepEqual(await events(), [
    ['input', 'saved'],
    ['change', 'saved'],
  ])
  await tabs.nth(1).evaluate((el) => (el.disabled = true))
  await slider.focus()
  await page.keyboard.press('Tab')
  assert.equal(await tabs.last().evaluate((el) => el === document.activeElement), true)
  await page.keyboard.press('ArrowLeft')
  assert.equal(await bar.evaluate((el) => el.value), 'photos')
  await bar.evaluate((el) => (el.dir = 'rtl'))
  await page.keyboard.press('ArrowLeft')
  assert.equal(await selected(), '收藏')
  await page.mouse.click(box.x + 150, box.y + 30)
  assert.equal(await selected(), '收藏')
  await bar.evaluate((el) => (el.disabled = true))
  await tabs.first().evaluate((el) => el.click())
  assert.equal(await selected(), '收藏')
  assert.equal(await page.evaluate(() => gl.getError()), 0)
})

test('editing the tab list cancels a preview and handles empty and single choices', async (t) => {
  const { page, group, events } = await setup(t)
  await group.evaluate((el) => {
    el.outerHTML = `<liquid-tab-bar value="b" orientation="vertical"
      style="position:absolute;top:0;left:40px">
      <liquid-tab value="a">A</liquid-tab>
      <liquid-tab value="b">B</liquid-tab>
    </liquid-tab-bar>`
  })
  const bar = page.getByRole('tablist')
  const tabs = bar.getByRole('tab')
  const { capture } = await renderStage(page)
  await tabs.last().press('ArrowRight')
  assert.deepEqual(await events(), [])
  await tabs.last().press('ArrowDown')
  assert.equal(await bar.evaluate((el) => el.value), 'a')
  await events()
  await tabs.last().hover()
  await page.mouse.down()
  await page.waitForTimeout(160)
  await tabs.last().evaluate((el) => el.remove())
  await page.mouse.up()
  assert.equal(await bar.evaluate((el) => el.value), 'a')
  await tabs.first().click()
  await tabs.first().evaluate((el) => (el.disabled = true))
  assert.equal(await bar.evaluate((el) => el.value), '')
  await tabs.first().evaluate((el) => el.remove())
  await capture()
  assert.equal(await bar.evaluate((el) => el.value), '')
  assert.deepEqual(await events(), [])
  assert.equal(await page.evaluate(() => gl.getError()), 0)
})

test('touch gestures leave no keyboard focus ring, while tab navigation still shows it', async (t) => {
  const { page, slider, group } = await setup(t, { hasTouch: true, isMobile: true })
  const session = await page.context().newCDPSession(page)
  const touch = (type, x, y) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] })
  const rings = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('liquid-segment, liquid-slider')]
        .filter((el) => getComputedStyle(el).outlineStyle === 'solid')
        .map((el) => el.value),
    )
  await touch('touchStart', 240, 158)
  await touch('touchEnd')
  assert.equal(await group.evaluate((el) => el.value), 'week')
  assert.deepEqual(await rings(), [])
  await touch('touchStart', 240, 72)
  await touch('touchMove', 324, 72)
  await touch('touchEnd')
  assert.ok(await slider.evaluate((el) => el.value > 70))
  assert.deepEqual(await rings(), [])
  await slider.focus()
  await page.keyboard.press('Tab')
  assert.deepEqual(await rings(), ['week'])
  await page.keyboard.press('ArrowRight')
  assert.deepEqual(await rings(), ['month'])
})

test('touch cancellation restores live input and reduced motion still supports dragging', async (t) => {
  const { page, slider, group, events } = await setup(t, {
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const session = await page.context().newCDPSession(page)
  const touch = (type, x, y) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] })
  await touch('touchStart', 240, 72)
  await touch('touchMove', 340, 72)
  assert.ok(await slider.evaluate((el) => el.value > 70))
  await touch('touchCancel')
  assert.equal(await slider.evaluate((el) => el.value), 50)
  assert.ok((await events()).every(([name]) => name === 'input'))
  await touch('touchStart', 143, 158)
  await touch('touchMove', 340, 158)
  await touch('touchEnd')
  assert.equal(await group.evaluate((el) => el.value), 'month')
  assert.deepEqual(
    (await events()).filter(([name]) => name === 'change'),
    [['change', 'month']],
  )
})

test('a press on a different segment previews until release and can be cancelled without edits', async (t) => {
  const { page, group, events } = await setup(t)
  const press = async () => {
    await page.mouse.move(336, 158)
    await page.mouse.down()
  }
  await press()
  assert.equal(await group.evaluate((el) => el.value), 'day')
  await page.waitForTimeout(210)
  assert.equal(await group.evaluate((el) => el.value), 'day')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await events(), [])
  await press()
  await page.mouse.move(334, 159)
  assert.deepEqual(await events(), [])
  await page.mouse.up()
  assert.deepEqual(await events(), [
    ['input', 'month'],
    ['change', 'month'],
  ])
  await page.mouse.move(143, 158)
  await page.mouse.down()
  await page.waitForTimeout(160)
  await page.mouse.up()
  assert.deepEqual(await events(), [
    ['input', 'day'],
    ['change', 'day'],
  ])
})

test('the rail uses its full range and small movements while grabbing the thumb do not edit', async (t) => {
  const { page, slider, events } = await setup(t)
  await page.mouse.click(165, 72)
  assert.equal(await slider.evaluate((el) => el.value), 25)
  await events()
  await page.mouse.move(177, 72)
  await page.mouse.down()
  await page.mouse.move(179, 70)
  await page.mouse.up()
  assert.deepEqual(await events(), [])
  await slider.evaluate((el) => (el.dir = 'rtl'))
  await page.mouse.click(165, 72)
  assert.equal(await slider.evaluate((el) => el.value), 75)
})

async function renderStage(page) {
  const stage = page.locator('liquid-glass-stage')
  assert.equal(await stage.locator('canvas').count(), 1)
  await stage.evaluate((el) => {
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 280
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#132337'
    ctx.fillRect(0, 0, 480, 280)
    el.source = canvas
    const gl = (window.gl = el.shadowRoot.querySelector('canvas').getContext('webgl2'))
    window.draws = window.copies = window.uploads = 0
    for (const [method, counter] of [
      ['drawArrays', 'draws'],
      ['copyTexSubImage2D', 'copies'],
      ['texImage2D', 'uploads'],
    ]) {
      const call = gl[method].bind(gl)
      gl[method] = (...args) => {
        window[counter]++
        return call(...args)
      }
    }
  })
  const pixel = (image, x, y) => [
    ...image.data.slice((image.width * y + x) * 4, (image.width * y + x) * 4 + 3),
  ]
  const capture = async () => PNG.sync.read(await stage.screenshot())
  await page.waitForFunction(() => window.copies > 0)
  return { capture, pixel }
}

test('a clear slider keeps a lit rim with strength or thickness at zero, without bending the rail', async (t) => {
  const { page, slider } = await setup(t)
  const { capture, pixel } = await renderStage(page)
  for (const disabled of ['strength', 'thickness']) {
    await slider.evaluate((el, key) => {
      el.setAttribute('rest-frost', '0')
      el.removeAttribute('strength')
      el.removeAttribute('thickness')
      el.setAttribute(key, '0')
    }, disabled)
    const image = await capture()
    assert.ok(pixel(image, 236, 60)[0] > 70, disabled + ' must not hide the transparent handle')
    assert.deepEqual(
      pixel(image, 236, 68),
      pixel(image, 165, 68),
      disabled + ' disables magnification',
    )
  }
  assert.equal(await page.evaluate(() => window.gl.getError()), 0)
})

test('the glint follows a stationary slider contact and fades from its last position on release', async (t) => {
  const { page, slider } = await setup(t)
  // Hold size and transparency constant to isolate movement of the light.
  await slider.evaluate((el) => {
    el.setAttribute('rest-frost', '0')
    el.setAttribute('press-scale', '1')
    el.setAttribute('spring-stiffness', '100')
  })
  await renderStage(page)
  await page.evaluate(() => {
    window.rim = []
    const draw = gl.drawArrays.bind(gl)
    gl.drawArrays = (...args) => {
      draw(...args)
      if (window.reading) return
      window.reading = true
      // Read the lower left arc after the last draw, before presentation.
      queueMicrotask(() => {
        window.reading = false
        const pixels = new Uint8Array(16 * 4 * 4)
        gl.readPixels(222, 280 - 84, 16, 4, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        rim.push(pixels.filter((_, i) => i % 4 === 0).reduce((a, b) => a + b, 0) / 64)
      })
    }
  })
  await page.mouse.move(240, 60)
  await page.mouse.down()
  await page.waitForTimeout(650)
  const top = await page.evaluate(() => rim.at(-1))
  await page.mouse.move(240, 84)
  await page.waitForTimeout(200)
  const bottom = await page.evaluate(() => rim.at(-1))
  assert.ok(bottom > top + 5, `the lower edge should catch light (${top} to ${bottom})`)
  await page.evaluate(() => (rim.length = 0))
  await page.mouse.up()
  await page.waitForFunction(() => rim.length >= 1)
  const first = await page.evaluate(() => rim[0])
  assert.ok(
    first > top + (bottom - top) * 0.65,
    `the glint snapped from ${bottom} to ${first} on release`,
  )
  await page.waitForTimeout(650)
  assert.ok((await page.evaluate(() => rim.at(-1))) < first - 3)
})

test('cancelling a visible hold restores the original indicator and stops repainting', async (t) => {
  const { page, group, events } = await setup(t, { hasTouch: true })
  const { capture, pixel } = await renderStage(page)
  const before = await capture()
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 337, y: 158 }],
  })
  const label = group.locator('liquid-segment[value=month]').locator('[part=label]')
  await page.waitForFunction(
    (el) => el.getBoundingClientRect().width > el.offsetWidth * 1.06,
    await label.elementHandle(),
    { timeout: 3000 },
  )
  const held = await capture()
  assert.equal(await group.evaluate((el) => el.value), 'day')
  assert.ok(pixel(held, 121, 158)[0] < pixel(before, 121, 158)[0] - 15, 'old resting pill fades')
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await page.waitForFunction(
    (el) => el.style.opacity === '1',
    await group.locator('liquid-segment[value=day]').locator('[part=label]').elementHandle(),
    { timeout: 3000 },
  )
  const restored = await capture()
  assert.deepEqual(pixel(restored, 121, 158), pixel(before, 121, 158))
  assert.deepEqual(pixel(restored, 337, 137), pixel(before, 337, 137))
  assert.deepEqual(await events(), [])
  const draws = await page.evaluate(() => window.draws)
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )
  assert.equal(await page.evaluate(() => window.draws), draws)
})

test('a lifted slider refracts the rail in the shared canvas and the stage returns to idle', async (t) => {
  const { page, slider, group } = await setup(t)
  const { capture, pixel } = await renderStage(page)
  const resting = await capture()
  assert.deepEqual(pixel(resting, 240, 72), [255, 255, 255])
  assert.deepEqual(pixel(resting, 140, 72), [0, 145, 255])
  const uploads = await page.evaluate(() => window.uploads)
  await page.mouse.move(240, 72)
  await page.mouse.down()
  await page.waitForTimeout(450)
  const held = await capture()
  assert.ok(pixel(held, 230, 72)[0] < 90, 'the pressed thumb is transparent')
  assert.ok(
    pixel(held, 230, 68)[2] > pixel(held, 160, 68)[2] + 60,
    'the lens widens the blue rail locally',
  )
  assert.equal(await slider.evaluate((el) => el.matches(':focus-visible')), false)
  await page.mouse.up()
  await page.waitForTimeout(700)
  assert.deepEqual(pixel(await capture(), 240, 72), [255, 255, 255])
  assert.equal(await page.evaluate(() => window.uploads), uploads)
  const draws = await page.evaluate(() => window.draws)
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )
  assert.equal(await page.evaluate(() => window.draws), draws)
  // Leave just the soft shadow of the selected pill inside the stage.
  await group.evaluate((el) => {
    el.style.transform = 'translateX(390px)'
  })
  await capture()
  assert.equal(await page.evaluate(() => window.gl.getError()), 0)
})

test('the offline studio changes the photo and lens, preserves groups and resets', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 375, height: 820 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('requestfailed', (r) => errors.push(r.url()))
  await page.goto(new URL('../offline/step-8.html', import.meta.url).href)
  await page.waitForFunction(
    () => document.querySelector('liquid-glass-stage').source?.naturalWidth > 0,
  )
  const lens = page.locator('#lens')
  const photo = await page.locator('#photo').boundingBox()
  await page.mouse.move(photo.x + photo.width / 6, photo.y + photo.height / 2)
  await page.mouse.down()
  await page.mouse.move(photo.x + photo.width / 2, photo.y + photo.height / 2, { steps: 3 })
  assert.equal(await page.locator('#photo').evaluate((el) => el.value), 'peaks')
  assert.equal(await page.locator('h1').innerText(), 'Lago di Braies')
  await page.mouse.up()
  assert.equal(await page.locator('h1').innerText(), 'Afterglow')
  await page.getByRole('slider', { name: '折射强度' }).press('End')
  assert.equal(await lens.getAttribute('strength'), '80')
  await page.getByRole('radio', { name: '光影' }).click()
  await page.getByRole('slider', { name: '高光' }).press('Home')
  assert.equal(await lens.getAttribute('highlight'), '0')
  await page.getByRole('radio', { name: '动效' }).click()
  await page.getByRole('slider', { name: '滑钮白度' }).press('Home')
  assert.equal(await page.locator('#strength').getAttribute('rest-frost'), '0')
  assert.equal(await page.locator('#photo').getAttribute('rest-frost'), null)
  await page.getByRole('slider', { name: '拉伸' }).press('End')
  assert.equal(await page.locator('#photo').getAttribute('spring-stretch'), '0.25')
  await page.getByRole('slider', { name: '轨道放大' }).press('End')
  assert.equal(await page.locator('#strength').getAttribute('magnification'), '1')
  assert.equal(await page.locator('#photo').getAttribute('magnification'), null)
  await page.getByRole('radio', { name: '光学' }).click()
  assert.equal(await page.locator('#strength').evaluate((el) => el.value), 80)
  await page.getByRole('radio', { name: '极光' }).click()
  assert.equal(await page.locator('h1').innerText(), 'Aurora')
  await page.getByRole('button', { name: '重置参数' }).click()
  assert.equal(await page.locator('#strength').getAttribute('rest-frost'), '1')
  assert.equal(await page.locator('#strength').getAttribute('magnification'), '0.49')
  assert.equal(await lens.getAttribute('strength'), '38')
  assert.equal(await lens.getAttribute('highlight'), '0.9')
  assert.equal(await lens.getAttribute('inner-shadow'), '0.16')
  assert.equal(await lens.getAttribute('outer-shadow'), '0.06')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375)
  assert.equal(await page.getByRole('alert').isVisible(), false)
  assert.deepEqual(errors, [])
})
