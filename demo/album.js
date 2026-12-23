customElements.whenDefined('liquid-carousel').then(() => {
  const $ = selector => document.querySelector(selector)
  const stage = $('liquid-glass-stage')
  const album = $('liquid-carousel')
  const gallery = $('#gallery')
  const detail = $('#detail')
  const question = $('#question')
  const originals = [...album.children]
  const backdrop = originals[2].querySelector('img')
  const pad = n => String(n).padStart(2, '0')
  const current = () => album.children[album.index]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let turning
  let opener

  const sample = document.createElement('canvas')
  sample.width = 1
  sample.height = 6
  const ctx = sample.getContext('2d')
  ctx.imageSmoothingQuality = 'high'

  function metadata(image) {
    if (!image.naturalWidth) return
    $('#size').textContent = 'JPEG　' + image.naturalWidth + ' × ' + image.naturalHeight + ' px'
    ctx.drawImage(image, 0, 0, 1, 6)
    const pixels = ctx.getImageData(0, 0, 1, 6).data
    $('#palette').replaceChildren(...Array.from({ length: 6 }, (_, i) => {
      const color = '#' + Array.from(pixels.slice(i * 4, i * 4 + 3), n => n.toString(16).padStart(2, '0')).join('')
      const swatch = document.createElement('i')
      swatch.style.background = color
      swatch.title = color
      swatch.setAttribute('aria-label', color)
      return swatch
    }))
  }

  function render() {
    const photo = current()
    $('#spread').hidden = !photo
    $('#empty').hidden = !!photo
    $('#index').textContent = pad(photo ? album.index + 1 : 0)
    $('#total').textContent = pad(album.children.length)
    $('#restore').hidden = album.children.length === originals.length
    if (!photo) return
    const img = photo.querySelector('img')
    $('h1').textContent = photo.dataset.title
    $('#name').textContent = img.alt
    $('#note').textContent = photo.dataset.note
    $('#size').textContent = ''
    $('#palette').replaceChildren()
    metadata(img)
    if (!reduced.matches)
      $('#heading').animate([{ opacity: .35, translate: '0 6px' }, { opacity: 1, translate: 'none' }],
        { duration: 260, easing: 'ease-out' })
  }

  function turn(forward, trigger) {
    if (turning || forward !== detail.hidden || question.open) return
    if (forward) {
      opener = trigger
      album.pause()
    }
    const target = forward ? current().querySelector('img') : backdrop
    $('#title').textContent = current().dataset.title
    const controller = turning = new AbortController()
    const accepted = stage.sweepTo(target, {
      from: forward ? gallery : detail,
      to: forward ? detail : gallery,
      direction: forward ? 'left' : 'right',
      signal: controller.signal,
      onCancel() {
        turning = undefined
        ;(forward ? opener : $('#back')).focus({ preventScroll: true })
      },
      onChange() {
        turning = undefined
        stage.style.backgroundImage = 'url("' + target.src + '")'
        ;(forward ? $('#back') : opener).focus({ preventScroll: true })
      },
    })
    if (!accepted) turning = undefined
  }

  for (const photo of originals) {
    const image = photo.querySelector('img')
    image.addEventListener('load', () => { if (photo === current()) metadata(image) })
    photo.addEventListener('click', () => { if (photo === current()) turn(true, photo) })
  }
  album.addEventListener('change', render)
  $('#view').addEventListener('click', () => turn(true, $('#view')))
  $('#back').addEventListener('click', () => turn(false))
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.key !== 'Escape' || question.open) return
    if (turning) turning.abort()
    else if (!detail.hidden) turn(false)
  })

  $('#remove').addEventListener('click', async () => {
    if (question.open || turning) return
    const resume = album.playing
    album.pause()
    const photo = current()
    const prompt = '移出「' + photo.querySelector('img').alt + '」？'
    $('#prompt').textContent = prompt
    question.setAttribute('aria-label', prompt)
    if (!await question.confirm()) {
      if (resume) album.play()
      return
    }
    const index = album.index
    photo.remove()
    album.index = Math.max(0, Math.min(index, album.children.length - 1))
    render()
    queueMicrotask(() => (current() ?? $('#recover')).focus({ preventScroll: true }))
  })

  function restore() {
    const photo = current() ?? originals[1]
    album.replaceChildren(...originals)
    album.index = originals.indexOf(photo)
    render()
    queueMicrotask(() => photo.focus({ preventScroll: true }))
  }
  $('#restore').addEventListener('click', restore)
  $('#recover').addEventListener('click', restore)
  stage.style.backgroundImage = 'url("' + backdrop.src + '")'
  stage.source = backdrop
  render()
})
