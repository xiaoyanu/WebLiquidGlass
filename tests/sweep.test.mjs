import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const photos = await Promise.all(['1470071459604-3b5ec3a7fe05', '1506905925346-21bda4d32df4'].map(async name =>
  'data:image/jpeg;base64,' + await readFile(new URL('../demo/' + name + '.jpg', import.meta.url), 'base64')))

async function setup(t, reducedMotion = 'no-preference') {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion })
  page.setDefaultTimeout(5000)
  await page.setContent(`<liquid-glass-stage style="width:400px;height:220px">
    <section><button>Open</button></section><section hidden><button>Back</button></section>
  </liquid-glass-stage>`)
  await page.addScriptTag({ path: 'dist/liquid-glass.iife.js' })
  await page.evaluate(async urls => {
    const stage = document.querySelector('liquid-glass-stage')
    const views = [...stage.children]
    const images = urls.map(src => Object.assign(new Image(), { src }))
    await Promise.all(images.map(img => img.decode()))
    stage.source = images[0]
    const canvas = stage.shadowRoot.querySelector('canvas')
    const changes = []
    window.aborts = []
    const turn = (index, signal) => stage.sweepTo(images[index], {
      from: views[1 - index], to: views[index], direction: index ? 'left' : 'right', signal,
      onCancel() { aborts.push(images.indexOf(stage.source)) },
      onChange() {
        changes.push(images.indexOf(stage.source))
        views[index].firstElementChild.focus()
      },
    })
    Object.assign(window, { stage, views, images, canvas, changes, turn })
    await new Promise(requestAnimationFrame)
  }, photos)
  assert.equal(await page.evaluate(() => typeof stage.sweepTo), 'function')
  return page
}

test('sweep commits once, ignores overlapping calls and can return during entry', async t => {
  const page = await setup(t)
  assert.deepEqual(await page.evaluate(() => [turn(1), turn(1), views[0].inert, changes.length]),
    [true, false, true, 0])
  await page.waitForFunction(() => changes.length === 1)
  assert.deepEqual(await page.evaluate(() => [document.activeElement.textContent, views[0].hidden, turn(0)]),
    ['Back', true, true])
  await page.waitForFunction(() => changes.length === 2 && !canvas.getAnimations().length)
  assert.deepEqual(await page.evaluate(() => [changes, stage.source === images[0], views[1].hidden,
    views[0].inert, document.activeElement.textContent, getComputedStyle(canvas).clipPath]),
    [[1, 0], true, true, false, 'Open', 'none'])
})

test('aborting after the reveal starts restores the source and leaves the stage reusable', async t => {
  const page = await setup(t)
  await page.evaluate(() => {
    window.controller = new AbortController()
    turn(1, controller.signal)
  })
  await page.waitForFunction(() => {
    if (!canvas.style.clipPath) return false
    controller.abort()
    return true
  })
  assert.deepEqual(await page.evaluate(() => [stage.source === images[0], views[0].hidden, views[0].inert,
    views[0].style.visibility, views[1].hidden, canvas.style.clipPath, canvas.getAnimations().length, changes.length,
    aborts, turn(1, controller.signal), turn(1)]), [true, false, false, '', true, '', 0, 0, [0], false, true])
  await page.waitForFunction(() => changes.length === 1)
})

test('sweep advances from a paused exit and cleans up entry before a rapid return', async t => {
  const page = await setup(t)
  await page.evaluate(() => {
    turn(1)
    for (const animation of [...views[0].getAnimations(), ...canvas.getAnimations()]) animation.pause()
    for (const animation of [...views[0].getAnimations(), ...canvas.getAnimations()]) animation.currentTime = 80
    for (const animation of [...views[0].getAnimations(), ...canvas.getAnimations()]) animation.play()
  })
  await page.waitForFunction(() => changes.length === 1 && !canvas.getAnimations().length)
  await page.evaluate(() => {
    turn(0)
    const exit = views[1].getAnimations()[0]
    exit.currentTime = exit.effect.getTiming().duration
  })
  // Seek in the frame that found the sweep. It can finish between two driver calls.
  await page.waitForFunction(() => {
    const motion = canvas.getAnimations().find(animation => animation.id === 'liquid-sweep')
    if (!motion) return false
    motion.currentTime = motion.effect.getTiming().duration
    return true
  })
  await page.waitForFunction(() => changes.length === 2 && !canvas.getAnimations().length)
  assert.deepEqual(await page.evaluate(() => [views[0].hidden, views[1].hidden, canvas.style.clipPath,
    views.map(view => [view.style.visibility, view.style.opacity])]),
    [false, true, '', [['', ''], ['', '']]])
})

test('reduced motion during a reveal finishes without leaving a hidden source or stale canvas styles', async t => {
  const page = await setup(t)
  await page.evaluate(() => {
    turn(1)
    const exit = views[0].getAnimations()[0]
    exit.currentTime = exit.effect.getTiming().duration
  })
  await page.waitForFunction(() => canvas.getAnimations().some(animation => animation.id === 'liquid-sweep'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => changes.length === 1)
  assert.deepEqual(await page.evaluate(() => [canvas.style.clipPath, canvas.style.opacity,
    canvas.getAnimations().length, views[0].style.visibility, views[1].style.opacity]),
    ['', '', 0, '', ''])
})

test('the current source can turn again without uploading its texture', async t => {
  const page = await setup(t)
  const result = await page.evaluate(async () => {
    const gl = canvas.getContext('webgl2')
    const upload = gl.texImage2D.bind(gl)
    let uploads = 0
    gl.texImage2D = (...args) => {
      if (args.at(-1) instanceof HTMLElement) uploads++
      return upload(...args)
    }
    const accepted = stage.sweepTo(images[0], {
      from: views[0], to: views[1], direction: 'left',
      onChange() {
        changes.push(0)
        views[1].firstElementChild.focus()
      },
    })
    const deadline = performance.now() + 2000
    while ((!changes.length || canvas.getAnimations().length) && performance.now() < deadline)
      await new Promise(requestAnimationFrame)
    return [accepted, uploads, changes, views[0].hidden, views[1].hidden,
      document.activeElement.textContent, stage.source === images[0]]
  })
  assert.deepEqual(result, [true, 0, [0], true, false, 'Back', true])
})

test('cancelling a turn to the current source restores it without another upload', async t => {
  const page = await setup(t)
  const result = await page.evaluate(async () => {
    const gl = canvas.getContext('webgl2')
    const upload = gl.texImage2D.bind(gl)
    let uploads = 0
    gl.texImage2D = (...args) => {
      if (args.at(-1) instanceof HTMLElement) uploads++
      return upload(...args)
    }
    const controller = new AbortController()
    stage.sweepTo(images[0], {
      from: views[0], to: views[1], direction: 'left', signal: controller.signal,
      onCancel() { aborts.push(0) },
    })
    while (!canvas.style.clipPath) await new Promise(requestAnimationFrame)
    controller.abort()
    await new Promise(requestAnimationFrame)
    return [uploads, stage.source === images[0], views[0].hidden, views[1].hidden, aborts, changes]
  })
  assert.deepEqual(result, [0, true, false, true, [0], []])
})

test('disconnect cancels a pending sweep and a new source supersedes a pending turn', async t => {
  const page = await setup(t)
  assert.deepEqual(await page.evaluate(() => {
    turn(1)
    stage.remove()
    const pending = canvas.getAnimations().length + views[0].getAnimations().length
    document.body.append(stage)
    const started = turn(1)
    const replacement = document.createElement('canvas')
    stage.source = replacement
    return [pending, started, views[0].inert, stage.source === replacement, changes.length,
      views[0].getAnimations().length]
  }), [0, true, false, true, 0, 0])
})

test('reduced motion switches synchronously and never starts a fade', async t => {
  const page = await setup(t, 'reduce')
  assert.deepEqual(await page.evaluate(() => [turn(1), document.activeElement.textContent,
    canvas.getAnimations().length, views[1].hidden, changes]), [true, 'Back', 0, false, [1]])
})
