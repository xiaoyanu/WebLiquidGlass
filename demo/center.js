customElements.whenDefined('liquid-glass-stage').then(() => {
  const $ = selector => document.querySelector(selector)
  const stage = $('liquid-glass-stage')
  const photos = [...document.querySelectorAll('nav button')]
  const backdrop = $('#backdrop')
  const playback = $('#play')
  const badge = $('liquid-badge')
  const interval = $('#interval')
  const brightness = $('#brightness')
  const seconds = $('#seconds')
  const titles = $('#titles')
  const loop = $('#loop')
  const caption = $('#caption')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const scene = document.createElement('canvas')
  const ctx = scene.getContext('2d', { alpha: false })
  let current = 0
  let frame = 0
  let timer = 0
  let ended = false
  let deadline = 0
  let remaining = interval.value * 1000

  $('#index').format = { minimumIntegerDigits: 2 }

  // Blend just the photo, so the controls keep their focus and glass geometry.
  function paint(transition = false) {
    cancelAnimationFrame(frame)
    const photo = photos[current].querySelector('img')
    if (!photo.naturalWidth) return
    let previous
    if (transition && stage.source && !reduced.matches) {
      previous = document.createElement('canvas')
      previous.width = scene.width
      previous.height = scene.height
      previous.getContext('2d').drawImage(scene, 0, 0)
    }
    const scale = Math.min(devicePixelRatio, 1800 / Math.max(stage.clientWidth, stage.clientHeight))
    const w = Math.round(stage.clientWidth * scale)
    const h = Math.round(stage.clientHeight * scale)
    if (!w || !h) return
    if (scene.width !== w || scene.height !== h) {
      scene.width = w
      scene.height = h
    }
    const cover = Math.max(w / photo.naturalWidth, h / photo.naturalHeight)
    const width = photo.naturalWidth * cover
    const height = photo.naturalHeight * cover
    const shade = ctx.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, '#04142738')
    shade.addColorStop(.38, '#04142700')
    shade.addColorStop(1, '#0414275c')
    const start = performance.now()
    function draw(now) {
      ctx.drawImage(photo, (w - width) / 2, (h - height) / 2, width, height)
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = `rgba(0,0,0,${1 - brightness.value / 100})`
      ctx.fillRect(0, 0, w, h)
      if (previous && now - start < 360 && !reduced.matches) {
        ctx.globalAlpha = (1 - (now - start) / 360) ** 2
        ctx.drawImage(previous, 0, 0, w, h)
        ctx.globalAlpha = 1
        frame = requestAnimationFrame(draw)
      }
      if (stage.source === scene) stage.invalidate()
      else stage.source = scene
    }
    draw(start)
  }

  function updateClock() {
    clearTimeout(timer)
    const running = playback.checked && !document.hidden
    if (running) remaining = Math.max(0, deadline - performance.now())
    if (running && !remaining) {
      if (current < photos.length - 1 || loop.checked) return select(current + 1)
      ended = true
      playback.checked = false
      return syncPlayback()
    }
    seconds.value = Math.ceil(remaining / 1000)
    if (running) timer = setTimeout(updateClock, remaining - (seconds.value - 1) * 1000)
  }

  function syncPlayback() {
    const active = playback.checked
    if (active && ended) return select(0)
    badge.paused = !active
    const status = active ? '放映中' : ended ? '已结束' : '已暂停'
    if (badge.textContent !== status) {
      badge.textContent = status
      badge.setAttribute('tint', active ? '#137bef' : '#52647a')
      $('#timer').textContent = active ? '下一张还有' : '剩余'
    }
    seconds.parentElement.hidden = ended
    if (active) deadline = performance.now() + remaining
    updateClock()
  }

  function restart() {
    ended = false
    remaining = interval.value * 1000
    interval.setAttribute('aria-valuetext', interval.value + ' 秒')
    syncPlayback()
  }

  function select(index) {
    const next = (index + photos.length) % photos.length
    const changed = next !== current
    current = next
    for (const item of photos) item.removeAttribute('aria-current')
    const item = photos[current]
    const photo = item.querySelector('img')
    item.setAttribute('aria-current', 'true')
    $('#index').value = current + 1
    $('#name').textContent = photo.alt
    $('h1').textContent = item.dataset.title
    backdrop.src = photo.src
    paint(changed)
    if (changed && !reduced.matches) {
      $('h1').getAnimations().forEach(animation => animation.cancel())
      $('h1').animate([{ opacity: .2, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
        { duration: 320, easing: 'ease-out' })
    }
    restart()
  }

  function light() {
    brightness.setAttribute('aria-valuetext', brightness.value + '%')
    backdrop.style.filter = `brightness(${brightness.value}%)`
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => paint())
  }

  function reset() {
    interval.value = 15
    brightness.value = 88
    titles.checked = loop.checked = true
    caption.hidden = false
    playback.checked = !reduced.matches
    restart()
    light()
  }

  photos.forEach((item, i) => {
    item.addEventListener('click', () => select(i))
    item.querySelector('img').addEventListener('load', () => { if (i === current) paint() })
  })
  $('nav liquid-button:first-child').addEventListener('click', () => select(current - 1))
  $('nav liquid-button:last-child').addEventListener('click', () => select(current + 1))
  $('#reset').addEventListener('click', reset)
  playback.addEventListener('change', () => {
    if (!playback.checked) remaining = Math.max(0, deadline - performance.now())
    syncPlayback()
  })
  interval.addEventListener('input', restart)
  brightness.addEventListener('input', light)
  titles.addEventListener('change', () => { caption.hidden = !titles.checked })
  reduced.addEventListener('change', () => {
    if (reduced.matches && playback.checked) playback.click()
  })
  document.addEventListener('visibilitychange', () => {
    if (!playback.checked) return
    if (document.hidden) remaining = Math.max(0, deadline - performance.now())
    syncPlayback()
  })
  new ResizeObserver(() => paint()).observe(stage)
  backdrop.src = photos[0].querySelector('img').src
  reset()
})
