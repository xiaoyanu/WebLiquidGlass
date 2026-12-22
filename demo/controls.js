const $ = (selector) => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const photos = [...document.querySelectorAll('nav img')]
const controls = [...document.querySelectorAll('liquid-button,liquid-switch')]
const like = $('#like')
const saved = new Set()
let index = 0,
  timer
stage.addEventListener('liquid-error', (event) => {
  const alert = $('[role=alert]')
  alert.hidden = false
  alert.textContent = event.detail.message
})
function schedule() {
  clearTimeout(timer)
  if ($('#autoplay').checked && !document.hidden) timer = setTimeout(() => show(index + 1), 5000)
}
function renderLike() {
  const liked = saved.has(index)
  like.setAttribute('aria-pressed', String(liked))
  like.querySelector('i').textContent = liked ? '♥' : '♡'
  like.querySelector('span').textContent = liked ? '取消收藏' : '收藏照片'
}
function show(to) {
  index = (to + photos.length) % photos.length
  const photo = photos[index]
  stage.source = photo
  $('#index').textContent = String(index + 1).padStart(2, '0')
  $('h1').textContent = photo.dataset.title
  $('#caption').textContent = photo.alt
  photos.forEach((el, i) => el.parentElement.setAttribute('aria-pressed', String(i === index)))
  renderLike()
  schedule()
}
photos.forEach((img, i) => {
  const button = document.createElement('button')
  img.replaceWith(button)
  button.append(img)
  button.onclick = () => show(i)
})
$('#prev').onclick = () => show(index - 1)
$('#next').onclick = () => show(index + 1)
like.onclick = async () => {
  const target = index
  like.loading = true
  await new Promise((done) => setTimeout(done, 650))
  if (saved.has(target)) saved.delete(target)
  else saved.add(target)
  like.loading = false
  renderLike()
}
$('#autoplay').oninput = schedule
document.addEventListener('visibilitychange', schedule)
function motion() {
  for (const control of controls) {
    if ($('#spring').checked) control.setAttribute('spring', 'press')
    else control.removeAttribute('spring')
    if (control.matches('#next,#prev'))
      control.setAttribute('merge-distance', $('#merge').checked ? '15' : '0')
  }
}
$('#spring').oninput = $('#merge').oninput = motion
function apply() {
  for (const input of document.querySelectorAll('form input')) {
    const switchOnly = input.id === 'press-scale' || input.id === 'outer-shadow'
    const percent = input.max === '100' || input.min === '100'
    input.nextElementSibling.value = input.value + (percent ? '%' : ' px')
    for (const control of controls) {
      if (switchOnly && control.localName !== 'liquid-switch') continue
      if (input.id === 'hover-scale' && control.localName !== 'liquid-button') continue
      // A clear button should not make the switch's off track invisible.
      if (input.id === 'tint-opacity' && control.localName === 'liquid-switch') continue
      control.setAttribute(input.id, percent ? Number(input.value) / 100 : input.value)
    }
  }
}
for (const button of document.querySelectorAll('liquid-button'))
  button.setAttribute('tint', '#82cfff')
$('form').oninput = apply
$('form').onreset = () => requestAnimationFrame(apply)
$('#tune').onclick = () => {
  const open = $('form').hidden
  $('form').hidden = !open
  $('#switches').hidden = open
  $('#tune').setAttribute('aria-pressed', String(open))
  $('#tune').lastChild.textContent = open ? '完成' : '调节材质'
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('form').hidden) $('#tune').click()
})
apply()
motion()
show(0)
