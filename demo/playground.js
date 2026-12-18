const $ = (selector) => document.querySelector(selector)
const stage = $('#scene')
const sample = $('#sample')
const sliders = [...document.querySelectorAll('input[type=range]')]
const scenes = [...document.querySelectorAll('#scenes button')]
const notice = $('[role=alert]')
function report(message) {
  notice.hidden = false
  notice.textContent = message
}
stage.addEventListener('liquid-error', (e) => report(e.detail.message))
const defaults = sliders.map((input) => sample.getAttribute(input.id))
function setValue(input, value) {
  input.value = value
  input.previousElementSibling.value = value + ' px'
  input.style.setProperty('--level', (100 * value) / input.max + '%')
  sample.setAttribute(input.id, value)
}
sliders.forEach((input, i) => {
  input.oninput = () => setValue(input, input.value)
  setValue(input, defaults[i])
})
const text = $('#text')
text.onclick = () => {
  $('#caption').hidden = !$('#caption').hidden
  text.setAttribute('aria-pressed', !$('#caption').hidden)
}
const compare = $('#compare')
function compareOriginal(active) {
  sample.setAttribute('strength', active ? '0' : $('#strength').value)
  $('#caption').style.visibility = active ? 'hidden' : ''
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
  sample.setPointerCapture(e.pointerId)
  startX = e.clientX - x
  startY = e.clientY - y
}
sample.onpointermove = (e) => {
  if (sample.hasPointerCapture(e.pointerId)) move(e.clientX - startX, e.clientY - startY)
}
sample.onkeydown = (e) => {
  if (!e.key.startsWith('Arrow')) return
  e.preventDefault()
  move(
    x + (e.key === 'ArrowLeft' ? -12 : e.key === 'ArrowRight' ? 12 : 0),
    y + (e.key === 'ArrowUp' ? -12 : e.key === 'ArrowDown' ? 12 : 0),
  )
}
window.addEventListener('resize', () => move(0, 0))
$('#reset').onclick = () => {
  move(0, 0)
  sliders.forEach((input, i) => setValue(input, defaults[i]))
}

function grid() {
  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 1100
  const ctx = canvas.getContext('2d')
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
      const attrs = sliders.map((el) => el.id + '="' + el.value + '"').join(' ')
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
      const markup =
        '<liquid-glass-stage src="' +
        src +
        '" ' +
        stageStyle +
        '>\n  <liquid-glass ' +
        attrs +
        ' ' +
        lensStyle +
        '><h2>Liquid Glass</h2><p>折射中的 HTML 保持清晰</p><liquid-button>了解更多</liquid-button></liquid-glass>\n</liquid-glass-stage>'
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
