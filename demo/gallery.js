const $ = selector => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const gallery = $('#gallery')
const carousel = $('liquid-carousel')
const detail = $('#detail')
const notes = $('liquid-accordion')
const back = $('#back')
const photos = [...document.querySelectorAll('.photo')]
const cover = photos[3].querySelector('img')
let transition

function still(image) {
  if (stage.source !== image) stage.source = image
  // Keep the photo visible if the browser cannot create a WebGL2 context.
  stage.style.backgroundImage = 'url("' + image.src + '")'
}

// Fade the stage against its identical CSS photo, so the glass disappears
// with the controls. Then reveal the new texture over the previous photo.
function sweep(to, forward, swap) {
  const leaving = forward ? gallery : detail
  const arriving = forward ? detail : gallery
  const controller = new AbortController()
  let completed = false
  controller.signal.addEventListener('abort', () => {
    if (transition?.controller !== controller) return
    transition = undefined
    const selected = photos[carousel.index]
    selected.focus({ preventScroll: true })
    queueMicrotask(() => selected.focus({ preventScroll: true }))
  }, { once: true })
  const accepted = stage.sweepTo(to, {
    from: leaving,
    to: arriving,
    direction: forward ? 'left' : 'right',
    signal: controller.signal,
    onChange() {
      completed = true
      transition = undefined
      stage.style.backgroundImage = 'url("' + to.src + '")'
      swap()
    },
  })
  if (accepted && !completed) transition = { forward, controller }
  return accepted
}

function turn(forward) {
  if (transition || forward === gallery.hidden) return
  const photo = photos[carousel.index]
  const img = photo.querySelector('img')
  const to = forward ? img : cover
  const swap = () => {
    gallery.hidden = forward
    detail.hidden = !forward
    gallery.inert = forward
    detail.inert = !forward
    if (forward) {
      $('#title').textContent = photo.dataset.title
      $('#name').textContent = img.alt
      $('#note').textContent = photo.dataset.note
      $('#size').textContent = `JPEG　${img.naturalWidth} × ${img.naturalHeight} px`
      $('#download').href = img.src
      $('#download').download = img.alt + '.jpg'
      notes.value = ''
      back.focus({ preventScroll: true })
    } else {
      photo.focus({ preventScroll: true })
    }
  }
  sweep(to, forward, swap)
}

photos.forEach((button, i) => {
  button.onclick = () => {
    if (carousel.index === i) turn(true)
  }
})
back.onclick = () => turn(false)
carousel.addEventListener('change', () => {
  $('#number').textContent = String(carousel.index + 1).padStart(2, '0')
})
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  if (transition?.forward) return transition.controller.abort()
  if (detail.hidden) return
  if (notes.value) notes.value = ''
  else turn(false)
})
still(cover)
