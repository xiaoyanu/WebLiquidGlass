const $ = (selector) => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const photos = [...document.querySelectorAll('liquid-menu img')]
const ratio = $('liquid-select')
const canvas = $('#crop')
const save = $('liquid-dialog [slot=trigger]')
const download = $('#download')
let photo

function update() {
  if (stage.source !== photo) return
  const { naturalWidth: w, naturalHeight: h } = photo
  const aspect = { phone: 9 / 16, desktop: 16 / 9, square: 1 }[ratio.value] ?? w / h
  const width = (canvas.width = Math.round(Math.min(w, h * aspect)))
  const height = (canvas.height = Math.round(Math.min(h, w / aspect)))
  canvas
    .getContext('2d')
    .drawImage(photo, (w - width) / 2, (h - height) / 2, width, height, 0, 0, width, height)
  $('#details').textContent = 'JPG　·　' + width + ' × ' + height + ' px'
  $('#summary').textContent = $('#caption').textContent + '　·　' + width + ' × ' + height
  save.disabled = false
}

function choose(image) {
  photo = image
  save.disabled = true
  $('#index').textContent = String(photos.indexOf(image) + 1).padStart(2, '0')
  $('h1').textContent = image.dataset.title
  $('#caption').textContent = image.parentElement.textContent.trim()
  for (const item of photos) item.parentElement.setAttribute('aria-current', String(item === image))
  image.decode().then(() => {
    if (image !== photo) return
    stage.source = image
    update()
  }, () => {
    if (image === photo) $('#details').textContent = '照片载入失败，请切换风景'
  })
}

for (const image of photos)
  image.parentElement.addEventListener('click', () => choose(image))
ratio.addEventListener('change', update)
download.addEventListener('click', () => {
  const filename = $('#caption').textContent + '-' + ratio.value + '.jpg'
  canvas.toBlob(
    (blob) => {
      if (!blob) {
        $('#summary').textContent = '图片生成失败，请重新选择照片。'
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      $('liquid-dialog').close()
    },
    'image/jpeg',
    0.95,
  )
})
choose(photos[0])
