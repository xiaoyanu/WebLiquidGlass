const $ = selector => document.querySelector(selector)
const scene = $('#scene')
const report = $('#report')
let fallback = false
function unavailable() {
  fallback = true
  scene.classList.add('fallback')
  report.textContent = 'WebGL2 不可用，已切换到静态预览。'
}
scene.addEventListener('liquid-error', unavailable)
customElements.whenDefined('liquid-glass-stage').then(async () => {
  const images = [...document.querySelectorAll('#photos img')]
  const fields = [...document.querySelectorAll('input')]
  const sides = [...document.querySelectorAll('[data-side]')]
  const pairs = [...document.querySelectorAll('.pair')]
  for (const pair of pairs) pair.append($('#samples').content.cloneNode(true))
  const form = $('form')
  const play = $('#play')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let index = 0
  let current = 0
  let controller
  let run = 0
  let ready = false
  const navigation = [play, ...images.map(image => image.parentElement)]
  navigation.forEach(button => { button.disabled = true })
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
  const sample = document.createElement('canvas')
  sample.width = sample.height = 1
  const ctx = sample.getContext('2d', { willReadFrequently: true })
  const value = id => $('#' + id).valueAsNumber
  const percent = id => value(id) / 100
  const visible = () => pairs[current]

  // Use the source crop and a small patch at the text centre. The estimate
  // excludes the curved rim, blur kernel and local pointer displacement.
  function contrast() {
    if (!ready) return
    const image = images[index]
    const stage = scene.getBoundingClientRect()
    const scale = Math.max(stage.width / image.naturalWidth, stage.height / image.naturalHeight)
    for (const lens of visible().children) {
      const box = lens.getBoundingClientRect()
      const x = image.naturalWidth / 2 + (box.left + box.width / 2 - stage.left - stage.width / 2) / scale
      const y = image.naturalHeight / 2 + (box.top + box.height / 2 - stage.top - stage.height / 2) / scale
      ctx.drawImage(image, x - 5, y - 5, 10, 10, 0, 0, 1, 1)
      const channels = ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)
      const opacity = Number(lens.getAttribute('tint-opacity'))
      const [r, g, b] = Array.from(channels, c => {
        const s = c / 255 * (1 - opacity)
        return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4
      })
      const ratio = 1.05 / (.05 + .2126 * r + .7152 * g + .0722 * b)
      lens.querySelector('small').textContent = '≈ ' + ratio.toFixed(1) + ' ∶ 1'
    }
  }
  function adjust() {
    for (const field of fields) {
      const unit = field.id === 'duration' ? ' ms' : field.id === 'blur' ? ' px' : '%'
      field.previousElementSibling.value = field.value + unit
      field.setAttribute('aria-valuetext', field.value + unit)
    }
    for (const pair of pairs) {
      const lens = pair.querySelector('.sample')
      lens.setAttribute('reflection', percent('reflection'))
      lens.setAttribute('pressure', percent('pressure'))
      lens.setAttribute('blur-radius', value('blur'))
      lens.setAttribute('tint-opacity', percent('tint'))
      lens.style.setProperty('--shade', percent('tint'))
      lens.style.setProperty('--blur', value('blur') + 'px')
    }
    contrast()
  }
  function chooseSide(button) {
    for (const side of sides) side.setAttribute('aria-pressed', String(button === side))
  }
  function show() {
    const photo = images[index]
    scene.style.backgroundImage = 'url("' + photo.src + '")'
    $('#title').textContent = photo.alt
    $('#index').textContent = '0' + (index + 1) + ' / 04'
    for (const image of images) image.parentElement.setAttribute('aria-pressed', String(image === photo))
    contrast()
  }
  function clear() {
    for (const id of ['time', 'renders', 'idle']) $('#' + id).textContent = '—'
  }
  async function measure(id, started, initial, direct) {
    await Promise.allSettled(visible().getAnimations().map(animation => animation.finished))
    await frame()
    if (id !== run) return
    const elapsed = Math.round(performance.now() - started)
    const end = scene.renderCount
    if (!end) return unavailable()
    $('#time').textContent = elapsed + ' ms'
    $('#renders').textContent = (end - initial) + ' 次'
    report.textContent = '正在观察后续 10 帧…'
    for (let i = 0; i < 10; i++) await frame()
    if (id !== run) return
    $('#idle').textContent = (scene.renderCount - end) + ' 次'
    report.textContent = direct ? '直接切换。后续帧包含这段时间内的操作。' : '含淡出、扫过和淡入。后续帧包含这段时间内的操作。'
  }
  function turn(next) {
    if (!ready || controller || next === index) return
    const id = ++run
    controller = new AbortController()
    const duration = value('duration')
    const direction = $('.sides [aria-pressed=true]').dataset.side
    const started = performance.now()
    const initial = scene.renderCount
    clear()
    report.textContent = '正在切换，按 Esc 可取消。'
    const accepted = scene.sweepTo(images[next], {
      from: visible(), to: pairs[1 - current], direction, duration, signal: controller.signal,
      onCancel() {
        controller = undefined
        report.textContent = '已取消切换。'
      },
      onChange() {
        controller = undefined
        current = 1 - current
        index = next
        show()
        if (fallback) unavailable()
        else measure(id, started, initial, !duration || reduced.matches)
      },
    })
    if (!accepted) controller = undefined
  }
  form.oninput = adjust
  form.onsubmit = event => event.preventDefault()
  form.onreset = event => {
    // A native reset restores inputs after the event. Apply the defaults
    // together so that the readouts and the glass see the same values.
    event.preventDefault()
    for (const field of fields) field.value = field.defaultValue
    ++run
    controller?.abort()
    scene.classList.remove('reversed')
    chooseSide(sides[0])
    clear()
    report.textContent = fallback ? 'WebGL2 不可用，已切换到静态预览。' : '切换背景后显示本机测量结果。'
    adjust()
  }
  $('#swap').onclick = () => { scene.classList.toggle('reversed'); contrast() }
  sides.forEach(side => { side.onclick = () => chooseSide(side) })
  images.forEach((image, i) => { image.parentElement.onclick = () => turn(i) })
  play.onclick = () => turn((index + 1) % images.length)
  window.addEventListener('keydown', event => { if (event.key === 'Escape') controller?.abort() })
  new ResizeObserver(contrast).observe(scene)
  adjust()
  try {
    scene.style.backgroundImage = 'url("' + images[0].src + '")'
    await Promise.all(images.map(image => image.decode()))
    ready = true
    scene.source = images[index]
    show()
    await frame()
    await frame()
    if (!scene.renderCount) unavailable()
    navigation.forEach(button => { button.disabled = false })
  } catch {
    report.textContent = '照片加载失败，请重新打开页面。'
  }
})
