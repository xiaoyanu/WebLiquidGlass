const $ = selector => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const gallery = $('#gallery')
const carousel = $('liquid-carousel')
const detail = $('#detail')
const notes = $('liquid-accordion')
const back = $('#back')
const edge = $('#edge')
const photos = [...document.querySelectorAll('.photo')]
const cover = photos[3].querySelector('img')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let turning = false
let cancelSweep = () => {}

function still(image) {
  stage.source = image
  // Keep the photo visible if the browser cannot create a WebGL2 context.
  stage.style.backgroundImage = 'url("' + image.src + '")'
}

// Only the two photos go into the dynamic background. The existing WebGL2
// lens supplies the moving refractive edge, on the same stage as the controls.
function sweep(from, to, forward, swap) {
  const width = stage.clientWidth
  const height = stage.clientHeight
  const scale = Math.min(1, 1440 / Math.max(width, height))
  const image = document.createElement('canvas')
  image.width = Math.round(width * scale)
  image.height = Math.round(height * scale)
  const ctx = image.getContext('2d')
  function coverFrame(photo) {
    const zoom = Math.max(image.width / photo.naturalWidth, image.height / photo.naturalHeight)
    const w = zoom * photo.naturalWidth
    const h = zoom * photo.naturalHeight
    ctx.drawImage(photo, (image.width - w) / 2, (image.height - h) / 2, w, h)
  }
  coverFrame(from)
  const leaving = forward ? gallery : detail
  const arriving = forward ? detail : gallery
  const sign = forward ? 1 : -1
  const exit = leaving.animate({ opacity: [1, 0], translate: ['0', sign * 18 + 'px'] },
    { duration: 155, fill: 'forwards' })
  leaving.inert = true
  edge.hidden = false
  stage.source = image
  const start = performance.now()
  let swapped = false
  let cancelled = false
  let frameId = 0
  let arrival
  cancelSweep = () => {
    cancelled = true
    cancelAnimationFrame(frameId)
    exit.cancel()
    arrival?.cancel()
    edge.hidden = true
    leaving.inert = false
    turning = false
    cancelSweep = () => {}
  }
  function frame(now) {
    if (cancelled) return
    const t = Math.min(1, Math.max(0, (now - start) / 640))
    const progress = t * t * (3 - 2 * t)
    const x = (width + 150) * progress - 75
    edge.style.translate = (forward ? x - width - 200 : width - x) + 'px'
    ctx.save()
    ctx.beginPath()
    ctx.rect(forward ? 0 : image.width, 0, sign * x * scale, image.height)
    ctx.clip()
    coverFrame(to)
    ctx.restore()
    stage.invalidate()
    const done = t === 1 || reduced.matches || stage.clientWidth !== width
    if (!swapped && (t >= .48 || done)) {
      swapped = true
      swap()
      exit.cancel()
      if (!done) arrival = arriving.animate({ opacity: [0, 1] }, { duration: 300, easing: 'ease-out' })
    }
    if (!done) {
      frameId = requestAnimationFrame(frame)
      return
    }
    edge.hidden = true
    still(to)
    turning = false
    cancelSweep = () => {}
  }
  frame(start)
}

function turn(forward) {
  if (forward === gallery.hidden) return
  if (turning) cancelSweep()
  const photo = photos[carousel.index]
  const img = photo.querySelector('img')
  const from = forward ? cover : img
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
  const canvas = stage.shadowRoot?.querySelector('canvas')
  const webgl = canvas?.getContext('webgl2')
  if (reduced.matches || !webgl || !from.naturalWidth || !to.naturalWidth) {
    swap()
    still(to)
    return
  }
  turning = true
  sweep(from, to, forward, swap)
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
  if (event.key !== 'Escape' || event.defaultPrevented || detail.hidden) return
  if (notes.value) notes.value = ''
  else turn(false)
})
still(cover)
