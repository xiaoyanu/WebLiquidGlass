customElements.whenDefined('liquid-glass-stage').then(() => {
  const $ = selector => document.querySelector(selector)
  const stage = $('#scene')
  const image = $('#photo')
  const sheet = $('#sheet')
  const show = $('#show')
  const dock = $('liquid-dock')
  const fab = $('liquid-fab')
  const feedback = $('#feedback')
  const stops = [['起点', '0.0'], ['镜湖岸', '1.2'], ['林间道', '2.3'], ['观景台', '3.6'], ['折返点', '4.5']]
  const saved = new Set()
  const arrived = new Set()
  let index = 1
  let opener = show
  let sheetMotion
  let sheetOpen = false
  const ordinal = i => String(i + 1).padStart(2, '0')

  function putPhoto() {
    if (!image.naturalWidth) return
    const texture = document.createElement('canvas')
    texture.width = Math.min(image.naturalWidth, 1600)
    texture.height = Math.round(texture.width * image.naturalHeight / image.naturalWidth)
    const context = texture.getContext('2d')
    if (!context) return
    const { width, height } = texture
    context.drawImage(image, 0, 0, width, height)
    const shade = context.createLinearGradient(0, 0, width, 0)
    shade.addColorStop(0, '#071d19d9')
    shade.addColorStop(.49, '#071d1993')
    shade.addColorStop(1, '#071d1947')
    context.fillStyle = shade
    context.fillRect(0, 0, width, height)
    stage.style.backgroundImage = 'linear-gradient(90deg,#071d19d9,#071d1993 49%,#071d1947),url("' + image.src + '")'
    stage.source = texture
  }
  if (image.complete) putPhoto()
  else image.addEventListener('load', putPhoto, { once: true })

  const list = $('.stops')
  for (const [i, [name, km]] of stops.entries()) {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.stop = String(i)
    const label = document.createElement('span')
    const number = document.createElement('b')
    number.textContent = ordinal(i)
    label.append(number, name)
    const distance = document.createElement('small')
    distance.textContent = km + ' km'
    button.append(label, distance)
    item.append(button)
    list.append(item)
  }
  function select(i) {
    index = i
    const [name, km] = stops[index]
    $('#step-index').textContent = ordinal(index)
    $('#point').textContent = name
    $('#distance').textContent = '距起点 ' + km + ' km'
    for (const button of dock.querySelectorAll('[data-stop]')) button.setAttribute('aria-pressed', String(+button.dataset.stop === index))
    for (const button of list.querySelectorAll('[data-stop]')) {
      if (+button.dataset.stop === index) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
    }
    updateActionLabels()
  }
  function updateActionLabels() {
    for (const [button, label] of [[$('#save'), saved.has(index) ? '取消收藏' : '收藏路标'],
      [$('#arrive'), arrived.has(index) ? '取消到达标记' : '标记到达']]) {
      button.title = label
      button.setAttribute('aria-label', label)
    }
  }
  for (const container of [dock, list]) container.addEventListener('click', event => {
    const button = event.target.closest('[data-stop]')
    if (!button) return
    select(+button.dataset.stop)
    feedback.textContent = '当前路标 · ' + stops[index][0]
  })

  function syncSnap() {
    for (const button of sheet.querySelectorAll('[data-snap]')) button.setAttribute('aria-pressed', String(button.dataset.snap === sheet.snap))
    const content = sheet.shadowRoot.querySelector('[part=content]')
    if (sheet.snap === 'peek') content.scrollTop = 0
  }
  function openSheet(trigger, fromKeyboard) {
    opener = trigger
    sheetOpen = true
    const current = sheet.hidden ? null : getComputedStyle(sheet)
    const from = current && { opacity: current.opacity, transform: current.transform }
    sheetMotion?.cancel()
    sheet.hidden = false
    sheet.snap = 'peek'
    sheetMotion = sheet.animate([
      from || { opacity: 0, transform: 'translateY(34px) scale(.985)' },
      { opacity: 1, transform: 'translateY(0) scale(1)' },
    ], { duration: 360, easing: 'cubic-bezier(.2,.78,.25,1)', fill: 'both' })
    const motion = sheetMotion
    motion.onfinish = () => {
      if (sheetMotion !== motion) return
      sheet.style.opacity = ''
      sheet.style.transform = ''
      sheetMotion = undefined
    }
    show.setAttribute('aria-expanded', 'true')
    syncSnap()
    if (fromKeyboard) requestAnimationFrame(() => sheet.shadowRoot.querySelector('[part=handle]').focus({ preventScroll: true }))
  }
  function closeSheet() {
    if (sheet.hidden || !sheetOpen) return
    sheetOpen = false
    const current = getComputedStyle(sheet)
    const from = { opacity: current.opacity, transform: current.transform }
    sheetMotion?.cancel()
    sheetMotion = sheet.animate([
      from,
      { opacity: 0, transform: 'translateY(28px) scale(.985)' },
    ], { duration: 230, easing: 'cubic-bezier(.35,0,.7,.3)', fill: 'both' })
    const motion = sheetMotion
    motion.onfinish = () => {
      if (sheetMotion !== motion) return
      sheet.hidden = true
      sheet.style.opacity = ''
      sheet.style.transform = ''
      sheetMotion = undefined
    }
    show.setAttribute('aria-expanded', 'false')
    opener.focus({ preventScroll: true })
  }
  show.addEventListener('click', event => sheetOpen ? closeSheet() : openSheet(show, event.detail === 0))
  $('#hide').addEventListener('click', closeSheet)
  sheet.addEventListener('snapchange', syncSnap)
  sheet.addEventListener('click', event => {
    const button = event.target.closest('[data-snap]')
    if (button) sheet.snap = button.dataset.snap
  })
  document.addEventListener('keydown', event => {
    if (!event.defaultPrevented && event.key === 'Escape' && !fab.open && !sheet.hidden) closeSheet()
  })
  $('#route').addEventListener('click', event => openSheet(fab.shadowRoot.querySelector('button'), event.detail === 0))
  for (const [button, entries, added, removed] of [[$('#save'), saved, '已收藏', '已取消收藏'],
    [$('#arrive'), arrived, '已标记到达', '已取消到达标记']]) {
    button.addEventListener('click', () => {
      if (entries.delete(index)) feedback.textContent = removed + ' · ' + stops[index][0]
      else {
        entries.add(index)
        feedback.textContent = added + ' · ' + stops[index][0]
      }
      updateActionLabels()
    })
  }
  select(index)
  syncSnap()
})
