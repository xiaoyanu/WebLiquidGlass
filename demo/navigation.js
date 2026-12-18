const $ = (selector) => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const bar = $('liquid-tab-bar')
const photos = [...document.querySelectorAll('#strip img')]
const saved = new Set()
const recent = new Set()
const dialog = $('dialog')
const query = $('input')
const save = $('#save')

stage.addEventListener('liquid-error', (event) => {
  const alert = $('[role=alert]')
  alert.hidden = false
  alert.textContent = event.detail.message
})

function updateSave() {
  const active = saved.has(stage.source)
  save.setAttribute('aria-pressed', String(active))
  save.querySelector('span').textContent = active ? '已收藏' : '收藏照片'
}

function showPanel() {
  const selected = bar.value
  for (const panel of document.querySelectorAll('[role=tabpanel]')) {
    panel.hidden = panel.id !== selected
  }
  save.hidden = selected !== 'featured'
  if (selected === 'saved') {
    fill($('#saved .photos'), [...saved].reverse())
    $('#saved p').hidden = saved.size > 0
  }
  if (selected === 'recent') fill($('#recent .photos'), [...recent].reverse())
}

function openPhoto(photo) {
  if (dialog.open) dialog.close()
  recent.delete(photo)
  recent.add(photo)
  stage.source = photo
  $('h1').textContent = photo.dataset.title
  $('#caption').textContent = photo.alt
  for (const image of photos) {
    image.parentElement.setAttribute('aria-pressed', String(image === photo))
  }
  updateSave()
  if (bar.value !== 'featured') {
    bar.value = 'featured'
    showPanel()
    $('#tab-featured').focus({ preventScroll: true })
  }
}

// Keep one set of source images. Thumbnails reuse the same decoded photos.
function fill(container, images) {
  container.replaceChildren()
  for (const image of images) {
    const card = document.createElement('button')
    const thumbnail = image.cloneNode()
    thumbnail.alt = ''
    const name = document.createElement('span')
    name.textContent = image.alt
    card.append(thumbnail, name)
    card.onclick = () => openPhoto(image)
    container.append(card)
  }
}

for (const photo of photos) {
  const button = document.createElement('button')
  photo.replaceWith(button)
  button.append(photo)
  button.onclick = () => openPhoto(photo)
}
save.onclick = () => {
  if (saved.has(stage.source)) saved.delete(stage.source)
  else saved.add(stage.source)
  updateSave()
}
bar.onchange = showPanel
fill($('#library .photos'), photos)
openPhoto(photos[0])

function search() {
  const term = query.value.trim().toLowerCase()
  const results = photos.filter((photo) =>
    [photo.alt, photo.dataset.title, photo.dataset.keywords].some((text) =>
      text.toLowerCase().includes(term),
    ),
  )
  fill($('dialog .photos'), results)
  $('dialog p').hidden = results.length > 0
}
query.oninput = search
query.onkeydown = (event) => {
  if (event.key !== 'Enter' || event.isComposing) return
  event.preventDefault()
  $('dialog .photos button')?.click()
}
$('#search').onclick = () => {
  query.value = ''
  search()
  dialog.showModal()
}
