import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const examples = path.join(root, 'examples')
const npm = process.execPath
const npmCli =
  process.env.npm_execpath ?? path.join(path.dirname(npm), 'node_modules/npm/bin/npm-cli.js')
function run(args, cwd) {
  execFileSync(npm, [npmCli, ...args], {
    cwd,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: 'inherit',
  })
}
async function serve(args, cwd, port) {
  const child = spawn(npm, args, {
    cwd,
    stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
  })
  let stderr = ''
  child.stderr.on('data', (chunk) => (stderr += chunk))
  const url = 'http://127.0.0.1:' + port
  const until = Date.now() + 30000
  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error('server exited: ' + stderr)
    try {
      if ((await fetch(url)).ok) return child
    } catch {}
    await delay(100)
  }
  throw new Error('server did not start: ' + stderr)
}
function stop(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } catch {}
  } else child.kill('SIGTERM')
}
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const servers = []
try {
  for (const name of ['vue', 'react', 'next']) {
    const cwd = path.join(examples, name)
    run(['ci', '--install-links', '--prefer-offline', '--no-audit', '--no-fund'], cwd)
    run(['run', 'build'], cwd)
    if (name === 'next') {
      servers.push(
        await serve(
          ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '5796'],
          cwd,
          5796,
        ),
      )
    } else {
      const port = name === 'vue' ? 5795 : 5797
      servers.push(
        await serve(
          [
            'node_modules/vite/bin/vite.js',
            '--host',
            '127.0.0.1',
            '--port',
            String(port),
            '--strictPort',
          ],
          cwd,
          port,
        ),
      )
    }
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    const port = name === 'vue' ? 5795 : name === 'react' ? 5797 : 5796
    const response = await page.goto('http://127.0.0.1:' + port)
    assert.equal(response.status(), 200, name)
    if (name === 'next')
      assert.match(await response.text(), /<liquid-glass-stage/, 'Next SSR includes the stage')
    const stage = page.locator('liquid-glass-stage').first()
    await stage.waitFor({ state: 'attached' })
    await page.waitForFunction(
      () => document.querySelector('liquid-glass-stage')?.source instanceof HTMLCanvasElement,
      null,
      { timeout: 10000 },
    )
    assert.equal(await stage.locator('canvas').count(), 1, name)
    assert.equal(
      await stage.locator('canvas').evaluate((canvas) => canvas.getContext('webgl2') !== null),
      true,
      name,
    )
    assert.equal(await page.locator('liquid-glass').getAttribute('thickness'), '32', name)
    assert.equal(await page.locator('liquid-glass').getAttribute('blur-radius'), '3', name)
    assert.equal(await page.locator('liquid-glass').getAttribute('dispersion'), '3', name)
    assert.equal(await page.locator('liquid-glass').getAttribute('light-angle'), '315', name)
    assert.equal(await page.locator('liquid-glass').getAttribute('highlight'), '0.9', name)
    assert.equal(await page.locator('liquid-glass').getAttribute('outer-shadow'), '0.06', name)
    assert.equal(await page.locator('liquid-glass').getAttribute('inner-shadow'), '0.16', name)
    assert.equal(await page.locator('liquid-glass').getAttribute('tint'), '#8acfff', name)
    assert.equal(await page.locator('liquid-glass').getAttribute('tint-opacity'), '0.04', name)
    const lens = page.locator('liquid-glass')
    assert.equal(await lens.getAttribute('spring'), 'drag', name)
    for (const tag of ['liquid-button', 'liquid-switch']) {
      assert.equal(await page.locator(tag).getAttribute('spring'), 'press', name)
      assert.equal(await page.locator(tag).getAttribute('merge-group'), 'controls', name)
      assert.equal(await page.locator(tag).getAttribute('merge-distance'), '12', name)
    }
    const origin = await lens.boundingBox()
    await page.mouse.move(origin.x + 48, origin.y + 48)
    await page.mouse.down()
    await page.mouse.move(origin.x + 148, origin.y + 68)
    await page.waitForFunction(
      (left) => document.querySelector('liquid-glass').getBoundingClientRect().left > left + 60,
      origin.x,
      { timeout: 3000 },
    )
    await page.mouse.up()
    // Software WebGL can take more than three seconds to render the return.
    // Still require the spring to stop and restore the exact original box.
    await page.waitForFunction(
      () => !document.querySelector('liquid-glass').getAnimations().length,
      null,
      { timeout: 10000 },
    )
    assert.deepEqual(await lens.boundingBox(), origin, name)
    assert.equal(
      await page.locator('liquid-glass').evaluate((el) => typeof el.blur),
      'function',
      name,
    )
    await page.getByRole('button', { name: /点击/ }).click()
    await page.waitForFunction(() => document.body.innerText.includes('点击 1'), null, {
      timeout: 3000,
    })
    await page.getByRole('switch', { name: '折射' }).click()
    const slider = page.getByRole('slider', { name: '折射强度' })
    assert.equal(await slider.isDisabled(), true, name)
    await page.waitForFunction(
      () => document.querySelector('liquid-glass')?.getAttribute('strength') === '0',
      null,
      { timeout: 3000 },
    )
    const toggle = page.getByRole('switch', { name: '折射' })
    await page.waitForFunction(
      () => !document.querySelector('liquid-switch').getAnimations().length,
    )
    const track = await toggle.boundingBox()
    await page.mouse.move(track.x + track.height / 2, track.y + track.height / 2)
    await page.mouse.down()
    await page.mouse.move(track.x + track.width - 4, track.y + track.height / 2, { steps: 5 })
    await page.mouse.up()
    await page.waitForFunction(
      () => document.querySelector('liquid-glass').getAttribute('strength') === '30',
      null,
      { timeout: 3000 },
    )
    assert.equal(await toggle.isChecked(), true, name)
    await slider.press('ArrowRight')
    await page.waitForFunction(
      () => document.querySelector('liquid-glass').getAttribute('strength') === '31',
      null,
      { timeout: 3000 },
    )
    await page.getByRole('tab', { name: '雾面' }).click()
    await page.waitForFunction(
      () => document.querySelector('liquid-glass').getAttribute('blur-radius') === '8',
      null,
      { timeout: 3000 },
    )
    assert.equal(await page.getByRole('tab', { name: '雾面' }).getAttribute('aria-selected'), 'true', name)
    assert.deepEqual(await lens.boundingBox(), origin, name)
    const values = page.getByRole('tab', { name: '实时参数' })
    await values.click()
    await page.getByRole('tabpanel', { name: '实时参数' }).waitFor()
    assert.equal(await page.getByRole('tabpanel').innerText(), '折射 31 px · 模糊 8 px', name)
    await values.press('Home')
    await page.getByRole('tabpanel', { name: '场景' }).waitFor()
    const highlight = page.getByRole('checkbox', { name: '高光' })
    assert.equal(await highlight.count(), 1, name)
    const submit = page.getByRole('button', { name: '提交' })
    const output = page.locator('form output')
    await submit.click()
    assert.equal(await output.innerText(), 'enabled=on&strength=31&blur=8&highlight=on', name)
    await highlight.press('Space')
    await toggle.click()
    await submit.click()
    assert.equal(await output.innerText(), 'blur=8', name)
    assert.equal(await lens.getAttribute('highlight'), '0', name)
    await page.getByRole('button', { name: '重置' }).click()
    assert.equal(await output.innerText(), '', name)
    assert.equal(await slider.isDisabled(), false, name)
    assert.equal(await highlight.isChecked(), true, name)
    assert.equal(await lens.getAttribute('strength'), '30', name)
    assert.equal(await lens.getAttribute('blur-radius'), '3', name)
    assert.equal(await lens.getAttribute('highlight'), '0.9', name)
    await submit.click()
    assert.equal(await output.innerText(), 'enabled=on&strength=30&blur=3&highlight=on', name)
    assert.equal(await stage.locator('canvas').count(), 1, name)
    if (name === 'react') {
      const photos = page.locator('#photo-stage')
      assert.equal(await photos.count(), 1, name)
      assert.equal(await photos.evaluate(el => el.source instanceof HTMLCanvasElement), true, name)
      await photos.getByRole('button', { name: '查看日暮群峰' }).click()
      await page.waitForFunction(
        () => document.querySelector('#photo-stage')?.getAttribute('aria-label') === '日暮群峰',
        null,
        { timeout: 5000 },
      )
      assert.equal(await photos.locator('section:not([hidden]) h2').innerText(), '日暮群峰', name)
      assert.equal(await photos.locator('section:not([hidden]) button').getAttribute('aria-label'), '返回晨雾山丘', name)
      assert.equal(await photos.locator('section:not([hidden]) button').evaluate(el => el === document.activeElement), true, name)
      await photos.getByRole('button', { name: '返回晨雾山丘' }).click()
      await page.waitForFunction(
        () => document.querySelector('#photo-stage')?.getAttribute('aria-label') === '晨雾山丘',
        null,
        { timeout: 5000 },
      )
      assert.equal(await photos.locator('section:not([hidden]) h2').innerText(), '晨雾山丘', name)
      assert.equal(await photos.locator('section:not([hidden]) button').evaluate(el => el === document.activeElement), true, name)
    }
    assert.deepEqual(errors, [], name)
    console.log(name + ' WebGL2 integration: PASS')
    await page.close()
  }
} finally {
  await browser.close()
  for (const child of servers.reverse()) stop(child)
}
