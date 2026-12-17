import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

test('playground changes parameters, code, component and background on mobile', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const missing = []
  page.on('requestfailed', (request) => missing.push(request.url()))
  await page.goto(new URL('../index.html', import.meta.url).href)
  assert.deepEqual(missing, [])
  const glassStyle = await page.locator('#sample').evaluate((host) => {
    const surface = host.shadowRoot.querySelector('[part="surface"]')
    return {
      tint: getComputedStyle(host).getPropertyValue('--glass-tint').trim(),
      fill: getComputedStyle(surface).backgroundImage,
      filter: getComputedStyle(surface).backdropFilter,
      blur: host.getAttribute('blur'),
    }
  })
  assert.equal(glassStyle.tint, '#94dcff0b')
  assert.ok(glassStyle.fill.includes('rgba(255, 255, 255, 0.09)'))
  assert.ok(glassStyle.filter.includes('blur(1px) saturate(1.08)'))
  assert.equal(glassStyle.blur, '1')
  assert.equal(await page.getByRole('slider').count(), 3)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.getByRole('slider').first().press('Home')
  await page.getByText('获取代码').click()
  assert.match(await page.locator('pre').innerText(), /radius="0"/)
  await page.keyboard.press('Escape')
  await page.getByText('开关', { exact: true }).click()
  const toggle = page.getByRole('switch')
  await toggle.click()
  assert.equal(await toggle.isChecked(), false)
  await page.getByRole('button', { name: '网格' }).click()
  assert.equal(await page.getByRole('button', { name: '网格' }).getAttribute('aria-pressed'), 'true')
  await page.getByText('按钮', { exact: true }).click()
  await page.getByText('点击体验').click()
  assert.equal(await page.getByText('已点击').count(), 1)
  await page.getByText('容器', { exact: true }).click()
  await page.getByRole('button', { name: '重置' }).click()
  assert.ok(Number(await page.getByRole('slider').first().inputValue()) > 0)
})
