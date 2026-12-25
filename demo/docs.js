const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s))
if (!getComputedStyle(document.documentElement).getPropertyValue('--background').trim())
  document.body.classList.add('standalone')
else {
  $('#theme').hidden = true
  if (matchMedia('(prefers-color-scheme:dark)').matches)
    document.documentElement.setAttribute('data-dark', '')
}
const paths = {
  menu: 'M3 5h18M3 12h18M3 19h18',
  moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  guide: 'M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1ZM12 5v15',
  glass: 'M12 2 1 8l11 6 11-6ZM2 12l10 6 10-6M2 16l10 6 10-6',
  button: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 1 1 8 6M9 12h6',
  switch: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 1 1 8 6M18 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  checkbox: 'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M7 12l3 3 7-7',
  slider:
    'M3 7h7m5 0h6M3 17h3m5 0h10M15 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  right: 'm9 6 6 6-6 6',
  code: 'm7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5q0-2-2-2H5Q3 3 3 5v8q0 2 2 2',
  down: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
}
const icon = (n) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[n] +
  '"/></svg>'
$$('[data-icon]').forEach((e) => e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon)))
const pages = {
  config: ['使用指南', '全局配置', '设置整个页面的玻璃材质，也可以只调整一个场景或一个组件。'],
  button: ['组件', 'Button 按钮', '点击触发操作，按住轻拖可观察玻璃的拉伸与回弹。'],
  switch: [
    '组件',
    'Switch 开关',
    '点击切换状态，按住滑钮左右拖动，松手后滑钮停在端点。<code>knob-bounce</code> 默认为 0。',
  ],
  slider: ['组件', 'Slider 滑块', '拖动滑钮调节数值，也可以聚焦后使用方向键微调。'],
  glass: ['组件', 'Glass 玻璃面板', '按住面板拖动，观察网格在玻璃边缘的弯曲。'],
}
paths.config =
  'M3 6h4m5 0h9M3 12h11m5 0h2M3 18h6m5 0h7M12 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M19 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M14 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'
const link = (k) => '<a class="navitem" href="#' + k + '">' + icon(k) + pages[k][1] + '</a>'
let last = ''
for (const [k, p] of Object.entries(pages)) {
  if (last !== p[0])
    $('aside').insertAdjacentHTML('beforeend', '<div class="sidehead">' + (last = p[0]) + '</div>')
  $('aside').insertAdjacentHTML('beforeend', link(k))
}
function backdrop(width = 960, height = 240) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')
  c.width = width * 2
  c.height = height * 2
  g.scale(2, 2)
  const panel = page === 'glass',
    step = panel ? (width < 460 ? 28 : 36) : width < 460 ? 32 : 44
  g.save()
  g.translate(width / 2, height / 2)
  g.scale(Math.min(width * 0.53, 454), height * 0.6)
  const fade = g.createRadialGradient(0, 0, 0, 0, 0, 1)
  fade.addColorStop(0, panel ? 'rgba(72,74,89,.31)' : 'rgba(72,74,89,.23)')
  fade.addColorStop(0.43, panel ? 'rgba(72,74,89,.22)' : 'rgba(72,74,89,.17)')
  fade.addColorStop(0.74, 'rgba(72,74,89,.065)')
  fade.addColorStop(1, 'rgba(72,74,89,0)')
  g.fillStyle = fade
  g.fillRect(-1, -1, 2, 2)
  g.restore()
  const layer = document.createElement('canvas')
  layer.width = c.width
  layer.height = c.height
  const pen = layer.getContext('2d')
  pen.scale(2, 2)
  pen.translate(Math.round(width / 2) + 0.5, Math.round(height / 2) + 0.5)
  pen.strokeStyle = '#fff'
  pen.lineWidth = 1
  pen.beginPath()
  for (let x = step / 2; x < width / 2; x += step)
    for (const dir of [-1, 1]) {
      pen.moveTo(x * dir, -height / 2)
      pen.lineTo(x * dir, height / 2)
    }
  for (let y = -step * Math.ceil(height / step); y < height; y += step) {
    pen.moveTo(-width / 2, y - 9)
    pen.lineTo(width / 2, y - 9)
  }
  pen.stroke()
  const grid = document.createElement('canvas')
  grid.width = c.width
  grid.height = c.height
  const ctx = grid.getContext('2d')
  ctx.scale(2, 2)
  ctx.fillStyle = '#ececef'
  ctx.fillRect(0, 0, width, height)
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(layer, 0, 0, width, height)
  ctx.drawImage(c, 0, 0, width, height)
  return grid
}
const watchGrid = new ResizeObserver((entries) => {
  for (const { target: stage } of entries) {
    if (!stage.isConnected) {
      watchGrid.unobserve(stage)
      continue
    }
    const w = stage.clientWidth,
      h = stage.clientHeight
    if (!w || !h || (stage.source?.width === w * 2 && stage.source?.height === h * 2)) continue
    const canvas = backdrop(w, h)
    stage.style.backgroundImage = 'url(' + canvas.toDataURL() + ')'
    stage.source = canvas
  }
})
function paint(stage) {
  stage.addEventListener('liquid-error', () => feedback('无法渲染玻璃，请检查 WebGL2 支持'))
  watchGrid.observe(stage)
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const highlight = (s) =>
  esc(s).replace(
    /(&lt;\/?[\w-]+|&gt;)|("[^"]*")|([\w-]+)(?==| |&gt;)/g,
    (all, t, v) => '<span class="' + (t ? 'tag' : v ? 'str' : 'attr') + '">' + all + '</span>',
  )
let page, timer
const feedback = (t) => {
  clearTimeout(timer)
  $('#msg').textContent = t
  $('#msg').hidden = false
  timer = setTimeout(() => ($('#msg').hidden = true), 1750)
}
const table = (heads, rows) =>
  '<div class="scroll"><table><thead><tr>' +
  heads.map((h) => '<th>' + h + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((r) => '<tr>' + r.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') +
  '</tbody></table></div>'
// Keep editor controls outside the example stage so edits never change their own optics.
function adjustmentStage(content, className) {
  return `<liquid-glass-stage class="adjustments ${className}" strength="9" thickness="10" blur-radius="0" highlight="0.9" active-tint="#1667e3">${content}</liquid-glass-stage>`
}
function adjuster(id, label, max, step, value) {
  return `<label for="${id}">${label}</label>
   <liquid-slider id="${id}" aria-label="${label}" min="0" max="${max}" step="${step}" value="${value}"></liquid-slider>
   <output for="${id}">${value}</output>`
}
function mountAdjusters() {
  for (const stage of $$('.adjustments')) {
    const tile = document.createElement('canvas')
    tile.width = tile.height = 4
    const ctx = tile.getContext('2d')
    ctx.fillStyle = getComputedStyle(stage).backgroundColor
    ctx.fillRect(0, 0, 4, 4)
    stage.source = tile
  }
}
const languages = ['组件代码', 'HTML', 'Vue', 'React', 'Next.js']
function sample(id, body, controls = '') {
  return `<div class="example" id="${id}">
    <liquid-glass-stage class="scene ${id}">${body}</liquid-glass-stage>${controls}
    <div class="examplebar"><button class="action toggle">${icon('code')}<span>查看代码</span></button>
      <div class="actions"><button title="重置示例" aria-label="重置示例" class="iconbtn reset">${icon('reset')}</button>
        <button class="iconbtn save" title="下载独立 HTML" aria-label="下载独立 HTML">${icon('down')}</button>
        <span class="sep"></span><button class="action copy">${icon('copy')}复制代码</button></div></div>
    <div class="source" hidden><div class="codeHead">${languages.map((s) => '<button>' + s + '</button>').join('')}</div>
      <p class="codeHint"></p><pre><code></code></pre></div></div>`
}
const exampleCSS = {
  button: 'liquid-button { height: 50px; font: 550 16px system-ui } liquid-button[icon-only] { width: 50px }',
  switch: 'liquid-switch { width: 88px; height: 39px }',
  glass:
    'liquid-glass { display: grid; place-items: center; width: min(65%, 260px); height: 132px; font: 600 20px system-ui }',
  config: 'liquid-glass { display: grid; place-items: center; width: 130px; height: 72px }',
  slider: 'liquid-slider { width: min(75%, 360px) }',
}
function exampleCode(language, source) {
  if (language === '组件代码') return source
  const stage =
    page === 'config'
      ? source
      : `<liquid-glass-stage src="./background.png">\n  ${source.replaceAll('\n', '\n  ')}\n</liquid-glass-stage>`
  const styles = `liquid-glass-stage { display:flex; min-height:270px; align-items:center; justify-content:center; flex-wrap:wrap; gap:16px; color:#191a20 }\n${exampleCSS[page]}`
  const init = sourceGlobal()
  if (language === 'HTML')
    return `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script src="./liquid-glass.iife.js"></script>
<style>${styles}</style>
${init ? '<script>' + init + '</script>\n' : ''}${stage}`
  const markup = stage.replace('./background.png', '/' + 'background.png')
  const register = init
    ? "import { configure } from 'liquid-glass-elements'\n" + init.replace('LiquidGlass.', '')
    : "import 'liquid-glass-elements'"
  if (language === 'Vue')
    return `<script setup>
${register}
</script>
<template>
  ${markup.replaceAll('\n', '\n  ')}
</template>
<style scoped>${styles}</style>`
  const next = language === 'Next.js'
  const imports = next
    ? `'use client'
import { useEffect } from 'react'`
    : register
  const effect = next
    ? `  useEffect(() => {
    void import('liquid-glass-elements')${init ? '.then(({ configure }) => ' + init.replace('LiquidGlass.', '') + ')' : ''}
  }, [])\n`
    : ''
  return `${imports}

export default function Example() {
${effect}  return (
    <>
      <style>{${JSON.stringify(styles)}}</style>
      ${markup.replaceAll('\n', '\n      ')}
    </>
  )
}`
}
async function download(source, scene) {
  const url = document.getElementById('lib').src
  let script = url
  if (!url.startsWith('data:')) {
    const response = await fetch(url)
    if (!response.ok) throw Error('bundle unavailable')
    const bytes = new Uint8Array(await response.arrayBuffer())
    script =
      'data:text/javascript;base64,' + btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
  }
  const file = exampleCode('HTML', source)
    .replace('./liquid-glass.iife.js', () => script)
    .replace('./background.png', () => scene.source.toDataURL())
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([file], { type: 'text/html;charset=utf-8' }))
  link.download = 'liquid-' + page + '.html'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}
function setup(id, source, reset, opened) {
  const host = $('#' + id),
    get = (s) => host.querySelector(s),
    view = get('.source'),
    toggle = get('.toggle')
  let language = page === 'config' ? 'HTML' : '组件代码'
  const content = () => exampleCode(language, source())
  const sync = () => {
    if (!view.hidden) get('pre code').innerHTML = highlight(content())
  }
  function open(v) {
    view.hidden = !v
    toggle.setAttribute('aria-expanded', v)
    toggle.classList.toggle('open', v)
    get('.toggle span').textContent = v ? '收起代码' : '查看代码'
    sync()
  }
  toggle.onclick = () => open(view.hidden)
  get('.reset').onclick = () => {
    reset()
    sync()
    feedback('已重置示例')
  }
  get('.save').onclick = () =>
    download(source(), get('.scene')).catch(() => feedback('下载失败，请使用离线文档或开发服务器'))
  get('.copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(content())
      feedback('代码已复制')
    } catch {
      open(true)
      const range = document.createRange()
      range.selectNodeContents(get('code'))
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(range)
      feedback(document.execCommand('copy') ? '代码已复制' : '已选中代码，请手动复制')
    }
  }
  const tabs = Array.from(host.querySelectorAll('.codeHead button'))
  function select(name) {
    language = name
    get('.codeHint').textContent =
      {
        HTML: '同目录放置 liquid-glass.iife.js 和 background.png，或点击下载图标获取独立 HTML。',
        Vue: '安装 liquid-glass-elements，配置 Vue 的 isCustomElement 识别 liquid- 前缀，将 background.png 放到 public 目录。',
        React: '使用 React 19，安装 liquid-glass-elements，将 background.png 放到 public 目录。',
        'Next.js': '安装 liquid-glass-elements，将 background.png 放到 public 目录。示例在客户端注册组件。',
      }[name] || ''
    for (const button of tabs) {
      const on = button.textContent === name
      button.classList.toggle('active', on)
      button.setAttribute('aria-pressed', on)
    }
    sync()
  }
  tabs.forEach((b) => (b.onclick = () => select(b.textContent)))
  paint(get('.scene'))
  select(language)
  open(opened)
  return sync
}

const settings = [
  ['blur-radius', '模糊半径', 'blurRadius', 24, 0.1, 'px'],
  ['strength', '折射强度', 'strength', 120, 1, ''],
  ['highlight', '高光强度', 'highlight', 1, 0.01, ''],
  ['thickness', '玻璃厚度', 'thickness', 160, 1, 'px'],
]
const globalValues = {}
const apiRows = {
  button: [
    ['tint', '玻璃染色，支持三位或六位十六进制颜色', 'string', '无'],
    ['tint-opacity', '设置染色后的浓度，0 到 1', 'number', '0.08'],
    ['disabled', '禁用按钮', 'boolean', 'false'],
    ['loading', '显示加载指示并阻止点击', 'boolean', 'false'],
    ['icon-only', '使用圆形按钮', 'boolean', 'false'],
    ['spring', '设为 press 开启按压形变', 'string', '未设置'],
  ],
  switch: [
    ['spring', '设为 press 后，按住滑钮可以观察折射', 'string', '未设置'],
    ['checked', '当前开启状态', 'boolean', 'false'],
    ['disabled', '禁用开关', 'boolean', 'false'],
    ['active-tint', '开启时的轨道颜色', 'string', '#30d158'],
    ['rest-frost', '静止滑钮的磨砂程度，0 到 1', 'number', '0.32'],
    ['knob-bounce', '松手回弹幅度，0 到 0.6', 'number', '0'],
  ],
  slider: [
    ['value', '当前值', 'number', '区间中点'],
    ['min', '最小值', 'number', '0'],
    ['max', '最大值', 'number', '100'],
    ['step', '步长，支持小数或 any', 'number | string', '1'],
    ['ticks', '刻度分段数，0 到 100', 'number', '0'],
    ['show-value', '在轨道上方显示数值', 'boolean', 'false'],
    ['disabled', '禁用交互', 'boolean', 'false'],
    ['rest-frost', '静止滑钮的磨砂程度', 'number', '0.32'],
  ],
  glass: [
    ['inner-shadow', '内侧阴影强度，0 到 1', 'number', '0'],
    ['outer-shadow', '外侧阴影强度，0 到 1', 'number', '0'],
    ['tint', '玻璃染色', 'string', '无'],
    ['tint-opacity', '指定染色后的浓度，0 到 1', 'number', '0.08'],
    ['radius', '圆角半径，单位为 px', 'number', '40'],
    ['reflection', '周围环境的反射强度', 'number', '0'],
    ['spring', 'drag 可拖动，press 可按压', 'string', '未设置'],
  ],
}
const renders = {
  button: [
    '<liquid-button spring="press" icon-only aria-label="返回">←</liquid-button>',
    '<liquid-button spring="press">归档</liquid-button>',
    '<liquid-button spring="press">标为已读</liquid-button>',
    '<liquid-button spring="press" icon-only aria-label="更多">···</liquid-button>',
  ],
  switch: [
    '<liquid-switch spring="press" aria-label="声音"></liquid-switch>',
    '<liquid-switch spring="press" checked aria-label="通知"></liquid-switch>',
  ],
  slider: ['<liquid-slider aria-label="音量" value="35" show-value></liquid-slider>'],
  glass: [
    '<liquid-glass spring="drag" highlight="0.95" inner-shadow="0.17" outer-shadow="0.13" tint="#ffffff" tint-opacity="0.16" blur-radius="1.5">Liquid Glass</liquid-glass>',
  ],
}
const sourceGlobal = () =>
  Object.keys(globalValues).length
    ? 'LiquidGlass.configure({ ' +
      Object.entries(globalValues)
        .map(([k, v]) => k + ': ' + v)
        .join(', ') +
      ' })'
    : ''

const localRows = { button: [0, 9, 0.9, 10], switch: [0, 9, 0.9, 10], glass: [0, 30, 0, 32] }
const samplesHTML = (k, arr) =>
  k === 'switch'
    ? arr.map((s, i) => '<div class="item">' + s + '<span>' + ['声音', '通知'][i] + '</span></div>').join('')
    : arr.join('')
function caption(k) {
  return (
    '<div class="crumb"><a href="#button">组件</a>' +
    icon('right') +
    pages[k][1].split(' ')[0] +
    '</div><h1>' +
    pages[k][1] +
    '</h1><p>' +
    pages[k][2] +
    '</p>'
  )
}

function cleanupCode(el) {
  const copy = el.cloneNode(true)
  if (el.localName === 'liquid-slider')
    for (const name of [
      'role',
      'tabindex',
      'aria-valuenow',
      'aria-valuemin',
      'aria-valuemax',
      'aria-orientation',
      'aria-disabled',
    ])
      copy.removeAttribute(name)
  for (const name of copy.getAttributeNames())
    if (name.startsWith('data-') || name === 'style' || name === 'class' || name === 'id')
      copy.removeAttribute(name)
  return copy.outerHTML.replace(/=""/g, '')
}
const examples = {
  button: {
    title: '自定义染色',
    tip: '通过 <code>tint</code> 和 <code>tint-opacity</code> 调整玻璃的颜色和浓度。',
    body: '<liquid-button spring="press" tint="#3078ff" tint-opacity="0.18">保存更改</liquid-button>',
    setting: ['tint-opacity', '染色浓度', 1, 0.01, 0.18],
    next: 'switch',
  },
  switch: {
    title: '滑钮回弹',
    tip: '调整 <code>knob-bounce</code> 后点击下方开关，和上方的零回弹做对比。',
    body: '<liquid-switch spring="press" aria-label="消息提醒" checked knob-bounce="0"></liquid-switch>',
    setting: ['knob-bounce', '回弹幅度', 0.6, 0.01, 0],
    next: 'slider',
  },
  slider: {
    title: '刻度分段',
    tip: '调整 <code>ticks</code> 控制刻度数量。拖动上面的滑钮可以看到实时数值。',
    body: '<liquid-slider aria-label="进度" value="50" ticks="10" show-value></liquid-slider>',
    setting: ['ticks', '分段数量', 20, 1, 10],
    next: 'glass',
  },
  glass: {
    title: '自定义折射',
    tip: '调节 <code>strength</code>，观察面板边缘的网格如何弯曲。',
    body: renders.glass[0].replace('spring=', 'strength="40" spring='),
    setting: ['strength', '折射强度', 120, 1, 40],
    next: 'config',
  },
}
function basicPage(k) {
  const part = samplesHTML(k, renders[k])
  const { title, tip, body, setting, next } = examples[k]
  const [key, label, max, step, value] = setting
  const colors = ['#3078ff', '#11b68d', '#8956ec', '#f38434', '#ed4885']
  const chips =
    k === 'button'
      ? '<div class="chips">染色' +
        colors
          .map(
            (c, i) =>
              `<button class="chip" value="${c}" aria-label="${['蓝色', '绿色', '紫色', '橙色', '粉色'][i]}" style="--color:${c}"></button>`,
          )
          .join('') +
        '</div>'
      : ''
  const controls = adjustmentStage(
    chips + '<div class="param">' + adjuster('tuning', label, max, step, value) + '</div>',
    'settings',
  )
  const rows = [
    ...apiRows[k],
    ...settings.map(([key, label, , max, , unit], i) => [
      key,
      label + '，0 到 ' + max + unit,
      'number',
      (localRows[k] ?? localRows.button)[i],
    ]),
  ]
  const events = ['switch', 'slider'].includes(k)
    ? [
        ['input', '用户操作使值变化时触发'],
        ['change', '用户确认更改后触发'],
      ]
    : [['click', '点击时触发']]
  $('article').innerHTML =
    caption(k) +
    `
    <div class="sectionhead"><h2 id="usage">基础用法</h2><a class="goConfig" href="#config">${icon('config')}全局配置${icon('right')}</a></div>
    ${k === 'glass' ? '<p>在浅色背景上，用高光和内外阴影突出玻璃轮廓。</p>' : ''}
    ${sample('basic', part)}
    <h2 id="tune">${title}</h2><p>${tip}</p>${sample('custom', body, controls)}
    <h2 id="api">API 参数</h2>${table(['属性', '说明', '类型', '内置默认值'], rows)}
    <h2 id="events">事件</h2>${table(['名称', '触发时机'], events)}
    <a class="next" href="#${next}">${pages[next][1]}${icon('right')}</a>`
  const base = $('#basic .scene'),
    second = $('#custom .scene')
  const format = (el) =>
    k === 'glass'
      ? cleanupCode(el).replace(/ (highlight|outer-shadow|tint|blur-radius|strength)=/g, '\n  $1=')
      : cleanupCode(el)
  const baseSource = () =>
    Array.from(base.querySelectorAll('liquid-' + k))
      .map(format)
      .join('\n')
  const sync = setup(
    'basic',
    baseSource,
    () => {
      base.innerHTML = part
    },
    true,
  )
  base.addEventListener('input', sync)
  if (k === 'button')
    $('article').onclick = (e) => {
      const b = e.target.closest('liquid-button')
      if (b) feedback('已点击「' + (b.getAttribute('aria-label') || b.textContent) + '」')
    }
  const slider = $('#tuning'),
    chipsEl = $$('.chip')
  function markChips() {
    chipsEl.forEach((b) => {
      const on = b.value === second.firstElementChild.getAttribute('tint')
      b.classList.toggle('sel', on)
      b.setAttribute('aria-pressed', on)
    })
  }
  const refresh = setup(
    'custom',
    () => format(second.firstElementChild),
    () => {
      second.innerHTML = body
      slider.value = value
      $('#custom output').value = value
      markChips()
    },
    false,
  )
  second.addEventListener('input', refresh)
  for (const b of chipsEl)
    b.onclick = () => {
      second.firstElementChild.setAttribute('tint', b.value)
      markChips()
      refresh()
    }
  slider.oninput = () => {
    second.firstElementChild.setAttribute(key, slider.value)
    $('#custom output').value = slider.value
    refresh()
  }
  markChips()
}

const layers = ['全局', '当前场景', '单个按钮']
const playgroundHTML =
  '<liquid-button spring="press">收藏</liquid-button><liquid-switch spring="press" checked aria-label="通知"></liquid-switch><liquid-glass inner-shadow="0.17" outer-shadow="0.13" tint="#ffffff" tint-opacity="0.16">Glass</liquid-glass>'
const remembered = [globalValues, {}, {}]
function configPage() {
  let active = 0
  const tabButtons = layers.map((l, i) => '<button data-layer="' + i + '">' + l + '</button>').join('')
  const controlHTML = settings
    .map(
      ([, label, , max, step], i) =>
        '<div class="param">' +
        adjuster('p' + i, label, max, step, localRows.button[i]) +
        '<button class="clear">继承</button></div>',
    )
    .join('')
  const controls =
    '<div class="configPanel"><div class="scope">' +
    tabButtons +
    '<button class="clearAll">恢复全部默认值</button></div><p class="hint"></p>' +
    adjustmentStage(controlHTML, 'params') +
    '<div class="readings"></div></div>'
  $('article').innerHTML =
    '<div class="crumb">使用指南</div><h1>全局配置</h1><p>在页面初始化时设置玻璃材质。未指定的参数沿用各组件的内置值。</p><h2 id="usage">实时预览</h2>' +
    sample('basic', playgroundHTML, controls) +
    '<h2 id="order">覆盖顺序</h2><p>每个参数单独取值，优先使用组件设置，其次是所在场景、全局设置，最后使用内置默认值。设为 <code>0</code> 会保留零值。</p><h2 id="api">内置默认值</h2>' +
    table(
      ['参数', '按钮', '开关', '玻璃面板'],
      settings.map(([key], i) => [key, ...Object.values(localRows).map((d) => d[i])]),
    ) +
    '<h2 id="init">初始化</h2><p>在引入组件库脚本后调用 <code>LiquidGlass.configure()</code>。传入 <code>null</code> 清除单项，调用 <code>LiquidGlass.reset()</code> 清空全局设置。</p><div class="source example"><pre>LiquidGlass.configure({ blurRadius: 4, strength: 20 })</pre></div>'
  const scene = $('#basic .scene'),
    ctrl = scene.firstElementChild
  const children = Array.from(scene.children)
  const params = $$('.param'),
    tabs = $$('[data-layer]')
  const makeSource = () => {
    const attributes = settings
      .filter(([key]) => scene.hasAttribute(key))
      .map(([key]) => ' ' + key + '="' + scene.getAttribute(key) + '"')
      .join('')
    return (
      '<liquid-glass-stage src="./background.png"' +
      attributes +
      '>\n  ' +
      children.map(cleanupCode).join('\n  ') +
      '\n</liquid-glass-stage>'
    )
  }
  const refresh = setup(
    'basic',
    makeSource,
    () => {
      reset()
      scene.querySelector('liquid-switch').checked = true
    },
    true,
  )
  function apply() {
    for (let i = 1; i < 3; i++) {
      const node = i === 1 ? scene : ctrl
      for (const [key, , js] of settings) {
        if (remembered[i][js] === undefined) node.removeAttribute(key)
        else node.setAttribute(key, remembered[i][js])
      }
    }
    tabs.forEach((b, i) => {
      b.classList.toggle('sel', i === active)
      b.setAttribute('aria-pressed', i === active)
    })
    $('.hint').textContent = [
      '未设置时，滑块位置参考按钮的内置值。调整后，其他示例也会继承全局设置。',
      '仅作用于上方预览区，离开此场景后不影响其他示例。',
      '仅作用于上方的「收藏」按钮，开关和面板继续继承。',
    ][active]
    params.forEach((row, i) => {
      const [key, , js, , , unit] = settings[i],
        v = remembered[active][js]
      const inherited =
        active === 2 ? (remembered[1][js] ?? globalValues[js]) : active === 1 ? globalValues[js] : undefined
      const slider = row.querySelector('liquid-slider')
      const next = v ?? inherited ?? localRows.button[i]
      if (slider.value !== next) slider.value = next
      slider.setAttribute(
        'aria-valuetext',
        v == null && inherited == null && active !== 2
          ? '各自默认，滑块起点参考按钮值 ' + next + unit
          : next + unit,
      )
      row.querySelector('output').textContent =
        v != null || inherited != null || active === 2 ? next + unit : '各自默认'
      row.querySelector('button').textContent = active === 0 ? '清除' : '继承'
      row.querySelector('button').disabled = v === undefined
      row
        .querySelector('button')
        .setAttribute('aria-label', row.querySelector('button').textContent + settings[i][1])
    })
    $('.readings').innerHTML = table(
      ['配置来源', '模糊', '折射', '高光', '厚度'],
      children.map((el, i) => [
        ['按钮', '开关', '面板'][i],
        ...settings.map(([key, , prop], n) => {
          const sources = [
            [el.getAttribute(key), '组件'],
            [scene.getAttribute(key), '场景'],
            [globalValues[prop], '全局'],
            [Object.values(localRows)[i][n], '内置'],
          ]
          const [value, from] = sources.find(([v]) => v != null)
          return value + '<small>' + from + '</small>'
        }),
      ]),
    )
    refresh()
  }
  function reset() {
    for (const layer of remembered) for (const key of Object.keys(layer)) delete layer[key]
    LiquidGlass.reset()
    apply()
  }
  $('.clearAll').onclick = reset
  tabs.forEach(
    (b, i) =>
      (b.onclick = () => {
        active = i
        apply()
      }),
  )
  params.forEach((row, i) => {
    const js = settings[i][2]
    function set(v) {
      if (v == null) delete remembered[active][js]
      else remembered[active][js] = v
      if (active === 0) LiquidGlass.configure({ [js]: v })
      apply()
    }
    row.querySelector('liquid-slider').oninput = (e) => set(+e.target.value)
    row.querySelector('button').onclick = () => set(null)
  })
  scene.addEventListener('input', refresh)
  ctrl.onclick = () => feedback('已点击收藏')
  apply()
}
function render(k) {
  page = k
  document.querySelector('article').dataset.page = k
  watchGrid.disconnect()
  $('article').onclick = null
  if (k === 'config') configPage()
  else basicPage(k)
  mountAdjusters()
  $$('.links a').forEach((a) =>
    a.classList.toggle('on', k === 'config' ? a.hash === '#config' : a.hash === '#button'),
  )
  $$('aside a,.quick a').forEach((a) => a.classList.toggle('active', a.hash === '#' + k))
  $('.toc').innerHTML =
    '<strong>本页目录</strong>' +
    $$('article h2')
      .map((h) => '<a href="#' + k + '/' + h.id + '">' + h.textContent + '</a>')
      .join('')
}

function mark() {
  const headings = $$('h2')
  const current = headings.filter((h) => h.getBoundingClientRect().top < 130).pop() || headings[0]
  $$('.toc a').forEach((a) => a.classList.toggle('active', a.hash === '#' + page + '/' + current.id))
}
function go(hash) {
  const [name, target] = hash.slice(1).split('/')
  const k = Object.hasOwn(pages, name) ? name : 'config'
  if (k !== page) render(k)
  $('aside').classList.remove('show')
  $('dialog').close()
  if (target && document.getElementById(target)) document.getElementById(target).scrollIntoView()
  else window.scrollTo(0, 0)
  mark()
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]')
  if (!a) return
  e.preventDefault()
  try {
    history.pushState(null, '', a.hash)
  } catch {}
  go(a.hash)
})
window.addEventListener('popstate', () => go(location.hash))
window.addEventListener('scroll', mark, { passive: true })
$('.mobile').onclick = () => $('aside').classList.toggle('show')
$('#theme').onclick = () => {
  const dark = document.documentElement.toggleAttribute('data-dark')
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon')
  mountAdjusters()
}
const dialog = $('dialog'),
  query = $('dialog input')
query.oninput = () => {
  const q = query.value.trim().toLowerCase()
  $('#results').innerHTML =
    Object.keys(pages)
      .filter((k) => JSON.stringify([pages[k], apiRows[k], settings]).toLowerCase().includes(q))
      .map(link)
      .join('') || '<p>没有匹配的组件</p>'
}
$('#find').onclick = () => {
  dialog.showModal()
  query.value = ''
  query.oninput()
  query.focus()
}
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    $('#find').click()
  }
  if (e.key === 'Enter' && e.target === query) {
    e.preventDefault()
    $('#results a')?.click()
  }
})
go(location.hash)
