customElements.whenDefined('liquid-glass-stage').then(() => {
  const $ = selector => document.querySelector(selector)
  const stage = $('#scene')
  const places = $('#places')
  const mode = $('#mode')
  const photos = [...document.querySelectorAll('.entry section')]
  const notes = [
    '等两只木船错身，再把快门按下。近处船尾留下的水纹，正好指向山谷的缺口。',
    '太阳落到云海背后，雪峰还亮着。把曝光留给山尖，前景的岩石自然沉入阴影。',
    '我沿着公路往回走了几步，让弯道从画面右下角切入。雾散了一瞬，露出一小段山脊。',
    '把相机架在雪地上，等绿色光带越过树梢。山脚留一点暗影，天空的紫色就更明显了。',
  ]
  const texture = document.createElement('canvas')
  const ctx = texture.getContext('2d')
  const samples = document.createElement('canvas')
  samples.width = 5
  samples.height = 1
  const palette = samples.getContext('2d', { willReadFrequently: true })
  let active

  function displayPhoto(photo) {
    const image = photo.querySelector('img')
    if (active !== photo || !image.naturalWidth) return
    const { naturalWidth: w, naturalHeight: h } = image
    texture.width = Math.min(w, 1600)
    texture.height = Math.round(texture.width * h / w)
    ctx.drawImage(image, 0, 0, texture.width, texture.height)
    // Bake the same shade into the WebGL source and the CSS fallback.
    const shade = ctx.createLinearGradient(0, 0, 0, texture.height)
    shade.addColorStop(0, '#06182785')
    shade.addColorStop(.32, '#06182708')
    shade.addColorStop(.74, '#04182785')
    shade.addColorStop(1, '#041827c9')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, texture.width, texture.height)
    stage.style.backgroundImage = 'linear-gradient(#06182785,#06182708 32%,#04182785 74%,#041827c9),url("' + image.src + '")'
    if (stage.source === texture) stage.invalidate()
    else stage.source = texture
    palette.imageSmoothingQuality = 'high'
    palette.drawImage(image, 0, 0, 5, 1)
    const pixels = palette.getImageData(0, 0, 5, 1).data
    $('#colors').replaceChildren(...Array.from({ length: 5 }, (_, i) => {
      const color = '#' + Array.from(pixels.slice(i * 4, i * 4 + 3), n => n.toString(16).padStart(2, '0')).join('')
      const swatch = document.createElement('li')
      swatch.style.setProperty('--swatch', color)
      swatch.textContent = color.toUpperCase()
      return swatch
    }))
  }

  function render() {
    const photo = photos.find(section => section.id === places.value)
    if (photo === active) return
    active = photo
    const index = photos.indexOf(photo)
    $('#number').textContent = String(index + 1).padStart(2, '0')
    $('#notes').textContent = notes[index]
    $('#overview').textContent = photo.querySelector('img').alt + '。'
    $('#colors').replaceChildren()
    document.title = photo.querySelector('h1').textContent + ' · 山野图鉴 · Step 26'
    displayPhoto(photo)
  }

  // Only intentional navigation adds history. A restored entry updates both
  // controls silently. The hash also works when this file is opened offline.
  function visit(control) {
    render()
    const hash = '#/' + places.value + '/' + mode.value
    if (hash === location.hash) return
    try {
      history.pushState({ atlasFocus: control.id }, '', hash)
    } catch {
      location.hash = hash
    }
  }
  function restore(focus) {
    const [, place, view] = location.hash.split('/')
    places.value = photos.some(photo => photo.id === place) ? place : 'lake'
    mode.value = [...mode.children].some(item => item.value === view) ? view : 'overview'
    render()
    if (!focus) return
    const target = history.state?.atlasFocus
    const button = target === 'prev' || target === 'next' ? document.getElementById(target) : null
    const group = target === 'mode' ? mode : places
    const control = button ?? group.querySelector('[tabindex="0"]')
    control.focus({ preventScroll: true })
  }
  for (const photo of photos) photo.querySelector('img').onload = () => displayPhoto(photo)
  for (const group of [mode, places]) group.onchange = () => visit(group)
  for (const [i, button] of [...document.querySelectorAll('.arrows liquid-button')].entries()) {
    button.onclick = () => {
      places.value = photos[(photos.indexOf(active) + (i ? 1 : -1) + photos.length) % photos.length].id
      visit(button)
    }
  }
  window.addEventListener('popstate', () => restore(true))
  window.addEventListener('hashchange', () => restore(false))
  restore(false)
})
