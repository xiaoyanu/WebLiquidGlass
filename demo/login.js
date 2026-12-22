const $ = selector => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const form = $('form')
const success = $('section')
const photos = [...document.querySelectorAll('nav img')]

function choose(photo) {
  stage.source = photo
  stage.style.backgroundImage = `url("${photo.src}")`
  for (const image of photos) image.parentElement.setAttribute('aria-pressed', String(image === photo))
  $('#caption').textContent = photo.alt
  $('#scene').textContent = photo.dataset.title
}

for (const photo of photos) photo.parentElement.onclick = () => choose(photo)
choose(photos[0])

function feedback(input, message = '') {
  if (message) input.setAttribute('aria-invalid', 'true')
  else input.removeAttribute('aria-invalid')
  $('#' + input.id + '-error').textContent = message
}

form.addEventListener('invalid', e => {
  e.preventDefault()
  const input = e.target
  const message = input.id === 'account' ? '请输入账号' :
    input.validity.valueMissing ? '请输入密码' : '密码至少需要 6 位'
  feedback(input, message)
  if (input === form.querySelector('input:invalid')) input.focus()
}, true)

form.addEventListener('input', e => {
  if (!e.isComposing && e.target.hasAttribute('aria-invalid')) feedback(e.target)
})
form.addEventListener('compositionend', e => feedback(e.target))
form.addEventListener('reset', () => {
  for (const input of form.querySelectorAll('input')) feedback(input)
})

// This example exercises native submission and reset without sending credentials.
form.addEventListener('submit', e => {
  e.preventDefault()
  form.reset()
  form.hidden = true
  success.hidden = false
  $('section button').focus()
})
$('section button').onclick = () => {
  success.hidden = true
  form.hidden = false
  $('#account').focus()
}
