const $ = (selector) => document.querySelector(selector)
const stage = $('liquid-glass-stage')
const photos = [...document.querySelectorAll('#photos img')]
const save = $('liquid-action-button')
const slide = $('liquid-slide-confirm')
const toast = $('liquid-toast')
const undo = $('#undo')
let current
let selection = 0

// The demo keeps favourites on this page and simulates the wait for a save.
// Downloads use the original bundled JPEG without a server or a re-encode.
const wait = () => new Promise((resolve) => setTimeout(resolve, 750))

function notify(message, restore) {
  $('#message').textContent = message
  undo.hidden = !restore
  undo.onclick = restore
    ? () => {
        restore()
        toast.hide()
      }
    : null
  toast.show()
}

function syncSaved() {
  save.textContent = current.parentElement.hasAttribute('data-saved') ? '取消收藏' : '加入收藏'
}

function select(index) {
  const photo = photos[(index + photos.length) % photos.length]
  if (photo === current) return
  const id = ++selection
  current = photo
  save.reset()
  slide.reset()
  toast.hide()
  syncSaved()
  for (const item of photos) item.parentElement.setAttribute('aria-current', String(item === photo))
  $('#number').textContent = String(photos.indexOf(photo) + 1).padStart(2, '0')
  $('h1').textContent = photo.dataset.title
  $('#caption').textContent = photo.alt
  slide.disabled = true
  $('#size').textContent = ''
  photo.decode().then(
    () => {
      if (id !== selection) return
      stage.source = photo
      $('#size').textContent = `JPG　·　${photo.naturalWidth} × ${photo.naturalHeight} px`
      slide.disabled = false
    },
    () => {
      if (id === selection) notify('照片载入失败，请切换照片')
    },
  )
}

photos.forEach((photo, index) => (photo.parentElement.onclick = () => select(index)))
$('#prev').onclick = () => select(photos.indexOf(current) - 1)
$('#next').onclick = () => select(photos.indexOf(current) + 1)

save.action = async () => {
  const id = selection
  const photo = current
  const button = photo.parentElement
  const wasSaved = button.hasAttribute('data-saved')
  save.setAttribute('pending-label', wasSaved ? '移除中' : '收藏中')
  save.setAttribute('success-label', wasSaved ? '已移除' : '已收藏')
  await wait()
  if (id !== selection) return
  button.toggleAttribute('data-saved', !wasSaved)
  syncSaved()
  notify(photo.alt + (wasSaved ? '已移出收藏' : '已加入收藏'), () => {
    button.toggleAttribute('data-saved', wasSaved)
    save.reset()
    syncSaved()
  })
}
slide.action = async () => {
  const id = selection
  const photo = current
  await wait()
  if (id !== selection) return
  const link = document.createElement('a')
  link.href = photo.src
  link.download = photo.alt + '.jpg'
  link.click()
  notify('已开始下载「' + photo.alt + '」')
}
for (const control of [save, slide])
  control.addEventListener('liquid-error', () => notify('操作失败，请重试'))
select(0)
