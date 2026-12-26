import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

async function editor(t, fallback = false) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(5000)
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
  await page.locator('liquid-glass[card][data-painted]').first().waitFor()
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
  assert.equal(await page.locator('liquid-glass[card][data-painted]').count(), 0)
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
  const zoom = await page.getByRole('group', { name: '图片缩放' }).boundingBox()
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
