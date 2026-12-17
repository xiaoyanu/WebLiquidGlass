const $ = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
const samples = all('#stage > *')
const inputs = all('input')
const defaults = [
  [48, 36, 1],
  [40, 14, 1],
  [15, 6, 1],
]
const settings = defaults.map((values) => values.slice())
let current = 0
function group(selector, onSelect) {
  const buttons = all(selector)
  buttons.forEach(
    (button, index) =>
      (button.onclick = () => {
        buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)))
        onSelect(index, button)
      }),
  )
}
function update() {
  inputs.forEach((input, i) => {
    const value = settings[current][i]
    input.value = value
    input.style.setProperty('--amount', (value * 100) / input.max + '%')
    input.previousElementSibling.value = value + ' px'
    samples[current].setAttribute(input.id, value)
  })
}
inputs.forEach(
  (input, i) =>
    (input.oninput = () => {
      settings[current][i] = Number(input.value)
      update()
    }),
)
group('aside nav button', (index) => {
  current = index
  samples.forEach((sample, i) => (sample.hidden = i !== index))
  update()
})
update()
group('#scenes button', (index, button) => {
  document.documentElement.style.setProperty('--scene', getComputedStyle(button).backgroundImage)
  document.documentElement.style.setProperty('--size', index === 4 ? '80px 80px' : 'cover')
})
const card = samples[0]
let x = 0,
  y = 0,
  startX,
  startY
function move(dx, dy) {
  const maxX = Math.max(0, ($('#stage').clientWidth - card.offsetWidth) / 2)
  const maxY = Math.max(0, ($('#stage').clientHeight - card.offsetHeight) / 2)
  x = Math.max(-maxX, Math.min(maxX, dx))
  y = Math.max(-maxY, Math.min(maxY, dy))
  card.style.translate = x + 'px ' + y + 'px'
}
card.onpointerdown = (e) => {
  card.setPointerCapture(e.pointerId)
  startX = e.clientX - x
  startY = e.clientY - y
}
card.onpointermove = (e) => {
  if (card.hasPointerCapture(e.pointerId)) move(e.clientX - startX, e.clientY - startY)
}
window.addEventListener('resize', () => move(0, 0))
$('#reset').onclick = () => {
  settings[current] = defaults[current].slice()
  move(0, 0)
  samples[2].checked = true
  update()
}
let timer
samples[1].onclick = () => {
  clearTimeout(timer)
  samples[1].textContent = '已点击'
  timer = setTimeout(() => (samples[1].textContent = '点击体验'), 1000)
}
const dialog = $('dialog')
$('#code').onclick = () => {
  $('dialog nav button').click()
  dialog.showModal()
}
$('#close').onclick = () => dialog.close()
group('dialog nav button', (index) => {
  const tag = samples[current].localName
  const params = inputs
    .map((el) => (el.id === 'blur' && index > 0 ? 'blur-amount' : el.id) + '="' + el.value + '"')
    .join(' ')
  const aria = current === 2 ? ' aria-label="通知"' + (samples[2].checked ? ' checked' : '') : ''
  const body = ['<h2>Liquid Glass</h2>', '点击体验', ''][current]
  const html = '<' + tag + ' ' + params + aria + '>' + body + '</' + tag + '>'
  const jsx =
    "import 'liquid-glass-elements/react'\n\nexport default function Example() {\n  return (" +
    html +
    ')\n}'
  $('pre').textContent = [
    '<script defer src="./dist/liquid-glass.iife.js"></script>\n\n' + html,
    "<!-- Vite 的 Vue 插件需配置 isCustomElement，详见 README -->\n<script setup>\nimport 'liquid-glass-elements'\n</script>\n\n<template>\n  " +
      html +
      '\n</template>',
    jsx,
    "'use client'\n" + jsx,
  ][index]
  $('#copy').textContent = '复制代码'
})
$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('pre').textContent)
    $('#copy').textContent = '已复制'
  } catch {
    getSelection().selectAllChildren($('pre'))
    $('#copy').textContent = '请手动复制选中内容'
  }
}
