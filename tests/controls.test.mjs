import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

async function setup(t, html) {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.setContent(html)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  return page
}

test('glass button works with keyboard and suppresses disabled clicks', async (t) => {
  const page = await setup(t, '<liquid-button onclick="this.textContent=123">保存</liquid-button>')
  const button = page.getByRole('button', { name: '保存' })
  assert.equal(await button.count(), 1)
  await button.press('Enter')
  assert.equal(await page.locator('liquid-button').textContent(), '123')
  await page.locator('liquid-button').evaluate((el) => {
    el.disabled = true
    el.textContent = '保存'
    el.click()
  })
  assert.equal(await button.isDisabled(), true)
})

test('switch synchronizes checked, accessibility and bubbling change events', async (t) => {
  const page = await setup(t, '<liquid-switch checked aria-label="通知"></liquid-switch>')
  const toggle = page.getByRole('switch', { name: '通知' })
  assert.equal(await toggle.count(), 1)
  assert.equal(await toggle.isChecked(), true)
  await page.evaluate(() =>
    document.addEventListener('change', (event) => (document.title += event.target.checked)),
  )
  await toggle.press('Space')
  assert.equal(await toggle.isChecked(), false)
  await page.locator('liquid-switch').evaluate((el) => el.click())
  assert.equal(await toggle.isChecked(), true)
  assert.equal(await page.title(), 'falsetrue')
  await page.locator('liquid-switch').evaluate((el) => {
    el.checked = false
    el.disabled = true
    el.click()
  })
  assert.equal(await toggle.isDisabled(), true)
  assert.equal(await toggle.isChecked(), false)
  assert.equal(await page.title(), 'falsetrue')
})
