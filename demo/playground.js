const $ = (selector) => document.querySelector(selector)
const stage = $('#scene')
const sample = $('#sample')
const requestedStep = new URLSearchParams(location.search).get('step')
const step = Number(
  ['1', '2', '3', '4', '5', '6'].includes(requestedStep)
    ? requestedStep
    : document.documentElement.dataset.step,
)
document.documentElement.dataset.step = step
const demos = $('.step')
window.addEventListener('pageshow', () => (demos.value = String(step)))
demos.onchange = () => {
  const next = demos.value
  location.href = Number(next) <= 6 ? '?step=' + next : './step-' + next + '.html'
}
const isolate = $('#isolate')
const material = $('#material')
const optics = $('#optics')
const motion = $('#motion')
const fusion = $('#fusion')
const gap = $('#gap')
const lenses = [sample]
if (step === 6) {
  sample.setAttribute('merge-distance', '64')
  sample.setAttribute('merge-group', 'pair')
  sample.setAttribute('radius', '160')
  sample.setAttribute('thickness', '32')
  sample.setAttribute('strength', '30')
  sample.setAttribute('aria-label', '拖动左侧玻璃')
  $('#caption').textContent = 'Liquid'
  const other = sample.cloneNode(false)
  other.id = 'partner'
  other.setAttribute('aria-label', '拖动右侧玻璃')
  other.innerHTML = '<div>Glass</div>'
  sample.after(other)
  lenses.push(other)
  const labels = { fusion: '融合', motion: '弹簧', material: '材质', optics: '透镜' }
  for (const button of document.querySelectorAll('#modes button'))
    button.textContent = labels[button.getAttribute('aria-controls')]
} else {
  fusion.remove()
  $('[aria-controls=fusion]').remove()
  $('[aria-controls=motion]').setAttribute('aria-pressed', 'true')
  motion.hidden = false
  document.title = 'Liquid Glass · Spring'
}
if (step < 5) {
  const [title, heading] = [
    ['Refraction', '透镜折射'],
    ['Gaussian Blur', '高斯模糊'],
    ['Chromatic Aberration', '边缘色差'],
    ['Lighting', '光影与色调'],
  ][step - 1]
  document.title = 'Liquid Glass · ' + title
  sample.removeAttribute('spring')
  for (const input of motion.querySelectorAll('input')) sample.removeAttribute(input.id)
  motion.remove()
  $('[aria-controls=motion]').remove()
  $('[aria-controls=material]').setAttribute('aria-pressed', 'true')
  material.hidden = false
  $('h1').hidden = step === 4
  $('h1').textContent = heading
}
if (step < 4) {
  for (const input of material.querySelectorAll('input')) sample.removeAttribute(input.id)
  material.remove()
  $('#modes').remove()
  optics.hidden = false
}
for (const [id, firstStep] of [
  ['dispersion', 3],
  ['blur-radius', 2],
]) {
  if (step < firstStep) {
    $('#' + id)
      .closest('label')
      .remove()
    sample.removeAttribute(id)
  }
}
if (step === 1) isolate.remove()
const effect = { 2: $('#blur-radius'), 3: $('#dispersion'), 6: $('#merge-distance') }[step]
const [disableLabel, restoreLabel] =
  step === 6
    ? ['关闭融合', '恢复融合']
    : step === 3
      ? ['关闭色差', '恢复色差']
      : ['仅看折射', '恢复模糊']
let previousValue = effect && sample.getAttribute(effect.id)
const controls = [...document.querySelectorAll('.sliders input:not(#gap)')]
const materialLevels = ['highlight', 'inner-shadow', 'outer-shadow', 'tint-opacity']
let materialOff = false
let springOff = false
let comparing = false
const scenes = [...document.querySelectorAll('#scenes button')]
const notice = $('[role=alert]')
function report(message) {
  notice.hidden = false
  notice.textContent = message
}
stage.addEventListener('liquid-error', (e) => report(e.detail.message))
const defaults = controls.map((input) => sample.getAttribute(input.id))
const swatches = [...document.querySelectorAll('[data-tint]')]
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
function setSpring(off) {
  springOff = off
  if (off) sample.removeAttribute('spring')
  else sample.setAttribute('spring', 'drag')
  move(0, 0)
  isolate.textContent = off ? '恢复弹簧' : '关闭弹簧'
  $('#gesture span').textContent = off
    ? '弹簧已关闭，松手后停在落点'
    : reduce.matches
      ? '系统已开启减少动态效果'
      : '按住玻璃拖动，松手回弹'
}
function applyControls() {
  for (const input of controls) {
    const off =
      (materialLevels.includes(input.id) && (materialOff || comparing)) ||
      (comparing && ['strength', 'blur-radius', 'dispersion'].includes(input.id))
    const value = off ? '0' : input.value
    for (const lens of lenses)
      if (lens.getAttribute(input.id) !== value) lens.setAttribute(input.id, value)
  }
  if (step === 4) isolate.textContent = materialOff ? '恢复材质' : '关闭材质'
}
function setValue(input, value) {
  input.value = value
  if (input === gap) {
    $('#workspace').style.setProperty('--gap', value + 'px')
    for (const button of fusion.querySelectorAll('[data-gap]'))
      button.setAttribute('aria-pressed', button.dataset.gap === value)
  }
  if (material.contains(input)) materialOff = false
  if (motion.contains(input) && springOff) setSpring(false)
  if (input.type === 'color') {
    for (const button of swatches)
      button.setAttribute('aria-pressed', button.dataset.tint === input.value)
    $('#tint-opacity').style.setProperty('--track', input.value)
  } else {
    const angle = input.id === 'light-angle'
    let label = value + ' px'
    if (angle) label = value + '°'
    if (materialLevels.includes(input.id) || motion.contains(input))
      label = Math.round(value * 100) + '%'
    if (input.id === 'spring-stiffness' || input.id === 'spring-damping') label = value
    input.previousElementSibling.value = label
    input.setAttribute('aria-valuetext', label)
    input.style.setProperty('--level', (100 * (value - input.min)) / (input.max - input.min) + '%')
    if (angle) $('#dial').style.setProperty('--angle', value + 'deg')
  }
  if (input === effect) {
    if (+value > 0) previousValue = value
    isolate.textContent = +value > 0 ? disableLabel : restoreLabel
  }
  applyControls()
}
if (effect) isolate.onclick = () => setValue(effect, +effect.value ? '0' : previousValue)
if (step >= 4) {
  if (!effect)
    isolate.onclick = () => {
      if (step === 5) return setSpring(!springOff)
      materialOff = !materialOff
      applyControls()
    }
  const modes = [...document.querySelectorAll('#modes button')]
  for (const button of modes)
    button.onclick = () => {
      for (const mode of modes) {
        mode.setAttribute('aria-pressed', mode === button)
        document.getElementById(mode.getAttribute('aria-controls')).hidden = mode !== button
      }
    }
  for (const swatch of swatches) {
    swatch.style.backgroundColor = swatch.dataset.tint
    swatch.onclick = () => setValue($('#tint'), swatch.dataset.tint)
  }
  const dial = $('#dial')
  function aim(event) {
    const rect = dial.getBoundingClientRect()
    const x = event.clientX - rect.left - rect.width / 2
    const y = event.clientY - rect.top - rect.height / 2
    if (Math.hypot(x, y) < 3) return
    setValue($('#light-angle'), (Math.round((Math.atan2(x, -y) * 180) / Math.PI) + 360) % 360)
  }
  dial.onpointerdown = (event) => {
    dial.setPointerCapture(event.pointerId)
    aim(event)
  }
  dial.onpointermove = (event) => {
    if (dial.hasPointerCapture(event.pointerId)) aim(event)
  }
}
controls.forEach((input, i) => {
  input.oninput = () => setValue(input, input.value)
  setValue(input, defaults[i])
})
if (step === 6) {
  gap.oninput = () => setValue(gap, gap.value)
  for (const button of fusion.querySelectorAll('[data-gap]'))
    button.onclick = () => setValue(gap, button.dataset.gap)
  setValue(gap, gap.defaultValue)
}
const text = $('#text')
text.onclick = () => {
  for (const lens of lenses) lens.firstElementChild.hidden = !lens.firstElementChild.hidden
  text.setAttribute('aria-pressed', !$('#caption').hidden)
}
const compare = $('#compare')
function compareOriginal(active) {
  comparing = active
  applyControls()
  for (const lens of lenses) lens.firstElementChild.style.visibility = active ? 'hidden' : ''
}
compare.onpointerdown = (e) => {
  compare.setPointerCapture(e.pointerId)
  compareOriginal(true)
}
compare.onlostpointercapture = compare.onblur = () => compareOriginal(false)
compare.onkeydown = (e) => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault()
    compareOriginal(true)
  }
}
compare.onkeyup = () => compareOriginal(false)

let x = 0,
  y = 0,
  startX,
  startY
function move(dx, dy) {
  const area = $('#workspace').getBoundingClientRect()
  const rect = sample.getBoundingClientRect()
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  x = clamp(dx, area.left - rect.left + x, area.right - rect.right + x)
  y = clamp(dy, area.top - rect.top + y, area.bottom - rect.bottom + y)
  sample.style.transform = 'translate(' + x + 'px,' + y + 'px)'
}
sample.onpointerdown = (e) => {
  if (sample.hasAttribute('spring')) return
  sample.setPointerCapture(e.pointerId)
  startX = e.clientX - x
  startY = e.clientY - y
}
sample.onpointermove = (e) => {
  if (sample.hasAttribute('spring')) return
  if (sample.hasPointerCapture(e.pointerId)) move(e.clientX - startX, e.clientY - startY)
}
sample.onkeydown = (e) => {
  if (sample.hasAttribute('spring')) return
  if (!e.key.startsWith('Arrow')) return
  e.preventDefault()
  move(
    x + (e.key === 'ArrowLeft' ? -12 : e.key === 'ArrowRight' ? 12 : 0),
    y + (e.key === 'ArrowUp' ? -12 : e.key === 'ArrowDown' ? 12 : 0),
  )
}
if (step < 6) window.addEventListener('resize', () => move(0, 0))
if (step === 5) {
  setSpring(false)
  reduce.addEventListener('change', () => setSpring(springOff))
}
$('#reset').onclick = () => {
  if (step === 6) setValue(gap, gap.defaultValue)
  else move(0, 0)
  controls.forEach((input, i) => setValue(input, defaults[i]))
}

function grid() {
  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 1100
  const ctx = canvas.getContext('2d')
  if (step >= 3) {
    // Monochrome oblique lines reveal dispersion along all four sides.
    ctx.fillStyle = '#1c1c1c'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate(Math.PI / 9)
    ctx.fillStyle = '#eee'
    for (let i = -1000; i <= 1000; i += 50) {
      ctx.fillRect(i - 2, -1000, 4, 2000)
      ctx.fillRect(-1000, i - 2, 2000, 4)
    }
    return canvas
  }
  for (let y = 0; y < 1100; y += 50)
    for (let x = 0; x < 1600; x += 50) {
      ctx.fillStyle = (x + y) % 100 ? '#22446a' : '#80b6df'
      ctx.fillRect(x, y, 50, 50)
    }
  return canvas
}
let fileURL
function changeScene(button) {
  if (stage.source instanceof HTMLVideoElement) stage.source.pause()
  if (fileURL) URL.revokeObjectURL(fileURL)
  notice.hidden = true
  scenes.forEach((item) => item.setAttribute('aria-pressed', item === button))
  if (button) stage.source = button.querySelector('img') || grid()
}
scenes.forEach((button) => (button.onclick = () => changeScene(button)))
changeScene(scenes[0])
$('#file').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  changeScene(null)
  fileURL = URL.createObjectURL(file)
  e.target.value = ''
  if (file.type.startsWith('video/')) {
    const video = document.createElement('video')
    video.loop = video.muted = video.playsInline = true
    stage.source = video
    video.src = fileURL
    try {
      await video.play()
    } catch {
      if (stage.source === video) report('无法播放该视频，请换一种格式。')
    }
  } else {
    const image = new Image()
    stage.source = image
    image.src = fileURL
  }
}
const dialog = $('dialog')
$('#code').onclick = () => {
  $('nav button').click()
  dialog.showModal()
}
$('#close').onclick = () => dialog.close()
const tabs = [...document.querySelectorAll('nav button')]
tabs.forEach(
  (tab, i) =>
    (tab.onclick = () => {
      tabs.forEach((item) => item.setAttribute('aria-pressed', item === tab))
      const attrs = [
        ...(sample.hasAttribute('spring')
          ? ['spring="drag"', i >= 2 ? 'tabIndex={0}' : 'tabindex="0"']
          : []),
        ...controls
          .filter((el) => !springOff || !motion.contains(el))
          .map((el) => el.id + '="' + sample.getAttribute(el.id) + '"'),
      ].join(' ')
      const image = stage.source instanceof HTMLImageElement ? stage.source.getAttribute('src') : ''
      const src = image?.startsWith('./demo/') ? image : '/background.jpg'
      const stageStyle =
        i >= 2
          ? 'style={{ display: "block", position: "relative", width: 800, height: 500 }}'
          : 'style="display:block;position:relative;width:800px;height:500px"'
      const lensStyle =
        i >= 2
          ? 'style={{ position: "absolute", left: 64, top: 64, width: 480, height: 320 }}'
          : 'style="position:absolute;left:64px;top:64px;width:480px;height:320px"'
      let markup =
        '<liquid-glass-stage src="' +
        src +
        '" ' +
        stageStyle +
        '>\n  <liquid-glass ' +
        attrs +
        ' ' +
        lensStyle +
        '><h2>Liquid Glass</h2><p>折射中的 HTML 保持清晰</p><liquid-button' +
        (sample.hasAttribute('spring') ? ' spring="press"' : '') +
        '>了解更多</liquid-button></liquid-glass>\n</liquid-glass-stage>'
      if (step === 6) {
        const pair = ['Liquid', 'Glass'].map((word, index) => {
          const left = 400 + (index ? 0 : -220) + ((index ? 1 : -1) * Number(gap.value)) / 2
          const style =
            i >= 2
              ? 'style={{ position: "absolute", display: "grid", placeItems: "center", left: ' +
                left +
                ', top: 140, width: 220, height: 220 }}'
              : 'style="position:absolute;display:grid;place-items:center;left:' +
                left +
                'px;top:140px;width:220px;height:220px"'
          return (
            '  <liquid-glass merge-group="pair" ' +
            attrs +
            ' ' +
            style +
            '>' +
            word +
            '</liquid-glass>'
          )
        })
        markup =
          '<liquid-glass-stage src="' +
          src +
          '" ' +
          stageStyle +
          '>\n' +
          pair.join('\n') +
          '\n</liquid-glass-stage>'
      }
      const jsx =
        "import 'liquid-glass-elements/react'\n\nexport default function Example(){\n  return (\n" +
        markup +
        '\n  )\n}'
      $('pre').textContent = [
        '<script defer src="./dist/liquid-glass.iife.js"></script>\n\n' + markup,
        "<script setup>\nimport 'liquid-glass-elements'\n</script>\n\n<template>\n" +
          markup +
          '\n</template>',
        jsx,
        "'use client'\n" + jsx,
      ][i]
      $('#copy').textContent = '复制代码'
    }),
)
$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('pre').textContent)
    $('#copy').textContent = '已复制'
  } catch {
    getSelection().selectAllChildren($('pre'))
    $('#copy').textContent = '请手动复制选中内容'
  }
}
