const $ = selector => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const controls = document.querySelectorAll('liquid-glass[card]')
const photos = [...document.querySelectorAll('nav img')]
const photoMenu = $('#photo-menu')
const photoActions = photos.map((photo, index) => {
  const action = document.createElement('button')
  action.type = 'button'
  action.textContent = photo.alt
  action.dataset.shortcut = String(index + 1)
  action.setAttribute('aria-keyshortcuts', action.dataset.shortcut)
  action.onclick = () => photo.parentElement.click()
  photoMenu.append(action)
  return action
})
photoMenu.addEventListener('keydown', event => {
  if (!photoMenu.open || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
  const action = photoActions.find(item => item.dataset.shortcut === event.key)
  if (action) {
    event.preventDefault()
    action.click()
  }
})
const formats = document.querySelectorAll('header liquid-menu > button:not([slot])')
const guides = document.querySelectorAll('#adjust [slot=palette]')
const source = document.createElement('canvas')
source.setAttribute('aria-hidden', 'true')
stage.prepend(source) // Also visible behind the stage when WebGL2 isn't available.
const original = { turns: 0, mirror: false, zoom: 100 }
const edits = [original]
let cursor = 0
let image
let format = 'JPG'

function draw() {
  if (!image?.naturalWidth) return
  const { turns, mirror, zoom } = edits[cursor]
  const w = image.naturalWidth
  const h = image.naturalHeight
  // Start from the original at every edit. The same centred crop feeds the
  // glass, fallback and download, independent of the device pixel ratio.
  const ratio = stage.clientWidth / stage.clientHeight
  const width = Math.min(turns % 2 ? h : w, (turns % 2 ? w : h) * ratio) * 100 / zoom
  source.width = Math.round(width)
  source.height = Math.round(width / ratio)
  const ctx = source.getContext('2d')
  ctx.translate(source.width / 2, source.height / 2)
  ctx.scale(mirror ? -1 : 1, 1)
  ctx.rotate(turns * Math.PI / 2)
  ctx.drawImage(image, -w / 2, -h / 2)
  if (stage.source !== source) stage.source = source
  else stage.invalidate()
  $('#dimensions').textContent = `${source.width} × ${source.height} px`
  $('#scale').textContent = zoom + '%'
  $('#plus').disabled = zoom >= 250
  $('#minus').disabled = zoom <= 100
  $('#undo').disabled = cursor === 0
  $('#redo').disabled = cursor === edits.length - 1
  $('#reset').disabled = turns === 0 && !mirror && zoom === 100
  $('#mirror').setAttribute('aria-pressed', String(mirror))
}

async function choose(photo) {
  image = photo
  for (const control of controls) control.inert = true
  try {
    await photo.decode()
  } catch {
    if (image === photo) $('#dimensions').textContent = '照片载入失败，请切换照片'
    return
  }
  if (image !== photo) return
  for (const [index, item] of photos.entries()) {
    item.parentElement.setAttribute('aria-current', String(photo === item))
    photoActions[index].setAttribute('aria-current', String(photo === item))
  }
  $('h1').textContent = photo.alt
  edits.length = 1
  cursor = 0
  draw()
  for (const control of controls) control.inert = false
}

function edit(patch) {
  const next = { ...edits[cursor], ...patch }
  edits.splice(cursor + 1, edits.length, next)
  cursor++
  draw()
}

function rotate(direction) {
  const { turns, mirror } = edits[cursor]
  edit({ turns: (turns + 4 + (mirror ? -direction : direction)) % 4 })
}
$('#rotate').onclick = () => rotate(1)
$('#left').onclick = () => rotate(-1)
$('#vertical').onclick = () => {
  const { turns, mirror } = edits[cursor]
  edit({ turns: (turns + 2) % 4, mirror: !mirror })
}
$('#mirror').onclick = () => edit({ mirror: !edits[cursor].mirror })
$('#reset').onclick = () => edit(original)
$('#undo').onclick = () => { cursor--; draw() }
$('#redo').onclick = () => { cursor++; draw() }
$('#plus').onclick = () => edit({ zoom: edits[cursor].zoom + 25 })
$('#minus').onclick = () => edit({ zoom: edits[cursor].zoom - 25 })
$('#scale').onclick = () => { if (edits[cursor].zoom !== 100) edit({ zoom: 100 }) }
for (const photo of photos) photo.parentElement.onclick = () => {
  if (photo !== image) choose(photo)
}
for (const item of formats) item.onclick = () => {
  format = item.textContent
  for (const option of formats) option.setAttribute('aria-current', String(option === item))
  $('#download span').textContent = '导出 ' + format
}
for (const item of guides) item.onclick = () => {
  for (const choice of guides) choice.setAttribute('aria-checked', String(choice === item))
  const lines = item.querySelector('path')
  $('#guides').toggleAttribute('hidden', !lines)
  if (lines) $('#guides path').setAttribute('d', lines.getAttribute('d'))
}
$('#download').onclick = () => {
  const name = image.alt + '.' + format.toLowerCase()
  source.toBlob(blob => {
    if (!blob) {
      $('#dimensions').textContent = '导出失败，请重试'
      return
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }, format === 'PNG' ? 'image/png' : 'image/jpeg', 0.95)
}
new ResizeObserver(draw).observe(stage)
choose(photos[0])
