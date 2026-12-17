// R and G encode the inward normal of a rounded rectangle. A flat interior
// samples the original pixel, while a curved rim samples further inside.
export function displacementMap(width: number, height: number, radius: number) {
  const canvas = document.createElement('canvas')
  const resolution = Math.min(1, 1024 / Math.max(width, height))
  const w = (canvas.width = Math.max(1, Math.round(width * resolution)))
  const h = (canvas.height = Math.max(1, Math.round(height * resolution)))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const pixels = ctx.createImageData(w, h)
  const short = Math.min(width, height)
  const r = Math.min(radius, short / 2)
  const rim = Math.min(26, short * 0.21)
  for (let j = 0; j < h; j++) {
    const y = ((j + 0.5) * height) / h - height / 2
    const dy = Math.abs(y) - height / 2 + r
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) * width) / w - width / 2
      const dx = Math.abs(x) - width / 2 + r
      const arc = dx > 0 && dy > 0
      const d = arc ? Math.sqrt(dx * dx + dy * dy) : Math.max(dx, dy)
      const t = Math.min(1, Math.max(0, (r - d) / rim))
      const bend = 127 * (1 - t) ** 2
      const nx = arc ? dx / d : Number(dx > dy)
      const ny = arc ? dy / d : Number(dy >= dx)
      const offset = (j * w + i) * 4
      pixels.data[offset] = 128 - Math.sign(x) * nx * bend
      pixels.data[offset + 1] = 128 - Math.sign(y) * ny * bend
      pixels.data[offset + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas.toDataURL()
}
