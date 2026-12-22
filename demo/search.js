const $ = selector => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const album = $('#album')
const search = $('liquid-search')
const detail = $('#detail')
const back = $('#back')
const photos = [...document.querySelectorAll('.photos button')]
const cover = photos[3].querySelector('img')
const items = photos.map((photo, index) => {
  const image = photo.querySelector('img')
  return {
    value: String(index),
    label: image.alt,
    description: photo.dataset.title,
    image: image.src,
    keywords: [photo.dataset.title, ...photo.dataset.keywords.split(' ')],
  }
})

// Model a second source locally so the offline demo can cancel a pending read.
function findNotes(query, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      resolve(photos.flatMap((photo, i) => {
        const note = photo.dataset.note
        return note.includes(query) ? [{
          ...items[i], label: items[i].label + ' · 手记', description: note,
        }] : []
      }))
    }, 180)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason)
    }, { once: true })
  })
}

search.layers = [
  { value: 'mountains', label: '山景', items: items.slice(0, 2) },
  { value: 'lakes', label: '湖泊', items: [items[2]] },
  { value: 'sky', label: '夜空', items: [items[3]] },
  { value: 'notes', label: '手记', search: findNotes },
]

function backdrop(image) {
  stage.style.backgroundImage = 'url("' + image.src + '")'
}
stage.source = cover
backdrop(cover)

let origin
let transition
function showPhoto(photo, trigger) {
  if (transition || album.hidden) return
  origin = trigger
  const image = photo.querySelector('img')
  $('#title').textContent = photo.dataset.title
  $('#detail h1').textContent = image.alt
  $('#note').textContent = photo.dataset.note
  turn(image, true)
}

function restoreFocus() {
  if (origin === search) search.show()
  else origin.focus({ preventScroll: true })
}

function turn(image, forward) {
  if (transition) return
  const controller = new AbortController()
  transition = controller
  const accepted = stage.sweepTo(image, {
    from: forward ? album : detail,
    to: forward ? detail : album,
    direction: forward ? 'left' : 'right',
    signal: controller.signal,
    onCancel() {
      transition = undefined
      if (forward) restoreFocus()
      else back.focus({ preventScroll: true })
    },
    onChange() {
      transition = undefined
      backdrop(image)
      if (forward) back.focus({ preventScroll: true })
      else restoreFocus()
    },
  })
  if (!accepted) transition = undefined
}

photos.forEach(photo => { photo.onclick = () => showPhoto(photo, photo) })
search.addEventListener('liquid-pick', event => showPhoto(photos[Number(event.detail.item.value)], search))
back.onclick = () => turn(cover, false)
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.isComposing || e.key !== 'Escape' || e.repeat) return
  if (transition && !album.hidden) transition.abort()
  else if (!detail.hidden) turn(cover, false)
})
