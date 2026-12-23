customElements.whenDefined('liquid-glass-stage').then(() => {
  const $ = selector => document.querySelector(selector)
  const stage = $('liquid-glass-stage')
  const plan = $('#plan')
  const date = $('liquid-date-reel')
  const place = $('#place')
  const photos = [...document.querySelectorAll('div[hidden] img')]
  const places = [...place.children].map(option => option.value)
  const presets = [...document.querySelectorAll('[data-preset]')]
  const pad = n => String(n).padStart(2, '0')
  const today = new Date()
  const initial = preset('tomorrow')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let selected
  let confirmed

  function preset(key) {
    const d = new Date(today)
    if (key === 'end') d.setMonth(d.getMonth() + 1, 0)
    else d.setDate(d.getDate() + (key === 'weekend' ? (6 - d.getDay() + 7) % 7 || 7 : 1))
    const time = { tomorrow: '07:30', weekend: '16:45', end: '18:00' }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + time[key]
  }

  async function scene() {
    const key = place.value
    if (key === selected) return
    selected = key
    const index = places.indexOf(key)
    const photo = photos[index]
    $('#index').textContent = pad(index + 1) + ' / ' + pad(photos.length)
    $('h1').textContent = key
    try { await photo.decode() } catch {
      if (key === selected) $('#message').textContent = '照片载入失败'
      return
    }
    if (key !== selected) return
    const preview = document.createElement('canvas')
    preview.width = photo.naturalWidth
    preview.height = photo.naturalHeight
    const ctx = preview.getContext('2d', { alpha: false })
    ctx.drawImage(photo, 0, 0)
    const shade = ctx.createLinearGradient(0, 0, 0, preview.height)
    shade.addColorStop(0, '#04192e62')
    shade.addColorStop(.32, '#04192e33')
    shade.addColorStop(1, '#0313299e')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, preview.width, preview.height)
    $('#backdrop').src = photo.src
    stage.source = preview
    if (!reduced.matches) $('h1').animate([{ opacity: .3, translate: '0 5px' }, { opacity: 1, translate: 'none' }],
      { duration: 280, easing: 'ease-out' })
  }

  function update() {
    scene()
    const when = new Date(date.value)
    const week = '日一二三四五六'[when.getDay()]
    const saved = confirmed?.at === date.value && confirmed.place === place.value
    $('#summary').textContent = (when.getMonth() + 1) + '月' + when.getDate() + '日 周' + week + '  ' + date.value.slice(-5)
    $('#message').textContent = saved ? '已在本页确认 · ' + photos[places.indexOf(confirmed.place)].alt : '上下滑动或点按选项'
    $('#confirm').textContent = saved ? '已确认' : '确认计划'
    $('#confirm').toggleAttribute('data-saved', saved)
    $('#confirm').setAttribute('tint', saved ? '#089b75' : '#1482f5')
    for (const button of presets) button.setAttribute('aria-pressed', String(date.value === preset(button.dataset.preset)))
  }

  date.min = today.getFullYear() - 2 + '-01-01'
  date.max = today.getFullYear() + 8 + '-12-31'
  function resetPlan() {
    confirmed = undefined
    date.value = initial
    date.settle()
    update()
  }
  for (const button of presets) button.addEventListener('click', () => {
    date.value = preset(button.dataset.preset)
    update()
  })
  $('#reset').addEventListener('click', () => plan.reset())
  plan.addEventListener('reset', () => queueMicrotask(resetPlan))
  date.addEventListener('change', update)
  place.addEventListener('change', update)
  $('#confirm').addEventListener('click', () => {
    place.settle()
    date.settle()
    plan.requestSubmit()
  })
  plan.addEventListener('submit', event => {
    event.preventDefault()
    confirmed = Object.fromEntries(new FormData(plan))
    update()
  })
  resetPlan()
})
