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
  return page
}

test('slide to confirm springs back on an early release and confirms once at the end', async (t) => {
  const page = await setup(
    t,
    `<liquid-slide-confirm id="slide" pending-label="发送中" success-label="已发送">
      滑动发送
    </liquid-slide-confirm>`,
  )
  const slide = page.locator('#slide')
  assert.equal(await slide.getAttribute('role'), 'slider')
  assert.equal(await slide.getAttribute('aria-valuenow'), '0')
  await slide.focus()
  await page.keyboard.press('ArrowRight')
  assert.ok(+(await slide.getAttribute('aria-valuenow')) > 0)
  await page.keyboard.press('Home')
  await page.waitForFunction(() => document.querySelector('#slide').value === 0)

  await page.evaluate(() => {
    const el = document.querySelector('#slide')
    el.action = () => {
      window.confirmCalls = (window.confirmCalls ?? 0) + 1
      return Promise.resolve()
    }
  })
  const box = await slide.boundingBox()
  await page.mouse.move(box.x + 8, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height / 2)
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('#slide').value === 0)
  assert.equal(await slide.getAttribute('data-state'), 'idle')
  assert.equal(await page.evaluate(() => window.confirmCalls ?? 0), 0)

  await page.mouse.move(box.x + 8, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 6, box.y + box.height / 2)
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('#slide').dataset.state === 'success')
  assert.equal(await page.evaluate(() => window.confirmCalls), 1)
  assert.equal(await slide.getAttribute('aria-valuenow'), '1')
})

test('slide to confirm holds pending state until its action settles and exposes failure', async (t) => {
  const page = await setup(t, '<liquid-slide-confirm id="slide" no-hint>提交</liquid-slide-confirm>')
  await page.evaluate(() => {
    const el = document.querySelector('#slide')
    el.action = () => new Promise((resolve) => (window.finishConfirm = resolve))
  })
  const slide = page.locator('#slide')
  await slide.focus()
  await page.keyboard.press('End')
  await page.waitForFunction(() => document.querySelector('#slide').dataset.state === 'pending')
  assert.equal(await slide.getAttribute('aria-busy'), 'true')
  await page.evaluate(() => window.finishConfirm())
  await page.waitForFunction(() => document.querySelector('#slide').dataset.state === 'success')
  assert.equal(await slide.getAttribute('aria-busy'), null)

  await page.evaluate(() => {
    const el = document.querySelector('#slide')
    el.reset()
    el.action = () => Promise.reject(new Error('network'))
  })
  await page.keyboard.press('End')
  await page.waitForFunction(() => document.querySelector('#slide').dataset.state === 'idle')
  assert.equal(await slide.getAttribute('data-error'), '')
})

test('async action button disables during work and keeps success or error state', async (t) => {
  const page = await setup(
    t,
    '<liquid-action-button id="save" pending-label="保存中" success-label="已保存">保存</liquid-action-button>',
  )
  const host = page.locator('#save')
  const button = page.getByRole('button', { name: '保存' })
  await page.evaluate(() => {
    document.querySelector('#save').action = () =>
      new Promise((resolve) => (window.finishSave = resolve))
  })
  await button.click()
  assert.equal(await host.getAttribute('data-state'), 'pending')
  assert.equal(await button.getAttribute('aria-busy'), 'true')
  assert.equal(await button.isDisabled(), true)
  await page.evaluate(() => window.finishSave())
  await page.waitForFunction(() => document.querySelector('#save').dataset.state === 'success')
  assert.equal(await button.getAttribute('aria-busy'), null)

  await page.evaluate(() => {
    const el = document.querySelector('#save')
    el.reset()
    el.addEventListener('liquid-error', (e) => (document.title = e.detail.message))
    el.action = () => Promise.reject(new Error('failed'))
  })
  await button.click()
  await page.waitForFunction(() => document.querySelector('#save').dataset.state === 'error')
  assert.equal(await page.title(), 'failed')
  assert.equal(await host.getAttribute('data-error'), '')
  assert.equal(await button.isDisabled(), false)
})

test('toast can be shown, paused by pointer, closed with Escape and auto-dismissed', async (t) => {
  const page = await setup(t, '<liquid-toast id="toast" duration="0">已保存</liquid-toast>')
  const toast = page.locator('#toast')
  await page.evaluate(() => document.querySelector('#toast').show())
  await page.waitForFunction(() => document.querySelector('#toast').hasAttribute('open'))
  assert.equal(await page.getByRole('status', { name: '已保存' }).count(), 1)
  await toast.hover()
  await toast.evaluate((el) => (el.duration = 150))
  await page.waitForTimeout(250)
  assert.equal(await toast.getAttribute('open'), '')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('#toast').hasAttribute('open'))

  await page.mouse.move(0, 0)
  await page.evaluate(() => document.querySelector('#toast').show())
  await page.waitForFunction(() => document.querySelector('#toast').hasAttribute('open'))
  await page.waitForFunction(() => !document.querySelector('#toast').hasAttribute('open'), null, {
    timeout: 1000,
  })
})

test('only a released thumb can commit, including in RTL and after a reversal', async (t) => {
  const page = await setup(
    t,
    '<liquid-slide-confirm id="slide" dir="rtl">确认</liquid-slide-confirm>',
    { reducedMotion: 'reduce' },
  )
  const slide = page.locator('#slide')
  await slide.evaluate((el) => (el.action = () => (document.title += '!')))
  const { x, y, width, height } = await slide.boundingBox()
  const move = (distance) => page.mouse.move(x + width - height / 2 - distance, y + height / 2)
  const start = async (distance) => {
    await move(distance)
    await page.mouse.down()
  }
  await start(120)
  await move(width)
  await page.mouse.up()
  assert.equal(await slide.evaluate((el) => el.value), 0)
  await start(0)
  await move(width - height)
  assert.equal(await slide.evaluate((el) => el.value), 1)
  assert.equal(await page.title(), '')
  await move((width - height) * .65)
  await page.mouse.up()
  assert.equal(await slide.evaluate((el) => el.value), 0)
  await start(0)
  await move(width)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await page.title(), '')
  await start(0)
  await move(width)
  await slide.evaluate((el) => (el.disabled = true))
  await page.mouse.up()
  assert.equal(await page.title(), '')
  await slide.evaluate((el) => (el.disabled = false))
  await start(0)
  await move(width)
  await page.mouse.up()
  assert.equal(await page.title(), '!')
})

test('Space and Enter need a sustained hold and lose progress on cancellation', async (t) => {
  const page = await setup(t, '<liquid-slide-confirm>确认</liquid-slide-confirm>')
  const slide = page.getByRole('slider', { name: '确认' })
  await slide.focus()
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('liquid-slide-confirm').value > 0)
  await page.keyboard.up('Space')
  assert.equal(await slide.evaluate((el) => el.state), 'idle')
  await page.keyboard.down('Enter')
  await page.waitForFunction(
    () => document.querySelector('liquid-slide-confirm').state === 'success',
  )
  await page.keyboard.up('Enter')
  assert.equal(await slide.evaluate((el) => el.value), 1)
})

test('reset and disconnect invalidate pending work for both controls', async (t) => {
  const page = await setup(
    t,
    `
    <liquid-slide-confirm>确认</liquid-slide-confirm>
    <liquid-action-button>保存</liquid-action-button>`,
  )
  for (const tag of ['liquid-action-button', 'liquid-slide-confirm']) {
    const result = await page.locator(tag).evaluate(async (el) => {
      const states = []
      const start = () => {
        if (el.localName === 'liquid-action-button') el.click()
        else el.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }))
      }
      let calls = 0
      let finish
      el.action = () =>
        new Promise((resolve) => {
          calls++
          finish = resolve
        })
      start()
      start()
      states.push(el.state, calls)
      const old = finish
      el.reset()
      start()
      old()
      await new Promise((resolve) => setTimeout(resolve))
      states.push(el.state, calls)
      el.remove()
      document.body.append(el)
      finish()
      await new Promise((resolve) => setTimeout(resolve))
      return [...states, el.state]
    })
    assert.deepEqual(result, ['pending', 1, 'pending', 2, 'idle'])
  }
})

test('an async button reserves its label width and resets after successful work', async (t) => {
  const page = await setup(
    t,
    `<liquid-action-button reset-after="120"
    pending-label="正在生成离线副本" success-label="完成">缓存</liquid-action-button>`,
  )
  const host = page.locator('liquid-action-button')
  const button = page.getByRole('button', { name: '缓存', exact: true })
  const before = await host.boundingBox()
  await host.evaluate(
    (el) => (el.action = () => new Promise((resolve) => (window.finish = resolve))),
  )
  await button.press('Enter')
  assert.deepEqual(await host.boundingBox(), before)
  assert.equal(await button.count(), 1)
  await page.evaluate(() => window.finish())
  await page.waitForFunction(() => document.querySelector('liquid-action-button').state === 'idle')
  assert.equal(await button.isEnabled(), true)
})

test('control labels paint the same shadow as unclipped text, including after a state change', async (t) => {
  const page = await setup(
    t,
    `<style>
      body {display:grid;justify-items:start;gap:32px;background:white;color:white;font:600 16px/20px sans-serif;
        --surface-fallback:transparent;--liquid-button-text-shadow:0 4px 16px black}
      #reference, liquid-slide-confirm, liquid-select::part(trigger) {
        text-shadow:var(--liquid-button-text-shadow)}
      #reference {width:180px;height:48px;display:grid;place-items:center}
      liquid-action-button, liquid-slide-confirm {font:inherit;height:48px}
      liquid-action-button, liquid-select {width:180px}
      liquid-select::part(trigger) {height:48px;padding-inline:32px}
      liquid-slide-confirm {width:240px;height:48px}
      liquid-slide-confirm::part(track) {box-shadow:none}
      liquid-slide-confirm::part(label), liquid-slide-confirm::part(status) {line-height:20px}
      liquid-slide-confirm::part(thumb), liquid-slide-confirm::part(track)::before {visibility:hidden}
    </style>
    <div id="reference">取消收藏</div>
    <liquid-action-button pending-label="取消收藏" success-label="取消收藏"
      error-label="取消收藏">取消收藏</liquid-action-button>
    <liquid-slide-confirm success-label="取消收藏">取消收藏</liquid-slide-confirm>
    <liquid-select><liquid-option value="save">取消收藏</liquid-option></liquid-select>`,
    { reducedMotion: 'reduce' },
  )
  // White glyphs on white leave only the shadow. Compare its actual ink, so
  // turning shadows off or fading them at the text box also fails the test.
  async function shadow(locator) {
    const { data } = PNG.sync.read(await locator.screenshot())
    let ink = 0
    for (let p = 0; p < data.length; p += 4) ink += 255 - data[p]
    return ink
  }
  const reference = await shadow(page.locator('#reference'))
  assert.ok(reference > 0)
  const check = async (locator, state) => {
    const ratio = (await shadow(locator)) / reference
    assert.ok(Math.abs(1 - ratio) < 0.02, `${state} painted ${ratio} of the expected shadow`)
  }
  const save = page.locator('liquid-action-button')
  await check(save, 'idle')
  await save.evaluate((el) => {
    el.action = () => new Promise((_, reject) => (window.fail = reject))
    el.click()
  })
  await check(save, 'pending')
  await page.evaluate(() => window.fail())
  await check(save, 'error')
  await save.evaluate((el) => {
    el.action = null
    el.click()
  })
  await check(save, 'success')
  const slide = page.locator('liquid-slide-confirm')
  await check(slide, 'instruction')
  await slide.press('End')
  await check(slide, 'status')
  await check(page.getByRole('combobox'), 'selection')
})

test('label clearance preserves narrow controls and does not create scrollbars', async (t) => {
  const long = '取消收藏并从当前的所有设备中移除'
  const page = await setup(
    t,
    `<style>
      section {display:grid;grid-template-columns:minmax(0,1fr);overflow:auto;width:176px}
      section > * {width:100%;font:600 16px/20px sans-serif}
    </style>
    <section><liquid-action-button>${long}</liquid-action-button></section>
    <section><liquid-slide-confirm>${long}</liquid-slide-confirm></section>
    <section><liquid-select><liquid-option>${long}</liquid-option></liquid-select></section>`,
    { reducedMotion: 'reduce', viewport: { width: 320, height: 480 } },
  )
  const save = page.getByRole('button', { name: long, exact: true })
  const box = await save.boundingBox()
  for (const dir of ['ltr', 'rtl']) {
    const overflow = await page.locator('section').evaluateAll((rows, dir) => {
      for (const row of rows) row.firstElementChild.dir = dir
      return rows.map((row) => [row.scrollWidth - row.clientWidth, row.scrollHeight - row.clientHeight])
    }, dir)
    assert.deepEqual(overflow, [[0, 0], [0, 0], [0, 0]], dir)
  }
  await page.locator('liquid-action-button').evaluate((el) => (el.textContent = '收藏'))
  assert.deepEqual(await page.getByRole('button', { name: '收藏', exact: true }).boundingBox(), box)
})

test('the slide follows live instruction changes, page keys and the release threshold', async (t) => {
  const page = await setup(t, '<liquid-slide-confirm>提交</liquid-slide-confirm>')
  const host = page.locator('liquid-slide-confirm')
  await host.evaluate((el) => {
    el.textContent = '确认发货'
    el.threshold = 0.75
  })
  assert.equal(await page.getByRole('slider', { name: '确认发货' }).count(), 1)
  await host.press('PageUp')
  assert.equal(await host.evaluate((el) => el.value), 0.25)
  await host.press('PageDown')
  assert.equal(await host.evaluate((el) => el.value), 0)
  for (let i = 0; i < 3; i++) await host.press('PageUp')
  const thumb = host.locator('[part=thumb]')
  await thumb.click()
  assert.equal(await host.evaluate((el) => el.state), 'idle')
  await host.press('Home')
  const { x, y } = await host.boundingBox()
  await page.mouse.move(x + 28, y + 28)
  await page.mouse.down()
  await page.mouse.move(x + 271, y + 28)
  assert.equal(await host.evaluate((el) => el.state), 'idle')
  await page.mouse.up()
  assert.equal(await host.evaluate((el) => el.state), 'success')
})

test('toast swipe cancellation restores its place and a deliberate swipe dismisses it', async (t) => {
  const page = await setup(t, '<liquid-toast duration="0" open>已保存</liquid-toast>', {
    reducedMotion: 'reduce',
  })
  const panel = page.locator('[part=panel]')
  const { x, y, width } = await panel.boundingBox()
  for (const amount of [0.15, -0.6]) {
    await page.mouse.move(x + 20, y + 16)
    await page.mouse.down()
    await page.mouse.move(x + 20 + width * amount, y + 16)
    assert.ok(Math.abs((await panel.boundingBox()).x - x) > 5)
    await page.mouse.up()
    if (amount > 0) assert.equal((await panel.boundingBox()).x, x)
  }
  assert.equal(await panel.isVisible(), false)
})

test('toast keeps its surface until exit, can reopen, and pauses while focused', async (t) => {
  const page = await setup(
    t,
    '<button>来源</button><liquid-toast duration="0">保存成功</liquid-toast>',
  )
  const toast = page.locator('liquid-toast')
  const source = page.getByRole('button', { name: '来源' })
  await source.focus()
  await toast.evaluate((el) => el.show())
  assert.equal(await source.evaluate((el) => document.activeElement === el), true)
  const close = page.getByRole('button', { name: '关闭通知' })
  await close.focus()
  await toast.evaluate((el) => (el.duration = 120))
  await page.waitForTimeout(350)
  assert.equal(await toast.evaluate((el) => el.open), true)
  await close.press('Enter')
  assert.deepEqual(
    await toast.evaluate((el) => {
      const closing = el.hasAttribute('data-closing')
      el.duration = 0
      el.show()
      return [closing, el.hasAttribute('data-closing')]
    }),
    [true, false],
  )
  await page.waitForTimeout(350)
  assert.equal(await toast.isVisible(), true)
  await toast.evaluate((el) => (el.open = false))
  await toast.waitFor({ state: 'hidden' })
})

test('clear action, resting thumb, rail and toast preserve the original scene colour', async (t) => {
  const page = await setup(
    t,
    `<style>body{margin:0}
    liquid-glass-stage{width:400px;height:300px;display:grid;place-items:center}
    liquid-action-button{width:200px}liquid-toast{width:240px}
    </style><liquid-glass-stage tint-opacity="0">
    <liquid-action-button>保存</liquid-action-button>
    <liquid-slide-confirm>滑动下载</liquid-slide-confirm>
    <liquid-toast duration="0" open>完成</liquid-toast></liquid-glass-stage>`,
    { viewport: { width: 400, height: 300 }, reducedMotion: 'reduce' },
  )
  await page.locator('liquid-glass-stage').evaluate((stage) => {
    const source = document.createElement('canvas')
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#124a34'
    ctx.fillRect(0, 0, source.width, source.height)
    stage.source = source
  })
  await page.locator('[part=panel][data-painted]').waitFor()
  for (const [tag, offsets] of [
    ['liquid-action-button', [35]],
    ['liquid-slide-confirm', [19, 94]],
    ['liquid-toast', [120]],
  ]) {
    const { width, height, data } = PNG.sync.read(await page.locator(tag).screenshot())
    for (const x of offsets) {
      const p = (width * Math.floor(height / 2) + x) * 4
      const rgb = [...data.subarray(p, p + 3)]
      assert.ok(
        rgb.every((v, i) => Math.abs(v - [18, 74, 52][i]) <= 3),
        `${tag} at ${x}: ${rgb}`,
      )
    }
  }
})

test('WebGL fills the button gap, refracts the slider fill, and returns to fallback on source removal', async (t) => {
  const page = await setup(
    t,
    `<style>body{margin:0}liquid-glass-stage{width:400px;height:180px;
    display:grid;place-items:center;color:white}liquid-action-button{width:200px;height:48px}
    liquid-slide-confirm{width:360px;height:56px}</style>
    <liquid-glass-stage><liquid-action-button tint="#2244ff" tint-opacity="1">保存</liquid-action-button>
    <liquid-slide-confirm active-tint="#009aff">滑动下载</liquid-slide-confirm></liquid-glass-stage>`,
    { reducedMotion: 'reduce' },
  )
  const stage = page.locator('liquid-glass-stage')
  await stage.evaluate((el) => {
    const source = document.createElement('canvas')
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#008000'
    ctx.fillRect(0, 0, source.width, source.height)
    el.source = source
  })
  const button = page.locator('liquid-action-button')
  const blue = async (host, x, y) => {
    const { width, data } = PNG.sync.read(await host.screenshot())
    return data[(width * y + x) * 4 + 2]
  }
  assert.ok((await blue(button, 146, 24)) < 20)
  await button.click()
  assert.ok((await blue(button, 146, 24)) > 230)
  const slide = page.getByRole('slider')
  const { x, y } = await slide.boundingBox()
  await page.mouse.move(x + 28, y + 28)
  await page.mouse.down()
  await page.mouse.move(x + 180, y + 28)
  assert.ok((await blue(slide, 80, 28)) > 100)
  assert.ok((await blue(slide, 280, 28)) < 70)
  const chevron = slide.locator('[part=thumb] svg').first()
  assert.equal(await chevron.isVisible(), false, 'keep the arrow off the refracted instruction')
  await page.mouse.up()
  assert.ok((await blue(slide, 80, 28)) < 70)
  assert.equal(await chevron.isVisible(), true)
  await stage.evaluate((el) => (el.source = null))
  await page.waitForFunction(() => !document.querySelector('[data-painted]'))
  assert.equal(
    await slide.evaluate((el) => el.shadowRoot.querySelector('[part=thumb]').offsetWidth),
    48,
  )
})

test('offline Step 13 saves a photo, undoes the change and exports a JPEG by touch', async (t) => {
  const page = await setup(t, '', {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  await page.goto(new URL('../offline/step-13.html', import.meta.url).href)
  const slide = page.locator('liquid-slide-confirm')
  const save = page.locator('liquid-action-button')
  const toast = page.locator('liquid-toast')
  await page.waitForFunction(() =>
    document.querySelector('liquid-slide-confirm').hasAttribute('data-painted'),
  )
  assert.equal(await save.getAttribute('data-painted'), '')
  await save.tap()
  await page.getByRole('button', { name: '撤销' }).tap()
  assert.equal(await save.evaluate((el) => el.state), 'idle')
  const { x, y, width, height } = await slide.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const input = (type, offset) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: offset ? [{ x: x + offset, y: y + height / 2, id: 1 }] : [],
    })
  await input('touchStart', 26)
  await input('touchMove', width * 0.55)
  await input('touchCancel')
  assert.equal(await slide.evaluate((el) => el.value), 0)
  await page.waitForFunction(
    () =>
      document
        .querySelector('liquid-slide-confirm')
        .shadowRoot.querySelector('[part=thumb]')
        .getBoundingClientRect().left <
      document.querySelector('liquid-slide-confirm').getBoundingClientRect().left + 6,
  )
  await input('touchStart', 26)
  await input('touchMove', width - 10)
  const download = page.waitForEvent('download')
  await input('touchEnd')
  assert.match((await download).suggestedFilename(), /\.jpg$/)
  await toast.locator('[part=panel][data-painted]').waitFor()
  assert.equal(await slide.evaluate((el) => el.matches(':focus-visible')), false)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.equal(
    await page
      .locator('liquid-glass-stage')
      .evaluate((el) => el.shadowRoot.querySelector('canvas').getContext('webgl2').getError()),
    0,
  )
})

test('revisiting a photo cannot revive a cancelled save or download', async (t) => {
  const page = await setup(t, '', { reducedMotion: 'reduce' })
  const downloads = []
  page.on('download', (file) => downloads.push(file.suggestedFilename()))
  await page.goto(new URL('../offline/step-13.html', import.meta.url).href)
  await page.waitForFunction(() => !document.querySelector('liquid-slide-confirm').disabled)
  await page.evaluate(() => {
    document.querySelector('liquid-action-button').click()
    document
      .querySelector('liquid-slide-confirm')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }))
    document.querySelector('#next').click()
    document.querySelector('#prev').click()
  })
  await page.waitForTimeout(1000)
  assert.deepEqual(downloads, [])
  assert.equal(await page.locator('#photos [data-saved]').count(), 0)
  assert.equal(await page.locator('liquid-toast').isVisible(), false)
})
