import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

let browser
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }) })
after(() => browser.close())

async function setup(t, attributes = '', motion = 'reduce') {
  const page = await browser.newPage({ reducedMotion: motion, viewport: { width: 760, height: 520 } })
  page.setDefaultTimeout(7000)
  t.after(() => page.close())
  await page.setContent(`<style>body{margin:0;color:white;font:16px system-ui}
    liquid-glass-stage{height:100vh}</style><liquid-glass-stage>
    <button id="origin">来源</button><liquid-toaster id="stack" ${attributes}></liquid-toaster>
    </liquid-glass-stage>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  return page
}

async function paint(page) {
  await page.evaluate(() => {
    const stage = document.querySelector('liquid-glass-stage')
    const canvas = document.createElement('canvas')
    canvas.width = 760
    canvas.height = 520
    const ctx = canvas.getContext('2d')
    for (let i = 0; i < canvas.width; i += 8) {
      ctx.fillStyle = i % 16 ? '#203e57' : '#89a878'
      ctx.fillRect(i, 0, 8, canvas.height)
    }
    stage.source = canvas
    const gl = stage.shadowRoot.querySelector('canvas').getContext('webgl2')
    const draw = gl.drawArrays.bind(gl)
    window.draws = 0
    gl.drawArrays = (...args) => { draws++; draw(...args) }
  })
  await page.waitForFunction(() => draws > 0)
}

test('a local queue shows the newest card, opens the full list and clears only its own items', async t => {
  const page = await setup(t, 'duration="0" max-visible="2"')
  await page.evaluate(() => {
    const other = document.body.appendChild(document.createElement('liquid-toaster'))
    other.setAttribute('side', 'bottom')
    other.show('独立队列', { duration: 0 })
    for (const title of ['第一条', '第二条', '第三条', '第四条']) stack.show(title, { description: '详情' })
  })
  const host = page.locator('#stack')
  const items = host.locator('liquid-toast')
  assert.equal(await host.evaluate(el => el.count), 4)
  assert.equal(await host.locator('liquid-toast:visible').count(), 2)
  assert.equal(await host.getByRole('button', { name: '关闭通知' }).count(), 1)
  assert.ok((await items.first().innerText()).includes('第四条'))
  await host.getByRole('button', { name: '展开通知' }).click()
  assert.equal(await host.locator('liquid-toast:visible').count(), 4)
  const rects = await items.evaluateAll(list => list.map(item => item.getBoundingClientRect().toJSON()))
  assert.ok(rects.slice(1).every((r, i) => r.top >= rects[i].bottom + 8))
  await host.getByRole('button', { name: '收起' }).click()
  await items.first().locator('[part=content]').click()
  await host.getByRole('button', { name: '清除全部' }).click()
  assert.equal(await items.count(), 0)
  assert.equal(await host.evaluate(el => el.expanded), false)
  assert.equal(await page.locator('liquid-toast').count(), 1)
})

test('expanded cards leave no rectangular shadow at the list boundary', async t => {
  const page = await setup(t, 'duration="0"')
  await page.evaluate(() => {
    document.body.style.background = '#d0d0d0'
    for (let i = 0; i < 3; i++) stack.show('通知 ' + i)
    stack.expanded = true
  })
  const list = await page.locator('[part=list]').boundingBox()
  const card = await page.locator('liquid-toast').nth(1).boundingBox()
  const { data, width } = PNG.sync.read(await page.screenshot())
  const pixel = (x, y) => data[(Math.round(y) * width + Math.round(x)) * 4]
  for (const y of [card.y - 5, card.y + card.height / 2]) {
    for (const edge of [list.x, list.x + list.width - 1])
      assert.ok(Math.abs(pixel(edge, y) - pixel(list.x - 8, y)) <= 1, 'shadow fades before the clip edge')
  }
})

test('expanded notifications scroll vertically without bars or sideways overflow during a swipe', async t => {
  const page = await setup(t, 'duration="0"')
  await page.evaluate(() => {
    for (let i = 0; i < 12; i++) stack.show('通知 ' + i)
    stack.expanded = true
  })
  const list = page.locator('[part=list]')
  const first = page.locator('liquid-toast').first()
  const { x, y, width } = await first.boundingBox()
  assert.equal(width, (await page.locator('[part=header]').boundingBox()).width)
  assert.equal(await list.evaluate(el => getComputedStyle(el).scrollbarWidth), 'none')
  await page.mouse.move(x + 70, y + 35)
  await page.mouse.down()
  await page.mouse.move(x + 160, y + 35)
  assert.equal((await first.locator('[part=panel]').boundingBox()).x, x + 90)
  assert.equal(await list.evaluate(el => el.scrollWidth - el.clientWidth), 0)
  await page.mouse.up()
  await page.mouse.wheel(0, 180)
  await page.waitForFunction(() => stack.shadowRoot.querySelector('[part=list]').scrollTop > 0)
  await page.locator('liquid-toast').last().getByRole('button', { name: '关闭通知' }).click()
  assert.equal(await page.evaluate(() => stack.count), 11)
})

test('the covered card keeps its remaining lifetime and an expanded list pauses all timers', async t => {
  const page = await setup(t)
  await page.clock.install({ time: new Date('2026-12-23T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-23T00:00:02Z'))
  await page.evaluate(() => stack.show('先到', { duration: 1000 }))
  await page.clock.runFor(600)
  await page.evaluate(() => { stack.show('后到', { duration: 500 }); stack.expanded = true })
  await page.clock.runFor(2000)
  const count = () => page.evaluate(() => stack.count)
  assert.equal(await count(), 2)
  await page.evaluate(() => { stack.expanded = false })
  await page.clock.runFor(550)
  assert.equal(await count(), 1)
  await page.clock.runFor(380)
  assert.equal(await count(), 0)
})

test('promises update the original notification, including errors, without restoring dismissed work', async t => {
  const page = await setup(t, 'duration="0"')
  const result = await page.evaluate(async () => {
    const labels = { loading: '处理中', success: n => '完成 ' + n, error: e => e.message }
    const first = stack.promise(new Promise(r => { window.finish = r }), labels)
    const second = stack.promise(Promise.reject(Error('未完成')), labels)
    const pending = [first.dataset.type, first.duration]
    finish(3)
    await Promise.resolve()
    const title = item => item.shadowRoot.querySelector('[role=status]').getAttribute('aria-label')
    const values = [stack.count, first.dataset.type, title(first), second.dataset.type, title(second)]
    const old = stack.promise(new Promise(r => { window.done = r }), labels)
    stack.clear()
    stack.show('新任务')
    done(9)
    await Promise.resolve()
    return [...pending, ...values, old.isConnected, stack.count, stack.querySelector('liquid-toast').textContent]
  })
  assert.deepEqual(result, ['loading', 0, 2, 'success', '完成 3', 'error', '未完成', false, 1, '新任务'])
})

test('actions run once, preserve plain text, and disconnect invalidates outstanding work', async t => {
  const page = await setup(t, 'duration="0"')
  await page.evaluate(() => {
    window.calls = 0
    stack.show('<img src=x>', { action: { label: '撤销', onAction() { calls++ } } })
  })
  assert.equal(await page.locator('liquid-toast img').count(), 0)
  await page.getByRole('button', { name: '撤销' }).click()
  assert.equal(await page.evaluate(() => calls), 1)
  assert.equal(await page.locator('liquid-toast').count(), 0)
  assert.equal(await page.evaluate(async () => {
    const el = stack
    el.promise(new Promise(r => { window.done = r }), { loading: '稍候', success: '好', error: '错' })
    el.remove()
    document.body.append(el)
    done()
    await Promise.resolve()
    return el.count
  }), 0)
})

test('F6 enters the list and Escape restores focus before dismissing the newest toast', async t => {
  const page = await setup(t, 'duration="0"')
  await page.locator('#origin').focus()
  await page.evaluate(() => { stack.show('A'); stack.show('B') })
  assert.equal(await page.evaluate(() => document.activeElement.id), 'origin')
  await page.keyboard.press('F6')
  assert.equal(await page.evaluate(() => stack.expanded && stack.matches(':focus-within')), true)
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'origin')
  assert.equal(await page.evaluate(() => stack.count), 2)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('liquid-toast').textContent(), 'A')
})

test('swiping dismisses only the front card, while a cancelled drag does not expand the pile', async t => {
  const page = await setup(t, 'duration="0" side="bottom" align="start" dir="rtl"')
  await page.evaluate(() => { stack.show('A'); stack.show('B') })
  const item = page.locator('liquid-toast').first()
  const { x, y, width, height } = await item.boundingBox()
  assert.ok(x > 350 && y > 360)
  for (const fraction of [.12, -.65]) {
    await page.mouse.move(x + width * .5, y + height / 2)
    await page.mouse.down()
    await page.mouse.move(x + width * (.5 + fraction), y + height / 2)
    await page.mouse.up()
    assert.equal(await page.evaluate(() => stack.expanded), false)
  }
  assert.equal(await item.textContent(), 'A')
})

test('ripple displaces the supplied scene then settles without any idle WebGL draws', async t => {
  const page = await setup(t, 'duration="0" ripple', 'no-preference')
  await paint(page)
  await page.clock.install({ time: new Date('2026-12-23T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-23T00:00:02Z'))
  const sample = async () => PNG.sync.read(await page.screenshot({clip:{ x: 80, y: 160, width: 580, height: 340 }})).data
  const different = (a, b) => a.some((v, i) => v !== b[i])
  const before = await sample()
  await page.evaluate(() => stack.show('入场'))
  await page.clock.runFor(256)
  assert.ok(different(await sample(), before))
  await page.clock.runFor(1100)
  assert.ok(!different(await sample(), before))
  const draws = await page.evaluate(() => window.draws)
  await page.clock.runFor(200)
  assert.equal(await page.evaluate(() => window.draws), draws)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => stack.show('减少动态'))
  await page.clock.runFor(256)
  assert.ok(!different(await sample(), before))
  assert.equal(await page.locator('liquid-toast [part=panel][data-painted]').count(), 2)
  assert.equal(await page.evaluate(() => document.querySelector('liquid-glass-stage').shadowRoot.querySelectorAll('canvas').length), 1)
})

test('a new item survives clearing an animated stack and a late resolution', async t => {
  const page = await setup(t, 'duration="0"', 'no-preference')
  await page.evaluate(() => {
    for (let n = 0; n < 6; n++) stack.show('消息 ' + n)
    stack.promise(new Promise(r => { window.finish = r }), { loading: '处理中', success: '完成', error: '出错' })
    stack.expanded = true
    stack.expanded = false
    stack.clear()
    stack.show('新的通知')
    finish()
  })
  await page.waitForFunction(() => stack.count === 1)
  const item = page.locator('liquid-toast')
  assert.equal(await item.textContent(), '新的通知')
  assert.equal(await item.evaluate(el => el.open && !el.paused && !el.inert && !el.hidden), true)
})

test('offline touch demo works on a narrow phone without WebGL, including the colour palette and retry', async t => {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, reducedMotion: 'reduce' })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
      return kind === 'webgl2' ? null : original.call(this, kind, ...args)
    }
  })
  await page.goto(new URL('../offline/step-22.html', import.meta.url).href)
  const stack = page.locator('liquid-toaster')
  const items = stack.locator('liquid-toast')
  await items.first().waitFor()
  const initial = await stack.boundingBox()
  assert.equal(initial.width, 288)
  assert.equal(await items.count(), 3)
  assert.equal(await items.locator('[data-painted]').count(), 0)
  await stack.getByRole('button', { name: '查看' }).first().tap()
  await page.waitForFunction(() => document.querySelector('h1').textContent === 'Misty Hills')
  await page.locator('liquid-switch').tap()
  assert.equal(await stack.evaluate(el => el.ripple), false)
  await page.locator('#palette').tap()
  await stack.locator('.swatches').waitFor()
  assert.equal(await stack.locator('.swatches i').count(), 5)
  await page.locator('#fail').tap()
  await stack.locator('[data-type=error]').waitFor()
  assert.equal(await items.count(), 4)
  await stack.getByRole('button', { name: '展开通知' }).tap()
  const list = stack.locator('[part=list]')
  assert.ok(await list.evaluate(el => el.scrollHeight > el.clientHeight))
  const box = await list.boundingBox()
  assert.ok(box.y + box.height < (await page.locator('#send').boundingBox()).y)
  await stack.getByRole('button', { name: '清除全部' }).tap()
  assert.equal(await items.count(), 0)
  await page.locator('#send').tap()
  assert.equal(await items.count(), 3)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
})
