import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'

// Inline the demo's textures so the browser can upload them even under file://.
const read = (path) => readFileSync(path, 'utf8')
const html = read('index.html')
  .replace(
    /<link rel="stylesheet" href="([^"]+)".*?>/,
    (_, path) => '<style>' + read(path) + '</style>',
  )
  .replace(
    /<script defer src="([^"]+)"><\/script>/g,
    (_, path) =>
      '<script>document.addEventListener("DOMContentLoaded",()=>{\n' +
      read(path).replaceAll('</script>', '<\\/script>') +
      '\n})</script>',
  )
  .replace(
    /src="([^"]+\.jpg)"/g,
    (_, path) => 'src="data:image/jpeg;base64,' + readFileSync(path, 'base64') + '"',
  )
mkdirSync('offline', { recursive: true })
for (const step of [1, 2, 3, 4, 5, 6]) {
  writeFileSync(`offline/step-${step}.html`, html.replace('data-step="6"', `data-step="${step}"`))
}
