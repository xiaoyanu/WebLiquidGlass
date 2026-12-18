const $ = (selector) => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const photo = $('#photo')
const mode = $('#mode')
const lens = $('#lens')
stage.addEventListener('liquid-error', (event) => {
  const alert = $('[role=alert]')
  alert.textContent = event.detail.message
  alert.hidden = false
})
function changePhoto() {
  const current = photo.querySelector('[aria-checked=true]')
  stage.source = current.querySelector('img')
  $('h1').textContent = current.dataset.title
  $('.location span').textContent = current.dataset.place
}
// Keep the subject steady while the lens passes over intermediate options.
photo.onchange = changePhoto
changePhoto()

// Every row is a real liquid-slider. Changing groups keeps the other values.
const parameters = {
  optics: [
    ['strength', '折射强度', 38, 0, 80, 1, 'px'],
    ['thickness', '边缘厚度', 32, 0, 64, 1, 'px'],
    ['blur-radius', '模糊', 0.5, 0, 12, 0.5, 'px'],
    ['dispersion', '色差', 2, 0, 8, 0.1, 'px'],
  ],
  light: [
    ['highlight', '高光', 90, 0, 100, 1, '%'],
    ['inner-shadow', '内阴影', 16, 0, 100, 1, '%'],
    ['outer-shadow', '外投影', 6, 0, 100, 1, '%'],
    ['tint-opacity', '冰蓝色调', 0, 0, 100, 1, '%'],
  ],
  motion: [
    ['rest-frost', '滑钮白度', 100, 0, 100, 1, '%'],
    ['press-scale', '按压放大', 150, 100, 180, 1, '%'],
    ['spring-stretch', '拉伸', 14, 0, 25, 1, '%'],
    ['spring-stiffness', '弹簧刚度', 420, 100, 900, 10, ''],
    ['spring-damping', '阻尼', 70, 30, 100, 1, '%'],
    ['magnification', '轨道放大', 49, 0, 100, 1, '%'],
  ],
}
const sliders = []
const resets = []
function showGroup() {
  for (const group of $('#settings').children) group.hidden = group.id !== mode.value
}
for (const [id, options] of Object.entries(parameters)) {
  const group = document.createElement('div')
  group.id = id
  for (const [key, label, initial, min, max, step, unit] of options) {
    const row = document.createElement('div')
    row.innerHTML = `<div><span>${label}</span><output></output></div>
      <liquid-slider id="${key}" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${initial}"
        active-tint="#32baff" tint="#d7edff" tint-opacity=".32" strength="14" thickness="11" dispersion="1.4"></liquid-slider>`
    const slider = row.querySelector('liquid-slider')
    const output = row.querySelector('output')
    sliders.push(slider)
    function apply() {
      const v = slider.value
      const text = v.toFixed(step < 1 ? 1 : 0) + (unit === 'px' ? ' px' : unit)
      output.value = text
      slider.setAttribute('aria-valuetext', text)
      const value = unit === '%' ? v / 100 : v
      if (id !== 'motion') {
        lens.setAttribute(key, value)
      } else if (key === 'rest-frost' || key === 'magnification') {
        for (const control of sliders) control.setAttribute(key, value)
      } else {
        for (const control of [...sliders, photo, mode]) {
          const scale = key === 'press-scale' && control.localName === 'liquid-segmented'
          control.setAttribute(key, scale ? 1 + (value - 1) * 0.7 : value)
        }
      }
    }
    slider.oninput = apply
    resets.push(() => {
      slider.value = initial
      apply()
    })
    group.append(row)
  }
  $('#settings').append(group)
}
function reset() {
  for (const restore of resets) restore()
}
$('#reset').onclick = reset
mode.onchange = showGroup
showGroup()
reset()
