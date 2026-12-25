import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

const tools = `<liquid-button-group aria-label="Edit">
  <button id="rotate">Rotate</button><button disabled>Undo</button>
  <hr><button id="flip">Flip</button><span>1:1</span><button id="crop">Crop</button>
</liquid-button-group>`
const split = `<liquid-menu style="--panel-width:200px" aria-label="Formats">
  <liquid-button-group slot="trigger" aria-label="Export">
    <button id="save" onclick="document.title+='!'">Download JPG</button><hr>
    <button id="more" data-trigger aria-label="Options">⌄</button>
  </liquid-button-group>
  <button id="jpg">JPG</button><button id="png">PNG</button>
</liquid-menu>`

async function setup(t, html, options = {}) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 480, height: 360 }, reducedMotion: 'reduce', ...options })
  page.setDefaultTimeout(5000)
  if (!html) return page
  await page.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1">
    <style>body{margin:0}liquid-glass-stage{display:grid;place-items:center;height:280px;color:white}</style>
    <button id="before">Before</button><liquid-glass-stage>${html}</liquid-glass-stage><button id="after">After</button>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  return page
}

const focus = page => page.evaluate(() => document.activeElement.id)
const stops = page => page.locator('liquid-button-group button').evaluateAll(items =>
  items.filter(item => item.tabIndex === 0).map(item => item.id))

test('toolbar has one tab stop, skips disabled items and remembers the last action in both directions', async t => {
  const page = await setup(t, tools)
  await page.locator('#before').press('Tab')
  assert.equal(await focus(page), 'rotate')
  for (const [key, id] of [['ArrowRight', 'flip'], ['End', 'crop'], ['ArrowRight', 'rotate'],
    ['ArrowLeft', 'crop'], ['Home', 'rotate'], ['ArrowRight', 'flip'], ['Tab', 'after'], ['Shift+Tab', 'flip']]) {
    await page.keyboard.press(key)
    assert.equal(await focus(page), id, key)
  }
  assert.deepEqual(await stops(page), ['flip'])
  await page.locator('liquid-button-group').evaluate(group => { group.dir = 'rtl' })
  await page.keyboard.press('ArrowRight')
  assert.equal(await focus(page), 'rotate')
  await page.keyboard.press('Control+ArrowLeft')
  assert.equal(await focus(page), 'rotate')
})

test('orientation changes rotate the separator and move navigation to the vertical axis', async t => {
  const page = await setup(t, tools)
  const group = page.locator('liquid-button-group')
  const line = page.getByRole('separator')
  const row = await line.boundingBox()
  assert.ok(row.height > row.width)
  await group.evaluate(group => { group.orientation = 'vertical' })
  assert.equal(await page.getByRole('toolbar', { name: 'Edit' }).getAttribute('aria-orientation'), 'vertical')
  assert.equal(await line.getAttribute('aria-orientation'), 'horizontal')
  const column = await line.boundingBox()
  assert.ok(column.width > column.height)
  await page.locator('#rotate').press('ArrowRight')
  assert.equal(await focus(page), 'rotate')
  await page.keyboard.press('ArrowDown')
  assert.equal(await focus(page), 'flip')
  await page.keyboard.press('ArrowUp')
  assert.equal(await focus(page), 'rotate')
})

test('changing, removing or disabling actions updates the tab stop and preserves individual disabled states', async t => {
  const page = await setup(t, tools)
  const group = page.locator('liquid-button-group')
  await page.locator('#flip').click()
  await page.locator('#flip').evaluate(item => { item.disabled = true })
  assert.deepEqual(await stops(page), ['rotate'])
  await page.locator('#rotate').evaluate(item => { item.hidden = true })
  assert.deepEqual(await stops(page), ['crop'])
  await group.evaluate(el => {
    el.disabled = true
    el.querySelector('#crop').onclick = () => document.title = 'used'
    el.querySelector('#crop').click()
  })
  assert.equal(await page.title(), '')
  assert.deepEqual(await stops(page), [])
  await group.evaluate(el => {
    el.disabled = false
    el.insertAdjacentHTML('beforeend', '<button id="redo">Redo</button>')
    document.body.append(el.querySelector('#crop'))
  })
  assert.deepEqual(await stops(page), ['redo'])
  assert.equal(await page.locator('#flip').isDisabled(), true)
  assert.equal(await page.locator('#crop').getAttribute('tabindex'), null)
})

test('keyboard navigation survives a self-disabling action without refocusing on later edits outside the toolbar', async t => {
  const page = await setup(t, tools)
  await page.locator('#rotate').evaluate(el => { el.onclick = () => { el.disabled = true } })
  await page.locator('#before').press('Tab')
  await page.keyboard.press('Enter')
  assert.equal(await focus(page), 'flip')
  await page.keyboard.press('ArrowRight')
  assert.equal(await focus(page), 'crop')
  await page.keyboard.press('Tab')
  await page.locator('#crop').evaluate(el => { el.disabled = true })
  assert.equal(await focus(page), 'after')
})

test('touching an action which disables itself does not focus the next action', async t => {
  const page = await setup(t, tools, { hasTouch: true, isMobile: true })
  await page.locator('#rotate').evaluate(el => { el.onclick = () => { el.disabled = true } })
  await page.locator('#rotate').tap()
  assert.equal(await focus(page), '')
  assert.equal(await page.locator(':focus-visible').count(), 0)
  assert.deepEqual(await stops(page), ['flip'])
})

test('only the disclosure opens a split menu and both Escape and selection return focus to it', async t => {
  const page = await setup(t, split)
  const menu = page.getByRole('menu')
  const save = page.locator('#save')
  const more = page.locator('#more')
  await save.press('Enter')
  assert.equal(await page.title(), '!')
  assert.equal(await menu.count(), 0)
  await save.press('ArrowDown')
  assert.equal(await menu.count(), 0)
  await page.keyboard.press('ArrowRight')
  assert.equal(await focus(page), 'more')
  await page.keyboard.press('ArrowDown')
  assert.equal(await focus(page), 'jpg')
  assert.equal(await more.getAttribute('aria-expanded'), 'true')
  assert.equal(await save.getAttribute('aria-haspopup'), null)
  await page.keyboard.press('Escape')
  assert.equal(await focus(page), 'more')
  await more.click()
  await page.getByRole('menuitem', { name: 'PNG' }).click()
  assert.equal(await focus(page), 'more')
  assert.equal(await more.getAttribute('aria-expanded'), 'false')
  await page.keyboard.press('Tab')
  assert.equal(await focus(page), 'after')
})

test('a popover anchored on a button group focuses its content, including after replacing the disclosure', async t => {
  const page = await setup(t, `<liquid-popover>
    <liquid-button-group slot="trigger"><button id="info">Info</button></liquid-button-group>
    <button id="done" data-close>Done</button>
  </liquid-popover>`)
  await page.locator('#info').click()
  assert.equal(await focus(page), 'done')
  await page.keyboard.press('Escape')
  assert.equal(await focus(page), 'info')
  await page.locator('liquid-button-group').evaluate(el => {
    el.innerHTML = '<button id="alt">New</button><button id="replacement" data-trigger>Show</button>'
  })
  assert.equal(await page.locator('#replacement').getAttribute('aria-haspopup'), 'dialog')
  await page.locator('#replacement').press('Space')
  assert.equal(await focus(page), 'done')
  await page.keyboard.press('Enter')
  assert.equal(await focus(page), 'replacement')
})

test('moving the disclosure updates its accessibility state and disabling it closes the menu', async t => {
  const page = await setup(t, split)
  await page.locator('#more').evaluate(el => {
    el.removeAttribute('data-trigger')
    document.querySelector('#save').setAttribute('data-trigger', '')
  })
  assert.equal(await page.locator('#save').getAttribute('aria-haspopup'), 'menu')
  assert.equal(await page.locator('#more').getAttribute('aria-haspopup'), null)
  await page.locator('#save').press('ArrowUp')
  assert.equal(await focus(page), 'png')
  await page.locator('#save').evaluate(el => { el.disabled = true })
  assert.equal(await page.getByRole('menu').count(), 0)
  assert.deepEqual(await stops(page), ['more'])
})

test('using the primary action while the split menu is open dismisses it and keeps primary focus', async t => {
  const page = await setup(t, split)
  await page.locator('#more').click()
  await page.locator('#save').click()
  assert.equal(await page.title(), '!')
  assert.equal(await page.getByRole('menu').count(), 0)
  assert.equal(await focus(page), 'save')
  await page.locator('#more').press('Enter')
  await page.locator('#save').press('Enter')
  assert.equal(await page.title(), '!!')
  assert.equal(await page.getByRole('menu').count(), 0)
})

test('disabled groups and aria-disabled items reject clicks while active buttons retain native form semantics', async t => {
  const page = await setup(t, `<form onsubmit="event.preventDefault();document.title+='s'">
    <liquid-button-group><button type="button" aria-disabled="true" onclick="document.title+='x'">No</button>
      <button type="submit" id="submit">Yes</button></liquid-button-group></form>`)
  await page.locator('button[aria-disabled]').evaluate(el => el.click())
  await page.locator('#submit').press('Space')
  assert.equal(await page.title(), 's')
  await page.locator('liquid-button-group').evaluate(el => { el.disabled = true })
  await page.locator('#before').press('Tab')
  assert.equal(await focus(page), 'after')
  assert.equal(await page.locator('liquid-button-group').getAttribute('aria-disabled'), 'true')
})

const icons = `<liquid-button-group size="lg" aria-label="Edit">
  <button data-reveal aria-label="Mirror"><svg width="18" height="18" aria-hidden="true"></svg></button>
  <button aria-label="Crop"><svg width="18" height="18" aria-hidden="true"></svg></button>
  <button aria-label="Flip"></button>
</liquid-button-group>`

test('icon labels expand on keyboard focus and hover, then give the space back', async t => {
  const page = await setup(t, icons)
  const group = page.locator('liquid-button-group')
  const button = page.getByRole('button', { name: 'Mirror' })
  const rest = await group.boundingBox()
  await page.locator('#before').press('Tab')
  assert.ok((await group.boundingBox()).width > rest.width + 32)
  assert.equal(await group.evaluate(el => el.getAnimations({ subtree: true }).length), 0)
  await page.keyboard.press('ArrowRight')
  assert.deepEqual(await group.boundingBox(), rest)
  await button.hover()
  assert.ok((await group.boundingBox()).width > rest.width + 32)
  await page.mouse.move(2, 2)
  assert.deepEqual(await group.boundingBox(), rest)
})

test('a touch reveals the label briefly without leaving keyboard focus styling or a second click', async t => {
  const page = await setup(t, icons, { hasTouch: true })
  const button = page.getByRole('button', { name: 'Mirror' })
  const width = await button.evaluate(el => {
    el.onclick = () => document.title += '!'
    return el.offsetWidth
  })
  await button.tap()
  assert.equal(await page.title(), '!')
  assert.ok(await button.evaluate((el, width) => el.offsetWidth > width + 32 && !el.matches(':focus-visible'), width))
  await page.waitForFunction(width => document.querySelector('[data-reveal]').offsetWidth === width, width)
})

test('consecutive taps do not move the second target before its native click', async t => {
  const page = await setup(t, icons.replace('aria-label="Crop"', 'data-reveal aria-label="Crop"'),
    { hasTouch: true, isMobile: true })
  await page.locator('liquid-button-group').evaluate(group => {
    for (const button of group.querySelectorAll('button'))
      button.onclick = () => document.title += button.ariaLabel
  })
  await page.getByRole('button', { name: 'Mirror' }).tap()
  await page.getByRole('button', { name: 'Crop' }).tap()
  assert.equal(await page.title(), 'MirrorCrop')
})

test('moving between mouse actions keeps the newly clicked label open until the pointer leaves', async t => {
  const page = await setup(t, icons.replace('aria-label="Crop"', 'data-reveal aria-label="Crop"'))
  const button = page.getByRole('button', { name: 'Crop' })
  const width = (await button.boundingBox()).width
  await page.getByRole('button', { name: 'Mirror' }).click()
  await button.hover()
  await button.click()
  assert.ok((await button.boundingBox()).width > width + 24)
  await page.mouse.move(1, 1)
  assert.equal((await button.boundingBox()).width, width)
})

async function paint(page) {
  await page.locator('liquid-glass-stage').evaluate(stage => {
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
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
  })
}

test('fast consecutive activations replay the rebound unless disabled or motion is reduced', async t => {
  const page = await setup(t, tools, { reducedMotion: 'no-preference' })
  const button = page.locator('#rotate')
  const activate = el => {
    el.click()
    return el.getAnimations().filter(a => a.effect.getKeyframes().some(k => k.scale)).length
  }
  assert.deepEqual(await button.evaluate(el => {
    el.click()
    const first = el.getAnimations()[0]
    el.click()
    const next = el.getAnimations()[0]
    return [first.playState, ...next.effect.getKeyframes().map(k => Number(k.scale))]
  }), ['idle', .92, 1.035, 1])
  await button.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)))
  await page.locator('liquid-button-group').evaluate(el => { el.disabled = true })
  assert.equal(await button.evaluate(activate), 0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('liquid-button-group').evaluate(el => { el.disabled = false })
  assert.equal(await button.evaluate(activate), 0)
})

test('the shared rim spans adjacent buttons and the press lights only the contact side, then settles', async t => {
  const page = await setup(t, icons.replace('data-reveal', ''), { reducedMotion: 'no-preference' })
  await paint(page)
  const group = page.locator('liquid-button-group')
  const box = await group.boundingBox()
  const first = await page.getByRole('button', { name: 'Mirror' }).boundingBox()
  const x = first.x + first.width / 2
  const y = first.y + first.height / 2
  const sample = async () => {
    const { data, width } = PNG.sync.read(await page.screenshot())
    return (x, y) => data[(Math.floor(y) * width + Math.floor(x)) * 4]
  }
  const before = await sample()
  assert.ok(before(box.x + box.width / 2, box.y + 1) > before(x, y) + 8, 'missing shared top rim')
  assert.ok(Math.abs(before(first.x + first.width, y) - before(x, y)) <= 1, 'internal glass seam')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.waitForTimeout(180)
  const held = await sample()
  assert.ok(held(x, y) > held(box.x + box.width - 24, y) + 10, 'missing local highlight')
  await page.mouse.up()
  await page.mouse.move(0, 0)
  await page.waitForFunction(() => {
    window.idleFrames = window.lastDraws === window.draws ? window.idleFrames + 1 : 0
    window.lastDraws = window.draws
    return window.idleFrames >= 10
  })
  assert.equal((await sample())(x, y), before(x, y))
  assert.equal(await page.locator('canvas').count(), 1)
})

test('the split menu starts at the full toolbar and closes without stealing outside focus', async t => {
  const page = await setup(t, split, { reducedMotion: 'no-preference' })
  await paint(page)
  const start = await page.locator('liquid-menu').evaluate(async menu => {
    menu.show()
    const panel = menu.shadowRoot.querySelector('[part=panel]')
    const clock = panel.getAnimations()[0]
    clock.pause()
    clock.currentTime = 0
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    const canvas = panel.querySelector('canvas').getBoundingClientRect()
    const anchor = menu.querySelector('[slot=trigger]').getBoundingClientRect()
    clock.play()
    return [canvas.x - anchor.x, canvas.width - anchor.width, canvas.height - anchor.height]
  })
  assert.ok(start.every(v => Math.abs(v) < 1), String(start))
  await page.locator('#after').click()
  await page.getByRole('menu').waitFor({ state: 'hidden' })
  assert.equal(await focus(page), 'after')
})

test('a stretch menu pulls the whole split button, lands on it and can interrupt its bounce', async t => {
  const page = await setup(t, split.replace('<liquid-menu ', '<liquid-menu opening="stretch" '),
    { reducedMotion: 'no-preference' })
  await paint(page)
  const result = await page.locator('liquid-menu').evaluate(async menu => {
    const group = menu.querySelector('liquid-button-group')
    const panel = menu.shadowRoot.querySelector('[part=panel]')
    const rest = group.getBoundingClientRect()
    menu.setAttribute('placement', 'bottom-end')
    menu.show()
    const clock = panel.getAnimations()[0]
    clock.pause()
    clock.currentTime = clock.effect.getTiming().duration * .28
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    const pull = group.getBoundingClientRect().y - rest.y
    window.dispatchEvent(new Event('resize'))
    await new Promise(requestAnimationFrame)
    const box = panel.getBoundingClientRect()
    const gap = box.top - rest.bottom
    const inset = rest.right - box.right
    menu.close()
    clock.finish()
    await new Promise(resolve => clock.addEventListener('finish', resolve, { once: true }))
    const bounce = group.getAnimations()[0]
    if (bounce) {
      bounce.pause()
      bounce.currentTime = bounce.effect.getTiming().duration / 4
    }
    const swell = group.getBoundingClientRect().width - rest.width
    menu.show()
    const resumed = group.getBoundingClientRect().width - rest.width
    return { pull, gap, inset, swell, resumed, open: menu.open, focus: document.activeElement.id }
  })
  assert.ok(result.pull > 1 && result.swell > 2 && Math.abs(result.resumed) < 1, JSON.stringify(result))
  assert.ok(Math.abs(result.gap - 8) < .1 && Math.abs(result.inset) < .1, JSON.stringify(result))
  assert.equal(result.open, true)
  assert.equal(result.focus, 'jpg')
})

async function editor(t, fallback = false) {
  const page = await setup(t, '', { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true })
  if (fallback) await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      return name === 'webgl2' ? null : get.call(this, name, ...args)
    }
  })
  await page.goto(new URL('../offline/step-17.html', import.meta.url).href)
  return page
}

test('Step 17 edits, reverses changes and saves the visible crop as PNG without the toolbar', async t => {
  const page = await editor(t)
  const button = name => page.getByRole('button', { name, exact: true })
  await page.locator('liquid-button-group[data-painted]').first().waitFor()
  assert.equal(await button('撤销').isDisabled(), true)
  await button('旋转').tap()
  await button('镜像').tap()
  await button('放大').tap()
  assert.equal(await button('还原缩放').innerText(), '125%')
  await button('撤销').tap()
  assert.equal(await button('还原缩放').innerText(), '100%')
  await button('重做').tap()
  await button('导出格式').tap()
  await page.getByRole('menuitem', { name: 'PNG' }).tap()
  assert.equal(await page.getByRole('menu').count(), 0)
  const [download] = await Promise.all([page.waitForEvent('download'), button('导出 PNG').tap()])
  assert.equal(download.suggestedFilename(), '日暮群峰.png')
  const png = PNG.sync.read(await readFile(await download.path()))
  // 2200px on the vertical axis after rotation, at a 125% zoom and 320:568 crop.
  assert.deepEqual([png.width, png.height], [992, 1760])
  const expected = await page.evaluate(() => {
    const src = document.querySelector('liquid-glass-stage').source
    const ctx = src.getContext('2d')
    return [0.08, 0.5, 0.92].map(p => [...ctx.getImageData(p * src.width, p * src.height, 1, 1).data])
  })
  assert.deepEqual([0.08, 0.5, 0.92].map(p => {
    const offset = 4 * (Math.floor(p * png.height) * png.width + Math.floor(p * png.width))
    return [...png.data.subarray(offset, offset + 4)]
  }), expected)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
})

test('Step 17 without WebGL keeps the photo, clears edits on scene change and exports a landscape JPEG', async t => {
  const page = await editor(t, true)
  await page.getByRole('button', { name: '放大' }).tap()
  await page.getByRole('button', { name: '布莱埃斯湖' }).tap()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByText('2200 × 1017', { exact: false }).waitFor()
  assert.equal(await page.getByRole('button', { name: '撤销' }).isDisabled(), true)
  assert.equal(await page.locator('liquid-button-group[data-painted]').count(), 0)
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: '导出 JPG' }).tap(),
  ])
  assert.equal(download.suggestedFilename(), '布莱埃斯湖.jpg')
  const jpeg = await readFile(await download.path())
  assert.deepEqual([...jpeg.subarray(0, 3)], [255, 216, 255])
  const size = await page.evaluate(async data => {
    const img = new Image()
    img.src = 'data:image/jpeg;base64,' + data
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  }, jpeg.toString('base64'))
  assert.deepEqual(size, [2200, 1017])
})

test('Step 17 keeps the zoom controls clear of the export menu in landscape', async t => {
  const page = await editor(t)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: '导出格式' }).tap()
  const menu = await page.getByRole('menu').boundingBox()
  const zoom = await page.getByRole('toolbar', { name: '图片缩放' }).boundingBox()
  assert.ok(zoom.y >= menu.y + menu.height || zoom.x + zoom.width <= menu.x, JSON.stringify({ menu, zoom }))
})

test('Step 17 replaces the top menu on narrow touch screens, returns a level and selects the photo once', async t => {
  const page = await editor(t)
  const more = page.locator('#more')
  const branch = page.getByRole('menuitem', {name:'切换照片', exact:true})
  const side = page.getByRole('menu', {name:'切换照片'})
  await more.tap()
  await branch.tap()
  assert.equal(await page.getByRole('menu').count(), 1)
  const box = await side.boundingBox()
  assert.ok(box.x >= 8 && box.x + box.width <= 312 && box.y >= 8 && box.y + box.height <= 560)
  await side.locator('[part=back]').tap()
  assert.equal(await branch.getAttribute('aria-expanded'), 'false')
  assert.ok(await page.getByRole('menu', {name:'更多编辑'}).isVisible())
  await branch.tap()
  await page.getByRole('menuitem', {name:'晨雾山丘'}).tap()
  await page.locator('h1').getByText('晨雾山丘').waitFor()
  assert.equal(await page.getByRole('menu').count(), 0)
  await more.tap()
  await branch.tap()
  assert.equal(await page.getByRole('menuitem', {name:'晨雾山丘'}).getAttribute('aria-current'), 'true')
  await page.keyboard.press('Escape')
  assert.equal(await branch.getAttribute('aria-expanded'), 'false')
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('menu').count(), 0)
})

test('Step 17 More menu applies photo commands, preserves undo and keeps guides out of exports', async t => {
  const page = await editor(t)
  const more = page.getByRole('button', { name: '更多编辑' })
  assert.equal(await more.count(), 1)
  await more.tap()
  const action = name => page.getByRole('menuitem', { name })
  assert.ok(await action('移除全部调整').isDisabled())
  await action('向左旋转').tap()
  assert.equal(await page.locator('#dimensions').innerText(), '1239 × 2200 px')
  await more.tap()
  await action('垂直翻转').tap()
  await more.tap()
  await action('移除全部调整').tap()
  assert.equal(await page.locator('#dimensions').innerText(), '826 × 1467 px')
  await page.getByRole('button', { name: '撤销' }).tap()
  assert.equal(await page.locator('#dimensions').innerText(), '1239 × 2200 px')
  const save = async () => {
    const [file] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: '导出 JPG' }).tap(),
    ])
    return readFile(await file.path())
  }
  const before = await save()
  await more.tap()
  await page.getByRole('menuitemradio', { name: '三分线' }).tap()
  assert.ok(await page.locator('#guides').isVisible())
  assert.ok((await save()).equals(before))
  await more.tap()
  assert.equal(await page.getByRole('menuitemradio', { checked: true }).getAttribute('aria-label'), '三分线')
  await page.getByRole('menuitemradio', { name: '关闭辅助线' }).tap()
  assert.ok(await page.locator('#guides').isHidden())
})
