import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'

// Inline the demo's textures so the browser can upload them even under file://.
const read = (path) => readFileSync(path, 'utf8')
const inline = (file) =>
  read(file)
    // Step 28 also embeds this exact script URL in each downloadable example.
    .replace('<script id="lib" defer src="./dist/liquid-glass.iife.js"></script>', () =>
      '<script id="lib" src="data:text/javascript;base64,' + readFileSync('dist/liquid-glass.iife.js', 'base64') + '"></script>')
    // Keep the HTML snippets in the docs (including script tags and sample URLs)
    // separate from the offline page's own markup and resource references.
    .replace('<script defer src="./demo/docs.js"></script>', () =>
      '<script defer src="data:text/javascript;charset=utf-8;base64,' + readFileSync('demo/docs.js', 'base64') + '"></script>')
    // The development page can import live source. File URLs use the compiled bundle.
    .replace('<script type="module" src="./src/index.ts"></script>',
      '<script defer src="./dist/liquid-glass.iife.js"></script>')
    .replace(
      /<link rel="stylesheet" href="([^"]+)".*?>/,
      (_, path) => '<style>' + read(path) + '</style>',
    )
    .replace(
      /<script defer src="(?!data:)([^"]+)"><\/script>/g,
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
for (const step of [7, 8, 9, 10, 12, 13, 14, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28]) {
  const file = `step-${step}.html`
  writeFileSync('offline/' + file, inline(file))
}
const html = inline('index.html')
for (const step of [1, 2, 3, 4, 5, 6]) {
  writeFileSync(`offline/step-${step}.html`, html.replace('data-step="6"', `data-step="${step}"`))
}
