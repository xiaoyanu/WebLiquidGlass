customElements.whenDefined('liquid-glass-stage').then(() => {
  const $ = selector => document.querySelector(selector)
  const stage = $('liquid-glass-stage')
  const photos = [...document.querySelectorAll('nav button')]
  const save = $('liquid-action-button')
  const slide = $('liquid-slide-confirm')
  const format = $('#format')
  const size = $('#size')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const storageKey = item => 'glass.favourite.' + item.dataset.title
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  let current
  let selection = 0
  let request = 0

  function showFavourite(item, saved) {
    item.toggleAttribute('data-saved', saved)
    item.setAttribute('aria-label', item.querySelector('img').alt + (saved ? '，已收藏' : ''))
    if (item === current) {
      save.setAttribute('aria-pressed', String(saved))
      save.querySelector('span').textContent = saved ? '取消收藏' : '收藏'
    }
  }

  // A short wait makes the pending phase visible even for a local write.
  // Only the current action can emit change, including after leaving and returning.
  save.action = () => {
    const remove = current.hasAttribute('data-saved')
    save.setAttribute('pending-label', remove ? '移除中' : '收藏中')
    save.setAttribute('success-label', remove ? '已移除' : '已收藏')
    return wait(420)
  }
  save.addEventListener('change', () => {
    const saved = !current.hasAttribute('data-saved')
    showFavourite(current, saved)
    try {
      if (saved) localStorage.setItem(storageKey(current), '1')
      else localStorage.removeItem(storageKey(current))
    } catch {
      $('small').textContent = '存储不可用，收藏仅本页有效'
    }
  })

  function dimensions(photo) {
    const w = photo.naturalWidth
    const h = photo.naturalHeight
    const scale = size.value === 'original' ? 1 : Math.min(1, Number(size.value) / Math.max(w, h))
    return [Math.round(w * scale), Math.round(h * scale)]
  }

  function settingsChanged() {
    request++
    slide.reset()
    if (!slide.disabled) $('#dimensions').textContent = dimensions(current.querySelector('img')).join(' × ') + ' px'
  }
  format.addEventListener('change', settingsChanged)
  size.addEventListener('change', settingsChanged)

  function encode(photo, width, height, ext) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { alpha: false })
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(photo, 0, 0, width, height)
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('编码失败')),
        ext === 'png' ? 'image/png' : 'image/jpeg', .93)
    })
  }

  slide.action = async () => {
    const id = ++request
    const photo = current.querySelector('img')
    const ext = format.value
    const [width, height] = dimensions(photo)
    const original = size.value === 'original' && ext === 'jpg'
    const [blob] = await Promise.all([original ? null : encode(photo, width, height, ext), wait(520)])
    if (id !== request || slide.state !== 'pending' || !slide.isConnected) return
    const link = document.createElement('a')
    link.download = `${photo.alt}-${width}x${height}.${ext}`
    link.href = blob ? URL.createObjectURL(blob) : photo.src
    link.click()
    if (blob) setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }

  // Shade a separate preview. Exports always read the original image.
  function paint(photo) {
    const preview = document.createElement('canvas')
    preview.width = photo.naturalWidth
    preview.height = photo.naturalHeight
    const ctx = preview.getContext('2d', { alpha: false })
    ctx.drawImage(photo, 0, 0)
    const shade = ctx.createLinearGradient(0, 0, 0, preview.height)
    shade.addColorStop(0, '#04172d50')
    shade.addColorStop(.37, '#04172d00')
    shade.addColorStop(.64, '#04172d20')
    shade.addColorStop(1, '#03152dc4')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, preview.width, preview.height)
    $('#backdrop').src = photo.src
    stage.source = preview
  }

  async function select(item) {
    if (item === current && !slide.disabled) return
    const id = ++selection
    const photo = item.querySelector('img')
    current = item
    slide.disabled = true
    settingsChanged()
    save.reset()
    showFavourite(item, item.hasAttribute('data-saved'))
    for (const button of photos) button.removeAttribute('aria-current')
    item.setAttribute('aria-current', 'true')
    $('#index').textContent = String(photos.indexOf(item) + 1).padStart(2, '0')
    $('#name').textContent = photo.alt
    $('h1').textContent = item.dataset.title
    $('#dimensions').textContent = ''
    try {
      await photo.decode()
    } catch {
      if (selection === id) $('#dimensions').textContent = '照片载入失败'
      return
    }
    if (selection !== id) return
    paint(photo)
    if (!reduced.matches) $('h1').animate([{ opacity: .15, translate: '0 6px' }, { opacity: 1, translate: 'none' }],
      { duration: 300, easing: 'ease-out' })
    slide.disabled = false
    $('#dimensions').textContent = dimensions(photo).join(' × ') + ' px'
  }

  for (const item of photos) {
    item.addEventListener('click', () => select(item))
    try {
      showFavourite(item, localStorage.getItem(storageKey(item)) === '1')
    } catch {
      $('small').textContent = '存储不可用，收藏仅本页有效'
    }
  }
  select(photos[0])
})
