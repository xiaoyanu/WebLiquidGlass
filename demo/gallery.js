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
const canvas = stage.shadowRoot.querySelector('canvas')
let transition

function still(image) {
  if (stage.source !== image) stage.source = image
  // Keep the photo visible if the browser cannot create a WebGL2 context.
  stage.style.backgroundImage = 'url("' + image.src + '")'
}

// Fade the stage against its identical CSS photo, so the glass disappears
// with the controls. Then reveal the new texture over the previous photo.
function sweep(to, forward, swap) {
  const width = stage.clientWidth
  const height = stage.clientHeight
  const from = stage.source
  const leaving = forward ? gallery : detail
  const arriving = forward ? detail : gallery
  const timing = { duration: 155, fill: 'forwards' }
  const opacity = +getComputedStyle(leaving).opacity
  const exit = leaving.animate({ opacity: [opacity, 0] }, timing)
  const fade = canvas.animate({ opacity: [opacity, 0] }, timing)
  leaving.inert = true
  edge.hidden = false
  // Start and finish outside the stage so the rim enters and leaves cleanly.
  const margin = 75
  const edgeWidth = edge.offsetWidth
  const startX = forward ? -edgeWidth - margin : width + margin
  const endX = forward ? width - edgeWidth + margin : -margin
  edge.style.translate = startX + 'px'
  let motion
  let frameId = 0
  function finish(cancel = false) {
    cancelAnimationFrame(frameId)
    transition = undefined
    edge.hidden = true
    motion?.cancel()
    canvas.style.clipPath = ''
    leaving.style.visibility = ''
    exit.cancel()
    fade.cancel()
    if (cancel) {
      still(from)
      leaving.inert = false
      photos[carousel.index].focus({ preventScroll: true })
      return
    }
    still(to)
    swap()
    if (!reduced.matches) {
      const enter = { duration: 200, easing: 'ease-out' }
      arriving.animate({ opacity: [0, 1] }, enter)
      canvas.animate({ opacity: [0, 1] }, enter)
    }
  }
  transition = { forward, finish }
  function frame() {
    if (reduced.matches || stage.clientWidth !== width || stage.clientHeight !== height) return finish()
    if (!motion && exit.playState === 'finished') {
      leaving.style.visibility = 'hidden'
      if (stage.source !== to) stage.source = to
      fade.cancel()
      motion = edge.animate({ translate: [startX + 'px', endX + 'px'] },
        { duration: 360, easing: 'cubic-bezier(.333333,0,.666667,1)', fill: 'both' })
    }
    if (motion) {
      if (motion.playState === 'finished') return finish()
      // Read the very same animated rectangle as the WebGL stage. A DOM
      // mutation alone would only schedule a draw for the following frame.
      const rect = edge.getBoundingClientRect()
      const bounds = stage.getBoundingClientRect()
      const inset = Math.max(0, forward ? bounds.right - rect.right : rect.left - bounds.left) + 'px'
      canvas.style.clipPath = forward ? 'inset(0 ' + inset + ' 0 0)' : 'inset(0 0 0 ' + inset + ')'
      edge.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }
    frameId = requestAnimationFrame(frame)
  }
  frameId = requestAnimationFrame(frame)
}

function turn(forward) {
  if (transition || forward === gallery.hidden) return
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
  const webgl = canvas?.getContext('webgl2')
  if (reduced.matches || !webgl || webgl.isContextLost() || !from.naturalWidth || !to.naturalWidth) {
    swap()
    still(to)
    return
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
  if (transition?.forward) return transition.finish(true)
  if (detail.hidden) return
  if (notes.value) notes.value = ''
  else turn(false)
})
still(cover)
