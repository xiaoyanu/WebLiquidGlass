customElements.whenDefined('liquid-glass-stage').then(() => {
  const $ = selector => document.querySelector(selector)
  const stage = $('liquid-glass-stage')
  const stack = $('liquid-toaster')
  const photos = [...document.querySelectorAll('img[data-title]')]
  let current = photos[0]

  async function select(photo) {
    current = photo
    try {
      await photo.decode()
    } catch {
      if (photo === current) stack.show('照片载入失败', { type: 'error', description: photo.alt })
      return
    }
    if (photo !== current) return
    const preview = document.createElement('canvas')
    preview.width = photo.naturalWidth
    preview.height = photo.naturalHeight
    const ctx = preview.getContext('2d', { alpha: false })
    ctx.drawImage(photo, 0, 0)
    const shade = ctx.createLinearGradient(0, 0, 0, preview.height)
    shade.addColorStop(0, '#08172c65')
    shade.addColorStop(.34, '#08172c00')
    shade.addColorStop(.64, '#08172c21')
    shade.addColorStop(1, '#041425c7')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, preview.width, preview.height)
    $('#backdrop').src = photo.src
    stage.source = preview
    $('#name').textContent = photo.alt
    $('h1').textContent = photo.dataset.title
  }

  function send() {
    const index = photos.indexOf(current)
    for (let offset = 3; offset > 0; offset--) {
      const photo = photos[(index + offset) % photos.length]
      const item = stack.show('相册推荐', {
        description: photo.alt, duration: 0,
        action: { label: '查看', onAction: () => select(photo) },
      })
      const thumb = document.createElement('img')
      thumb.slot = 'icon'
      thumb.src = photo.src
      thumb.alt = ''
      item.append(thumb)
    }
  }

  // Sample five horizontal bands of the original photo, without the preview shading.
  async function palette(photo, fail) {
    await new Promise(resolve => setTimeout(resolve, 1050))
    if (fail) throw Error('模拟失败')
    await photo.decode()
    const sample = document.createElement('canvas')
    sample.width = 1
    sample.height = 5
    const ctx = sample.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(photo, 0, 0, 1, 5)
    const pixels = ctx.getImageData(0, 0, 1, 5).data
    return [0, 4, 8, 12, 16].map(i => 'rgb(' + pixels.slice(i, i + 3).join(',') + ')')
  }

  function extract(fail) {
    const photo = current
    const item = stack.promise(palette(photo, fail), {
      loading: '正在提取色板',
      description: photo.alt,
      success(colors) {
        const strip = document.createElement('span')
        strip.className = 'swatches'
        for (const color of colors) {
          const swatch = document.createElement('i')
          swatch.style.background = color
          swatch.title = color
          strip.append(swatch)
        }
        item.querySelector('[slot=description]').append(strip)
        return '色板已生成'
      },
      error: fail ? '提取失败（模拟）' : '无法读取照片',
    })
  }

  $('liquid-switch').addEventListener('change', e => { stack.ripple = e.target.checked })
  $('#send').addEventListener('click', send)
  $('#palette').addEventListener('click', () => extract(false))
  $('#fail').addEventListener('click', () => extract(true))
  select(current)
  send()
})
