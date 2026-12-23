import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

test('HTML example submits live controls and resets the lens as well as the fields', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 320, height: 760 } })
  page.setDefaultTimeout(5000)
  await page.goto(new URL('../examples/html/index.html', import.meta.url).href)
  assert.equal(await page.getByRole('checkbox', { name: '高光' }).count(), 1)
  const submit = page.getByRole('button', { name: '提交' })
  const output = page.locator('form output')
  await page.getByRole('slider').press('End')
  await page.getByRole('radio', { name: '雾面' }).click()
  await submit.click()
  assert.equal(await output.innerText(), 'enabled=on&strength=64&blur=8&highlight=on')
  await page.getByRole('checkbox').click()
  await page.getByRole('switch').click()
  await submit.click()
  assert.equal(await output.innerText(), 'blur=8')
  await page.getByRole('button', { name: '重置' }).click()
  await submit.click()
  assert.equal(await output.innerText(), 'enabled=on&strength=32&blur=3&highlight=on')
  const lens = page.locator('liquid-glass').first()
  assert.equal(await lens.getAttribute('highlight'), '0.9')
  assert.equal(await lens.getAttribute('strength'), '32')
  assert.equal(await lens.getAttribute('blur-radius'), '3')
  assert.equal(
    await page.locator('form').evaluate((form) => {
      document.querySelector('liquid-switch').click()
      form.reset()
      return new FormData(form).get('strength')
    }),
    '32',
  )
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
})

test('step ten previews repeated fields, omits disabled quality and resets offline', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => errors.push(request.url()))
  await page.goto(new URL('../offline/step-10.html', import.meta.url).href)
  await page.waitForFunction(
    () => document.querySelector('liquid-glass-stage').source?.naturalWidth > 0,
  )
  const submit = page.getByRole('button', { name: '预览提交' })
  const result = page.locator('#result')
  await page.getByRole('radio', { name: '30 天' }).tap()
  await page.getByRole('checkbox', { name: '拍摄地点' }).tap()
  await page.getByRole('switch', { name: '允许下载' }).tap()
  assert.equal(await page.getByRole('slider').isDisabled(), true)
  await submit.tap()
  assert.equal(await result.textContent(), 'days=30&include=camera&include=location')
  await page.getByRole('button', { name: '重置' }).tap()
  assert.equal(await page.getByRole('slider').isDisabled(), false)
  assert.equal(await page.locator('#percent').textContent(), '85%')
  assert.equal(await result.evaluate((el) => el.value === el.defaultValue), true)
  await submit.tap()
  assert.equal(await result.textContent(), 'days=7&download=on&quality=85&include=camera')
  assert.equal(
    await page.locator('form').evaluate((form) => {
      form.querySelector('liquid-switch').click()
      form.reset()
      return new FormData(form).get('quality')
    }),
    '85',
  )
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  assert.equal(await page.locator('canvas').count(), 1)
  assert.deepEqual(errors, [])
})

test('step nine keeps navigation in view while browsing, saving and searching offline', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => errors.push(request.url()))
  await page.goto(new URL('../offline/step-9.html', import.meta.url).href)
  await page.waitForFunction(
    () => document.querySelector('liquid-glass-stage').source?.naturalWidth > 0,
  )
  const panel = page.getByRole('tabpanel')
  const bar = page.getByRole('tablist', { name: '相册导航' })
  const tab = (name) => bar.getByRole('tab', { name })
  const search = page.getByRole('button', { name: '搜索照片' })
  const origin = await bar.boundingBox()
  const button = await search.boundingBox()
  assert.ok(origin.x >= 0 && button.x + button.width <= 320 && button.y + button.height <= 568)
  assert.equal(await page.locator('canvas').count(), 1)
  assert.equal(await tab('精选').getAttribute('aria-selected'), 'true')
  await page.getByRole('button', { name: '收藏照片' }).tap()
  await tab('图库').tap()
  assert.equal(await panel.getAttribute('id'), 'library')
  assert.equal(await panel.getByRole('button').count(), 4)
  await panel.evaluate((el) => (el.scrollTop = el.scrollHeight))
  assert.ok((await panel.evaluate((el) => el.scrollTop)) > 0)
  assert.deepEqual(await bar.boundingBox(), origin)
  await panel.getByRole('button', { name: '晨雾山丘' }).tap()
  assert.equal(await page.locator('h1').innerText(), 'Misty Hills')
  await tab('收藏').tap()
  assert.equal(await panel.getByRole('button').count(), 1)
  await panel.getByRole('button', { name: '布莱埃斯湖' }).tap()
  await page.getByRole('button', { name: '已收藏' }).tap()
  await tab('收藏').tap()
  assert.equal(await panel.getByRole('button').count(), 0)
  await search.tap()
  const input = page.getByRole('searchbox')
  await input.fill('不存在')
  assert.equal(await page.getByRole('status').isVisible(), true)
  await input.fill('极光')
  const result = page.getByRole('dialog').locator('.photos button')
  assert.equal(await result.count(), 1)
  await result.tap()
  assert.equal(await page.locator('h1').innerText(), 'Aurora Borealis')
  await tab('最近').tap()
  assert.deepEqual(await panel.getByRole('button').allInnerTexts(), ['极光之夜', '布莱埃斯湖', '晨雾山丘'])
  await search.tap()
  await page.keyboard.press('Escape')
  assert.equal(await panel.getAttribute('id'), 'recent')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  assert.equal(await page.getByRole('alert').isVisible(), false)
  assert.equal(await page.locator('canvas').evaluate((el) => el.getContext('webgl2').getError()), 0)
  assert.deepEqual(errors, [])
})

test('step seven handles touch drags, photo changes during loading and material resets', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  })
  page.setDefaultTimeout(4500)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(new URL('../offline/step-7.html', import.meta.url).href)
  await page.waitForFunction(
    () => document.querySelector('liquid-glass-stage').source?.naturalWidth > 0,
  )
  const toggle = page.getByRole('switch', { name: '按钮融合' })
  const { x, y, width, height } = await toggle.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const like = page.locator('#like')
  assert.equal(await like.getAttribute('tint-opacity'), '0')
  assert.equal(await like.getAttribute('blur-radius'), '0.5')
  assert.notEqual(await page.locator('#autoplay').getAttribute('tint-opacity'), '0')
  const origin = await like.boundingBox()
  const touch = async (type, dx) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: dx === undefined ? [] : [{ x: origin.x + 40 + dx, y: origin.y + 20, id: 2 }],
    })
  for (const end of ['touchEnd', 'touchCancel']) {
    await touch('touchStart', 0)
    await touch('touchMove', 90)
    await page.waitForFunction(
      (x) => document.querySelector('#like').getBoundingClientRect().left > x + 4,
      origin.x,
    )
    await touch(end)
    // At DPR 2 a cancelled drag can take over five seconds to settle on
    // SwiftShader. Keep the full-resolution gesture and exact resting bounds.
    await page.waitForFunction(() => !document.querySelector('#like').getAnimations().length,
      undefined, { timeout: 10000 })
    assert.equal(await like.getAttribute('aria-pressed'), 'false')
    assert.equal(await like.evaluate((el) => el.loading), false)
    assert.deepEqual(await like.boundingBox(), origin)
  }
  for (const [type, offset] of [
    ['touchStart', width - 14],
    ['touchMove', 14],
    ['touchEnd', null],
  ]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: offset === null ? [] : [{ x: x + offset, y: y + height / 2, id: 1 }],
    })
  }
  await page.waitForFunction(
    () => document.querySelector('#next').getAttribute('merge-distance') === '0',
  )
  assert.equal(await toggle.isChecked(), false)
  // Keep the drag checks at full device resolution. The remaining taps
  // exercise form state while SwiftShader is still animating the switch.
  const stage = page.locator('liquid-glass-stage')
  const canvas = stage.locator('canvas')
  assert.equal(await canvas.evaluate((el) => el.width), 780)
  await stage.evaluate((el) => el.setAttribute('dpr', '1'))
  await page.waitForFunction(() =>
    document.querySelector('liquid-glass-stage').shadowRoot.querySelector('canvas').width === 390,
  )
  // Change the photo in the same task as the user's tap. Waiting for a
  // second Playwright action can outlast the demo's simulated request.
  await like.evaluate((el) =>
    el.addEventListener(
      'click',
      () => {
        if (el.loading) document.querySelector('#next').click()
      },
      { once: true },
    ),
  )
  await like.tap()
  await page.waitForFunction(() => !document.querySelector('#like').loading)
  assert.equal(await page.locator('#index').innerText(), '02')
  assert.equal(await page.locator('#like').getAttribute('aria-pressed'), 'false')
  await page.locator('#prev').tap()
  assert.equal(await page.locator('#like').getAttribute('aria-pressed'), 'true')
  await page.locator('#tune').tap()
  await page.locator('#strength').fill('25')
  assert.equal(await page.locator('#next').getAttribute('strength'), '25')
  const preview = page.locator('form liquid-switch')
  await preview.tap()
  assert.equal(await preview.evaluate((el) => el.checked), false)
  await page.locator('#press-scale').fill('175')
  await page.locator('#outer-shadow').fill('40')
  assert.equal(await preview.getAttribute('press-scale'), '1.75')
  assert.equal(await preview.getAttribute('outer-shadow'), '0.4')
  assert.equal(await page.locator('#next').getAttribute('press-scale'), null)
  await page.locator('#hover-scale').fill('110')
  assert.equal(await page.locator('#like').getAttribute('hover-scale'), '1.1')
  assert.equal(await page.locator('#next').getAttribute('hover-scale'), '1.1')
  assert.equal(await preview.getAttribute('hover-scale'), null)
  await page.getByRole('button', { name: '重置' }).tap()
  await page.waitForFunction(
    () => document.querySelector('#next').getAttribute('strength') === '13',
  )
  assert.equal(await preview.evaluate((el) => el.checked), true)
  assert.equal(await preview.getAttribute('press-scale'), '1.5')
  assert.equal(await preview.getAttribute('outer-shadow'), '0.06')
  assert.equal(await page.locator('#hover-scale').inputValue(), '104')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.equal(await page.locator('canvas').count(), 1)
  assert.equal(await page.locator('canvas').evaluate((el) => el.getContext('webgl2').getError()), 0)
  assert.deepEqual(errors, [])
})

test('step six adjusts both lenses, disables fusion independently and exports the pair', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(4000)
  await page.goto(new URL('../offline/step-6.html', import.meta.url).href)
  const glass = page.locator('#workspace liquid-glass')
  assert.equal(await glass.count(), 2)
  const distances = () =>
    glass.evaluateAll((els) => els.map((el) => el.getAttribute('merge-distance')))
  assert.deepEqual(await distances(), ['64', '64'])
  await page.locator('#merge-distance').fill('72')
  await page.locator('#gap').fill('28')
  const a = await glass.first().boundingBox(),
    b = await glass.last().boundingBox()
  assert.ok(Math.abs(b.x - a.x - a.width - 28) < 1)
  await page.locator('#isolate').click()
  assert.deepEqual(await distances(), ['0', '0'])
  assert.equal(await glass.last().getAttribute('spring'), 'drag')
  await page.locator('#isolate').click()
  assert.deepEqual(await distances(), ['72', '72'])
  await page.locator('#merge-distance').fill('0')
  assert.equal(await page.locator('#isolate').innerText(), '恢复融合')
  await page.locator('#isolate').click()
  assert.deepEqual(await distances(), ['72', '72'])
  await page.locator('[aria-controls=optics]').click()
  await page.locator('#blur-radius').fill('4.5')
  assert.equal(await glass.last().getAttribute('blur-radius'), '4.5')
  await page.locator('#code').click()
  for (const name of ['HTML', 'Vue 3', 'React', 'Next.js']) {
    await page.getByRole('button', { name, exact: true }).click()
    const code = await page.locator('pre').innerText()
    assert.equal(code.match(/merge-distance="72"/g)?.length, 2)
    assert.equal(code.match(/blur-radius="4.5"/g)?.length, 2)
    assert.equal(code.match(/<liquid-glass /g)?.length, 2)
  }
  await page.keyboard.press('Escape')
  await page.locator('#reset').click()
  assert.deepEqual(await distances(), ['64', '64'])
  assert.equal(await page.locator('#gap').inputValue(), '22')
  assert.equal(await page.locator('[role=alert]').isVisible(), false)
})

test('step five supports spring drag, rigid comparison, reset and four live snippets', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(4000)
  await page.goto(new URL('../offline/step-5.html', import.meta.url).href)
  assert.equal(await page.locator('liquid-glass').count(), 1)
  const sample = page.locator('#sample')
  assert.equal(await sample.getAttribute('spring'), 'drag')
  assert.equal(await sample.getAttribute('inner-shadow'), '0.16')
  assert.equal(await sample.getAttribute('outer-shadow'), '0.06')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  const original = await sample.boundingBox()
  const options = {
    'press-scale': '0.92',
    'spring-stretch': '0.1',
    'spring-stiffness': '400',
    'spring-damping': '0.67',
  }
  for (const [key, value] of Object.entries(options)) {
    await page.locator('#' + key).fill(value)
    assert.equal(await sample.getAttribute(key), value)
  }
  const drag = async () => {
    await page.mouse.move(original.x + 50, original.y + 50)
    await page.mouse.down()
    await page.mouse.move(original.x + 90, original.y + 70)
    await page.waitForFunction(
      (left) => document.querySelector('#sample').getBoundingClientRect().left > left + 20,
      original.x,
    )
    await page.mouse.up()
  }
  await drag()
  await page.waitForFunction(() => !document.querySelector('#sample').getAnimations().length)
  assert.deepEqual(await sample.boundingBox(), original)
  await page.getByRole('button', { name: '关闭弹簧' }).click()
  assert.equal(await sample.getAttribute('spring'), null)
  await drag()
  assert.ok((await sample.boundingBox()).x > original.x + 20)
  await page.getByRole('button', { name: '恢复弹簧' }).click()
  assert.deepEqual(await sample.boundingBox(), original)
  await page.locator('#code').click()
  for (const name of ['HTML', 'Vue 3', 'React', 'Next.js']) {
    await page.getByRole('button', { name, exact: true }).click()
    const code = await page.locator('pre').innerText()
    for (const [key, value] of Object.entries({ spring: 'drag', ...options }))
      assert.ok(code.includes(key + '="' + value + '"'))
  }
  await page.keyboard.press('Escape')
  await page.locator('#reset').click()
  assert.equal(await sample.getAttribute('spring-damping'), '0.56')
  assert.equal(await page.locator('[role=alert]').isVisible(), false)
})

test('step four rotates the light, compares material and exports exact slider values', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
  await page.goto(new URL('../offline/step-4.html', import.meta.url).href)
  await page.waitForFunction(() => document.querySelector('#scene').source?.naturalWidth > 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
  const lens = page.locator('#sample')
  assert.equal(await lens.getAttribute('spring'), null)
  assert.equal(await page.locator('#motion').count(), 0)
  const checkShadows = async () => {
    for (const [key, percent] of [
      ['inner-shadow', 16],
      ['outer-shadow', 6],
    ]) {
      assert.equal(await lens.getAttribute(key), String(percent / 100))
      assert.equal(await page.locator(`output[for="${key}"]`).innerText(), percent + '%')
    }
  }
  await checkShadows()
  const dial = page.locator('#dial')
  const box = await dial.boundingBox()
  await page.mouse.click(box.x + box.width - 5, box.y + box.height / 2)
  assert.ok(Math.abs(+(await lens.getAttribute('light-angle')) - 90) < 3)
  const edited = {
    'light-angle': '155',
    highlight: '0.67',
    'inner-shadow': '0.48',
    'outer-shadow': '0.57',
    tint: '#ff6600',
    'tint-opacity': '0.19',
  }
  for (const [name, value] of Object.entries(edited)) {
    await page.locator('#' + name).fill(value)
    assert.equal(await lens.getAttribute(name), value)
  }
  await page.getByRole('button', { name: '透镜参数' }).click()
  await page.locator('#blur-radius').fill('2.5')
  await page.getByRole('button', { name: '光影材质' }).click()
  await page.getByRole('button', { name: '关闭材质' }).click()
  for (const key of ['highlight', 'inner-shadow', 'outer-shadow', 'tint-opacity']) {
    assert.equal(await lens.getAttribute(key), '0')
  }
  assert.equal(await lens.getAttribute('blur-radius'), '2.5')
  await page.locator('#compare').focus()
  await page.keyboard.down('Space')
  assert.equal(await lens.getAttribute('strength'), '0')
  await page.keyboard.up('Space')
  assert.equal(await lens.getAttribute('highlight'), '0')
  await page.getByRole('button', { name: '恢复材质' }).click()
  await page.locator('#compare').focus()
  await page.keyboard.down('Space')
  assert.equal(await lens.getAttribute('outer-shadow'), '0')
  await page.keyboard.up('Space')
  for (const [key, value] of Object.entries(edited))
    assert.equal(await lens.getAttribute(key), value)
  await page.locator('#code').click()
  for (const name of ['HTML', 'Vue 3', 'React', 'Next.js']) {
    await page.getByRole('button', { name, exact: true }).click()
    const code = await page.locator('pre').innerText()
    for (const [key, value] of Object.entries(edited))
      assert.ok(code.includes(key + '="' + value + '"'))
  }
  await page.keyboard.press('Escape')
  await page.locator('#reset').click()
  assert.equal(await lens.getAttribute('light-angle'), '315')
  await checkShadows()
  assert.equal(await page.locator('[role=alert]').isVisible(), false)
})

test('step three compares dispersion independently of blur and exports its live value', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
  await page.goto(new URL('../offline/step-3.html', import.meta.url).href)
  await page.waitForFunction(() => document.querySelector('#scene').source?.naturalWidth > 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
  assert.equal(await page.getByRole('slider').count(), 5)
  const lens = page.locator('#sample')
  const value = () => lens.getAttribute('dispersion')
  const initial = await value()
  assert.ok(+initial > 0)
  await page.locator('#blur-radius').fill('1.5')
  await page.locator('#dispersion').fill('6.5')
  assert.equal(await value(), '6.5')
  await page.getByRole('button', { name: '关闭色差' }).click()
  assert.equal(await value(), '0')
  assert.equal(await lens.getAttribute('blur-radius'), '1.5')
  await page.getByRole('button', { name: '恢复色差' }).click()
  assert.equal(await value(), '6.5')
  await page.locator('#compare').focus()
  await page.keyboard.down('Space')
  assert.equal(await value(), '0')
  await page.keyboard.up('Space')
  assert.equal(await value(), '6.5')
  await page.locator('#grid').click()
  await page.locator('#code').click()
  for (const name of ['HTML', 'Vue 3', 'React', 'Next.js']) {
    await page.getByRole('button', { name, exact: true }).click()
    assert.ok((await page.locator('pre').innerText()).includes('dispersion="6.5"'))
  }
  await page.keyboard.press('Escape')
  await page.locator('#reset').click()
  assert.equal(await value(), initial)
  assert.equal(await page.locator('[role=alert]').isVisible(), false)
})

test('step two can isolate refraction, compare the original and export the chosen blur', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
  await page.goto(new URL('../offline/step-2.html', import.meta.url).href)
  await page.waitForFunction(() => document.querySelector('#scene').source?.naturalWidth > 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
  const lens = page.locator('#sample')
  const blur = page.locator('#blur-radius')
  assert.equal(await page.getByRole('slider').count(), 4)
  const initial = await blur.inputValue()
  assert.ok(+initial > 0)
  await blur.press('ArrowRight')
  const chosen = await blur.inputValue()
  assert.ok(+chosen > +initial)
  assert.equal(await lens.getAttribute('blur-radius'), chosen)
  await page.getByRole('button', { name: '仅看折射' }).click()
  assert.equal(await lens.getAttribute('blur-radius'), '0')
  assert.ok(+(await lens.getAttribute('strength')) > 0)
  await page.getByRole('button', { name: '恢复模糊' }).click()
  assert.equal(await lens.getAttribute('blur-radius'), chosen)
  await page.locator('#compare').focus()
  await page.keyboard.down('Space')
  assert.equal(await lens.getAttribute('strength'), '0')
  assert.equal(await lens.getAttribute('blur-radius'), '0')
  await page.keyboard.up('Space')
  assert.equal(await lens.getAttribute('blur-radius'), chosen)
  await page.locator('#code').click()
  for (const name of ['HTML', 'Vue 3', 'React', 'Next.js']) {
    await page.getByRole('button', { name, exact: true }).click()
    assert.ok((await page.locator('pre').innerText()).includes('blur-radius="' + chosen + '"'))
  }
  await page.keyboard.press('Escape')
  await page.locator('#reset').click()
  assert.equal(await lens.getAttribute('blur-radius'), initial)
  assert.equal(await page.locator('[role=alert]').isVisible(), false)
})

test('offline playground renders a photo, compares refraction and switches to a grid', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('requestfailed', (request) => errors.push(request.url()))
  await page.goto(new URL('../offline/step-1.html', import.meta.url).href)
  const stage = page.locator('liquid-glass-stage')
  assert.equal(await stage.count(), 1)
  await page.waitForFunction(
    () => document.querySelector('liquid-glass-stage').source?.naturalWidth > 0,
  )
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.equal(await page.getByRole('slider').count(), 3)
  const lens = page.locator('#sample')
  const strength = await lens.getAttribute('strength')
  const compare = page.getByRole('button', { name: '按住查看原图' })
  await compare.focus()
  await page.keyboard.down('Space')
  assert.equal(await lens.getAttribute('strength'), '0')
  await page.keyboard.up('Space')
  assert.equal(await lens.getAttribute('strength'), strength)
  await page.locator('#thickness').press('End')
  await page.getByRole('button', { name: '获取代码' }).click()
  const html = await page.locator('pre').innerText()
  assert.ok(html.includes('thickness="' + (await lens.getAttribute('thickness')) + '"'))
  assert.ok(html.includes('width:800px;height:500px'))
  assert.ok(html.includes('left:64px;top:64px;width:480px;height:320px'))
  await page.getByRole('button', { name: 'Vue 3' }).click()
  assert.match(await page.locator('pre').innerText(), /<template>/)
  await page.getByRole('button', { name: 'React', exact: true }).click()
  const jsx = await page.locator('pre').innerText()
  assert.ok(jsx.includes("import 'liquid-glass-elements/react'"))
  assert.ok(jsx.includes('style={{'))
  assert.ok(!jsx.includes('@click='))
  await page.getByRole('button', { name: 'Next.js' }).click()
  assert.match(await page.locator('pre').innerText(), /'use client'/)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '网格' }).click()
  assert.equal(await stage.evaluate((el) => el.source instanceof HTMLCanvasElement), true)
  await page.getByRole('button', { name: '重置' }).click()
  assert.equal(await page.locator('[role=alert]').isVisible(), false)
  assert.deepEqual(errors, [])
})
