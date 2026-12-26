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
    liquid-slider,liquid-tab-bar[aria-label="时间"] {display:block;width:300px;height:44px;margin:0 0 42px}
  </style>
  <liquid-glass-stage>
    <liquid-glass spring="drag" strength="0">
      <liquid-slider aria-label="音量" value="50"></liquid-slider>
      <liquid-tab-bar aria-label="时间" value="day">
        <liquid-tab value="day"><b>日</b></liquid-tab>
        <liquid-tab value="week">周</liquid-tab>
        <liquid-tab value="month">月</liquid-tab>
      </liquid-tab-bar>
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
    group: page.locator('liquid-tab-bar'),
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

test('text tabs support preview, cancellation, focus and disabled options', async (t) => {
  const { page, group, events } = await setup(t)
  assert.equal(await page.getByRole('tablist', { name: '时间' }).count(), 1)
  const day = page.getByRole('tab', { name: '日' })
  const week = page.getByRole('tab', { name: '周' })
  const month = page.getByRole('tab', { name: '月' })
  assert.equal(await day.getAttribute('aria-selected'), 'true')
  await page.mouse.move(143, 158)
  await page.mouse.down()
  await page.mouse.move(335, 158, { steps: 8 })
  assert.deepEqual(await events(), [])
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await events(), [])
  await page.mouse.move(143, 158)
  await page.mouse.down()
  await page.mouse.move(331, 158, { steps: 5 })
  await page.mouse.up()
  assert.deepEqual(await events(), [
    ['input', 'month'],
    ['change', 'month'],
  ])
  assert.equal(await month.getAttribute('aria-selected'), 'true')
  await week.evaluate((el) => (el.disabled = true))
  await page.mouse.click(240, 158)
  assert.deepEqual(await events(), [])
  await month.press('ArrowLeft')
  assert.equal(await day.getAttribute('aria-selected'), 'true')
  assert.equal(await day.evaluate((el) => el === document.activeElement), true)
  assert.deepEqual(await events(), [
    ['input', 'day'],
    ['change', 'day'],
  ])
  await group.evaluate((el) => (el.dir = 'rtl'))
  await day.press('ArrowLeft')
  assert.equal(await month.getAttribute('aria-selected'), 'true')
  await month.evaluate((el) => el.remove())
  assert.equal(await day.getAttribute('tabindex'), '0')
  assert.equal(await group.evaluate((el) => el.value), 'day')
  await group.evaluate((el) => {
    el.insertAdjacentHTML('beforeend', '<liquid-tab value="year">年</liquid-tab>')
    el.value = 'year'
  })
  assert.equal(await page.getByRole('tab', { name: '年' }).getAttribute('aria-selected'), 'true')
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
  const options = group.locator('liquid-tab')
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

async function tabOptics(t, inset = 0) {
  const { page, group, events } = await setup(t, { viewport: { width: 480 + 2 * inset, height: 300 } })
  const top = inset ? 8 : 0
  await page.locator('liquid-glass-stage').evaluate((stage, top) => {
    stage.style.margin = `${top}px auto 0`
  }, top)
  await group.evaluate((el) => {
    const icon = '<svg slot="icon" width="30" height="22" fill="currentColor"><rect width="30" height="22"/></svg>'
    el.outerHTML = `<liquid-tab-bar active-color="#ff2020" value="a"
      style="position:absolute;left:26px;top:90px;width:308px;color:white">
      <liquid-tab value="a">${icon}One</liquid-tab>
      <liquid-tab value="b">${icon}Two</liquid-tab>
      <liquid-tab value="c">${icon}Three</liquid-tab>
    </liquid-tab-bar>`
  })
  const bar = page.getByRole('tablist')
  const { capture, pixel } = await renderStage(page)
  const { x, y } = await bar.boundingBox()
  const start = new Date(2026, 11, 19)
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 1000))
  const row = async (center, dy = 23) => {
    const image = await capture()
    return Array.from({ length: 48 }, (_, i) => pixel(image, x - inset + center + i - 24, y - top + dy))
  }
  const move = (offset) => page.mouse.move(x + offset, y + 32)
  return { page, bar, move, row, events }
}

const activePixels = (row) => row.filter(([r, g, b]) => r > 185 && g < 90 && b < 90).length
const whitePixels = (row) => row.filter((rgb) => Math.min(...rgb) > 175).length

test('tab press travels immediately, reverses in flight and commits only on release', async (t) => {
  const { page, row, move, bar, events } = await tabOptics(t)
  await move(254)
  await page.mouse.down()
  await page.clock.runFor(96)
  assert.ok(activePixels(await row(154)) > 12, 'lens passes the middle icon before release')
  assert.equal(await bar.evaluate((el) => el.value), 'a')
  assert.deepEqual(await events(), [])
  await page.mouse.up()
  await move(54)
  await page.mouse.down()
  await page.clock.runFor(32)
  assert.ok(activePixels(await row(154)) > 12, 'reversal retains the moving lens')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.clock.runFor(960)
  assert.equal(await bar.evaluate((el) => el.value), 'c')
  assert.deepEqual(await events(), [['input', 'c'], ['change', 'c']])
})

test('a tab grabbed by its edge releases on the option under the pointer', async (t) => {
  const { page, move, bar, events } = await tabOptics(t)
  await move(93)
  await page.mouse.down()
  await move(115)
  await page.clock.runFor(96)
  assert.equal(await bar.evaluate((el) => el.value), 'a')
  await page.mouse.up()
  assert.deepEqual(await events(), [['input', 'b'], ['change', 'b']])
})

async function trackTabLens(page) {
  await renderStage(page)
  const start = new Date(2026, 11, 19)
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 1000))
  await page.evaluate(() => {
    const set = gl.uniform4f.bind(gl)
    gl.uniform4f = (location, x, y, width, height) => {
      // The tab lens is centred on y=158. Exclude the full-width rail.
      if (Math.abs(y + height / 2 - 158) < 1 && width < 280 && height > 30)
        window.lens = { center: x + width / 2, width, height }
      set(location, x, y, width, height)
    }
  })
}

test('ordinary clicks in both directions carry the tab lens across the middle option', async (t) => {
  const { page, group, events } = await setup(t)
  await group.evaluate((el) => {
    el.innerHTML = '<liquid-tab value="week">周</liquid-tab>' +
      '<liquid-tab value="month">月</liquid-tab><liquid-tab value="year">年</liquid-tab>'
    el.value = 'week'
  })
  await trackTabLens(page)
  for (const [value, duration] of [['year', 128], ['week', 240]]) {
    await group.locator('[value=' + value + ']').hover()
    await page.mouse.down()
    await page.clock.runFor(112)
    assert.deepEqual(await events(), [])
    const { center, height } = await page.evaluate(() => window.lens)
    assert.ok(center > 192 && center < 288, `lens heading to ${value} at x=${center} should cross 月`)
    assert.ok(height > 36, 'the lens lifts above its resting height')
    await page.clock.runFor(duration - 112)
    await page.mouse.up()
    assert.deepEqual(await events(), [['input', value], ['change', value]])
    await page.clock.runFor(1100)
  }
})

test('a tab crosses a wide neighbour without taking its width or jumping on reversal', async (t) => {
  const { page, group } = await setup(t)
  await group.evaluate((el) => {
    el.sizing = 'content'
    Array.from(el.children).forEach((item, i) => { item.style.flex = '0 0 ' + [64, 164, 64][i] + 'px' })
  })
  await trackTabLens(page)
  await page.mouse.click(354, 158)
  await page.clock.runFor(112)
  const midway = await page.evaluate(() => window.lens)
  assert.ok(midway.center > 210 && midway.center < 280)
  assert.ok(midway.width >= 64 && midway.width < 90)
  await page.mouse.click(126, 158)
  await page.clock.runFor(16)
  const reversal = await page.evaluate(() => window.lens)
  assert.ok(reversal.center > midway.center && reversal.center - midway.center < 30)
  await page.clock.runFor(1280)
  assert.deepEqual(await page.evaluate(() => window.lens), { center: 126, width: 64, height: 36 })
  const draws = await page.evaluate(() => window.draws)
  await page.clock.runFor(80)
  assert.equal(await page.evaluate(() => window.draws), draws, 'the settled lens stops drawing')
})

test('a centred stage keeps distant tabs intact and shows the lifted icon through the lens', async (t) => {
  const { page, row, move } = await tabOptics(t, 162)
  await move(54)
  await page.mouse.down()
  await move(254)
  await page.clock.runFor(640)
  assert.equal(whitePixels(await row(54)), 30, 'first icon stays whole when the lens reaches the last tab')
  assert.equal(whitePixels(await row(154)), 30, 'middle icon stays whole')
  assert.ok(activePixels(await row(254)) >= 30, 'the last icon is visible in the active colour')
  await page.mouse.up()
})

test('a lifted tab leaves the rail still and only reaches the adjacent icon at its curved lip', async (t) => {
  const { page, row, move } = await tabOptics(t)
  await move(54)
  await page.mouse.down()
  await move(90)
  await page.clock.runFor(640)
  // 100px cell, 112px open lens. At x=90 its rightmost edge is x=146.
  // The adjacent 30px icon spans x=139..169, so 23px must stay uncovered.
  assert.ok(whitePixels(await row(154, 30)) >= 22, 'the glass does not swallow the next icon')
  await page.mouse.up()
})

test('the clear tab reflects the icon at the rim with a gap above the magnified centre', async (t) => {
  const { page, row, move } = await tabOptics(t)
  await move(54)
  await page.mouse.down()
  await page.clock.runFor(640)
  assert.ok(activePixels(await row(54, -4)) > 8, 'the curved upper lip picks up the icon')
  assert.equal(activePixels(await row(54, 5)), 0, 'the rim image is separate from the centre')
  assert.ok(activePixels(await row(54, 23)) > 30, 'the centre is still magnified')
  await page.mouse.up()
})

test('only the facing rim of a lifted tab reflects colour from outside the lens', async (t) => {
  const { page, bar, row, move } = await tabOptics(t)
  await bar.evaluate((el) => el.setAttribute('blur-radius', '0'))
  await move(54)
  await page.mouse.down()
  await page.clock.runFor(640)
  const green = async (dy) => (await row(54, dy)).reduce((sum, rgb) => sum + rgb[1], 0) / 48
  const before = await green(-1)
  const opposite = await green(64)
  await bar.evaluate((el) => {
    const stage = el.closest('liquid-glass-stage')
    const ctx = stage.source.getContext('2d')
    ctx.fillStyle = '#00ff00'
    ctx.fillRect(0, el.getBoundingClientRect().top - 40, 480, 26)
    stage.invalidate()
  })
  await page.clock.runFor(64)
  assert.ok(await green(-1) > before + 15, 'the green stripe catches the upper rim')
  assert.ok(Math.abs(await green(64) - opposite) < 2, 'the opposite rim is unchanged')
  await page.mouse.up()
})

test('tab dispersion separates colours at the lip and leaves the centre sharp', async (t) => {
  const { page, bar, row, move } = await tabOptics(t)
  await bar.evaluate((el) => el.setAttribute('active-color', '#ffffff'))
  await move(54)
  await page.mouse.down()
  await page.clock.runFor(640)
  // Sample across the boundary of the reflected white rectangle. Solid
  // white pixels on the inside have no colour contrast to disperse.
  const lip = async () => [...(await row(54, -1)), ...(await row(54, 0)), ...(await row(54, 1))]
  const rim = await lip()
  const centre = await row(54, 23)
  await bar.evaluate((el) => el.setAttribute('dispersion', '0'))
  await page.clock.runFor(64)
  const flat = await lip()
  const changed = rim.filter(([r, , b], i) => Math.abs(r - b - flat[i][0] + flat[i][2]) > 30)
  assert.ok(changed.length >= 2, 'the reflected icon has a coloured fringe by default')
  const unshifted = await row(54, 23)
  assert.ok(centre.every((rgb, x) => rgb.every((value, i) => Math.abs(value - unshifted[x][i]) <= 2)))
  await page.mouse.up()
})

test('a travelling tab lens cuts through a single icon and refracts the covered edge', async (t) => {
  const { page, bar, row, move, events } = await tabOptics(t)
  const rest = activePixels(await row(54))
  assert.ok(rest >= 29 && rest <= 31, 'the resting icon is its original size')
  await move(54)
  await page.mouse.down()
  await page.clock.runFor(400)
  assert.ok(activePixels(await row(54)) >= rest - 2, 'a held lens keeps the selected icon readable')
  // Put the curved lip through the right side of the icon, leaving room
  // for both the magnified centre and the unfiltered outside portion.
  // The lifted lens now gains 16px and the whole bar follows the pull.
  await move(104)
  await page.clock.runFor(480)
  const split = await row(154)
  assert.ok(activePixels(split) > 5, 'the portion inside the moving lens uses active ink')
  assert.ok(whitePixels(split) > 5, 'outside keeps its own ink')
  assert.ok(activePixels(await row(154, 15)) < activePixels(split), 'the lens edge curves across the icon')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.clock.runFor(1100)
  assert.equal(activePixels(await row(54)), rest)
  assert.equal(activePixels(await row(154)), 0)
  assert.equal(await bar.evaluate((el) => el.value), 'a')
  assert.deepEqual(await events(), [])
})

test('a short tab tap carries the lens across the intermediate item before settling', async (t) => {
  const { page, row, move, events } = await tabOptics(t)
  await move(254)
  await page.mouse.down()
  await page.mouse.up()
  await page.clock.runFor(96)
  assert.ok(activePixels(await row(154)) > 12, 'the middle icon is under the travelling lens')
  assert.equal(activePixels(await row(254)), 0, 'the destination does not light up ahead of the glass')
  await page.clock.runFor(900)
  assert.equal(activePixels(await row(154)), 0)
  assert.ok(activePixels(await row(254)) >= 29)
  assert.deepEqual(await events(), [['input', 'c'], ['change', 'c']])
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
      [...document.querySelectorAll('liquid-tab, liquid-slider')]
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

test('a press on a different tab previews until release and can be cancelled without edits', async (t) => {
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
        // A larger thumb can allocate an empty patch. Only a texture with
        // source pixels uploads data from the CPU.
        if (method !== 'texImage2D' || args.at(-1) !== null) window[counter]++
        return call(...args)
      }
    }
  })
  const pixel = (image, x, y) => [
    ...image.data.slice((image.width * y + x) * 4, (image.width * y + x) * 4 + 3),
  ]
  const capture = async () => PNG.sync.read(await stage.screenshot())
  // A tab resting on a flat tint needs no local texture copy.
  await page.waitForFunction(() => window.draws > 0)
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
    // The 25.5px pill starts at y=59.25, with a rounded fill cap under it.
    assert.ok(pixel(image, 236, 59)[0] > 70, disabled + ' must not hide the transparent handle')
    assert.ok(pixel(image, 230, 68)[2] > 240, 'the blue rail is visible inside the lens')
    assert.ok(pixel(image, 230, 64)[2] < 80, disabled + ' keeps blue inside the 12px rail')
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
        gl.readPixels(216, 280 - 82, 16, 4, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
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
  await page.clock.install()
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 337, y: 158 }],
  })
  await page.clock.runFor(600)
  const held = await capture()
  assert.equal(await group.evaluate((el) => el.value), 'day')
  assert.ok(pixel(held, 121, 158)[0] < pixel(before, 121, 158)[0] - 15, 'old resting pill fades')
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await page.clock.runFor(1400)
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

test('slider sizes keep the white thumb inside both ends in CSS and WebGL', async (t) => {
  const { page, slider } = await setup(t, { reducedMotion: 'reduce' })
  for (const [size, height] of Object.entries({ sm: 8, md: 12, lg: 18, xl: 26 })) {
    const dimensions = await slider.evaluate((el, size) => {
      el.size = size
      const rail = el.shadowRoot.querySelector('.rail')
      return [rail.offsetHeight, parseFloat(getComputedStyle(rail, '::after').width)]
    }, size)
    assert.deepEqual(dimensions, [height, height * 132 / 32])
  }
  const { capture, pixel } = await renderStage(page)
  for (const [size, height] of Object.entries({ sm: 8, md: 12, lg: 18, xl: 26 })) {
    await slider.evaluate((el, size) => { el.size = size; el.value = 0 }, size)
    const image = await capture()
    const half = height * 66 / 32
    assert.deepEqual(pixel(image, Math.floor(90 + half), 72), [255, 255, 255])
    assert.deepEqual(pixel(image, 300, 72 - height / 2 + 1), [198, 197, 201])
    assert.notDeepEqual(pixel(image, 300, 72 - height / 2 - 1), [198, 197, 201])
    await slider.evaluate(el => { el.dir = 'rtl' })
    const mirrored = await capture()
    assert.deepEqual(pixel(mirrored, Math.floor(390 - half), 72), [255, 255, 255])
    assert.deepEqual(pixel(mirrored, 100, 72), [198, 197, 201])
    await slider.evaluate(el => { el.dir = 'ltr' })
  }
})

test('a lifted slider refracts the rail in the shared canvas and the stage returns to idle', async (t) => {
  const { page, slider, group } = await setup(t)
  const { capture, pixel } = await renderStage(page)
  const resting = await capture()
  assert.deepEqual(pixel(resting, 240, 72), [255, 255, 255], 'the default thumb is white')
  assert.deepEqual(pixel(resting, 140, 72), [50, 145, 255])
  assert.deepEqual(pixel(resting, 340, 72), [198, 197, 201])
  await slider.evaluate(el => el.setAttribute('rest-frost', '0.32'))
  const [red, green, blue] = pixel(await capture(), 230, 72)
  assert.ok(red > 50 && red < green && green < blue, 'custom frost reveals the blue rail')
  await slider.evaluate(el => el.removeAttribute('rest-frost'))
  const [uploads, copies] = await page.evaluate(() => [window.uploads, window.copies])
  await page.mouse.move(240, 72)
  await page.mouse.down()
  await page.waitForTimeout(450)
  const held = await capture()
  assert.ok(pixel(held, 230, 72)[0] < 90, 'the pressed thumb is transparent')
  assert.ok(
    pixel(held, 230, 64)[2] > pixel(held, 160, 64)[2] + 60,
    'the lens widens the blue rail locally',
  )
  assert.equal(await slider.evaluate((el) => el.matches(':focus-visible')), false)
  await page.mouse.up()
  await page.waitForTimeout(900)
  assert.deepEqual(pixel(await capture(), 240, 72), [255, 255, 255])
  assert.equal(await page.evaluate(() => window.uploads), uploads)
  assert.ok(await page.evaluate(() => window.copies) > copies, 'the lifted thumb copies the track locally')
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
  assert.equal(await page.locator('#photo').evaluate((el) => el.value), 'lake')
  assert.equal(await page.locator('h1').innerText(), 'Lago di Braies')
  await page.mouse.up()
  assert.equal(await page.locator('h1').innerText(), 'Afterglow')
  await page.getByRole('slider', { name: '折射强度' }).press('End')
  assert.equal(await lens.getAttribute('strength'), '80')
  await page.getByRole('tab', { name: '光影' }).click()
  await page.getByRole('slider', { name: '高光' }).press('Home')
  assert.equal(await lens.getAttribute('highlight'), '0')
  await page.getByRole('tab', { name: '动效' }).click()
  await page.getByRole('slider', { name: '滑钮白度' }).press('Home')
  assert.equal(await page.locator('#strength').getAttribute('rest-frost'), '0')
  assert.equal(await page.locator('#photo').getAttribute('rest-frost'), null)
  await page.getByRole('slider', { name: '拉伸' }).press('End')
  assert.equal(await page.locator('#photo').getAttribute('spring-stretch'), '0.25')
  await page.getByRole('slider', { name: '轨道放大' }).press('End')
  assert.equal(await page.locator('#strength').getAttribute('magnification'), '1')
  assert.equal(await page.locator('#photo').getAttribute('magnification'), null)
  await page.getByRole('tab', { name: '光学' }).click()
  assert.equal(await page.locator('#strength').evaluate((el) => el.value), 80)
  await page.getByRole('tab', { name: '极光' }).click()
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
