import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

async function fixture(t, html, fallback = false) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 480, height: 360 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(2500)
  await page.setContent(`<style>body{margin:0}liquid-glass-stage{height:350px;margin:5px 12px}
    button{height:36px}liquid-card{padding:16px}</style>
    <liquid-glass-stage>${html}</liquid-glass-stage><button id="outside" style="position:fixed;bottom:0;left:0">Outside</button>`)
  await page.evaluate((fallback) => {
    const get = HTMLCanvasElement.prototype.getContext
    window.contexts = 0
    window.copies = 0
    const copy = WebGL2RenderingContext.prototype.copyTexSubImage2D
    WebGL2RenderingContext.prototype.copyTexSubImage2D = function (...args) {
      window.copies++
      return copy.apply(this, args)
    }
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      if (name === 'webgl2') {
        window.contexts++
        if (fallback) return null
      }
      return get.call(this, name, ...args)
    }
  }, fallback)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 456
    canvas.height = 350
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#f00'
    ctx.fillRect(0, 0, 456, 350)
    document.querySelector('liquid-glass-stage').source = canvas
  })
  return page
}

const popover = `<liquid-card>
  <liquid-popover aria-label="Info" style="--panel-width:190px">
    <button slot="trigger">Info</button>
    <button data-close>Done</button>
  </liquid-popover>
</liquid-card>`

test('untinted cards, selectors and panels soften fine detail while preserving scene colours', async t => {
  const page = await fixture(t, `
    <liquid-card style="height:132px">
      <liquid-select style="width:200px"><liquid-option>JPG</liquid-option></liquid-select>
    </liquid-card>
    <liquid-popover style="--panel-width:200px">
      <button slot="trigger">Open</button><div style="height:80px"></div>
    </liquid-popover>`)
  await page.locator('liquid-glass-stage').evaluate(stage => {
    const ctx = stage.source.getContext('2d')
    ctx.fillStyle = '#12243c'
    ctx.fillRect(0, 0, 112, stage.source.height)
    ctx.fillStyle = '#22a56b'
    ctx.fillRect(112, 0, 344, stage.source.height)
    stage.invalidate()
  })
  await page.getByText('Open').click()
  const panel = page.getByRole('dialog')
  await page.locator('[part=panel][data-painted]').waitFor()
  const { width, data } = PNG.sync.read(await page.screenshot())
  const pixel = (x, y) => [...data.subarray((width * y + x) * 4, (width * y + x) * 4 + 3)]
  const mid = async el => {
    const { y, height } = await el.boundingBox()
    return Math.floor(y + height / 2)
  }
  const trigger = page.getByRole('combobox')
  for (const y of [100, await mid(trigger), await mid(panel)]) {
    for (const x of [100, 148]) {
      const scene = pixel(x, 332)
      const glass = pixel(x, y)
      assert.ok(glass.every((v, i) => Math.abs(v - scene[i]) <= 3),
        `at ${x},${y} expected ${scene}, saw ${glass}`)
    }
    // At 2 px from the colour boundary, the two sides should blend a
    // little while remaining distinguishable through the glass.
    const contrast = pixel(126, y)[1] - pixel(121, y)[1]
    assert.ok(contrast > 42 && contrast < 96, `green contrast at y=${y}: ${contrast}`)
  }
  assert.notDeepEqual(pixel(112, 5), pixel(112, 332), 'the rim still reflects light')
})

test('card and top layer share the stage WebGL context and refresh with its source', async (t) => {
  const page = await fixture(t, popover)
  assert.equal(await page.locator('liquid-card').evaluate((el) => el.matches(':defined')), true)
  await page.getByText('Info').click()
  const panel = page.getByRole('dialog', { name: 'Info' })
  await panel.waitFor()
  const painted = (channel) =>
    page.waitForFunction((channel) => {
      const canvas = document.querySelector('liquid-popover').shadowRoot.querySelector('canvas')
      const p = canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data
      return p[3] === 255 && p[channel] > p[2 - channel] + 20
    }, channel)
  await painted(0)
  await page.evaluate(() => {
    const stage = document.querySelector('liquid-glass-stage')
    const ctx = stage.source.getContext('2d')
    ctx.fillStyle = '#00f'
    ctx.fillRect(0, 0, 456, 350)
    stage.invalidate()
  })
  await painted(2)
  assert.equal(await page.evaluate(() => window.contexts), 1)
  await page.getByText('Done').click()
  assert.equal(await panel.count(), 0)
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Info')
})

test('a modal wider than its stage still paints both sides of its surface', async (t) => {
  const page = await fixture(
    t,
    `<liquid-dialog aria-label="Picture" radius="30" blur-radius="0">
    <button slot="trigger">Open</button><button data-close>Close</button>
  </liquid-dialog>`,
  )
  await page.locator('liquid-glass-stage').evaluate((el) => (el.style.width = '180px'))
  await page.getByText('Open').click()
  const panel = page.getByRole('dialog')
  await page.waitForFunction(() =>
    document.querySelector('liquid-dialog').shadowRoot.querySelector('[data-painted]'),
  )
  const samples = await panel.evaluate((el) => {
    const canvas = el.querySelector('canvas')
    const ctx = canvas.getContext('2d')
    return [0.1, 0.5, 0.9].map(
      (x) => [...ctx.getImageData(x * canvas.width, canvas.height / 2, 1, 1).data],
    )
  })
  assert.deepEqual(samples, Array(3).fill([255, 0, 0, 255]))
  assert.equal(await panel.evaluate((el) => getComputedStyle(el).borderTopLeftRadius), '30px')
})

test('popover follows a scroller, flips at edges, supports RTL and restores focus on Escape', async (t) => {
  const page = await fixture(
    t,
    `<div dir="rtl" style="height:340px;overflow:auto" id="scroller">
    <div style="height:255px"></div>${popover}<div style="height:360px"></div></div>`,
  )
  const button = page.getByText('Info')
  await button.click()
  const panel = page.getByRole('dialog')
  await panel.waitFor()
  const a = await button.boundingBox()
  const b = await panel.boundingBox()
  assert.ok(b.y + b.height <= a.y && Math.abs(b.x + b.width - a.x - a.width) < 2)
  await page.evaluate(() => (document.querySelector('#scroller').scrollTop = 220))
  await page.setViewportSize({ width: 270, height: 260 })
  await page.waitForFunction(() => {
    const p = document
      .querySelector('liquid-popover')
      .shadowRoot.querySelector('[part=panel]')
      .getBoundingClientRect()
    return (
      p.top > document.querySelector('[slot=trigger]').getBoundingClientRect().bottom &&
      p.right < innerWidth
    )
  })
  await page.keyboard.press('Escape')
  assert.equal(await button.getAttribute('aria-expanded'), 'false')
  assert.ok(await button.evaluate((el) => el === document.activeElement))
  await button.click()
  await page.locator('#outside').click()
  assert.equal(await panel.count(), 0)
  assert.equal(await page.evaluate(() => document.activeElement.id), 'outside')
})

test('popover keeps its WebGL surface through a close animation and can reopen before it finishes', async (t) => {
  const page = await fixture(t, popover)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const button = page.getByText('Info')
  await button.click()
  await page.waitForFunction(() => {
    const panel = document.querySelector('liquid-popover').shadowRoot.querySelector('[part=panel]')
    return !panel.hidden && panel.hasAttribute('data-painted')
  })

  await page.evaluate(() => document.querySelector('liquid-popover').close())
  const closing = await page.evaluate(() => {
    const panel = document.querySelector('liquid-popover').shadowRoot.querySelector('[part=panel]')
    return {
      hidden: panel.hidden,
      closing: panel.hasAttribute('data-closing'),
      painted: panel.hasAttribute('data-painted'),
    }
  })
  assert.deepEqual(closing, { hidden: false, closing: true, painted: true })

  await page.waitForFunction(() => {
    const panel = document.querySelector('liquid-popover').shadowRoot.querySelector('[part=panel]')
    return panel.hidden && !panel.hasAttribute('data-closing') && !panel.hasAttribute('data-painted')
  })
  assert.ok(await button.evaluate((el) => el === document.activeElement))

  await button.click()
  await page.waitForFunction(() => {
    const panel = document.querySelector('liquid-popover').shadowRoot.querySelector('[part=panel]')
    return !panel.hidden && panel.hasAttribute('data-painted')
  })
  await page.evaluate(() => {
    const popover = document.querySelector('liquid-popover')
    popover.close()
    popover.open = true
  })
  const reopened = await page.evaluate(() => {
    const popover = document.querySelector('liquid-popover')
    const panel = popover.shadowRoot.querySelector('[part=panel]')
    return { open: popover.open, hidden: panel.hidden, closing: panel.hasAttribute('data-closing') }
  })
  assert.deepEqual(reopened, { open: true, hidden: false, closing: false })
  await page.evaluate(() => document.querySelector('liquid-popover').close())
  await page.waitForFunction(() =>
    document.querySelector('liquid-popover').shadowRoot.querySelector('[part=panel]').hidden,
  )
})

test('without WebGL2 the card and popover keep a readable surface and working controls', async (t) => {
  const page = await fixture(t, popover, true)
  await page.getByText('Info').click()
  for (const el of [page.locator('liquid-card'), page.getByRole('dialog')]) {
    assert.notEqual(
      await el.evaluate((e) => getComputedStyle(e).backgroundColor),
      'rgba(0, 0, 0, 0)',
    )
  }
  await page.getByText('Done').click()
  assert.equal(await page.getByRole('dialog').count(), 0)
})

const select = `<form><fieldset>
  <liquid-select aria-label="Format" value="jpg" name="format">
    <liquid-option value="jpg">JPEG</liquid-option>
    <liquid-option value="png" disabled>PNG</liquid-option>
    <liquid-option value="webp">WebP</liquid-option>
  </liquid-select>
</fieldset></form>`

test('select previews enabled options, commits once, resets silently and follows fieldset state', async (t) => {
  const page = await fixture(t, select)
  const field = page.locator('liquid-select')
  const trigger = page.getByRole('combobox', { name: 'Format' })
  const data = () => page.evaluate(() => new FormData(document.forms[0]).get('format'))
  await page.evaluate(() => {
    window.edits = []
    for (const type of ['input', 'change'])
      document.addEventListener(type, (e) => edits.push([type, e.target.value]))
  })
  assert.equal(await data(), 'jpg')
  await trigger.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'WebP')
  assert.equal(await data(), 'jpg')
  await page.keyboard.press('Escape')
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  await trigger.click()
  await page.keyboard.press('w')
  await page.keyboard.press('Enter')
  assert.equal(await data(), 'webp')
  await field.evaluate((el) => el.form.reset())
  assert.equal(await data(), 'jpg')
  await field.evaluate((el) => (el.value = 'webp'))
  assert.equal(await trigger.innerText(), 'WebP')
  await trigger.click()
  await page.locator('fieldset').evaluate((el) => (el.disabled = true))
  assert.equal(await data(), null)
  assert.equal(await trigger.isDisabled(), true)
  assert.equal(await page.getByRole('listbox').count(), 0)
  assert.deepEqual(await page.evaluate(() => edits), [
    ['input', 'webp'],
    ['change', 'webp'],
  ])
})

test('select submits edits to its options immediately, including placeholder and empty states', async (t) => {
  const page = await fixture(t, select)
  const submissions = await page.evaluate(() => {
    const field = document.querySelector('liquid-select')
    const read = () => new FormData(field.form).get('format')
    field.firstElementChild.disabled = true
    const results = [read()]
    field.lastElementChild.value = 'jpeg'
    results.push(read())
    field.lastElementChild.remove()
    results.push(read())
    field.insertAdjacentHTML('beforeend', '<liquid-option value="gif">GIF</liquid-option>')
    results.push(read())
    field.setAttribute('placeholder', 'Choose')
    results.push(read())
    return results
  })
  assert.deepEqual(submissions, ['webp', 'jpeg', null, 'gif', null])
})

test('select refracts the card under its trigger and keeps focus when an option disappears', async (t) => {
  const page = await fixture(t, `<liquid-card>${select}</liquid-card>`)
  const trigger = page.getByRole('combobox')
  await page.waitForFunction(() =>
    document.querySelector('liquid-card').hasAttribute('data-painted'),
  )
  assert.ok(await page.evaluate(() => window.copies > 0))
  await trigger.click()
  await page.keyboard.press('End')
  await page.getByRole('option', { name: 'WebP' }).evaluate((el) => el.remove())
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'JPEG')
  await page.keyboard.press('Escape')
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  await page.evaluate(() => (document.querySelector('liquid-glass-stage').source = null))
  await page.waitForFunction(
    () => !document.querySelector('liquid-card').hasAttribute('data-painted'),
  )
  assert.notEqual(
    await trigger.evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgba(0, 0, 0, 0)',
  )
})

test('dialog uses native modality and restores focus for Escape, light dismiss and explicit close', async (t) => {
  const page = await fixture(
    t,
    `<liquid-dialog aria-label="Save">
    <liquid-button slot="trigger">Export</liquid-button>
    <input autofocus aria-label="File name"><button data-close>Cancel</button>
  </liquid-dialog>`,
  )
  const trigger = page.getByRole('button', { name: 'Export' })
  const dialog = page.getByRole('dialog', { name: 'Save' })
  for (const action of ['escape', 'outside', 'close']) {
    await trigger.click()
    assert.equal(await dialog.evaluate((el) => el.matches(':modal')), true)
    await page.evaluate(() => document.querySelector('#outside').focus())
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'INPUT')
    if (action === 'escape') await page.keyboard.press('Escape')
    if (action === 'outside') await page.mouse.click(3, 3)
    if (action === 'close') await page.getByText('Cancel').click()
    assert.equal(await dialog.count(), 0)
    assert.equal(await trigger.evaluate((e) => e.matches(':focus')), true)
  }
})

test('menu supports arrows, Home, End and typeahead, skipping unavailable actions', async (t) => {
  const page = await fixture(
    t,
    `<liquid-menu aria-label="Actions">
    <button slot="trigger">Options</button>
    <button>Copy</button><button disabled>Share</button><button>Remove</button>
  </liquid-menu>`,
  )
  const trigger = page.getByText('Options')
  await trigger.press('ArrowUp')
  assert.equal(await page.getByRole('menuitem').count(), 3)
  const active = () => page.evaluate(() => document.activeElement.textContent)
  assert.equal(await active(), 'Remove')
  for (const [key, label] of [
    ['ArrowDown', 'Copy'],
    ['End', 'Remove'],
    ['Home', 'Copy'],
    ['r', 'Remove'],
  ]) {
    await page.keyboard.press(key)
    assert.equal(await active(), label)
  }
  await page.keyboard.press('Enter')
  assert.equal(await page.getByRole('menu').count(), 0)
  assert.equal(await active(), 'Options')
  await trigger.click()
  await page.getByText('Copy').click()
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
})

test('a tall dialog scrolls its contents while its glass stays fixed', async (t) => {
  const page = await fixture(
    t,
    `<liquid-dialog aria-label="Terms">
    <button slot="trigger">Read</button>
    <div style="height:640px">Long content</div><button data-close>Done</button>
  </liquid-dialog>`,
  )
  await page.getByText('Read').click()
  const dialog = page.getByRole('dialog')
  const content = dialog.locator('[part=content]')
  assert.equal(await content.evaluate((el) => el.scrollHeight > el.clientHeight), true)
  await content.evaluate((el) => (el.scrollTop = el.scrollHeight))
  assert.equal(await dialog.evaluate((el) => el.scrollTop), 0)
  await page.getByText('Done').click()
  assert.equal(await dialog.count(), 0)
})

test('offline wallpaper demo switches scenes and downloads the chosen crop on a narrow screen', async (t) => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(new URL('../offline/step-12.html', import.meta.url).href)
  await page.getByRole('button', { name: '切换风景' }).tap()
  await page.getByRole('menuitem', { name: '布莱埃斯湖' }).tap()
  assert.equal(await page.locator('h1').innerText(), 'Lago di Braies')
  await page.getByRole('button', { name: '导出说明' }).tap()
  await page.getByRole('button', { name: '知道了' }).tap()
  await page.getByRole('combobox').tap()
  await page.getByRole('option', { name: /手机壁纸/ }).tap()
  await page.getByRole('button', { name: '保存壁纸' }).tap()
  const dialog = page.getByRole('dialog')
  const rect = await dialog.boundingBox()
  assert.ok(rect.x >= 0 && rect.x + rect.width <= 320 && rect.y >= 0 && rect.y + rect.height <= 568)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '下载' }).tap(),
  ])
  assert.equal(download.suggestedFilename(), '布莱埃斯湖-phone.jpg')
  assert.equal(await download.failure(), null)
  await page.waitForFunction(() =>
    document.querySelector('liquid-dialog').shadowRoot.querySelector('[part=panel]').hidden,
  )
  assert.equal(await dialog.count(), 0)
  const jpeg = await readFile(await download.path(), 'base64')
  const dimensions = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = 'data:image/jpeg;base64,' + data
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  }, jpeg)
  assert.deepEqual(dimensions, [825, 1467])
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.setViewportSize({ width: 640, height: 300 })
  await page.getByRole('button', { name: '保存壁纸' }).tap()
  const action = await page.getByRole('button', { name: '下载' }).boundingBox()
  assert.ok(action.y >= 0 && action.y + action.height <= 300)
  await page.getByRole('button', { name: '取消' }).tap()
  assert.deepEqual(errors, [])
})

// Pause the real panel timeline and inspect its presentation bitmap in viewport
// coordinates. A scaled, clipped copy of the final rectangle cannot pass this.
async function popupFrame(page, progress) {
  return page.evaluate(async progress => {
    const host = document.querySelector('liquid-popover,liquid-menu,liquid-select')
    const panel = host.shadowRoot.querySelector('[part=panel]')
    const trigger = host.querySelector('[slot=trigger]') ?? host.shadowRoot.querySelector('button')
    if (!host.open) host.show()
    const motion = panel.getAnimations()[0]
    motion.pause()
    motion.currentTime = progress * motion.effect.getTiming().duration
    window.dispatchEvent(new Event('resize'))
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    const a = trigger.getBoundingClientRect()
    const box = panel.getBoundingClientRect()
    const canvas = panel.querySelector('canvas')
    const c = canvas.getBoundingClientRect()
    if (!c.width) throw new Error([host.outerHTML,panel.outerHTML,a.width,a.height].join(" "))
    const ctx = canvas.getContext('2d')
    const alpha = (x, y) => ctx.getImageData(
      Math.floor((x - c.left) * canvas.width / c.width),
      Math.floor((y - c.top) * canvas.height / c.height), 1, 1).data[3]
    const x = a.left + a.width / 2
    const gap = (a.bottom + box.top) / 2
    return {
      anchor: alpha(x, a.top + a.height / 2),
      gap: alpha(x, gap),
      side: alpha(a.left + 14, gap),
      body: alpha(x, box.top + 14),
      far: alpha(box.right - 18, box.bottom - 18),
      top: c.top, bottom: c.bottom, width: c.width, height: c.height,
      opacity: +getComputedStyle(panel.querySelector('[part=content]')).opacity,
    }
  }, progress)
}

test('stretch joins the select to its list then pinches to a neck and separates', async t => {
  const page = await fixture(t, `<liquid-select style="width:180px">
    <liquid-option>One</liquid-option><liquid-option>Two</liquid-option>
    <liquid-option>Three</liquid-option></liquid-select>`)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const neck = await popupFrame(page, 0.44)
  assert.ok(neck.gap > 220 && neck.side < 20 && neck.body > 220, JSON.stringify(neck))
  const split = await popupFrame(page, 0.83)
  assert.equal(split.gap, 0)
  assert.ok(split.far > 220 && split.opacity > neck.opacity)
  assert.equal(await page.evaluate(() => window.contexts), 1)
})

test('morph starts over its trigger and grows in place before revealing the content', async t => {
  const page = await fixture(t, popover)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const start = await popupFrame(page, 0.08)
  assert.ok(start.anchor > 220 && start.far === 0 && start.opacity < 0.1, JSON.stringify(start))
  const end = await popupFrame(page, 0.9)
  assert.ok(end.anchor === 0 && end.far > 220 && end.opacity > 0.9)
})

test('grow leads with the moving edge and opening can override the menu default', async t => {
  const html = `<liquid-menu style="--panel-width:200px"><button slot="trigger" style="width:100px">More</button>
    <button>Save</button><button>Open</button><button>Print</button></liquid-menu>`
  const page = await fixture(t, html)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const grow = await popupFrame(page, 0.35)
  await page.evaluate(() => {
    const menu = document.querySelector('liquid-menu')
    menu.remove()
    menu.open = false
    menu.setAttribute('opening', 'morph')
    document.querySelector('liquid-glass-stage').append(menu)
  })
  const morph = await popupFrame(page, 0.35)
  assert.ok(grow.top > morph.top + 10 && grow.bottom > morph.bottom + 10,
    JSON.stringify({ grow, morph }))
})

test('reversing a popup preserves its current shape and reduced motion settles it immediately', async t => {
  const page = await fixture(t, popover)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const before = await popupFrame(page, 0.38)
  const resumed = await page.evaluate(async () => {
    const host = document.querySelector('liquid-popover')
    const panel = host.shadowRoot.querySelector('[part=panel]')
    host.close()
    host.show()
    const motion = panel.getAnimations()[0]
    motion.pause()
    await new Promise(requestAnimationFrame)
    return panel.querySelector('canvas').getBoundingClientRect().height
  })
  assert.ok(Math.abs(before.height - resumed) < 1, JSON.stringify({ before, resumed }))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => {
    const panel = document.querySelector('liquid-popover').shadowRoot.querySelector('[part=panel]')
    return panel.getAnimations().length === 0 &&
      panel.querySelector('canvas').offsetHeight === panel.offsetHeight
  })
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('dialog').count(), 0)
  assert.ok(await page.getByText('Info').evaluate(el => el === document.activeElement))
})

test('finishing an opening leaves the panel fully visible without replaying the CSS entrance', async t => {
  const page = await fixture(t, popover)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const end = await page.evaluate(async () => {
    const host = document.querySelector('liquid-popover')
    host.show()
    const panel = host.shadowRoot.querySelector('[part=panel]')
    const clock = panel.getAnimations()[0]
    clock.finish()
    await new Promise(resolve => clock.addEventListener('finish', resolve, { once: true }))
    await new Promise(requestAnimationFrame)
    return [getComputedStyle(panel).opacity, getComputedStyle(panel.querySelector('[part=content]')).opacity,
      panel.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length]
  })
  assert.deepEqual(end, ['1', '1', 0])
})

test('a downward menu keeps its first action inside the glass during the throw', async t => {
  const page = await fixture(t, `<liquid-menu><button slot="trigger">Menu</button>
    <button>Save</button><button>Open</button><button>Close</button></liquid-menu>`)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const frame = await popupFrame(page, 0.48)
  const first = await page.getByText('Save').boundingBox()
  assert.ok(first.y >= frame.top && first.y + first.height <= frame.bottom, JSON.stringify({ frame, first }))
})

test('grow clears the trigger label while the glass passes over it and restores it after release', async t => {
  const page = await fixture(t, `<liquid-menu><liquid-button style="height:42px" slot="trigger">More</liquid-button>
    <button>Save</button><button>Open</button></liquid-menu>`)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const trigger = page.locator('liquid-button')
  await popupFrame(page, 0.1)
  assert.equal(await trigger.evaluate(el => getComputedStyle(el).opacity), '0')
  await page.keyboard.press('Escape')
  await page.getByRole('menu').waitFor({ state: 'hidden' })
  assert.equal(await trigger.evaluate(el => getComputedStyle(el).opacity), '1')
})

test('without a background the popup has no invisible moving content or delayed focus return', async t => {
  const page = await fixture(t, popover)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('liquid-glass-stage').evaluate(el => { el.source = null })
  await page.getByText('Info').click()
  const panel = page.getByRole('dialog')
  await panel.waitFor()
  assert.equal(await panel.evaluate(el => getComputedStyle(el.querySelector('[part=content]')).opacity), '1')
  await page.keyboard.press('Escape')
  assert.ok(await page.getByText('Info').evaluate(el => el === document.activeElement))
})

test('losing the stage source mid-opening immediately restores readable fallback content', async t => {
  const page = await fixture(t, popover)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await popupFrame(page, 0.18)
  const fallback = await page.evaluate(async () => {
    document.querySelector('liquid-glass-stage').source = null
    const panel = document.querySelector('liquid-popover').shadowRoot.querySelector('[part=panel]')
    await new Promise(requestAnimationFrame)
    return [getComputedStyle(panel.querySelector('[part=content]')).opacity,
      getComputedStyle(document.querySelector('[slot=trigger]')).opacity, panel.getAnimations().length]
  })
  assert.deepEqual(fallback, ['1', '1', 0])
})

test('popup opening timelines use the compact interaction durations', async t => {
  const page = await fixture(t, `
    <liquid-select><liquid-option>One</liquid-option></liquid-select>
    <liquid-popover><button slot="trigger">Info</button><button data-close>Done</button></liquid-popover>
    <liquid-menu><button slot="trigger">Menu</button><button>Save</button></liquid-menu>
  `)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const durations = await page.evaluate(async () => {
    const result = {}
    for (const host of document.querySelectorAll('liquid-select,liquid-popover,liquid-menu')) {
      host.show()
      const panel = host.shadowRoot.querySelector('[part=panel]')
      const animation = panel.getAnimations()[0]
      result[host.localName] = animation.effect.getTiming().duration
      host.close()
      await new Promise(resolve => setTimeout(resolve, 30))
    }
    return result
  })
  assert.deepEqual(durations, {
    'liquid-select': 360,
    'liquid-popover': 320,
    'liquid-menu': 320,
  })
})
