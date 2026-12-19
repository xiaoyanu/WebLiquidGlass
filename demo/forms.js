const form = document.querySelector('#share')
const quality = document.querySelector('#quality')
const result = document.querySelector('#result')
const download = form.querySelector('liquid-switch')
const initiallyEnabled = download.checked
const percent = document.querySelector('#percent')

function sync() {
  quality.disabled = !download.checked
  percent.value = download.checked ? quality.value + '%' : '已禁用'
  result.value = result.defaultValue
}

form.oninput = sync
form.onreset = () => {
  // Native reset restores values and outputs, but leaves disabled alone.
  quality.disabled = !initiallyEnabled
}
form.onsubmit = (event) => {
  event.preventDefault()
  // Preserve repeated "include" entries, just like a native GET submission.
  const query = new URLSearchParams(new FormData(form)).toString()
  result.value = ''
  for (const field of query.split('&')) {
    if (result.childNodes.length) result.append('&', document.createElement('wbr'))
    result.append(field)
  }
}
document.querySelector('liquid-glass-stage').addEventListener('liquid-error', (event) => {
  const alert = document.querySelector('[role=alert]')
  alert.textContent = event.detail.message
  alert.hidden = false
})
sync()
percent.defaultValue = percent.value
